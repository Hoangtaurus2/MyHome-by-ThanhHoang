// Phòng tập: giao diện game tính nhẩm. Luật sinh đề / chấm / lên xuống cấp ở practice-math.js.
// Không đọc ghi database; cấp đang tập nhớ trong máy (localStorage) để lần sau tập tiếp.
import { icon } from '../components/icons.js';
import { MAX_LEVEL, secondsFor, STREAK_TO_MOVE, isCorrect, levelTitle, makeQuestion, nextProgress, questionText } from './practice-math.js';

// 5 mục (anh dặn 2026-12-04): Tổng hợp (ra lẫn 4 phép, luôn mở mục này trước) và từng phép riêng.
// Mỗi mục nhớ cấp riêng trên máy.
const MODES = { all: 'Tính nhẩm', add: 'Cộng', sub: 'Trừ', mul: 'Nhân', div: 'Chia' };
const DEFAULT_MODE = 'all';
const levelKey = mode => `myhome-practice-level-${mode}`;
const savedLevel = mode => {
  const value = Number(localStorage.getItem(levelKey(mode)));
  return Number.isInteger(value) && value >= 0 && value <= MAX_LEVEL ? value : 0;
};

const dots = (right, wrong) => Array.from({ length: STREAK_TO_MOVE }, (_, i) =>
  `<i class="${i < right ? 'is-right' : i < wrong ? 'is-wrong' : ''}"></i>`).join('');

// Khối chọn 2 tầng (anh dặn 2026-12-04): trên là nút Tính nhẩm (tổng hợp 4 phép), dưới là 4 nút icon + − × ÷.
const OP_ICONS = { add: 'plus', sub: 'minus', mul: 'times', div: 'divide' };
// Khối Giải phẫu (anh dặn 2026-12-04) cùng kiểu 2 tầng: trên Giải phẫu, dưới 4 icon Xương · Khớp · Cơ · Thần kinh. Đang phát triển, chưa có câu hỏi.
// Khối Sinh lý (anh chốt 4 phần 2026-12-04): Đại cương – Máu · Cơ quan tạng · Điều hoà · Thần kinh – Cơ. Cũng đang phát triển.
const TOPICS = {
  anatomy: 'Giải phẫu', bone: 'Xương', joint: 'Khớp', muscle: 'Cơ', nerve: 'Thần kinh',
  // Giải phẫu chức năng (anh dặn 2026-12-04): khối riêng, tách với Giải phẫu, cùng 4 mục con.
  functional: 'Giải phẫu chức năng', 'fn-bone': 'Xương (chức năng)', 'fn-joint': 'Khớp (chức năng)', 'fn-muscle': 'Cơ (chức năng)', 'fn-nerve': 'Thần kinh (chức năng)',
  physiology: 'Sinh lý', 'phys-blood': 'Đại cương – Máu', 'phys-organs': 'Cơ quan tạng', 'phys-regulation': 'Điều hoà (Nội tiết – Sinh sản)', 'phys-neuromuscle': 'Thần kinh – Cơ'
};
const TOPIC_GROUPS = [
  ['anatomy', { bone: 'bone', joint: 'joint', muscle: 'muscle', nerve: 'nerve' }],
  ['functional', { 'fn-bone': 'bone', 'fn-joint': 'joint', 'fn-muscle': 'muscle', 'fn-nerve': 'nerve' }],
  ['physiology', { 'phys-blood': 'blood', 'phys-organs': 'heart', 'phys-regulation': 'hormone', 'phys-neuromuscle': 'zap' }]
];
const LABELS = { ...MODES, ...TOPICS };
const isTopic = mode => mode in TOPICS;
const modeButton = (mode, current, content) => `<button type="button" data-practice-mode="${mode}" class="${mode === current ? 'is-current' : ''}" aria-pressed="${mode === current}" aria-label="${LABELS[mode]}" title="${LABELS[mode]}">${content}</button>`;
const modeTabs = current => `<div class="practice-modes" role="group" aria-label="Tính nhẩm">${modeButton('all', current, MODES.all)}<div class="practice-mode-ops">${Object.entries(OP_ICONS).map(([mode, name]) => modeButton(mode, current, icon(name, 18))).join('')}</div></div>
        ${TOPIC_GROUPS.map(([top, subs]) => `<div class="practice-modes" role="group" aria-label="${TOPICS[top]}">${modeButton(top, current, TOPICS[top])}<div class="practice-mode-ops">${Object.entries(subs).map(([mode, name]) => modeButton(mode, current, icon(name, 19))).join('')}</div></div>`).join('')}`;

export function renderPracticeRoom() {
  const mode = DEFAULT_MODE;
  const level = savedLevel(mode);
  return `<section class="page practice-room" aria-labelledby="practice-title">
    <h1 id="practice-title" class="sr-only">Phòng tập</h1>
    <div class="panel practice-card">
      <div class="practice-head">
        ${modeTabs(mode)}
      </div>
      <div class="practice-anatomy" data-practice-anatomy hidden>
        <h2 class="practice-level" data-practice-anatomy-title>Giải phẫu</h2>
        <p class="practice-level-title">Đang phát triển.</p>
      </div>
      <div class="practice-game" data-practice-game>
      <div class="practice-top">
        <div>
          <h2 class="practice-level"><span data-practice-level>Lv ${level}</span><small>/ ${MAX_LEVEL}</small></h2>
          <p class="practice-level-title" data-practice-level-title>${levelTitle(mode, level)}</p>
        </div>
        <div class="practice-streak" data-practice-streak title="Đúng ${STREAK_TO_MOVE} câu liên tục lên cấp, sai ${STREAK_TO_MOVE} câu liên tục xuống cấp">${dots(0, 0)}</div>
      </div>
      <div class="practice-timer" aria-hidden="true"><i data-practice-bar></i></div>
      <p class="practice-question" data-practice-question aria-live="polite">Sẵn sàng?</p>
      <form class="practice-answer" data-practice-form hidden>
        <input class="practice-input" data-practice-input type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" aria-label="Kết quả" maxlength="5">
        <button type="submit" class="primary-btn">Trả lời</button>
      </form>
      <p class="practice-feedback" data-practice-feedback role="status"></p>
      <div class="practice-foot">
        <span class="practice-score" data-practice-score>Mỗi câu ${secondsFor(mode, level)} giây · đúng ${STREAK_TO_MOVE} câu liên tục lên cấp</span>
        <button type="button" class="primary-btn" data-practice-toggle>Bắt đầu</button>
      </div>
      </div>
    </div>
  </section>`;
}

export function mountPracticeRoom(root) {
  const $ = name => root.querySelector(`[data-practice-${name}]`);
  const els = { level: $('level'), title: $('level-title'), streak: $('streak'), bar: $('bar'), question: $('question'), form: $('form'), input: $('input'), feedback: $('feedback'), score: $('score'), toggle: $('toggle') };
  let mode = DEFAULT_MODE;
  let progress = { level: savedLevel(mode), right: 0, wrong: 0 };
  let question = null;
  let running = false;
  let answering = false;
  let timer = 0;
  let pause = 0;
  let tally = { right: 0, wrong: 0 };

  const paintLevel = () => {
    els.level.textContent = `Lv ${progress.level}`;
    els.title.textContent = levelTitle(mode === 'all' && running && question ? question.op : mode, progress.level);
    els.streak.innerHTML = dots(progress.right, progress.wrong);
  };
  const paintScore = () => { els.score.textContent = `Đúng ${tally.right} · Sai ${tally.wrong}`; };
  const restartBar = seconds => {
    els.bar.classList.remove('is-running');
    void els.bar.offsetWidth; // chạy lại hiệu ứng từ đầu
    els.bar.style.animationDuration = `${seconds}s`;
    els.bar.classList.add('is-running');
  };

  const ask = () => {
    question = makeQuestion(progress.level, question, { op: mode });
    answering = true;
    els.question.textContent = `${questionText(question)} = ?`;
    if (mode === 'all') els.title.textContent = levelTitle(question.op, progress.level); // Tổng hợp: hiện luật của phép đang ra
    els.feedback.textContent = ''; els.feedback.className = 'practice-feedback';
    els.input.value = ''; els.input.disabled = false; els.input.focus();
    const seconds = secondsFor(question.op, progress.level);
    restartBar(seconds);
    timer = setTimeout(() => finish(false, true), seconds * 1000);
  };

  function finish(ok, timedOut = false) {
    if (!answering) return;
    answering = false;
    clearTimeout(timer);
    els.bar.classList.remove('is-running');
    els.input.disabled = true;
    tally[ok ? 'right' : 'wrong'] += 1;
    progress = nextProgress(progress, ok);
    localStorage.setItem(levelKey(mode), String(progress.level));
    const moved = progress.moved > 0 ? ` · Lên Lv ${progress.level}!` : progress.moved < 0 ? ` · Xuống Lv ${progress.level}` : '';
    els.feedback.textContent = ok ? `Đúng${moved}` : `${timedOut ? 'Hết giờ' : 'Sai'}, ${questionText(question)} = ${question.answer}${moved}`;
    els.feedback.className = `practice-feedback ${ok ? 'is-right' : 'is-wrong'}`;
    paintLevel(); paintScore();
    pause = setTimeout(() => { if (running) ask(); }, ok ? 700 : 1600);
  }

  const stop = () => {
    running = false; answering = false;
    clearTimeout(timer); clearTimeout(pause);
    els.bar.classList.remove('is-running');
    els.form.hidden = true;
    els.question.textContent = 'Sẵn sàng?';
    els.toggle.textContent = 'Bắt đầu';
    progress = { ...progress, right: 0, wrong: 0 };
    paintLevel();
  };
  const start = () => {
    running = true; tally = { right: 0, wrong: 0 }; question = null;
    els.form.hidden = false;
    els.toggle.textContent = 'Dừng';
    paintScore(); ask();
  };

  els.toggle.addEventListener('click', () => (running ? stop() : start()));
  // Đổi mục: dừng lượt đang chơi, lấy cấp đã nhớ của mục đó.
  root.querySelectorAll('[data-practice-mode]').forEach(button => button.addEventListener('click', () => {
    if (button.dataset.practiceMode === mode) return;
    stop();
    mode = button.dataset.practiceMode;
    $('game').hidden = isTopic(mode);
    $('anatomy').hidden = !isTopic(mode);
    $('anatomy-title').textContent = TOPICS[mode] || '';
    progress = { level: isTopic(mode) ? 0 : savedLevel(mode), right: 0, wrong: 0 };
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
    if (!answering || els.input.value.trim() === '') return;
    finish(isCorrect(question, els.input.value));
  });
  els.input.addEventListener('input', () => { els.input.value = els.input.value.replace(/\D/g, ''); });
  // Rời tab / ẩn cửa sổ thì dừng, không tính hết giờ oan.
  const onHidden = () => { if (document.hidden && running) stop(); };
  document.addEventListener('visibilitychange', onHidden);
  return () => { stop(); document.removeEventListener('visibilitychange', onHidden); };
}
