import { escapeHtml } from './access-policy.js';
import { askConfirm } from './ask-confirm.js';

// Ghi âm bài giảng (mở từ nút Audio của từng bài trong Thư viện).
//   - Hai đồng hồ song song: thời gian ghi (dừng khi tạm dừng) và giờ thực tế.
//   - Thanh cường độ âm đầu vào, chạy ngay khi mở để kiểm tra micro trước khi ghi.
//   - Bấm đôi vào màn hình = đánh dấu đoạn quan trọng; mỗi mốc nghe lại từ lúc bấm trừ 2 phút.
//   - Màn hình đen: giữ màn hình sáng (Wake Lock) nhưng toàn nền đen cho đỡ tốn pin, vẫn bấm đôi được.
//   - Tự lưu từng đoạn 5 giây vào IndexedDB của máy: lỡ đóng trang vẫn còn bản ghi.
// Dữ liệu chỉ nằm trên máy đang ghi (chưa đẩy lên Drive/Firebase).

export const REPLAY_BEFORE_MS = 2 * 60 * 1000;
const CHUNK_MS = 5000;
const DOUBLE_TAP_MS = 380;
const DOUBLE_TAP_PX = 45;
const DB_NAME = 'myhome-recordings';

// Mốc nghe lại: lúc bấm trừ 2 phút, không âm.
export const replayStart = elapsedMs => Math.max(0, elapsedMs - REPLAY_BEFORE_MS);

export const formatElapsed = ms => {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600), m = Math.floor(total / 60) % 60, s = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};
export const formatClock = time => {
  const d = new Date(time);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
};
const formatDay = time => {
  const d = new Date(time);
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
};

// Danh sách mốc dạng chữ để tải về / dán vào ghi chú.
export function marksText(recording) {
  const lines = [
    `${recording.title}`,
    `Ghi ngày ${formatDay(recording.startedAt)}, bắt đầu ${formatClock(recording.startedAt)}, dài ${formatElapsed(recording.durationMs)}`,
    ''
  ];
  (recording.marks || []).forEach((mark, index) => {
    lines.push(`Mốc ${index + 1}: ${formatElapsed(mark.elapsedMs)} (giờ thực ${formatClock(mark.wallTime)}) · nghe lại từ ${formatElapsed(replayStart(mark.elapsedMs))}`);
  });
  if (!recording.marks?.length) lines.push('Chưa có mốc đánh dấu.');
  return lines.join('\n');
}

// Định dạng ghi: ưu tiên mp4/AAC (iPhone, Chrome mới, tua được), rồi webm/opus.
function pickMimeType() {
  if (typeof MediaRecorder === 'undefined') return '';
  return ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus']
    .find(type => MediaRecorder.isTypeSupported?.(type)) || '';
}
const extensionFor = mime => (mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm');

// ---------- IndexedDB ----------
let dbPromise = null;
function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      const recordings = db.createObjectStore('recordings', { keyPath: 'id' });
      recordings.createIndex('lessonKey', 'lessonKey');
      const chunks = db.createObjectStore('chunks', { keyPath: ['recordingId', 'seq'] });
      chunks.createIndex('recordingId', 'recordingId');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { dbPromise = null; reject(request.error); };
  });
  return dbPromise;
}
const tx = async (stores, mode, run) => {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(stores, mode);
    let result;
    Promise.resolve(run(transaction)).then(value => { result = value; });
    transaction.oncomplete = () => resolve(result);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
};
const req = request => new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
const saveRecording = recording => tx(['recordings'], 'readwrite', t => { t.objectStore('recordings').put(recording); });
const saveChunk = (recordingId, seq, blob) => tx(['chunks'], 'readwrite', t => { t.objectStore('chunks').put({ recordingId, seq, blob }); });
const listRecordings = lessonKey => tx(['recordings'], 'readonly', t => req(t.objectStore('recordings').index('lessonKey').getAll(lessonKey)));
async function recordingBlob(recording) {
  const chunks = await tx(['chunks'], 'readonly', t => req(t.objectStore('chunks').index('recordingId').getAll(recording.id)));
  chunks.sort((a, b) => a.seq - b.seq);
  return new Blob(chunks.map(item => item.blob), { type: recording.mimeType || 'audio/webm' });
}
async function deleteRecording(id) {
  await tx(['recordings', 'chunks'], 'readwrite', t => {
    t.objectStore('recordings').delete(id);
    const chunks = t.objectStore('chunks');
    const keys = chunks.index('recordingId').getAllKeys(id);
    keys.onsuccess = () => keys.result.forEach(key => chunks.delete(key));
  });
}

// ---------- Giao diện ----------
let current = null; // chỉ một trình ghi mở một lúc

export async function openLectureRecorder({ lessonKey, title, driveUrl = '' }) {
  if (current) { current.focus(); return; }
  const root = document.createElement('div');
  root.className = 'recorder-root';
  root.innerHTML = `<div class="admin-dialog-backdrop recorder-backdrop">
    <section class="admin-dialog recorder-dialog" role="dialog" aria-modal="true" aria-label="Ghi âm bài giảng">
      <header><div><span class="recorder-kicker">Ghi âm bài giảng</span><h2>${escapeHtml(title)}</h2></div><button type="button" data-rec-close aria-label="Đóng">×</button></header>
      <div class="recorder-clocks">
        <div><span>Thời gian ghi</span><strong data-rec-elapsed>00:00:00</strong></div>
        <div><span>Giờ thực tế</span><strong data-rec-wall>${formatClock(Date.now())}</strong><small data-rec-started></small></div>
      </div>
      <div class="recorder-meter" aria-label="Cường độ âm đầu vào"><div class="recorder-meter-bar" data-rec-bar></div><span class="recorder-meter-mark is-low"></span><span class="recorder-meter-mark is-high"></span></div>
      <p class="recorder-hint" data-rec-hint>Đang mở micro…</p>
      <div class="recorder-actions">
        <button type="button" class="primary-btn recorder-main" data-rec-start disabled>● Bắt đầu ghi</button>
        <button type="button" class="outline-btn" data-rec-pause hidden>Tạm dừng</button>
        <button type="button" class="outline-btn" data-rec-mark hidden>★ Đánh dấu</button>
        <button type="button" class="outline-btn" data-rec-dark hidden>Màn hình đen</button>
        <button type="button" class="outline-btn recorder-stop" data-rec-stop hidden>■ Dừng và lưu</button>
      </div>
      <ol class="recorder-marks" data-rec-marks></ol>
      <div class="recorder-saved" data-rec-saved></div>
      ${driveUrl ? `<p class="recorder-drive"><a href="${escapeHtml(driveUrl)}" target="_blank" rel="noopener noreferrer">Mở bản ghi âm trên Drive</a></p>` : ''}
      <p class="admin-dialog-note">Bấm đôi vào bất kỳ chỗ nào trên màn hình để đánh dấu. Vuốt 2 ngón xuống để tắt màn hình (màn hình đen), vuốt 2 ngón lên để mở lại; trên máy tính vuốt 2 ngón trên bàn di chuột hoặc bấm phím ↓ / ↑. Mỗi mốc nghe lại từ 2 phút trước lúc bấm. Bản ghi lưu ngay trên máy này, nhớ tải file về để giữ lâu dài.</p>
    </section>
  </div>
  <div class="recorder-dark" data-rec-darkview hidden>
    <div class="recorder-lock-top"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="currentColor"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" stroke-width="2"/></svg></div>
    <div class="recorder-lock-date" data-rec-lock-date></div>
    <div class="recorder-lock-time" data-rec-lock-time>00:00</div>
    <label class="recorder-haptic" aria-hidden="true"><input type="checkbox" switch tabindex="-1" data-rec-haptic></label>
    <div class="recorder-lock-bottom" data-rec-dark-exit><span>Vuốt 2 ngón lên để mở</span><i></i></div>
  </div>`;
  document.body.appendChild(root);
  document.body.classList.add('modal-open');
  const $ = selector => root.querySelector(selector);
  const ui = {
    elapsed: $('[data-rec-elapsed]'), wall: $('[data-rec-wall]'), started: $('[data-rec-started]'), bar: $('[data-rec-bar]'), hint: $('[data-rec-hint]'),
    start: $('[data-rec-start]'), pause: $('[data-rec-pause]'), mark: $('[data-rec-mark]'), dark: $('[data-rec-dark]'), stop: $('[data-rec-stop]'),
    marks: $('[data-rec-marks]'), saved: $('[data-rec-saved]'), darkView: $('[data-rec-darkview]'), lockTime: $('[data-rec-lock-time]'), lockDate: $('[data-rec-lock-date]')
  };

  let stream = null, audioContext = null, analyser = null, recorder = null, wakeLock = null, frame = 0, ticker = 0, seq = 0;
  let recording = null;        // bản đang ghi
  let state = 'idle';          // idle | recording | paused | saving
  let segmentStart = 0, elapsedBefore = 0;
  let lastLevelWarn = 0, peakQuiet = 0;
  const objectUrls = [];
  const elapsedNow = () => elapsedBefore + (state === 'recording' ? Date.now() - segmentStart : 0);

  const setHint = text => { ui.hint.textContent = text; };
  // Rung nhẹ 1 nhịp. Android: Vibration API. iPhone (iOS 18+) không có API rung cho web,
  // nhưng bấm vào công tắc <input switch> thì máy tự rung nhẹ → bấm hộ một công tắc ẩn.
  const hapticLabel = $('.recorder-haptic');
  const vibrate = (ms = 35) => {
    try { if (navigator.vibrate?.(ms)) return; } catch { /* bỏ qua */ }
    try { hapticLabel.click(); } catch { /* máy không hỗ trợ thì thôi */ }
  };

  // --- Micro + thanh cường độ ---
  async function openMic() {
    if (!navigator.mediaDevices?.getUserMedia) { setHint('Trình duyệt này không cho ghi âm. Hãy mở bằng Chrome hoặc Safari bản mới.'); return; }
    if (!pickMimeType()) { setHint('Trình duyệt này chưa hỗ trợ ghi âm (MediaRecorder).'); return; }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true, channelCount: 1 } });
    } catch (error) {
      setHint(error?.name === 'NotAllowedError' ? 'Chưa được cấp quyền micro. Hãy cho phép micro cho trang này rồi mở lại.' : `Không mở được micro: ${error?.message || error}`);
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    audioContext = new AudioCtx();
    analyser = audioContext.createAnalyser();
    analyser.fftSize = 2048;
    audioContext.createMediaStreamSource(stream).connect(analyser);
    ui.start.disabled = false;
    setHint('Nói thử để xem thanh cường độ. Thanh vào vùng xanh là đầu vào tốt.');
    drawMeter();
  }
  const samples = new Float32Array(2048);
  let shownLevel = 0;
  function drawMeter() {
    frame = requestAnimationFrame(drawMeter);
    if (!analyser) return;
    if (audioContext.state === 'suspended') audioContext.resume().catch(() => {});
    analyser.getFloatTimeDomainData(samples);
    let sum = 0;
    for (const value of samples) sum += value * value;
    const db = 20 * Math.log10(Math.sqrt(sum / samples.length) || 1e-8); // -∞ … 0 dBFS
    const raw = Math.min(1, Math.max(0, (db + 60) / 60));                   // -60 dB → 0, 0 dB → 1
    const level = shownLevel = Math.max(raw, shownLevel * 0.93);             // hạ từ từ cho dễ nhìn
    ui.bar.style.width = `${Math.round(level * 100)}%`;
    ui.bar.dataset.zone = level > 0.9 ? 'high' : level > 0.35 ? 'good' : 'low';
    if (state !== 'recording') return;
    const now = Date.now();
    peakQuiet = level > 0.35 ? now : peakQuiet || now;
    if (level > 0.95 && now - lastLevelWarn > 4000) { lastLevelWarn = now; setHint('Tiếng đang quá to (vùng đỏ), để máy xa nguồn âm hơn.'); }
    else if (now - peakQuiet > 20000 && now - lastLevelWarn > 20000) { lastLevelWarn = now; setHint('20 giây qua tiếng khá nhỏ, thử để máy gần giảng viên hơn.'); }
  }

  // --- Ghi ---
  async function start() {
    if (!stream) return;
    const mimeType = pickMimeType();
    const startedAt = Date.now();
    recording = { id: `rec-${startedAt}-${Math.random().toString(36).slice(2, 7)}`, lessonKey, title, startedAt, durationMs: 0, mimeType, marks: [], status: 'recording', updatedAt: startedAt };
    seq = 0; elapsedBefore = 0; segmentStart = startedAt; peakQuiet = startedAt;
    recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 64000 });
    recorder.addEventListener('dataavailable', event => {
      if (!event.data?.size || !recording) return;
      saveChunk(recording.id, seq++, event.data).catch(error => setHint(`Lỗi lưu tạm: ${error?.message || error}`));
    });
    recorder.addEventListener('error', event => setHint(`Lỗi ghi âm: ${event.error?.message || 'không rõ'}`));
    recorder.start(CHUNK_MS);
    state = 'recording';
    navigator.storage?.persist?.().catch(() => {});
    await saveRecording(recording);
    await keepAwake();
    ui.started.textContent = `bắt đầu ${formatClock(startedAt)}`;
    setHint('Đang ghi. Bấm đôi vào màn hình để đánh dấu.');
    vibrate();
    render();
  }
  function pauseResume() {
    if (state === 'recording') { recorder.pause(); elapsedBefore = elapsedNow(); state = 'paused'; setHint('Đang tạm dừng.'); }
    else if (state === 'paused') { recorder.resume(); segmentStart = Date.now(); state = 'recording'; setHint('Đang ghi tiếp.'); }
    persistMeta();
    render();
  }
  function addMark() {
    if (state !== 'recording' && state !== 'paused') return;
    const mark = { elapsedMs: elapsedNow(), wallTime: Date.now() };
    recording.marks.push(mark);
    persistMeta();
    vibrate();
    if (ui.darkView.hidden) flash();
    renderMarks();
  }
  function persistMeta() {
    if (!recording) return;
    recording.durationMs = elapsedNow();
    recording.updatedAt = Date.now();
    saveRecording({ ...recording, marks: [...recording.marks] }).catch(() => {});
  }
  async function stop() {
    if (!recorder || state === 'idle' || state === 'saving') return;
    elapsedBefore = elapsedNow();
    state = 'saving';
    render();
    setHint('Đang lưu…');
    await new Promise(resolve => { recorder.addEventListener('stop', resolve, { once: true }); recorder.stop(); });
    // dataavailable cuối cùng đến trước "stop"; chờ thêm một nhịp cho chắc đã ghi vào IndexedDB.
    await new Promise(resolve => setTimeout(resolve, 300));
    recording.durationMs = elapsedBefore;
    recording.status = 'done';
    await saveRecording({ ...recording, marks: [...recording.marks] });
    const marks = recording.marks.length;
    recording = null; recorder = null; state = 'idle'; elapsedBefore = 0;
    exitDark();
    releaseWake();
    setHint(`Đã lưu bản ghi${marks ? ` với ${marks} mốc` : ''}. Có thể ghi tiếp bản mới.`);
    ui.elapsed.textContent = '00:00:00';
    ui.started.textContent = '';
    render();
    await renderSaved();
  }

  // --- Wake Lock: giữ màn hình không tự tắt khi đang ghi ---
  async function keepAwake() {
    try { if ('wakeLock' in navigator && !wakeLock && document.visibilityState === 'visible') { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } } catch { /* không hỗ trợ thì thôi */ }
  }
  function releaseWake() { wakeLock?.release().catch(() => {}); wakeLock = null; }
  const onVisibility = () => {
    if (document.visibilityState === 'visible' && state !== 'idle') keepAwake();
    if (document.visibilityState === 'hidden') persistMeta();
  };
  document.addEventListener('visibilitychange', onVisibility);
  const onBeforeUnload = event => { if (state === 'recording' || state === 'paused') { persistMeta(); event.preventDefault(); event.returnValue = ''; } };
  window.addEventListener('beforeunload', onBeforeUnload);

  // --- Màn hình đen ---
  function enterDark() {
    ui.darkView.hidden = false;
    updateLockClock(Date.now());
    document.documentElement.requestFullscreen?.().catch(() => {});
  }
  function exitDark() {
    if (ui.darkView.hidden) return;
    ui.darkView.hidden = true;
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  }
  // Màn hình khoá giả: giờ to, thứ ngày; vuốt lên (hoặc giữ thanh dưới cùng) để mở lại trình ghi.
  const WEEKDAYS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
  function updateLockClock(now) {
    const d = new Date(now);
    ui.lockTime.textContent = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    ui.lockDate.textContent = `${WEEKDAYS[d.getDay()]}, ${d.getDate()} tháng ${d.getMonth() + 1}`;
  }
  let lastTap = { time: 0, x: 0, y: 0 };
  // Vuốt 2 ngón: xuống = màn hình đen, lên = mở lại.
  //   Điện thoại: chạm 2 ngón. Mac/laptop: vuốt 2 ngón trên trackpad (sự kiện cuộn, kiểu cuộn tự nhiên của Mac).
  //   Dự phòng: giữ thanh dưới cùng ~1 giây, hoặc phím ↓ / ↑ (Esc cũng mở lại).
  const active = () => state === 'recording' || state === 'paused';
  const SWIPE_PX = 70;
  let twoFinger = null, holdTimer = 0;
  const avgY = touches => (touches[0].clientY + touches[1].clientY) / 2;
  root.addEventListener('touchstart', event => {
    if (event.touches.length === 2) { twoFinger = { y: avgY(event.touches), done: false }; lastTap.time = 0; }
    else if (event.touches.length > 2) twoFinger = null;
  }, { passive: true });
  root.addEventListener('touchmove', event => {
    if (!twoFinger || event.touches.length !== 2) return;
    event.preventDefault(); // vuốt 2 ngón thì không cuộn, không phóng to
    if (twoFinger.done || !active()) return;
    const dy = avgY(event.touches) - twoFinger.y;
    if (dy > SWIPE_PX && ui.darkView.hidden) { twoFinger.done = true; enterDark(); }
    else if (dy < -SWIPE_PX && !ui.darkView.hidden) { twoFinger.done = true; exitDark(); }
  }, { passive: false });
  root.addEventListener('touchend', event => { if (event.touches.length < 2) twoFinger = null; }, { passive: true });
  const wheel = { sum: 0, at: 0, cooldown: 0 };
  root.addEventListener('wheel', event => {
    if (!active() || event.ctrlKey) return;
    const now = Date.now();
    const darkOn = !ui.darkView.hidden;
    // Đang cuộn danh sách trong hộp lên đầu thì để cuộn bình thường, chạm đỉnh rồi vuốt tiếp mới vào màn hình đen.
    if (!darkOn && event.deltaY < 0 && root.querySelector('.recorder-dialog').scrollTop > 0) { wheel.sum = 0; return; }
    event.preventDefault();
    if (now < wheel.cooldown) return;
    if (now - wheel.at > 250) wheel.sum = 0;
    wheel.at = now;
    wheel.sum += event.deltaY;
    if (!darkOn && wheel.sum < -120) { wheel.sum = 0; wheel.cooldown = now + 900; enterDark(); }
    else if (darkOn && wheel.sum > 120) { wheel.sum = 0; wheel.cooldown = now + 900; exitDark(); }
  }, { passive: false });
  const exitBar = $('[data-rec-dark-exit]');
  exitBar.addEventListener('pointerdown', () => { exitBar.classList.add('is-holding'); holdTimer = setTimeout(exitDark, 900); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(name => exitBar.addEventListener(name, () => { exitBar.classList.remove('is-holding'); clearTimeout(holdTimer); }));
  function flash() {
    root.classList.remove('is-flash');
    void root.offsetWidth;
    root.classList.add('is-flash');
  }

  // --- Bấm đôi ở bất kỳ đâu (tự đo, vì dblclick trên điện thoại hay bị phóng to/không bắt) ---
  root.addEventListener('pointerdown', event => {
    if (state !== 'recording' && state !== 'paused') return;
    if (!event.isPrimary) { lastTap.time = 0; return; } // ngón thứ hai của thao tác vuốt 2 ngón
    if (event.target.closest('button, a, audio, input')) { lastTap.time = 0; return; }
    const now = Date.now();
    if (now - lastTap.time < DOUBLE_TAP_MS && Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) < DOUBLE_TAP_PX) {
      lastTap.time = 0;
      event.preventDefault();
      addMark();
    } else lastTap = { time: now, x: event.clientX, y: event.clientY };
  });

  // --- Vẽ ---
  function render() {
    const active = state === 'recording' || state === 'paused';
    ui.start.hidden = active || state === 'saving';
    ui.pause.hidden = !active;
    ui.mark.hidden = !active;
    ui.dark.hidden = !active;
    ui.stop.hidden = !active;
    ui.pause.textContent = state === 'paused' ? 'Ghi tiếp' : 'Tạm dừng';
    root.classList.toggle('is-recording', state === 'recording');
    root.classList.toggle('is-paused', state === 'paused');
  }
  function renderMarks() {
    const marks = recording?.marks || [];
    ui.marks.innerHTML = marks.map((mark, index) => `<li><b>Mốc ${index + 1}</b> ${formatElapsed(mark.elapsedMs)} <span>· ${formatClock(mark.wallTime)}</span></li>`).join('');
  }
  function tick() {
    const now = Date.now();
    if (!ui.darkView.hidden) updateLockClock(now);
    ui.wall.textContent = formatClock(now);
    if (state === 'recording' || state === 'paused') {
      const text = formatElapsed(elapsedNow());
      ui.elapsed.textContent = text;
      if (state === 'recording' && now - (recording?.updatedAt || 0) > 10000) persistMeta();
    }
  }
  ticker = setInterval(tick, 250);

  // Các bản đã ghi của bài này (trên máy này).
  async function renderSaved() {
    objectUrls.splice(0).forEach(url => URL.revokeObjectURL(url));
    let list = [];
    try { list = await listRecordings(lessonKey); } catch (error) { ui.saved.innerHTML = `<p class="recorder-hint">Không đọc được bản ghi trên máy: ${escapeHtml(error?.message || String(error))}</p>`; return; }
    // Bản còn "recording" mà không phải bản đang ghi = trang bị đóng giữa chừng → vẫn nghe được.
    for (const item of list) if (item.status === 'recording' && item.id !== recording?.id) { item.status = 'interrupted'; saveRecording(item).catch(() => {}); }
    list = list.filter(item => item.id !== recording?.id).sort((a, b) => b.startedAt - a.startedAt);
    if (!list.length) { ui.saved.innerHTML = ''; return; }
    ui.saved.innerHTML = `<h3>Bản đã ghi trên máy này</h3>${list.map(item => `<article class="recorder-item" data-rec-item="${escapeHtml(item.id)}">
      <header><strong>${formatDay(item.startedAt)} · ${formatClock(item.startedAt).slice(0, 5)}</strong><span>${formatElapsed(item.durationMs)} · ${item.marks?.length || 0} mốc${item.status === 'interrupted' ? ' · bị ngắt giữa chừng' : ''}</span></header>
      <audio controls preload="metadata" data-rec-audio></audio>
      ${item.marks?.length ? `<ol class="recorder-item-marks">${item.marks.map((mark, index) => `<li><button type="button" data-rec-seek="${replayStart(mark.elapsedMs)}" title="Nghe lại từ ${formatElapsed(replayStart(mark.elapsedMs))}"><b>Mốc ${index + 1}</b> ${formatElapsed(mark.elapsedMs)} <span>· ${formatClock(mark.wallTime)}</span> <em>▶ từ ${formatElapsed(replayStart(mark.elapsedMs))}</em></button></li>`).join('')}</ol>` : ''}
      <footer><button type="button" class="outline-btn" data-rec-download>Tải file âm thanh</button><button type="button" class="outline-btn" data-rec-download-marks>Tải danh sách mốc</button><button type="button" class="outline-btn recorder-delete" data-rec-delete>Xoá</button></footer>
    </article>`).join('')}`;
    for (const item of list) {
      const box = ui.saved.querySelector(`[data-rec-item="${CSS.escape(item.id)}"]`);
      const audio = box.querySelector('[data-rec-audio]');
      recordingBlob(item).then(blob => {
        const url = URL.createObjectURL(blob);
        objectUrls.push(url);
        audio.src = url;
        box._blob = blob;
        box._recording = item;
      });
      fixInfiniteDuration(audio);
    }
  }
  // Bản webm của Chrome không ghi độ dài → trình phát không tua được. Mẹo: nhảy tới cuối để trình duyệt tự tính rồi quay về.
  function fixInfiniteDuration(audio) {
    audio.addEventListener('loadedmetadata', () => {
      if (audio.duration !== Infinity && !Number.isNaN(audio.duration)) return;
      const back = () => { audio.removeEventListener('timeupdate', back); audio.currentTime = 0; };
      audio.addEventListener('timeupdate', back);
      audio.currentTime = 1e101;
    }, { once: true });
  }
  const download = (blob, name) => {
    const url = URL.createObjectURL(blob);
    const link = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };
  const fileBase = item => `${item.title} · ${formatDay(item.startedAt)} ${formatClock(item.startedAt).slice(0, 5).replace(':', 'h')}`.replace(/[\\/:*?"<>|]/g, '-');

  root.addEventListener('click', async event => {
    const target = event.target;
    if (target.closest('[data-rec-close]')) { close(); return; }
    // Bấm ra nền ngoài chỉ đóng khi không ghi (tránh bấm đôi đánh dấu lại lỡ đóng).
    if (target.classList.contains('recorder-backdrop')) { if (state === 'idle') close(); return; }
    if (target.closest('[data-rec-start]')) { start().catch(error => setHint(`Không bắt đầu được: ${error?.message || error}`)); return; }
    if (target.closest('[data-rec-pause]')) { pauseResume(); return; }
    if (target.closest('[data-rec-mark]')) { addMark(); return; }
    if (target.closest('[data-rec-dark]')) { enterDark(); return; }
    if (target.closest('[data-rec-stop]')) { stop(); return; }
    const box = target.closest('[data-rec-item]');
    if (!box) return;
    const seek = target.closest('[data-rec-seek]');
    if (seek) {
      const audio = box.querySelector('[data-rec-audio]');
      const seconds = Number(seek.dataset.recSeek) / 1000;
      const go = () => { audio.currentTime = seconds; audio.play().catch(() => {}); };
      if (audio.readyState >= 1 && audio.duration !== Infinity) go(); else audio.addEventListener('durationchange', go, { once: true });
      if (audio.readyState < 1) audio.load();
      return;
    }
    if (target.closest('[data-rec-download]') && box._blob) download(box._blob, `${fileBase(box._recording)}.${extensionFor(box._recording.mimeType || '')}`);
    if (target.closest('[data-rec-download-marks]') && box._recording) download(new Blob([marksText(box._recording)], { type: 'text/plain;charset=utf-8' }), `${fileBase(box._recording)} · mốc.txt`);
    if (target.closest('[data-rec-delete]')) {
      if (!(await askConfirm('Xoá hẳn bản ghi này khỏi máy? Nếu chưa tải file về thì sẽ mất luôn.', { ok: 'Xoá' }))) return;
      await deleteRecording(box.dataset.recItem);
      renderSaved();
    }
  });
  const onKey = event => {
    if (event.key === 'Escape' && !ui.darkView.hidden) { exitDark(); event.stopPropagation(); return; }
    if (!active() || event.target.closest?.('input, textarea, select')) return;
    if (event.key === 'ArrowDown' && ui.darkView.hidden) { event.preventDefault(); enterDark(); }
    else if (event.key === 'ArrowUp' && !ui.darkView.hidden) { event.preventDefault(); exitDark(); }
  };
  document.addEventListener('keydown', onKey, true);

  async function close() {
    if (state === 'recording' || state === 'paused') {
      if (!(await askConfirm('Đang ghi âm. Dừng và lưu bản ghi rồi đóng?', { ok: 'Dừng và lưu' }))) return;
      await stop();
    }
    cancelAnimationFrame(frame);
    clearInterval(ticker);
    releaseWake();
    stream?.getTracks().forEach(track => track.stop());
    audioContext?.close().catch(() => {});
    objectUrls.forEach(url => URL.revokeObjectURL(url));
    document.removeEventListener('visibilitychange', onVisibility);
    document.removeEventListener('keydown', onKey, true);
    window.removeEventListener('beforeunload', onBeforeUnload);
    root.remove();
    if (!document.querySelector('.admin-dialog-backdrop')) document.body.classList.remove('modal-open');
    current = null;
  }

  current = { focus: () => root.querySelector('.recorder-dialog')?.scrollIntoView() };
  render();
  renderSaved();
  openMic();
}
