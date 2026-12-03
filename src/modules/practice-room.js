// Phòng tập: giao diện game tính nhẩm. Luật sinh đề / chấm / lên xuống cấp ở practice-math.js.
// Không đọc ghi database; cấp đang tập nhớ trong máy (localStorage) để lần sau tập tiếp.
import { icon } from '../components/icons.js';
import { MAX_LEVEL, SECONDS_PER_QUESTION, STREAK_TO_MOVE, isCorrect, levelTitle, makeQuestion, nextProgress, questionText } from './practice-math.js';

// Cộng và trừ ra lẫn nhau, chung một cấp.
const OP = 'mix';
const LEVEL_KEY = 'myhome-practice-level';
const savedLevel = () => {
  const value = Number(localStorage.getItem(LEVEL_KEY));
  return Number.isInteger(value) && value >= 0 && value <= MAX_LEVEL ? value : 0;
};

const dots = (right, wrong) => Array.from({ length: STREAK_TO_MOVE }, (_, i) =>
  `<i class="${i < right ? 'is-right' : i < wrong ? 'is-wrong' : ''}"></i>`).join('');

export function renderPracticeRoom() {
  const level = savedLevel();
  return `<section class="page practice-room" aria-labelledby="practice-title">
    <h1 id="practice-title" class="sr-only">Phòng tập</h1>
    <div class="panel practice-card">
      <div class="practice-top">
        <div>
          <span class="panel-kicker">${icon('dumbbell', 15)} Tính nhẩm · Cộng trừ</span>
          <h2 class="practice-level"><span data-practice-level>Lv ${level}</span><small>/ ${MAX_LEVEL}</small></h2>
          <p class="practice-level-title" data-practice-level-title>${levelTitle(OP, level)}</p>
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
        <span class="practice-score" data-practice-score>Mỗi câu ${SECONDS_PER_QUESTION} giây · đúng ${STREAK_TO_MOVE} câu liên tục lên cấp</span>
        <button type="button" class="primary-btn" data-practice-toggle>Bắt đầu</button>
      </div>
    </div>
  </section>`;
}

export function mountPracticeRoom(root) {
  const $ = name => root.querySelector(`[data-practice-${name}]`);
  const els = { level: $('level'), title: $('level-title'), streak: $('streak'), bar: $('bar'), question: $('question'), form: $('form'), input: $('input'), feedback: $('feedback'), score: $('score'), toggle: $('toggle') };
  let progress = { level: savedLevel(), right: 0, wrong: 0 };
  let question = null;
  let running = false;
  let answering = false;
  let timer = 0;
  let pause = 0;
  let tally = { right: 0, wrong: 0 };

  const paintLevel = () => {
    els.level.textContent = `Lv ${progress.level}`;
    els.title.textContent = levelTitle(OP, progress.level);
    els.streak.innerHTML = dots(progress.right, progress.wrong);
  };
  const paintScore = () => { els.score.textContent = `Đúng ${tally.right} · Sai ${tally.wrong}`; };
  const restartBar = () => {
    els.bar.classList.remove('is-running');
    void els.bar.offsetWidth; // chạy lại hiệu ứng từ đầu
    els.bar.style.animationDuration = `${SECONDS_PER_QUESTION}s`;
    els.bar.classList.add('is-running');
  };

  const ask = () => {
    question = makeQuestion(progress.level, question, { op: OP });
    answering = true;
    els.question.textContent = `${questionText(question)} = ?`;
    els.feedback.textContent = ''; els.feedback.className = 'practice-feedback';
    els.input.value = ''; els.input.disabled = false; els.input.focus();
    restartBar();
    timer = setTimeout(() => finish(false, true), SECONDS_PER_QUESTION * 1000);
  };

  function finish(ok, timedOut = false) {
    if (!answering) return;
    answering = false;
    clearTimeout(timer);
    els.bar.classList.remove('is-running');
    els.input.disabled = true;
    tally[ok ? 'right' : 'wrong'] += 1;
    progress = nextProgress(progress, ok);
    localStorage.setItem(LEVEL_KEY, String(progress.level));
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
