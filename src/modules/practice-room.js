// Phòng tập: giao diện game tính nhẩm. Luật sinh đề / chấm / lên xuống cấp ở practice-math.js.
// Không lưu điểm: mỗi lần bấm Sẵn sàng là bắt đầu lại từ Lv 0 (anh dặn 2026-12-04).
// Giờ luyện tập (0.6.53) đếm và giới hạn ở practice-time.js: Guest 10 phút, User 30 phút mỗi ngày.
import { icon } from '../components/icons.js';
import { MAX_LEVEL, secondsFor, STREAK_TO_MOVE, isCorrect, levelTitle, makeQuestion, nextProgress, questionText } from './practice-math.js';
import { mountTopicQuiz } from './practice-quiz.js';
import { topicChapters, topicImages } from './practice-packs.js';
import { loadPracticeIndex } from './practice-store.js';
import { currentEffectiveRole } from './role-preview.js';
import { canProposePractice, openPracticeReview } from './practice-proposals.js';
import { createPracticeClock, practiceLimit, savePracticeTime } from './practice-time.js';
import { clockText } from './study-time.js';
import { fireDayEntry, paintFire } from './study-fire.js';

// 5 mục (anh dặn 2026-12-04): Tổng hợp (ra lẫn 4 phép, luôn mở mục này trước) và từng phép riêng.
const MODES = { all: 'Tính nhẩm', add: 'Cộng', sub: 'Trừ', mul: 'Nhân', div: 'Chia' };
const DEFAULT_MODE = 'all';

const dots = (right, wrong) => Array.from({ length: STREAK_TO_MOVE }, (_, i) =>
  `<i class="${i < right ? 'is-right' : i < wrong ? 'is-wrong' : ''}"></i>`).join('');

// Khối chọn 2 tầng (anh dặn 2026-12-04): trên là nút Tính nhẩm (tổng hợp 4 phép), dưới là 4 nút icon + − × ÷.
const OP_ICONS = { add: 'plus', sub: 'minus', mul: 'times', div: 'divide' };
// Khối Giải phẫu (anh dặn 2026-12-04) cùng kiểu 2 tầng: trên Giải phẫu, dưới 4 icon Xương · Khớp · Cơ · Thần kinh. Đang phát triển, chưa có câu hỏi.
// Khối Sinh lý (anh chốt 4 phần 2026-12-04): Đại cương – Máu · Cơ quan tạng · Điều hoà · Thần kinh – Cơ. Cũng đang phát triển.
const TOPICS = {
  anatomy: 'Giải phẫu', bone: 'Xương', joint: 'Khớp', muscle: 'Cơ', nerve: 'Thần kinh',
  // Chức năng (Giải phẫu chức năng, anh dặn 2026-12-04, tên ngắn từ 2026-12-22): từng cơ, chia theo vùng.
  // Vận động (Kinesiology) và Hình ảnh (chẩn đoán hình ảnh) thêm 2026-12-22: Vận động chia theo vùng khớp, Hình ảnh theo phương tiện.
  functional: 'Chức năng', 'fn-head': 'Đầu mặt cổ', 'fn-trunk': 'Thân mình', 'fn-upper': 'Chi trên', 'fn-lower': 'Chi dưới',
  kinesiology: 'Vận động', 'kin-upper': 'Chi trên', 'kin-lower': 'Chi dưới', 'kin-spine': 'Cột sống', 'kin-gait': 'Dáng đi',
  imaging: 'Hình ảnh', 'img-xray': 'X quang', 'img-ct': 'CT', 'img-mri': 'MRI', 'img-us': 'Siêu âm',
  physiology: 'Sinh lý', 'phys-blood': 'Đại cương – Máu', 'phys-organs': 'Cơ quan tạng', 'phys-regulation': 'Điều hoà (Nội tiết – Sinh sản)', 'phys-neuromuscle': 'Thần kinh – Cơ'
};
const TOPIC_GROUPS = [
  ['anatomy', { bone: 'bone', joint: 'joint', muscle: 'muscle', nerve: 'nerve' }],
  ['functional', { 'fn-head': 'head', 'fn-trunk': 'trunk', 'fn-upper': 'arm', 'fn-lower': 'leg' }],
  ['kinesiology', { 'kin-upper': 'kinElbow', 'kin-lower': 'kinKnee', 'kin-spine': 'kinSpine', 'kin-gait': 'kinGait' }],
  ['imaging', { 'img-xray': 'xray', 'img-ct': 'ct', 'img-mri': 'mri', 'img-us': 'ultrasound' }],
  ['physiology', { 'phys-blood': 'blood', 'phys-organs': 'heart', 'phys-regulation': 'hormone', 'phys-neuromuscle': 'zap' }]
];
const LABELS = { ...MODES, ...TOPICS };
const isTopic = mode => mode in TOPICS;
const modeButton = (mode, current, content) => `<button type="button" data-practice-mode="${mode}" class="${mode === current ? 'is-current' : ''}" aria-pressed="${mode === current}" aria-label="${LABELS[mode]}" title="${LABELS[mode]}">${content}</button>`;
// Cạnh mỗi khối là thông tin (anh dặn 2026-12-10): Tính nhẩm = vô cực (đề sinh không hết); các mục câu hỏi = số hình, số câu (đọc ở mục lục gói).
// Chữ mờ hướng dẫn nội dung mỗi khối (anh dặn 2026-12-22), nằm trên số hình, số câu.
const MODE_HINTS = {
  all: 'Cộng, trừ, nhân, chia nhẩm nhanh; đề sinh ngẫu nhiên, không hết.',
  anatomy: 'Hình có đánh số (Netter, Gray\'s): gọi tên xương, khớp, cơ, thần kinh.',
  functional: 'Từng cơ: nguyên ủy, bám tận, thần kinh chi phối, chức năng.',
  kinesiology: 'Theo động tác: cơ chủ vận, trợ vận, đối vận, cố định; mặt phẳng và trục.',
  imaging: 'Chẩn đoán hình ảnh: đọc phim X quang, CT, MRI, siêu âm có đánh số.',
  physiology: 'Máu, cơ quan tạng, điều hoà nội tiết – sinh sản, thần kinh – cơ.'
};
const modeInfo = top => `<div class="practice-mode-info"><p class="practice-mode-hint">${MODE_HINTS[top] || ''}</p><div class="practice-mode-count" data-practice-info="${top}">${top === 'all' ? `<span class="practice-mode-infinity" title="Đề không giới hạn">${icon('infinity', 24)}</span>` : ''}</div></div>`;
const modeTabs = current => `<div class="practice-mode-row"><div class="practice-modes" role="group" aria-label="Tính nhẩm">${modeButton('all', current, MODES.all)}<div class="practice-mode-ops">${Object.entries(OP_ICONS).map(([mode, name]) => modeButton(mode, current, icon(name, 18))).join('')}</div></div>${modeInfo('all')}</div>
        ${TOPIC_GROUPS.map(([top, subs]) => `<div class="practice-mode-row"><div class="practice-modes" role="group" aria-label="${TOPICS[top]}">${modeButton(top, current, TOPICS[top])}<div class="practice-mode-ops">${Object.entries(subs).map(([mode, name]) => modeButton(mode, current, icon(name, 19))).join('')}</div></div>${modeInfo(top)}</div>`).join('')}`;

export function renderPracticeRoom() {
  const mode = DEFAULT_MODE;
  const level = 0;
  return `<section class="page practice-room" aria-labelledby="practice-title">
    <h1 id="practice-title" class="sr-only">Phòng tập</h1>
    <div class="panel practice-card">
      <!-- Anh dặn 2026-12-06: vào Phòng tập chỉ hiện 4 khối bài tập; chọn bài thì ẩn khối chọn để chỗ cho câu hỏi.
           Không có nút "Chọn bài" (bỏ 0.6.46): bấm tab Phòng tập trên thanh đầu trang để chọn bài khác.
           Bấm tên bài: phóng to bài tập đầy màn hình, khoá cuộn; bấm lại để thu về. -->
      <div class="practice-head">
        ${modeTabs('')}
        ${currentEffectiveRole() === 'admin' ? '<button type="button" class="outline-btn practice-review-open" data-practice-review hidden></button>' : ''}
      </div>
      <div class="practice-anatomy" data-practice-anatomy hidden>
        <div class="practice-topic-head">
          <!-- Tên bài ở giữa; bánh răng chỉ Admin thấy (Mod đề xuất sửa như mọi người, từ 0.7.4), ẩn tới khi rê chuột vào (anh dặn 2026-12-10). -->
          <h2 class="practice-level practice-zoom" data-practice-anatomy-title data-practice-zoom role="button" tabindex="0" title="Bấm để phóng to / thu nhỏ">Giải phẫu</h2>
          <div class="practice-score" data-practice-topic-score></div>
          <div class="practice-side">${canProposePractice(currentEffectiveRole()) ? `<button type="button" class="icon-btn practice-propose-btn" data-practice-propose aria-label="Đề xuất sửa câu này" title="Đề xuất sửa câu này" hidden>${icon('pencil', 18)}</button>` : ''}${currentEffectiveRole() === 'admin' ? `<button type="button" class="icon-btn practice-settings-btn" data-practice-settings aria-label="Cài đặt Phòng tập" title="Cài đặt: tạo câu hỏi">${icon('settings', 24)}</button>` : ''}<span class="practice-clock" data-practice-topic-clock aria-label="Số giây còn lại"></span></div>
        </div>
        <div class="practice-quiz" data-practice-quiz></div>
      </div>
      <div class="practice-game" data-practice-game hidden>
      <div class="practice-top">
        <div>
          <h2 class="practice-level practice-zoom" data-practice-zoom role="button" tabindex="0" title="Bấm để phóng to / thu nhỏ"><span data-practice-level>Lv ${level}</span><small>/ ${MAX_LEVEL}</small></h2>
          <p class="practice-level-title" data-practice-level-title>${levelTitle(mode, level)}</p>
        </div>
        <!-- Anh dặn 2026-12-06: bỏ thanh ngang hết giờ; bộ đếm câu lên giữa hàng Lv, đồng hồ đếm ngược dưới 3 chấm. -->
        <div class="practice-score" data-practice-score></div>
        <div class="practice-side">
          <div class="practice-streak" data-practice-streak title="Đúng ${STREAK_TO_MOVE} câu liên tục lên cấp, sai ${STREAK_TO_MOVE} câu liên tục xuống cấp">${dots(0, 0)}</div>
          <span class="practice-clock" data-practice-clock aria-label="Số giây còn lại"></span>
        </div>
      </div>
      <button type="button" class="practice-ready" data-practice-ready>Sẵn sàng</button>
      <p class="practice-question" data-practice-question aria-live="polite" hidden></p>
      <!-- Không có nút Trả lời (anh dặn 2026-12-04): máy tính bấm Enter, điện thoại bấm phím Gửi trên bàn phím.
           type="number" để bàn phím iPhone có phím Gửi (bàn phím inputmode="numeric" không có). -->
      <form class="practice-answer" data-practice-form hidden>
        <input class="practice-input" data-practice-input type="number" min="0" step="1" enterkeyhint="send" autocomplete="off" aria-label="Kết quả">
      </form>
      <p class="practice-feedback" data-practice-feedback role="status"></p>
      <div class="practice-foot">
        <span class="practice-hint" data-practice-hint>Mỗi câu ${secondsFor(mode, level)} giây · đúng ${STREAK_TO_MOVE} câu liên tục lên cấp</span>
        <button type="button" class="icon-btn practice-stop" data-practice-stop aria-label="Tạm dừng" title="Tạm dừng (Esc)" hidden>${icon('pauseLine', 18)}</button>
      </div>
      </div>
      <!-- Đồng hồ giờ luyện tập hôm nay ở góc dưới trái, giống Phòng học (anh dặn 2026-12-10). -->
      <span class="study-clock practice-time-clock" data-practice-time role="timer" aria-live="off" title="Thời gian luyện tập hôm nay" hidden></span>
    </div>
  </section>`;
}

export function mountPracticeRoom(root, account) {
  const $ = name => root.querySelector(`[data-practice-${name}]`);
  const els = { level: $('level'), title: $('level-title'), streak: $('streak'), clock: $('clock'), hint: $('hint'), question: $('question'), form: $('form'), input: $('input'), feedback: $('feedback'), score: $('score'), ready: $('ready'), stopButton: $('stop') };
  const COUNTDOWN = 5; // bấm Sẵn sàng thì đếm ngược 5 giây rồi mới ra câu đầu
  let countdown = 0;
  let left = 0; // số giây đếm ngược còn lại
  // Tạm dừng (anh dặn 2026-12-04): nút ở góc phải là tạm dừng, giữ nguyên câu và thời gian còn lại; bấm ▶ chơi tiếp.
  let paused = false;
  let phase = ''; // 'countdown' | 'question' | 'gap' (khoảng nghỉ giữa 2 câu)
  let deadline = 0;
  let remaining = 0;
  let mode = DEFAULT_MODE;
  let progress = { level: 0, right: 0, wrong: 0 };
  let question = null;
  let running = false;
  let answering = false;
  let timer = 0;
  let pause = 0;
  let tally = { right: 0, wrong: 0 };
  // Đồng hồ luyện tập (giới hạn mỗi ngày + giữ lửa). Guest không lưu lên tài khoản.
  const role = currentEffectiveRole();
  const uid = role !== 'guest' ? account?.uid || '' : '';
  let ticks = 0;
  const timeBox = root.querySelector('[data-practice-time]');
  // Đồng hồ: tổng giờ luyện tập hôm nay (mọi máy); đang không đếm thì mờ kèm dấu ‖. Có giới hạn thì ghi kèm "/ 30:00".
  const paintTime = () => {
    if (!timeBox) return;
    const used = clock.used();
    const limit = clock.limited ? ` / ${clockText(practiceLimit(role) * 1000)}` : '';
    timeBox.hidden = false;
    timeBox.classList.toggle('is-paused', !clock.running());
    timeBox.textContent = `${clock.running() ? '' : '‖ '}${clockText(used * 1000)}${limit}`;
  };
  const clock = createPracticeClock({ uid, role, save: uid ? (dev, days, final) => savePracticeTime(uid, dev, days, final) : null, savedEntry: day => fireDayEntry(day, uid), onTick: () => { if (++ticks % 30 === 0) paintFire(); } });
  const timePainter = setInterval(paintTime, 1000);
  paintTime();
  const showLimit = message => { els.feedback.textContent = message; els.feedback.className = 'practice-feedback is-wrong'; };
  const onLimit = message => { stop(); showLimit(message); };

  const paintLevel = () => {
    els.level.textContent = `Lv ${progress.level}`;
    els.title.textContent = levelTitle(mode === 'all' && running && question ? question.op : mode, progress.level);
    els.streak.innerHTML = dots(progress.right, progress.wrong);
  };
  // Điểm dạng phân số (anh dặn 2026-12-04): trên là số câu đã trả lời, dưới là ✓ số câu đúng, ✗ số câu sai.
  const paintScore = () => {
    els.score.innerHTML = `<span class="practice-fraction" aria-label="Đã trả lời ${tally.right + tally.wrong} câu: đúng ${tally.right}, sai ${tally.wrong}"><b>${tally.right + tally.wrong}</b><span><i class="is-right">${icon('check', 14)}${tally.right}</i><i class="is-wrong">${icon('times', 14)}${tally.wrong}</i></span></span>`;
  };
  // Đồng hồ đếm ngược (số giây còn lại), còn 3 giây thì đổi màu.
  let clockTimer = 0;
  const paintClock = () => {
    const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    els.clock.textContent = String(left);
    els.clock.classList.toggle('is-low', left <= 3);
  };
  const runClock = () => { clearInterval(clockTimer); paintClock(); clockTimer = setInterval(paintClock, 200); };
  const stopClock = () => clearInterval(clockTimer);

  const ask = () => {
    question = makeQuestion(progress.level, question, { op: mode });
    answering = true;
    els.question.textContent = `${questionText(question)} = ?`;
    if (mode === 'all') els.title.textContent = levelTitle(question.op, progress.level); // Tổng hợp: hiện luật của phép đang ra
    els.feedback.textContent = ''; els.feedback.className = 'practice-feedback';
    els.input.value = ''; els.input.focus();
    const seconds = secondsFor(question.op, progress.level);
    phase = 'question';
    deadline = Date.now() + seconds * 1000;
    runClock();
    timer = setTimeout(() => finish(false, true), seconds * 1000);
  };
  const nextQuestion = () => { if (running && !paused) ask(); };
  const tick = () => {
    left -= 1;
    if (left > 0) { els.question.textContent = String(left); return; }
    clearInterval(countdown);
    nextQuestion();
  };

  function finish(ok, timedOut = false) {
    if (!answering) return;
    answering = false;
    clearTimeout(timer);
    stopClock();
    // Không khoá ô nhập giữa các câu: khoá thì điện thoại sẽ đóng bàn phím. Câu trả lời lúc chờ bị bỏ qua (answering = false).
    tally[ok ? 'right' : 'wrong'] += 1;
    progress = nextProgress(progress, ok);
    const moved = progress.moved > 0 ? ` · Lên Lv ${progress.level}!` : progress.moved < 0 ? ` · Xuống Lv ${progress.level}` : '';
    els.feedback.textContent = ok ? `Đúng${moved}` : `${timedOut ? 'Hết giờ' : 'Sai'}, ${questionText(question)} = ${question.answer}${moved}`;
    els.feedback.className = `practice-feedback ${ok ? 'is-right' : 'is-wrong'}`;
    paintLevel(); paintScore();
    phase = 'gap';
    pause = setTimeout(nextQuestion, ok ? 700 : 1600);
  }

  const setPauseButton = () => {
    els.stopButton.innerHTML = icon(paused ? 'play' : 'pauseLine', 18);
    els.stopButton.setAttribute('aria-label', paused ? 'Chơi tiếp' : 'Tạm dừng');
    els.stopButton.title = paused ? 'Chơi tiếp (Esc)' : 'Tạm dừng (Esc)';
  };
  // Tạm dừng: đóng băng đồng hồ.
  const pauseGame = () => {
    if (!running || paused) return;
    paused = true;
    clock.stop();
    clearTimeout(timer); clearTimeout(pause); clearInterval(countdown);
    remaining = Math.max(0, deadline - Date.now());
    stopClock();
    if (phase !== 'gap') { els.feedback.textContent = 'Tạm dừng'; els.feedback.className = 'practice-feedback'; }
    setPauseButton();
  };
  const resumeGame = () => {
    if (!running || !paused) return;
    if (!clock.start(onLimit)) { onLimit(clock.message()); return; }
    paused = false;
    setPauseButton();
    els.input.focus();
    if (phase === 'question') {
      els.feedback.textContent = '';
      deadline = Date.now() + remaining;
      runClock();
      timer = setTimeout(() => finish(false, true), remaining);
    } else if (phase === 'gap') nextQuestion();
    else { els.feedback.textContent = ''; countdown = setInterval(tick, 1000); }
  };

  const stop = () => {
    clock.stop();
    running = false; answering = false; paused = false; phase = '';
    setPauseButton();
    clearTimeout(timer); clearTimeout(pause); clearInterval(countdown);
    stopClock(); els.clock.textContent = '';
    els.hint.hidden = false;
    els.form.hidden = true;
    els.question.hidden = true;
    els.ready.hidden = false;
    // Dừng hẳn (đổi mục, rời trang): về Sẵn sàng.
    els.stopButton.hidden = true;
    els.feedback.textContent = '';
    progress = { ...progress, right: 0, wrong: 0 };
    paintLevel();
  };
  // Bấm Sẵn sàng: hiện ô nhập ngay (để điện thoại mở bàn phím trong lúc bấm), đếm ngược rồi ra câu đầu.
  const start = () => {
    if (!clock.start(onLimit)) { showLimit(clock.message()); return; }
    running = true; tally = { right: 0, wrong: 0 }; question = null;
    progress = { level: 0, right: 0, wrong: 0 };
    paintLevel();
    els.ready.hidden = true;
    els.hint.hidden = true; els.clock.textContent = '';
    els.stopButton.hidden = false;
    els.question.hidden = false;
    els.form.hidden = false;
    els.input.value = ''; els.input.focus();
    paintScore();
    left = COUNTDOWN;
    phase = 'countdown';
    els.question.textContent = String(left);
    countdown = setInterval(tick, 1000);
  };

  // Giải phẫu, Sinh lý…: câu hỏi Admin tạo (practice-quiz.js); Admin bấm bánh răng để tạo thêm.
  const quiz = mountTopicQuiz($('quiz'), $('topic-score'), $('topic-clock'), { clock, proposeButton: $('propose') });
  // Admin: số đề xuất sửa câu đang chờ duyệt, hiện ở màn chọn bài.
  const reviewButton = $('review');
  const paintReview = count => { reviewButton.hidden = !count; reviewButton.textContent = `${count} đề xuất sửa câu hỏi chờ duyệt`; };
  if (reviewButton) {
    import('./practice-store.js').then(module => module.loadPracticeProposals()).then(items => paintReview(items.length)).catch(() => {});
    reviewButton.addEventListener('click', () => openPracticeReview({ uid: account?.uid || '', onChange: paintReview }));
  }
  // Số hình, số câu cạnh khối Giải phẫu, Chức năng, Vận động, Hình ảnh, Sinh lý (mục lục đã nhớ trên máy thì không đọc thêm).
  const sum = groups => Object.values(groups).reduce((total, chapters) => total + Object.values(chapters).reduce((a, b) => a + b, 0), 0);
  loadPracticeIndex().then(index => {
    for (const [top] of TOPIC_GROUPS) {
      const box = root.querySelector(`[data-practice-info="${top}"]`);
      if (box) box.innerHTML = `<span>Hình: <b>${sum(topicImages(index, top)).toLocaleString('vi-VN')}</b></span><span>Câu hỏi: <b>${sum(topicChapters(index, top)).toLocaleString('vi-VN')}</b></span>`;
    }
  }).catch(() => {});
  $('settings')?.addEventListener('click', async () => {
    const { openPracticeAdmin } = await import('./practice-admin.js');
    openPracticeAdmin({ topic: mode, uid: account?.uid || '', onSaved: () => quiz.show(mode, { fresh: true }) });
  });

  els.ready.addEventListener('click', start);
  els.stopButton.addEventListener('click', () => (paused ? resumeGame() : pauseGame()));
  // Phóng to (anh dặn 2026-12-06): bấm tên bài thì bài tập chiếm cả màn hình, ẩn thanh đầu trang, khoá cuộn trang.
  const room = root.querySelector('.practice-room');
  const setZoom = on => {
    room.style.animation = 'none'; // tắt hiệu ứng mở trang (transform) để khung phóng to bám đúng màn hình; thu nhỏ lại không nháy
    room.classList.toggle('is-zoomed', on); document.body.classList.toggle('practice-zoomed', on);
  };
  root.querySelectorAll('[data-practice-zoom]').forEach(title => {
    title.addEventListener('click', () => setZoom(!room.classList.contains('is-zoomed')));
    title.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); title.click(); } });
  });
  // Chọn bài: ẩn 4 khối bài tập, hiện màn chơi của bài đó (về Sẵn sàng).
  const head = root.querySelector('.practice-head');
  root.querySelectorAll('[data-practice-mode]').forEach(button => button.addEventListener('click', () => {
    stop();
    head.hidden = true;
    mode = button.dataset.practiceMode;
    $('game').hidden = isTopic(mode);
    $('anatomy').hidden = !isTopic(mode);
    $('anatomy-title').textContent = TOPICS[mode] || '';
    quiz.show(isTopic(mode) ? mode : '');
    progress = { level: 0, right: 0, wrong: 0 };
    question = null;
    root.querySelectorAll('[data-practice-mode]').forEach(item => {
      const current = item.dataset.practiceMode === mode;
      item.classList.toggle('is-current', current);
      item.setAttribute('aria-pressed', String(current));
    });
    paintLevel();
  }));
  els.form.addEventListener('submit', event => {
    event.preventDefault();
    if (!answering || paused || els.input.value.trim() === '') return;
    finish(isCorrect(question, els.input.value));
  });
  // Rời tab / ẩn cửa sổ thì tạm dừng, không tính hết giờ oan.
  const onHidden = () => { if (document.hidden) { pauseGame(); clock.flush(); } };
  document.addEventListener('visibilitychange', onHidden);
  // Esc: tạm dừng / chơi tiếp.
  const onKey = event => { if (event.key === 'Escape' && running) (paused ? resumeGame() : pauseGame()); };
  document.addEventListener('keydown', onKey);
  return () => { clearInterval(timePainter); stop(); quiz.show(''); setZoom(false); document.removeEventListener('visibilitychange', onHidden); document.removeEventListener('keydown', onKey); };
}
