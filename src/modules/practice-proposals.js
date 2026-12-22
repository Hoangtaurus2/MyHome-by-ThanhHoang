// Đề xuất sửa câu hỏi Phòng tập (0.7.4, anh chốt 2026-12-22): User, Member, Mod gửi đề xuất ngay trong lúc làm bài; chỉ Admin duyệt.
//   practiceProposals/{uid__mã câu} = { uid, name, questionId, topic, title, proposed: { question, choices, correct }, note, status, createdAt }.
//   Mỗi người một đề xuất cho mỗi câu (gửi lại thì thay bản cũ). Duyệt: phần chữ + đáp án của câu đổi theo đề xuất, ảnh và mục giữ nguyên.
// Phần tính toán ở đầu file không phụ thuộc Firebase để kiểm thử được.
import { escapeHtml } from './access-policy.js';
import { CHOICE_LETTERS, cardChanges, normalizeCard, validateCard } from './anki-cards.js';

export const PROPOSER_ROLES = ['user', 'member', 'mod'];
export const canProposePractice = role => PROPOSER_ROLES.includes(role);
export const NOTE_MAX = 300;

// Nội dung điền trong hộp → { proposed, note, error }. choices theo thứ tự đang hiện (order: chỗ gốc của từng lựa chọn);
// answer '' = giữ đáp án cũ, để hộp không làm lộ đáp án của câu chưa trả lời.
export function buildProposal(card, order, { question, choices, answer = '', note = '' }) {
  const base = normalizeCard(card);
  const next = [...base.choices];
  order.forEach((index, at) => { next[index] = String(choices[at] ?? ''); });
  const merged = normalizeCard({ ...base, question, choices: next, correct: answer === '' ? base.correct : order[Number(answer)] });
  const proposed = { question: merged.question, choices: merged.choices, correct: merged.correct };
  const text = String(note || '').trim().slice(0, NOTE_MAX);
  const error = validateCard(merged) || (!cardChanges(base, merged).length && !text ? 'Bạn chưa sửa gì. Sửa nội dung hoặc ghi chú cho Admin.' : '');
  return { proposed, note: text, error };
}
// Câu sau khi duyệt: chỉ chữ và đáp án lấy từ đề xuất.
export const applyProposal = (card, proposed) => normalizeCard({ ...card, question: proposed?.question, choices: proposed?.choices, correct: proposed?.correct });

export function proposalFormHtml({ card, title = '' }, order) {
  const choices = order.map((index, at) => `<label>Lựa chọn ${CHOICE_LETTERS[at]}<input name="choice${at}" maxlength="500" value="${escapeHtml(card.choices[index])}"></label>`).join('');
  return `<div class="admin-dialog-backdrop" data-practice-proposal-dialog><section class="admin-dialog" role="dialog" aria-modal="true" aria-labelledby="practice-proposal-title">
    <header><div><span class="eyebrow">Phòng tập</span><h2 id="practice-proposal-title">Đề xuất sửa câu này</h2></div><button type="button" data-proposal-close aria-label="Đóng">×</button></header>
    <form class="practice-proposal-form" data-proposal-form>
      ${title ? `<p class="practice-level-title">${escapeHtml(title)}</p>` : ''}
      <label>Câu hỏi<textarea name="question" rows="3" maxlength="2000">${escapeHtml(card.question)}</textarea></label>
      ${choices}
      <label>Đáp án đúng<select name="answer"><option value="">Giữ nguyên</option>${order.map((_, at) => `<option value="${at}">Đổi thành ${CHOICE_LETTERS[at]}</option>`).join('')}</select></label>
      <label>Ghi chú cho Admin (không bắt buộc)<textarea name="note" rows="2" maxlength="${NOTE_MAX}" placeholder="Vì sao cần sửa, sai ở đâu"></textarea></label>
      <p class="admin-dialog-error" data-proposal-error role="status"></p>
      <footer><button type="button" class="outline-btn" data-proposal-close>Huỷ</button><button type="submit" class="primary-btn">Gửi đề xuất</button></footer>
    </form></section></div>`;
}

export function proposalItemHtml(item) {
  const head = `<div class="proposal-head"><strong>${escapeHtml(item.title || item.card?.question || item.questionId)}</strong><span>${escapeHtml(item.name || 'Người dùng')}</span></div>`;
  const note = item.note ? `<p class="practice-proposal-note">Ghi chú: ${escapeHtml(item.note)}</p>` : '';
  const id = escapeHtml(item.id);
  if (!item.card) return `<li class="proposal-item" data-proposal-item="${id}">${head}<p class="practice-proposal-note">Câu này không còn trong Phòng tập.</p>${note}<div class="proposal-actions"><button type="button" class="outline-btn" data-proposal-reject="${id}">Bỏ đề xuất</button></div></li>`;
  const changes = cardChanges(item.card, applyProposal(item.card, item.proposed));
  const list = changes.map(change => `<li><b>${escapeHtml(change.label)}</b><del>${escapeHtml(change.from || '(trống)')}</del><ins>${escapeHtml(change.to || '(trống)')}</ins></li>`).join('');
  const body = `${item.title ? `<p class="practice-proposal-question">${escapeHtml(item.card.question)}</p>` : ''}${item.card.image ? `<div class="practice-proposal-image" data-proposal-image="${escapeHtml(item.card.image)}"></div>` : ''}${list ? `<ul class="proposal-changes">${list}</ul>` : ''}${note}`;
  const actions = changes.length
    ? `<button type="button" class="outline-btn" data-proposal-reject="${id}">Từ chối</button><button type="button" class="primary-btn" data-proposal-approve="${id}">Đồng ý sửa</button>`
    : `<button type="button" class="outline-btn" data-proposal-reject="${id}">Đã xem</button>`;
  return `<li class="proposal-item" data-proposal-item="${id}">${head}${body}<div class="proposal-actions">${actions}</div></li>`;
}

// ---------- Hộp thoại ----------
function openDialog(html, onClose) {
  document.body.insertAdjacentHTML('beforeend', html);
  const root = document.body.lastElementChild;
  const close = () => { if (!root.isConnected) return; document.removeEventListener('keydown', onKey); root.remove(); onClose(); };
  const onKey = event => { if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); close(); } };
  document.addEventListener('keydown', onKey);
  root.querySelectorAll('[data-proposal-close]').forEach(button => button.addEventListener('click', close));
  return { root, close };
}

// Trả về Promise xong khi hộp đóng (bài đang làm chạy tiếp).
export function openPracticeProposal(item, order) {
  return new Promise(resolve => {
    const { root, close } = openDialog(proposalFormHtml(item, order), resolve);
    const form = root.querySelector('[data-proposal-form]');
    const error = root.querySelector('[data-proposal-error]');
    form.question.focus();
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const result = buildProposal(item.card, order, { question: form.question.value, choices: order.map((_, at) => form[`choice${at}`].value), answer: form.answer.value, note: form.note.value });
      if (result.error) { error.textContent = result.error; return; }
      const submit = form.querySelector('[type="submit"]');
      submit.disabled = true; error.textContent = 'Đang gửi…';
      try {
        const { sendPracticeProposal } = await import('./practice-store.js');
        await sendPracticeProposal(item, result);
        error.textContent = 'Đã gửi. Admin sẽ xem và duyệt.';
        setTimeout(close, 1200);
      } catch { submit.disabled = false; error.textContent = 'Chưa gửi được. Kiểm tra mạng rồi thử lại.'; }
    });
  });
}

// Admin duyệt. onChange(số còn lại) sau mỗi lần duyệt.
export async function openPracticeReview({ uid, onChange = () => {} }) {
  if (document.querySelector('[data-practice-review-dialog]')) return;
  const { root } = openDialog(`<div class="admin-dialog-backdrop" data-practice-review-dialog><section class="admin-dialog" role="dialog" aria-modal="true" aria-labelledby="practice-review-title">
    <header><div><span class="eyebrow">Phòng tập</span><h2 id="practice-review-title">Đề xuất sửa câu hỏi</h2></div><button type="button" data-proposal-close aria-label="Đóng">×</button></header>
    <p class="admin-dialog-error" data-proposal-error role="status">Đang tải…</p><ul class="practice-review-list" data-proposal-list></ul></section></div>`, () => {});
  const message = root.querySelector('[data-proposal-error]');
  const list = root.querySelector('[data-proposal-list]');
  const { loadPracticeProposals, practiceImageSrc, reviewPracticeProposal } = await import('./practice-store.js');
  let items = [];
  try { items = await loadPracticeProposals({ withCards: true }); } catch { message.textContent = 'Không tải được đề xuất. Kiểm tra mạng rồi mở lại.'; return; }
  const paint = (text = '') => {
    message.textContent = text || (items.length ? '' : 'Không còn đề xuất nào.');
    list.innerHTML = items.map(proposalItemHtml).join('');
    list.querySelectorAll('[data-proposal-image]').forEach(async holder => {
      const src = await practiceImageSrc(holder.dataset.proposalImage).catch(() => '');
      if (src) holder.innerHTML = `<img src="${escapeHtml(src)}" alt="Ảnh câu hỏi">`;
    });
  };
  paint(); onChange(items.length);
  list.addEventListener('click', async event => {
    const button = event.target.closest('[data-proposal-approve], [data-proposal-reject]');
    if (!button) return;
    const approve = 'proposalApprove' in button.dataset;
    const item = items.find(entry => entry.id === (button.dataset.proposalApprove || button.dataset.proposalReject));
    if (!item) return;
    list.querySelectorAll('button').forEach(entry => { entry.disabled = true; });
    message.textContent = 'Đang lưu…';
    try {
      await reviewPracticeProposal(item, approve, uid);
      // Cùng một câu có thể có nhiều đề xuất: đọc lại để phần so sánh dùng nội dung mới.
      items = approve ? await loadPracticeProposals({ withCards: true }) : items.filter(entry => entry !== item);
      paint(); onChange(items.length);
    } catch (error) { paint(error?.userMessage || 'Chưa lưu được. Kiểm tra mạng rồi thử lại.'); }
  });
}
