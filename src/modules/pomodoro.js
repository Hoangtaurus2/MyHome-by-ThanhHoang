// Đồng hồ Pomodoro dạng đồng hồ cát, nổi ở góc dưới bên trái (7 giờ) của mọi trang, mọi vai đều dùng được.
//   Chỉ hiện đồng hồ, không có chữ. Bấm 1 lần: bắt đầu / tạm dừng / tiếp tục; hết giờ chuông reo, bấm 1 lần để lật sang giai đoạn sau.
//   Bấm đôi: bảng cài đặt. Đè giữ rồi kéo để dời chỗ; kéo góc trên bên phải để đổi cỡ.
//   Cài đặt + số phiên học: theo tài khoản (users/{uid}/pomodoro/settings, …/stats); Guest lưu trong trình duyệt.
//   Vị trí, cỡ và trạng thái đang chạy: lưu trên từng máy (màn hình mỗi máy khác nhau).
import { doc, getDoc, runTransaction, serverTimestamp, setDoc } from './firestore-metered.js';
import { db } from '../firebase.js';
import { addStudySession, alertPlan, cleanSettings, colourPhase, cleanStats, dayKey, GLASS, halfWidth, isSerious, nextPhase, phaseMinutes, SAND_COLORS, SERIOUS_OFF_LIMIT_MS, SOUNDS } from './pomodoro-data.js';
import { ART, CELL, COLS, emitGrains, flipSand, FRAME_COLS, FRAME_ROWS, gateCells, GRAIN_COUNT, insideGlass, neckGrains, ROWS, settledSand, stepSand, X0, Y0 } from './pomodoro-sand.js';
import { audioContext, audioReady, previewRing, sandTicks, scheduleRing, unlockAudioOnGesture } from './pomodoro-sounds.js';

const RUN_KEY = 'myhome-pomodoro-run';
const PLACE_KEY = 'myhome-pomodoro-place';
const LOCAL_SETTINGS_KEY = 'myhome-pomodoro-settings';
const LOCAL_STATS_KEY = 'myhome-pomodoro-stats';
const MIN_SIZE = 44;
const MAX_SIZE = 220;
const DEFAULT_SIZE = 90;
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
function stopRing() { cancelRing?.(); cancelRing = null; pendingRing = false; }
// Hết giờ lúc bộ âm thanh đang bị khoá (vừa tải lại trang, chưa bấm gì): chờ mở khoá rồi reo bù.
let pendingRing = false;
function onAudioUnlocked() {
  if (run.status === 'running') ring(Math.max(0, run.endAt - Date.now()) / 1000); // hẹn lại theo đồng hồ âm thanh đã chạy
  else if (run.status === 'done' && pendingRing) { pendingRing = false; ring(0); }
}

// ——— Báo hết giờ: rung + nảy, viền app sáng nhẹ (bấm vào đồng hồ là dừng ngay) ———
let alertTimers = [];
// Đã báo xong (hoặc đã bấm lật): cát mang màu của lượt kế tiếp.
let alertDone = true;
let fade = null; // đổi màu cát từ từ: { from: bảng màu cũ, start }
const FADE_MS = 700;
function showNextColour(animate) {
  if (alertDone) return;
  const from = GRAIN_PIXELS[sandColorOf().id];
  alertDone = true;
  fade = animate && !reducedMotion() ? { from, start: performance.now() } : null;
  draw();
}
function stopAlert() {
  alertTimers.forEach(clearTimeout);
  alertTimers = [];
  root?.classList.remove('is-alerting');
  document.querySelector('[data-pomo-glow]')?.classList.remove('is-on');
}
function glowEdges() {
  let glow = document.querySelector('[data-pomo-glow]');
  if (!glow) { document.body.insertAdjacentHTML('beforeend', '<div class="pomo-glow" data-pomo-glow aria-hidden="true"></div>'); glow = document.body.lastElementChild; }
  const color = sandColorOf();
  // Cát màu sáng (trắng, hồng) thì pha thêm tông gỗ để viền sáng vẫn thấy được trên nền kem.
  glow.style.setProperty('--pomo-glow', color.light ? `color-mix(in srgb, ${color.colors[4]} 45%, #b08a52)` : color.colors[1]);
  glow.classList.remove('is-on');
  void glow.offsetWidth; // chạy lại hiệu ứng từ đầu
  glow.classList.add('is-on');
}
// Báo 3 đợt theo màu của lượt vừa xong, xong đợt cuối thì cát đổi dần sang màu lượt kế tiếp.
function startAlert() {
  stopAlert();
  alertDone = false;
  if (!root) return;
  if (!settings.finishAlert) { showNextColour(true); return; }
  alertTimers = alertPlan(reducedMotion()).map(({ at, kind }) => setTimeout(() => {
    if (kind === 'hop') { root.classList.remove('is-alerting'); void root.offsetWidth; root.classList.add('is-alerting'); }
    else if (kind === 'glow') glowEdges();
    else { root.classList.remove('is-alerting'); showNextColour(true); }
  }, at));
}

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
  // Chuông đã hẹn sẵn lúc bắt đầu; reo bù khi trang vừa mở lại (chuông hẹn của trang cũ đã mất).
  //   Bộ âm thanh còn bị khoá thì chuông hẹn không reo được: chờ lần bấm/gõ đầu tiên rồi reo bù.
  if (!audioReady()) pendingRing = true;
  else if (ringNow) ring(0);
  saveRun(); draw();
  startAlert();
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
    // Cát đổi bầu theo đồng hồ (đảo lưới), cổ đổi theo thời gian giai đoạn mới; hạt tự rơi, lắng lại ở bầu trên.
    if (sand) { sand = flipSand(sand, neckGrains(phaseMinutes(settings, next.phase) * 60)); passed = 0; drawFrame(sand.neck); }
    startPhase(next.phase, next.studyCount);
    requestAnimationFrame(() => glass.classList.remove('no-anim'));
  }, 720);
}

function singleTap() {
  stopAlert();
  if (run.status === 'done') showNextColour(false); // bấm lật sớm: đổi màu ngay
  audioContext(); // trình duyệt chỉ cho phát tiếng sau một lần bấm
  if (run.status === 'idle') startPhase(run.phase, run.studyCount);
  else if (run.status === 'running') pause();
  else if (run.status === 'paused') resume();
  else flipToNext();
}

// Ba lớp canvas vẽ kiểu pixel trên cùng một lưới ô (CELL): thuỷ tinh (sau) → hạt cát → viền kính, vệt sáng, khung gỗ (trước).
function frameHtml() {
  const box = `left:${X0}%;top:${(Y0 / 170) * 100}%;width:${COLS * CELL}%;height:${((ROWS * CELL) / 170) * 100}%`;
  return `<canvas class="pomo-px" data-pomo-back width="${FRAME_COLS}" height="${FRAME_ROWS}" aria-hidden="true"></canvas>
    <canvas class="pomo-px pomo-grains" data-pomo-canvas width="${COLS}" height="${ROWS}" style="${box}" aria-hidden="true"></canvas>
    <canvas class="pomo-px" data-pomo-front width="${FRAME_COLS}" height="${FRAME_ROWS}" aria-hidden="true"></canvas>`;
}

// ——— Khung đồng hồ kiểu pixel (vẽ lại khi cổ đổi bề rộng) ———
//   Vẽ theo điểm ảnh lớn ART (= 4 × 4 ô cát): gỗ 3 tông có viền đậm, kính viền bậc thang, vệt sáng từng điểm.
const WOOD = { outline: '#4a3624', dark: '#6b4f36', base: '#8b6a48', light: '#a8845d' };
const GLASS_FILL = 'rgba(255,254,250,0.42)';
const GLASS_EDGE = 'rgba(58,52,42,0.8)';
const GLASS_SHINE = 'rgba(255,255,255,0.85)';
const SCALE = ART / CELL; // số ô cát trong 1 điểm ảnh lớn
const ART_COLS = FRAME_COLS / SCALE;
const ART_ROWS = FRAME_ROWS / SCALE;
const NECK_ROW = Math.floor(GLASS.neck / ART);
const fillArt = (ctx, ax, ay, aw = 1, ah = 1) => ctx.fillRect(ax * SCALE, ay * SCALE, aw * SCALE, ah * SCALE);
// Khối gỗ (đơn vị điểm ảnh lớn): viền đậm, mặt trên (hoặc trái) sáng, mặt dưới (hoặc phải) tối.
function woodBlock(ctx, ax, ay, aw, ah, vertical = false) {
  ctx.fillStyle = WOOD.outline; fillArt(ctx, ax, ay, aw, ah);
  ctx.fillStyle = WOOD.base; fillArt(ctx, ax + 1, ay + 1, aw - 2, ah - 2);
  ctx.fillStyle = WOOD.light;
  if (vertical) fillArt(ctx, ax + 1, ay + 1, 1, ah - 2); else fillArt(ctx, ax + 1, ay + 1, aw - 2, 1);
  ctx.fillStyle = WOOD.dark;
  if (vertical) fillArt(ctx, ax + aw - 2, ay + 1, 1, ah - 2); else fillArt(ctx, ax + 1, ay + ah - 2, aw - 2, 1);
}
let frameNeck = -1;
// Vẽ lại khung và cát từ đầu (canvas bị trình duyệt xoá khi ẩn trang / mất ngữ cảnh). resettle: dựng lại đống cát đã lắng.
function refreshCanvases(resettle) {
  frameNeck = -1;
  sandImage = null;
  if (resettle && !flipping) sand = null;
  else if (sand && root) { drawFrame(sand.neck); paintSand(); }
}
function drawFrame(neck) {
  if (neck === frameNeck) return;
  frameNeck = neck;
  const back = root.querySelector('[data-pomo-back]').getContext('2d');
  const front = root.querySelector('[data-pomo-front]').getContext('2d');
  back.clearRect(0, 0, FRAME_COLS, FRAME_ROWS);
  front.clearRect(0, 0, FRAME_COLS, FRAME_ROWS);
  const center = a => (a + 0.5) * ART;
  const isIn = (ax, ay) => ax >= 0 && ay >= 0 && ax < ART_COLS && ay < ART_ROWS && ay !== NECK_ROW && insideGlass(center(ax), center(ay), neck);
  back.fillStyle = GLASS_FILL; front.fillStyle = GLASS_EDGE;
  for (let ay = 0; ay < ART_ROWS; ay += 1) {
    if (ay === NECK_ROW) continue;
    for (let ax = 0; ax < ART_COLS; ax += 1) {
      if (isIn(ax, ay)) { fillArt(back, ax, ay); continue; }
      // Viền kính: 1 điểm ảnh lớn quanh lòng kính (bậc thang).
      if (isIn(ax - 1, ay) || isIn(ax + 1, ay) || isIn(ax, ay - 1) || isIn(ax, ay + 1)) fillArt(front, ax, ay);
    }
  }
  // Hàng cổ: vẽ mịn theo ô cát để thấy cổ rộng hẹp theo thời gian.
  for (let row = NECK_ROW * SCALE; row < (NECK_ROW + 1) * SCALE; row += 1) {
    for (let col = 0; col < FRAME_COLS; col += 1) {
      const x = (col + 0.5) * CELL;
      if (insideGlass(x, (row + 0.5) * CELL, neck)) back.fillRect(col, row, 1, 1);
      else if (Math.abs(x - GLASS.cx) < 3 * ART) front.fillRect(col, row, 1, 1);
    }
  }
  // Vệt sáng: một đường điểm ảnh lớn bên trái bầu trên, bên phải bầu dưới.
  front.fillStyle = GLASS_SHINE;
  const neckHalf = (gateCells(neck) * CELL) / 2;
  for (let ay = 14; ay < 30; ay += 1) fillArt(front, Math.floor((GLASS.cx - halfWidth(GLASS.neck - center(ay), neckHalf) * 0.66) / ART), ay);
  for (let ay = 55; ay <= 70; ay += 1) fillArt(front, Math.floor((GLASS.cx + halfWidth(center(ay) - GLASS.neck, neckHalf) * 0.66) / ART), ay);
  // Khung gỗ: hai cột (có vòng nẹp), hai mặt đế.
  [4, 42].forEach(ax => {
    woodBlock(front, ax, 7, 4, 71, true);
    woodBlock(front, ax - 1, 15, 6, 3);
    woodBlock(front, ax - 1, 67, 6, 3);
  });
  woodBlock(front, 1, 2, 48, 6);
  woodBlock(front, 1, 77, 48, 6);
}

// ——— Cát hạt thật ———
//   Vòng vẽ chỉ chạy khi trang đang hiện (requestAnimationFrame, ~30 khung/giây) và dừng khi cát đã yên.
//   Số hạt đã qua cổ luôn bám theo thời gian đã chạy; lệch nhiều (mở lại trang, đổi thời gian, làm lại…) thì dựng lại đống đã lắng.
// Màu #rrggbb → số 32-bit cho ImageData (thứ tự byte RGBA).
const pixelColor = hex => ((255 << 24) | (parseInt(hex.slice(5, 7), 16) << 16) | (parseInt(hex.slice(3, 5), 16) << 8) | parseInt(hex.slice(1, 3), 16)) >>> 0;
const GRAIN_PIXELS = Object.fromEntries(SAND_COLORS.map(color => [color.id, color.colors.map(pixelColor)]));
// Màu cát đang dùng: theo cài đặt, học một màu, nghỉ (ngắn và dài) một màu.
const sandColorOf = () => SAND_COLORS.find(color => color.id === settings[colourPhase(run.phase, run.status, alertDone) === 'study' ? 'studyColor' : 'restColor']) || SAND_COLORS[0];
// Trộn hai màu ImageData (32-bit) theo tỉ lệ t (0 → a, 1 → b).
const mixPixel = (a, b, t) => {
  let out = 0xff000000;
  for (const shift of [0, 8, 16]) out |= Math.round(((a >>> shift) & 255) * (1 - t) + ((b >>> shift) & 255) * t) << shift;
  return out >>> 0;
};
const STEPS_PER_FRAME = 4; // hạt rơi khoảng 120 ô/giây
let sand = null;
let passed = 0;
let frameId = 0;
let lastFrame = 0;
let stepFlip = false;
let sandImage = null;
const reducedMotion = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
const phaseSeconds = () => (run.status === 'idle' ? phaseMinutes(settings, run.phase) * 60 : run.durationMs / 1000);
const targetPassed = () => Math.round((1 - remainingFraction()) * GRAIN_COUNT);

function rebuildSand() {
  const neck = neckGrains(phaseSeconds());
  const target = targetPassed();
  const crater = (run.status === 'running' || run.status === 'paused') && target > 0 ? 0.8 : 0;
  sand = settledSand(neck, GRAIN_COUNT - target, target, crater);
  passed = target;
  drawFrame(neck);
}
// Mỗi hạt là 1 điểm ảnh của canvas (phóng to kiểu pixel bằng CSS).
function paintSand() {
  const ctx = root.querySelector('[data-pomo-canvas]').getContext('2d');
  sandImage ||= ctx.createImageData(COLS, ROWS);
  const pixels = new Uint32Array(sandImage.data.buffer);
  let palette = GRAIN_PIXELS[sandColorOf().id];
  if (fade) {
    const t = (performance.now() - fade.start) / FADE_MS;
    if (t >= 1) fade = null;
    else palette = palette.map((color, shade) => mixPixel(fade.from[shade], color, t));
  }
  const { grid } = sand;
  for (let cell = 0; cell < grid.length; cell += 1) { const shade = grid[cell] & 0x7f; pixels[cell] = shade ? palette[shade - 1] : 0; }
  ctx.putImageData(sandImage, 0, 0);
}
function sandFrame(time) {
  frameId = 0;
  if (!root || document.visibilityState !== 'visible') return;
  if (time - lastFrame < 30) { frameId = requestAnimationFrame(sandFrame); return; }
  lastFrame = time;
  if (flipping) { frameId = requestAnimationFrame(sandFrame); return; } // đang xoay: hạt quay theo đồng hồ
  const target = targetPassed();
  const neckChanged = sand && Math.abs(sand.neck - neckGrains(phaseSeconds())) > 0.01;
  if (!sand || neckChanged || target < passed || target - passed > GRAIN_COUNT * 0.05) rebuildSand();
  else if (target > passed) passed += emitGrains(sand, target - passed);
  let landed = 0;
  for (let step = 0; step < STEPS_PER_FRAME; step += 1) { stepFlip = !stepFlip; landed += stepSand(sand, Math.random, stepFlip); }
  paintSand();
  if (run.status === 'running' && settings.sandSound) sandTicks(landed, settings.sandVolume);
  // Cát đã yên và không cần thả thêm hạt: nghỉ, đợi draw() đánh thức.
  if (sand.moving || fade || run.status === 'running' || targetPassed() !== passed) frameId = requestAnimationFrame(sandFrame);
}
function wakeSand() {
  if (reducedMotion()) { rebuildSand(); paintSand(); return; } // giảm chuyển động: không có hạt bay, chỉ đổi lượng cát
  if (!frameId) frameId = requestAnimationFrame(sandFrame);
}

function draw() {
  if (!root) return;
  const fraction = remainingFraction();
  root.dataset.status = run.status;
  root.dataset.phase = run.phase;
  root.classList.toggle('is-light-sand', Boolean(sandColorOf().light));
  wakeSand();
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

const colorOptions = selected => SAND_COLORS.map(color => `<option value="${color.id}"${color.id === selected ? ' selected' : ''}>${color.label}</option>`).join('');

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
          <label>Âm lượng chuông<input type="range" name="volume" min="0" max="100" value="${settings.volume}"></label>
          <label class="pomo-switch"><span><input type="checkbox" name="sandSound"${settings.sandSound ? ' checked' : ''}> Tiếng cát chảy</span></label>
          <label class="pomo-switch"><span><input type="checkbox" name="finishAlert"${settings.finishAlert ? ' checked' : ''}> Rung và sáng viền khi hết giờ</span></label>
          <label>Âm lượng tiếng cát<input type="range" name="sandVolume" min="0" max="100" value="${settings.sandVolume}"></label>
          <label>Màu cát khi học<select name="studyColor">${colorOptions(settings.studyColor)}</select></label>
          <label>Màu cát khi nghỉ<select name="restColor">${colorOptions(settings.restColor)}</select></label>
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
    stopRing(); stopAlert();
    run = { phase: 'study', studyCount: 0, status: 'idle', endAt: 0, remainingMs: 0, durationMs: 0, offMs: 0 };
    saveRun(); draw(); close();
  });
  dialog.querySelector('[data-pomo-skip]').addEventListener('click', () => {
    stopRing(); stopAlert();
    // Bỏ qua: không tính là phiên học đã xong.
    const next = nextPhase(run.phase, run.phase === 'study' ? run.studyCount + 1 : run.studyCount, settings);
    run = { phase: next.phase, studyCount: next.studyCount, status: 'idle', endAt: 0, remainingMs: 0, durationMs: 0, offMs: 0 };
    saveRun(); draw(); close();
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const data = { ...Object.fromEntries(new FormData(form)), sandSound: form.sandSound.checked, finishAlert: form.finishAlert.checked };
    try { await saveSettings({ ...settings, ...data }); close(); if (run.status === 'idle') draw(); else applyNewDuration(); }
    catch (error) { dialog.querySelector('[data-pomo-error]').textContent = error?.message || 'Chưa lưu được cài đặt.'; }
  });
  form.study.focus();
}

// ——— Gắn vào trang ———
export function mountPomodoro() {
  if (root) return;
  document.body.insertAdjacentHTML('beforeend', `<div class="pomo" role="button" tabindex="0" data-pomo><div class="pomo-body" data-pomo-body>${frameHtml()}</div><span class="pomo-resize" data-pomo-resize aria-hidden="true"></span><span class="pomo-tip" data-pomo-tip aria-hidden="true" hidden></span></div>`);
  root = document.body.lastElementChild;
  applyPlace();
  bindPointer();
  draw();
  // Trang vừa mở lại khi đồng hồ đang chạy: hẹn lại chuông cho phần còn lại.
  if (run.status === 'running' && run.endAt > Date.now()) ring((run.endAt - Date.now()) / 1000);
  unlockAudioOnGesture(onAudioUnlocked);
  setInterval(tick, 1000);
  // Quay lại tab: dựng lại cát đã lắng theo thời gian còn lại rồi chạy tiếp (lúc ẩn không mô phỏng gì).
  //   Điện thoại có thể xoá sạch nội dung canvas khi trang bị ẩn → luôn vẽ lại cả khung lẫn cát khi trang hiện lại.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshCanvases(true); tick(); draw(); });
  window.addEventListener('pageshow', () => { refreshCanvases(true); draw(); }); // quay lại trang từ bộ nhớ đệm (nút Back)
  root.querySelectorAll('canvas').forEach(canvas => canvas.addEventListener('contextrestored', () => { refreshCanvases(false); draw(); }));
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
