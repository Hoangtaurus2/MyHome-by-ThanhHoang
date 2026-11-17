// Đồng hồ Pomodoro dạng đồng hồ cát, nổi ở góc dưới bên trái (7 giờ) của mọi trang, mọi vai đều dùng được.
//   Chỉ hiện đồng hồ, không có chữ. Bấm 1 lần: bắt đầu / tạm dừng / tiếp tục; hết giờ chuông reo, bấm 1 lần để lật sang giai đoạn sau.
//   Bấm đôi: bảng cài đặt. Đè giữ rồi kéo để dời chỗ; kéo góc trên bên phải để đổi cỡ.
//   Cài đặt + số phiên học: theo tài khoản (users/{uid}/pomodoro/settings, …/stats); Guest lưu trong trình duyệt.
//   Vị trí, cỡ và trạng thái đang chạy: lưu trên từng máy (màn hình mỗi máy khác nhau).
import { doc, getDoc, runTransaction, serverTimestamp, setDoc } from './firestore-metered.js';
import { db } from '../firebase.js';
import { addStudySession, bottomSandPath, cleanSettings, cleanStats, dayKey, GLASS, glassPath, isSerious, nextPhase, phaseMinutes, SERIOUS_OFF_LIMIT_MS, SOUNDS, topSandPath } from './pomodoro-data.js';
import { audioContext, previewRing, scheduleRing } from './pomodoro-sounds.js';

const RUN_KEY = 'myhome-pomodoro-run';
const PLACE_KEY = 'myhome-pomodoro-place';
const LOCAL_SETTINGS_KEY = 'myhome-pomodoro-settings';
const LOCAL_STATS_KEY = 'myhome-pomodoro-stats';
const MIN_SIZE = 44;
const MAX_SIZE = 220;
const DEFAULT_SIZE = 64;
const RATIO = 1.7;

const readJson = key => { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } };
const writeJson = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* trình duyệt chặn lưu */ } };
const settingsRef = uid => doc(db, 'users', uid, 'pomodoro', 'settings');
const statsRef = uid => doc(db, 'users', uid, 'pomodoro', 'stats');

let uid = '';
let settings = cleanSettings(readJson(LOCAL_SETTINGS_KEY));
let stats = cleanStats(readJson(LOCAL_STATS_KEY));
let run = readRun();
let root = null;
let cancelRing = null;
let lastTick = Date.now();
let flipping = false;

function readRun() {
  const saved = readJson(RUN_KEY);
  const base = { phase: 'study', studyCount: 0, status: 'idle', endAt: 0, remainingMs: 0, durationMs: 0, offMs: 0 };
  if (!saved || !['study', 'short', 'long'].includes(saved.phase) || !['idle', 'running', 'paused', 'done'].includes(saved.status)) return base;
  return { ...base, ...saved };
}
const saveRun = () => writeJson(RUN_KEY, run);

// Phần cát còn ở bầu trên: 1 = đầy, 0 = đã chảy hết.
function remainingFraction(now = Date.now()) {
  if (run.status === 'idle') return 1;
  if (run.status === 'done' || !run.durationMs) return 0;
  const left = run.status === 'running' ? run.endAt - now : run.remainingMs;
  return Math.min(1, Math.max(0, left / run.durationMs));
}

// Số mili giây còn lại (cát bầu trên) và đã chạy (cát bầu dưới) của giai đoạn đang hiện.
function phaseTimes(now = Date.now()) {
  const total = run.status === 'idle' ? phaseMinutes(settings, run.phase) * 60_000 : run.durationMs;
  const left = run.status === 'idle' ? total : Math.round(remainingFraction(now) * total);
  return { left, elapsed: total - left };
}

// Đang ở trang học thẻ (Phòng học, màn hình thẻ) và cửa sổ đang hiện.
const onStudyCard = () => document.visibilityState === 'visible'
  && location.hash.slice(1) === 'study-room'
  && Boolean(document.querySelector('.study-card-screen'));

function ring(delaySeconds) {
  cancelRing?.();
  cancelRing = scheduleRing(settings.sound, settings.volume, delaySeconds);
}
function stopRing() { cancelRing?.(); cancelRing = null; }

function startPhase(phase, studyCount) {
  const durationMs = phaseMinutes(settings, phase) * 60_000;
  run = { phase, studyCount, status: 'running', durationMs, endAt: Date.now() + durationMs, remainingMs: durationMs, offMs: 0 };
  ring(durationMs / 1000);
  saveRun(); draw();
}

function pause() {
  run = { ...run, status: 'paused', remainingMs: Math.max(0, run.endAt - Date.now()) };
  stopRing(); saveRun(); draw();
}
function resume() {
  run = { ...run, status: 'running', endAt: Date.now() + run.remainingMs };
  ring(run.remainingMs / 1000);
  saveRun(); draw();
}

async function recordStudy(serious) {
  stats = addStudySession(stats, serious);
  if (!uid) { writeJson(LOCAL_STATS_KEY, stats); return; }
  try {
    await runTransaction(db, async transaction => {
      const snapshot = await transaction.get(statsRef(uid));
      const next = addStudySession(cleanStats(snapshot.data()), serious);
      transaction.set(statsRef(uid), { ...next, updatedAt: serverTimestamp() });
      stats = next;
    });
  } catch { /* mất mạng: lần sau đọc lại từ máy chủ */ }
}

// Đổi thời gian của giai đoạn đang chạy / tạm dừng: áp dụng ngay, giữ nguyên phần đã chạy.
//   Phần đã chạy vượt quá thời gian mới thì kết thúc luôn (chuông reo).
function applyNewDuration() {
  if (run.status !== 'running' && run.status !== 'paused') return;
  const durationMs = phaseMinutes(settings, run.phase) * 60_000;
  if (durationMs === run.durationMs) return;
  const left = durationMs - phaseTimes().elapsed;
  run = { ...run, durationMs, remainingMs: Math.max(0, left) };
  if (left <= 0) { finish({ ringNow: true }); return; }
  if (run.status === 'running') { run.endAt = Date.now() + left; ring(left / 1000); }
  saveRun(); draw();
}

function finish({ ringNow }) {
  if (run.phase === 'study') {
    run.studyCount += 1;
    recordStudy(isSerious(run.offMs));
  }
  run = { ...run, status: 'done', remainingMs: 0 };
  // Chuông đã hẹn sẵn lúc bắt đầu; chỉ reo bù khi trang vừa mở lại (chuông hẹn của trang cũ đã mất).
  if (ringNow) ring(0);
  saveRun(); draw();
}

function tick() {
  const now = Date.now();
  const delta = Math.min(now - lastTick, 24 * 3600_000);
  lastTick = now;
  if (run.status !== 'running') return;
  if (run.phase === 'study' && !onStudyCard()) { run.offMs += delta; saveRun(); }
  if (now >= run.endAt) finish({ ringNow: !cancelRing });
  else draw();
}

function flipToNext() {
  if (flipping) return;
  stopRing();
  audioContext();
  const next = nextPhase(run.phase, run.studyCount, settings);
  const glass = root.querySelector('[data-pomo-body]');
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (reduced) { startPhase(next.phase, next.studyCount); return; }
  flipping = true;
  glass.classList.add('is-flipping');
  setTimeout(() => {
    glass.classList.add('no-anim');
    glass.classList.remove('is-flipping');
    flipping = false;
    startPhase(next.phase, next.studyCount);
    requestAnimationFrame(() => glass.classList.remove('no-anim'));
  }, 720);
}

function singleTap() {
  audioContext(); // trình duyệt chỉ cho phát tiếng sau một lần bấm
  if (run.status === 'idle') startPhase(run.phase, run.studyCount);
  else if (run.status === 'running') pause();
  else if (run.status === 'paused') resume();
  else flipToNext();
}

function frameSvg() {
  const pillar = x => `<rect x="${x}" y="15" width="5" height="140" rx="2.5" class="pomo-wood"/><rect x="${x - 1}" y="30" width="7" height="4" rx="2" class="pomo-wood-dark"/><rect x="${x - 1}" y="136" width="7" height="4" rx="2" class="pomo-wood-dark"/>`;
  return `<svg viewBox="0 0 100 170" aria-hidden="true" focusable="false">
    <defs><clipPath id="pomo-glass-clip"><path d="${glassPath()}"/></clipPath></defs>
    <g class="pomo-glass-group">
      <path class="pomo-glass" d="${glassPath()}"/>
      <g clip-path="url(#pomo-glass-clip)">
        <path class="pomo-sand" data-pomo-top/>
        <path class="pomo-sand" data-pomo-bottom/>
        <line class="pomo-stream" data-pomo-stream x1="${GLASS.cx}" x2="${GLASS.cx}" y1="${GLASS.neck - 1}" y2="${GLASS.bottom}"/>
      </g>
      <path class="pomo-shine" d="M31 30 Q24 48 36 70 M64 100 Q74 118 68 140"/>
      <path class="pomo-glass-edge" d="${glassPath()}"/>
    </g>
    ${pillar(9)}${pillar(86)}
    <rect x="3" y="4" width="94" height="12" rx="4" class="pomo-wood"/><rect x="7" y="14" width="86" height="3" rx="1.5" class="pomo-wood-dark"/>
    <rect x="3" y="154" width="94" height="12" rx="4" class="pomo-wood"/><rect x="7" y="153" width="86" height="3" rx="1.5" class="pomo-wood-dark"/>
  </svg>`;
}

function draw() {
  if (!root) return;
  const fraction = remainingFraction();
  const flowing = run.status === 'running' && fraction > 0;
  const bottom = bottomSandPath(fraction);
  root.querySelector('[data-pomo-top]').setAttribute('d', topSandPath(fraction, flowing));
  root.querySelector('[data-pomo-bottom]').setAttribute('d', bottom.path);
  const stream = root.querySelector('[data-pomo-stream]');
  stream.setAttribute('y2', String(bottom.peakY));
  root.dataset.status = run.status;
  root.dataset.phase = run.phase;
  stream.style.display = flowing ? '' : 'none';
  const minutesLeft = Math.ceil((fraction * run.durationMs || phaseMinutes(settings, run.phase) * 60_000) / 60_000);
  const label = { study: 'Học', short: 'Nghỉ ngắn', long: 'Nghỉ dài' }[run.phase];
  drawTip();
  root.setAttribute('aria-label', `Đồng hồ Pomodoro: ${label}, ${run.status === 'done' ? 'đã hết giờ, bấm để lật' : `còn khoảng ${minutesLeft} phút`}. Bấm đôi để mở cài đặt.`);
}

// ——— Đưa chuột vào: nửa trên hiện thời gian còn (cát còn), nửa dưới hiện thời gian đã chạy (cát đã chảy) ———
let hoverHalf = '';
const clock = ms => { const seconds = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`; };
function drawTip() {
  const tip = root.querySelector('[data-pomo-tip]');
  tip.hidden = !hoverHalf;
  if (!hoverHalf) return;
  const { left, elapsed } = phaseTimes();
  const done = run.phase === 'study' ? 'Đã học' : 'Đã nghỉ';
  tip.textContent = hoverHalf === 'top' ? `Còn ${clock(left)}` : `${done} ${clock(elapsed)}`;
  tip.dataset.half = hoverHalf;
}
function hover(event) {
  if (event.pointerType === 'touch') return;
  const rect = root.getBoundingClientRect();
  const half = event.clientY - rect.top < rect.height / 2 ? 'top' : 'bottom';
  if (half !== hoverHalf) { hoverHalf = half; drawTip(); }
}

// ——— Vị trí, cỡ ———
function readPlace() {
  const saved = readJson(PLACE_KEY) || {};
  const size = Math.min(MAX_SIZE, Math.max(MIN_SIZE, Number(saved.size) || DEFAULT_SIZE));
  return { size, left: Number.isFinite(saved.left) ? saved.left : 20, bottom: Number.isFinite(saved.bottom) ? saved.bottom : 20 };
}
let place = readPlace();
function applyPlace(save = false) {
  const width = place.size; const height = width * RATIO;
  place.left = Math.min(Math.max(4, place.left), Math.max(4, window.innerWidth - width - 4));
  place.bottom = Math.min(Math.max(4, place.bottom), Math.max(4, window.innerHeight - height - 4));
  Object.assign(root.style, { width: `${width}px`, height: `${height}px`, left: `${place.left}px`, bottom: `${place.bottom}px` });
  if (save) writeJson(PLACE_KEY, place);
}

function bindPointer() {
  let start = null;
  let lastTapAt = 0;
  let tapTimer = 0;
  root.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    const resizing = Boolean(event.target.closest('[data-pomo-resize]'));
    start = { x: event.clientX, y: event.clientY, left: place.left, bottom: place.bottom, size: place.size, moved: false, resizing, id: event.pointerId };
    root.setPointerCapture(event.pointerId);
  });
  root.addEventListener('pointermove', event => {
    hover(event);
    if (!start || event.pointerId !== start.id) return;
    const dx = event.clientX - start.x; const dy = event.clientY - start.y;
    if (!start.moved && Math.hypot(dx, dy) < 5) return;
    start.moved = true;
    root.classList.add('is-dragging');
    if (start.resizing) place.size = Math.min(MAX_SIZE, Math.max(MIN_SIZE, start.size + (dx - dy) / 2));
    else { place.left = start.left + dx; place.bottom = start.bottom - dy; }
    applyPlace();
  });
  const end = event => {
    if (!start || event.pointerId !== start.id) return;
    const { moved } = start; start = null;
    root.classList.remove('is-dragging');
    if (moved) { applyPlace(true); return; }
    if (event.type === 'pointercancel') return;
    // Phân biệt bấm 1 lần và bấm đôi (cả chuột lẫn chạm trên điện thoại).
    const now = Date.now();
    if (now - lastTapAt < 320) { clearTimeout(tapTimer); lastTapAt = 0; openSettings(); return; }
    lastTapAt = now;
    tapTimer = setTimeout(singleTap, 320);
  };
  root.addEventListener('pointerleave', () => { hoverHalf = ''; drawTip(); });
  root.addEventListener('pointerup', end);
  root.addEventListener('pointercancel', end);
  root.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); singleTap(); }
    if (event.key === ',' || (event.key === 'Enter' && event.shiftKey)) openSettings();
  });
  window.addEventListener('resize', () => applyPlace());
}

// ——— Bảng cài đặt (bấm đôi) ———
async function saveSettings(next) {
  settings = cleanSettings(next);
  if (!uid) { writeJson(LOCAL_SETTINGS_KEY, settings); return; }
  await setDoc(settingsRef(uid), { ...settings, updatedAt: serverTimestamp() });
}

function openSettings() {
  document.querySelector('[data-pomo-dialog]')?.remove();
  const today = stats.days[dayKey()] || { done: 0, serious: 0 };
  const number = (name, label, min, max) => `<label>${label}<input type="number" name="${name}" min="${min}" max="${max}" value="${settings[name]}" inputmode="numeric"></label>`;
  document.body.insertAdjacentHTML('beforeend', `<div class="drive-editor pomo-dialog" role="dialog" aria-modal="true" aria-labelledby="pomo-title" data-pomo-dialog>
    <section class="drive-editor-panel">
      <header><div><span class="eyebrow ink">Pomodoro</span><h2 id="pomo-title">Đồng hồ cát</h2><p>Bấm 1 lần vào đồng hồ để bắt đầu hoặc tạm dừng. Hết giờ chuông reo, bấm 1 lần để lật sang giai đoạn sau.</p></div><button type="button" data-pomo-close aria-label="Đóng">×</button></header>
      <form class="pomo-form" data-pomo-form>
        <div class="pomo-grid">${number('study', 'Học (phút)', 1, 180)}${number('short', 'Nghỉ ngắn (phút)', 1, 60)}${number('long', 'Nghỉ dài (phút)', 1, 120)}${number('shortBreaks', 'Số lần nghỉ ngắn trước nghỉ dài', 0, 10)}</div>
        <div class="pomo-grid">
          <label>Tiếng chuông<span class="pomo-inline"><select name="sound">${SOUNDS.map(sound => `<option value="${sound.id}"${sound.id === settings.sound ? ' selected' : ''}>${sound.label}</option>`).join('')}</select><button type="button" class="outline-btn" data-pomo-preview>Nghe thử</button></span></label>
          <label>Âm lượng<input type="range" name="volume" min="0" max="100" value="${settings.volume}"></label>
          <label>Nhạc nền<select name="music" disabled><option>Sắp có</option></select></label>
          <label>Cỡ đồng hồ<input type="range" name="size" min="${MIN_SIZE}" max="${MAX_SIZE}" value="${Math.round(place.size)}"></label>
        </div>
        <div class="pomo-stats" role="status">
          <div><strong>${today.serious}</strong><span>phiên nghiêm túc hôm nay</span></div>
          <div><strong>${stats.totalSerious}</strong><span>phiên nghiêm túc tất cả</span></div>
          <div><strong>${stats.totalDone}</strong><span>phiên học đã xong</span></div>
        </div>
        <p class="pomo-note">Phiên nghiêm túc: chạy đủ giờ học mà không rời màn hình học thẻ ở Phòng học quá ${SERIOUS_OFF_LIMIT_MS / 1000} giây. Đổi thời gian thì áp dụng ngay cho giai đoạn đang chạy. Đưa chuột lên nửa trên đồng hồ để xem thời gian còn, nửa dưới để xem thời gian đã học.</p>
        <p class="pomo-error" data-pomo-error role="alert"></p>
        <footer class="pomo-actions"><button type="button" class="text-btn" data-pomo-reset>Làm lại từ đầu</button><button type="button" class="outline-btn" data-pomo-skip>Bỏ qua giai đoạn này</button><button type="submit" class="primary-btn">Lưu</button></footer>
      </form>
    </section>
  </div>`);
  const dialog = document.body.lastElementChild;
  const form = dialog.querySelector('[data-pomo-form]');
  const close = () => dialog.remove();
  dialog.querySelector('[data-pomo-close]').addEventListener('click', close);
  dialog.addEventListener('click', event => { if (event.target === dialog) close(); });
  dialog.addEventListener('keydown', event => { if (event.key === 'Escape') close(); });
  dialog.querySelector('[data-pomo-preview]').addEventListener('click', () => previewRing(form.sound.value, Number(form.volume.value)));
  form.size.addEventListener('input', () => { place.size = Number(form.size.value); applyPlace(true); });
  dialog.querySelector('[data-pomo-reset]').addEventListener('click', () => {
    stopRing();
    run = { phase: 'study', studyCount: 0, status: 'idle', endAt: 0, remainingMs: 0, durationMs: 0, offMs: 0 };
    saveRun(); draw(); close();
  });
  dialog.querySelector('[data-pomo-skip]').addEventListener('click', () => {
    stopRing();
    // Bỏ qua: không tính là phiên học đã xong.
    const next = nextPhase(run.phase, run.phase === 'study' ? run.studyCount + 1 : run.studyCount, settings);
    run = { phase: next.phase, studyCount: next.studyCount, status: 'idle', endAt: 0, remainingMs: 0, durationMs: 0, offMs: 0 };
    saveRun(); draw(); close();
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    try { await saveSettings({ ...settings, ...data }); close(); if (run.status === 'idle') draw(); else applyNewDuration(); }
    catch (error) { dialog.querySelector('[data-pomo-error]').textContent = error?.message || 'Chưa lưu được cài đặt.'; }
  });
  form.study.focus();
}

// ——— Gắn vào trang ———
export function mountPomodoro() {
  if (root) return;
  document.body.insertAdjacentHTML('beforeend', `<div class="pomo" role="button" tabindex="0" data-pomo><div class="pomo-body" data-pomo-body>${frameSvg()}</div><span class="pomo-resize" data-pomo-resize aria-hidden="true"></span><span class="pomo-tip" data-pomo-tip aria-hidden="true" hidden></span></div>`);
  root = document.body.lastElementChild;
  applyPlace();
  bindPointer();
  draw();
  // Trang vừa mở lại khi đồng hồ đang chạy: hẹn lại chuông cho phần còn lại.
  if (run.status === 'running' && run.endAt > Date.now()) ring((run.endAt - Date.now()) / 1000);
  setInterval(tick, 1000);
  document.addEventListener('visibilitychange', tick);
  tick();
}

// Đổi tài khoản: đọc cài đặt và số phiên của tài khoản đó (một lần). Guest dùng bản lưu trong trình duyệt.
export async function setPomodoroAccount(nextUid = '') {
  if (nextUid === uid) return;
  uid = nextUid;
  if (!uid) { settings = cleanSettings(readJson(LOCAL_SETTINGS_KEY)); stats = cleanStats(readJson(LOCAL_STATS_KEY)); draw(); return; }
  try {
    const [settingsSnap, statsSnap] = await Promise.all([getDoc(settingsRef(uid)), getDoc(statsRef(uid))]);
    if (uid !== nextUid) return;
    settings = cleanSettings(settingsSnap.exists() ? settingsSnap.data() : readJson(LOCAL_SETTINGS_KEY));
    stats = cleanStats(statsSnap.data());
    draw();
  } catch { /* chưa đọc được: giữ cài đặt đang có */ }
}
