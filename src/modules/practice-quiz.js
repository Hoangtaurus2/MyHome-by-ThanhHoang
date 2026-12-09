// Làm bài ở các mục Giải phẫu, Sinh lý… của Phòng tập: câu hỏi Admin đã lưu (thẻ lật + trắc nghiệm), xáo thứ tự.
// Ai cũng học được (anh chốt 2026-12-06). Không lưu kết quả, mỗi lần bấm Sẵn sàng là một lượt mới.
import { escapeHtml } from './access-policy.js';
import { icon } from '../components/icons.js';
import { CHOICE_LETTERS } from './anki-cards.js';
import { cardImage, choiceOrder, quizItems, shuffled, splitBilingual } from './practice-questions.js';
import { loadPracticeQuestions } from './practice-store.js';

// Mỗi câu 10 giây (anh dặn 2026-12-06, trước là 8). Chọn đúng: hiện xanh 1,5 giây; chọn sai hoặc hết giờ: hiện đỏ + đáp án đúng 2 giây; rồi tự qua câu.
export const QUIZ_SECONDS = 10;
export const RIGHT_PAUSE = 1500;
export const WRONG_PAUSE = 2000;
const lines = value => escapeHtml(value).replace(/\n/g, '<br>');

// scoreBox: chỗ bộ đếm câu trên hàng tiêu đề (giữa tên mục và bánh răng), giống hàng Lv của Tính nhẩm; clockBox: đồng hồ đếm ngược bên phải.
export function mountTopicQuiz(box, scoreBox = null, clockBox = null) {
  let topic = '';
  let ticket = 0;
  let questions = [];
  let run = null; // { list, at, right, wrong, answered, flipped, order }

  const score = () => `<span class="practice-fraction" aria-label="Đúng ${run.right}, sai ${run.wrong}"><b>${run.at + 1}/${run.list.length}</b><span><i class="is-right">${icon('check', 14)}${run.right}</i><i class="is-wrong">${icon('times', 14)}${run.wrong}</i></span></span>`;
  const setScore = html => { if (scoreBox) scoreBox.innerHTML = html; };
  let clockTimer = 0, timeout = 0, deadline = 0, moveOn = 0, countdown = 0;
  const paintClock = () => {
    if (!clockBox) return;
    const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    clockBox.textContent = String(left);
    clockBox.classList.toggle('is-low', left <= 3);
  };
  const stopClock = () => { clearInterval(clockTimer); clearTimeout(timeout); };
  // Hiện kết quả một lúc rồi tự qua câu sau.
  const nextAfter = ok => { clearTimeout(moveOn); moveOn = setTimeout(advance, ok ? RIGHT_PAUSE : WRONG_PAUSE); };
  const clearClock = () => { stopClock(); clearTimeout(moveOn); clearInterval(countdown); if (clockBox) clockBox.textContent = ''; };
  const startClock = () => {
    stopClock();
    deadline = Date.now() + QUIZ_SECONDS * 1000;
    paintClock();
    clockTimer = setInterval(paintClock, 200);
    timeout = setTimeout(timeUp, QUIZ_SECONDS * 1000);
  };
  const idle = () => {
    setScore(''); clearClock();
    box.innerHTML = questions.length
      ? `<p class="practice-level-title">${questions.length} câu hỏi</p><button type="button" class="practice-ready" data-quiz-start>Sẵn sàng</button>`
      : '<p class="practice-level-title">Chưa có câu hỏi.</p>';
    box.querySelector('[data-quiz-start]')?.addEventListener('click', start);
  };
  const finishView = () => {
    clearClock();
    box.innerHTML = `<p class="practice-quiz-done">Xong ${run.list.length} câu · đúng ${run.right}, sai ${run.wrong}</p><button type="button" class="practice-ready" data-quiz-start>Làm lại</button>`;
    box.querySelector('[data-quiz-start]').addEventListener('click', start);
  };
  const loadImage = async (id, mine) => {
    if (!id) return;
    const { loadImage: load } = await import('./anki-store.js');
    const data = await load(id).catch(() => '');
    const holder = box.querySelector('[data-quiz-image]');
    if (data && holder && mine === ticket) holder.innerHTML = `<img src="${data}" alt="Ảnh câu hỏi">`;
  };

  const paint = () => {
    const { card, title } = run.list[run.at];
    const image = cardImage(card);
    let body = '';
    if (card.type === 'mcq') {
      // Mọi lựa chọn dạng "Tiếng Việt (English)" thì hiện 2 cột: tiếng Việt | (English), thẳng hàng giữa các nút.
      const parts = run.order.map(index => splitBilingual(card.choices[index]));
      const bilingual = parts.every(Boolean);
      const choices = run.order.map((index, at) => {
        const state = run.answered === null ? '' : index === card.correct ? ' is-right' : index === run.answered ? ' is-wrong' : '';
        const text = bilingual
          ? `<span class="practice-choice-vi">${escapeHtml(parts[at].vi)}</span><span class="practice-choice-en">(${escapeHtml(parts[at].en)})</span>`
          : escapeHtml(card.choices[index]);
        return `<button type="button" class="practice-choice${state}" data-quiz-choice="${index}"${run.answered === null ? '' : ' disabled'}><b>${CHOICE_LETTERS[at]}</b>${text}</button>`;
      }).join('');
      // Không hiện giải thích khi chọn sai (anh dặn 2026-12-06): màn hình không bị nhảy.
      // Tên thẻ nguồn (câu Netter) ở trên câu hỏi, anh dặn 2026-12-09.
      body = `${title ? `<p class="practice-quiz-title">${escapeHtml(title)}</p>` : ''}<p class="practice-quiz-question">${lines(card.question)}</p><div class="practice-choices${bilingual ? ' is-bilingual' : ''}">${choices}</div>`;
    } else {
      const after = run.flipped
        ? `<p class="practice-quiz-back">${lines(card.back)}</p><div class="practice-quiz-grade"><button type="button" class="outline-btn" data-quiz-grade="0">Chưa nhớ</button><button type="button" class="primary-btn" data-quiz-grade="1">Nhớ rồi</button></div>`
        : '<button type="button" class="primary-btn" data-quiz-flip>Lật thẻ</button>';
      body = `<p class="practice-quiz-question">${lines(card.front)}</p>${after}`;
    }
    setScore(score());
    // Có ảnh: máy tính ảnh bên trái, câu hỏi bên phải; điện thoại ảnh trên, câu hỏi dưới (CSS theo bề rộng màn hình).
    box.innerHTML = image
      ? `<div class="practice-quiz-layout"><div class="practice-quiz-image" data-quiz-image></div><div class="practice-quiz-main">${body}</div></div>`
      : `<div class="practice-quiz-main">${body}</div>`;
    loadImage(image, ticket);
    box.querySelectorAll('[data-quiz-choice]').forEach(button => button.addEventListener('click', () => {
      stopClock();
      run.answered = Number(button.dataset.quizChoice);
      const ok = run.answered === card.correct;
      run[ok ? 'right' : 'wrong'] += 1;
      paint();
      nextAfter(ok);
    }));
    box.querySelector('[data-quiz-flip]')?.addEventListener('click', () => { stopClock(); run.flipped = true; paint(); });
    box.querySelectorAll('[data-quiz-grade]').forEach(button => button.addEventListener('click', () => { run[button.dataset.quizGrade === '1' ? 'right' : 'wrong'] += 1; advance(); }));
  };
  const setQuestion = at => {
    run.at = at; run.answered = null; run.flipped = false;
    run.order = run.list[at].card.type === 'mcq' ? choiceOrder(run.list[at].card) : [];
    paint();
    startClock();
  };
  // Hết giờ: trắc nghiệm tính sai, hiện đáp án đúng; thẻ lật tự lật và tính "Chưa nhớ".
  function timeUp() {
    stopClock(); paintClock();
    if (!run) return;
    const { card } = run.list[run.at];
    if (card.type === 'mcq') { if (run.answered !== null) return; run.answered = -1; run.wrong += 1; paint(); nextAfter(false); return; }
    if (run.flipped) return;
    run.wrong += 1;
    advance();
  }
  function advance() { if (run.at + 1 < run.list.length) setQuestion(run.at + 1); else finishView(); }
  // Bấm Sẵn sàng: đếm ngược 5 giây như Tính nhẩm rồi mới ra câu đầu.
  function start() {
    clearClock();
    run = { list: shuffled(questions), at: 0, right: 0, wrong: 0 };
    let left = 5;
    box.innerHTML = `<p class="practice-question">${left}</p>`;
    countdown = setInterval(() => {
      left -= 1;
      if (left > 0) { box.querySelector('.practice-question').textContent = String(left); return; }
      clearInterval(countdown);
      setQuestion(0);
    }, 1000);
  }

  return {
    async show(next, { fresh = false } = {}) {
      topic = next;
      const mine = ++ticket;
      run = null;
      setScore(''); clearClock();
      if (!topic) { box.innerHTML = ''; return; }
      box.innerHTML = '<p class="practice-level-title">Đang tải câu hỏi…</p>';
      try {
        const list = await loadPracticeQuestions(topic, { fresh });
        if (mine !== ticket) return;
        questions = quizItems(list, topic);
        idle();
      } catch (error) {
        if (mine === ticket) box.innerHTML = `<p class="practice-level-title">Chưa tải được câu hỏi: ${escapeHtml(error?.message || 'lỗi không rõ')}</p>`;
      }
    }
  };
}
