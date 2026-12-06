// Làm bài ở các mục Giải phẫu, Sinh lý… của Phòng tập: câu hỏi Admin đã lưu (thẻ lật + trắc nghiệm), xáo thứ tự.
// Ai cũng học được (anh chốt 2026-12-06). Không lưu kết quả, mỗi lần bấm Sẵn sàng là một lượt mới.
import { escapeHtml } from './access-policy.js';
import { icon } from '../components/icons.js';
import { CHOICE_LETTERS } from './anki-cards.js';
import { cardImage, choiceOrder, shuffled } from './practice-questions.js';
import { loadPracticeQuestions } from './practice-store.js';

const lines = value => escapeHtml(value).replace(/\n/g, '<br>');

// scoreBox: chỗ bộ đếm câu trên hàng tiêu đề (giữa tên mục và bánh răng), giống hàng Lv của Tính nhẩm.
export function mountTopicQuiz(box, scoreBox = null) {
  let topic = '';
  let ticket = 0;
  let questions = [];
  let run = null; // { list, at, right, wrong, answered, flipped, order }

  const score = () => `<span class="practice-fraction" aria-label="Đúng ${run.right}, sai ${run.wrong}"><b>${run.at + 1}/${run.list.length}</b><span><i class="is-right">${icon('check', 14)}${run.right}</i><i class="is-wrong">${icon('times', 14)}${run.wrong}</i></span></span>`;
  const setScore = html => { if (scoreBox) scoreBox.innerHTML = html; };
  const idle = () => {
    setScore('');
    box.innerHTML = questions.length
      ? `<p class="practice-level-title">${questions.length} câu hỏi</p><button type="button" class="practice-ready" data-quiz-start>Sẵn sàng</button>`
      : '<p class="practice-level-title">Chưa có câu hỏi.</p>';
    box.querySelector('[data-quiz-start]')?.addEventListener('click', start);
  };
  const finishView = () => {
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
    const { card } = run.list[run.at];
    const image = cardImage(card);
    const next = `<button type="button" class="primary-btn" data-quiz-next>${run.at + 1 < run.list.length ? 'Câu tiếp' : 'Xem kết quả'}</button>`;
    let body = '';
    if (card.type === 'mcq') {
      const choices = run.order.map((index, at) => {
        const state = run.answered === null ? '' : index === card.correct ? ' is-right' : index === run.answered ? ' is-wrong' : '';
        return `<button type="button" class="practice-choice${state}" data-quiz-choice="${index}"${run.answered === null ? '' : ' disabled'}><b>${CHOICE_LETTERS[at]}</b>${escapeHtml(card.choices[index])}</button>`;
      }).join('');
      const after = run.answered === null ? '' : `${card.explanation ? `<p class="practice-quiz-note">${lines(card.explanation)}</p>` : ''}${next}`;
      body = `<p class="practice-quiz-question">${lines(card.question)}</p><div class="practice-choices">${choices}</div>${after}`;
    } else {
      const after = run.flipped
        ? `<p class="practice-quiz-back">${lines(card.back)}</p><div class="practice-quiz-grade"><button type="button" class="outline-btn" data-quiz-grade="0">Chưa nhớ</button><button type="button" class="primary-btn" data-quiz-grade="1">Nhớ rồi</button></div>`
        : '<button type="button" class="primary-btn" data-quiz-flip>Lật thẻ</button>';
      body = `<p class="practice-quiz-question">${lines(card.front)}</p>${after}`;
    }
    setScore(score());
    box.innerHTML = `${image ? '<div class="practice-quiz-image" data-quiz-image></div>' : ''}${body}`;
    loadImage(image, ticket);
    box.querySelectorAll('[data-quiz-choice]').forEach(button => button.addEventListener('click', () => {
      run.answered = Number(button.dataset.quizChoice);
      run[run.answered === card.correct ? 'right' : 'wrong'] += 1;
      paint();
    }));
    box.querySelector('[data-quiz-flip]')?.addEventListener('click', () => { run.flipped = true; paint(); });
    box.querySelectorAll('[data-quiz-grade]').forEach(button => button.addEventListener('click', () => { run[button.dataset.quizGrade === '1' ? 'right' : 'wrong'] += 1; advance(); }));
    box.querySelector('[data-quiz-next]')?.addEventListener('click', advance);
  };
  const setQuestion = at => {
    run.at = at; run.answered = null; run.flipped = false;
    run.order = run.list[at].card.type === 'mcq' ? choiceOrder(run.list[at].card) : [];
    paint();
  };
  function advance() { if (run.at + 1 < run.list.length) setQuestion(run.at + 1); else finishView(); }
  function start() {
    run = { list: shuffled(questions), at: 0, right: 0, wrong: 0 };
    setQuestion(0);
  }

  return {
    async show(next, { fresh = false } = {}) {
      topic = next;
      const mine = ++ticket;
      run = null;
      setScore('');
      if (!topic) { box.innerHTML = ''; return; }
      box.innerHTML = '<p class="practice-level-title">Đang tải câu hỏi…</p>';
      try {
        const list = await loadPracticeQuestions(topic, { fresh });
        if (mine !== ticket) return;
        questions = list;
        idle();
      } catch (error) {
        if (mine === ticket) box.innerHTML = `<p class="practice-level-title">Chưa tải được câu hỏi: ${escapeHtml(error?.message || 'lỗi không rõ')}</p>`;
      }
    }
  };
}
