// Đề xuất sửa câu hỏi Phòng tập (0.7.4, anh chốt 2026-12-22): User, Member, Mod gửi đề xuất ngay trong lúc làm bài; chỉ Admin duyệt.
//   practiceProposals/{uid__mã câu} = { uid, name, questionId, topic, title, proposed: { question, choices, correct, seen }, note, status, createdAt }.
//   Từ 0.7.4 người gửi không biết đáp án và thứ tự gốc (gói không có đáp án, lựa chọn đã xếp lại): choices theo thứ tự trong gói,
//   seen = các lựa chọn như lúc người gửi thấy (để Admin ghép về đúng ô gốc theo chữ), correct = −1 là giữ đáp án cũ.
//   Mỗi người một đề xuất cho mỗi câu (gửi lại thì thay bản cũ). Duyệt: phần chữ + đáp án của câu đổi theo đề xuất, ảnh và mục giữ nguyên.
// Phần tính toán ở đầu file không phụ thuộc Firebase để kiểm thử được.
import { escapeHtml } from './access-policy.js';
import { CHOICE_LETTERS, cardChanges, normalizeCard, validateCard } from './anki-cards.js';

export const PROPOSER_ROLES = ['user', 'member', 'mod'];
export const canProposePractice = role => PROPOSER_ROLES.includes(role);
export const NOTE_MAX = 300;

// Nội dung điền trong hộp → { proposed, note, error }. card: câu như trong gói (không biết đáp án); choices theo thứ tự đang hiện
// (order: chỗ của từng lựa chọn trong card.choices); answer '' = giữ đáp án cũ (−1), để hộp không làm lộ đáp án của câu chưa trả lời.
export function buildProposal(card, order, { question, choices, answer = '', note = '' }) {
  const base = normalizeCard(card);
  const next = [...base.choices];
  order.forEach((index, at) => { next[index] = String(choices[at] ?? ''); });
  const correct = answer === '' ? -1 : order[Number(answer)];
  const draft = normalizeCard({ ...base, question, choices: next });
  // Kiểm tra lúc giữ đáp án cũ: tạm coi đáp án là lựa chọn đầu còn chữ (đáp án thật Admin ghép lúc duyệt).
  const check = normalizeCard({ ...draft, correct: correct >= 0 ? correct : Math.max(0, draft.choices.findIndex(Boolean)) });
  const proposed = { question: draft.question, choices: draft.choices, correct, seen: base.choices };
  const text = String(note || '').trim().slice(0, NOTE_MAX);
  const changed = draft.question !== base.question || draft.choices.some((value, at) => value !== base.choices[at]) || correct >= 0;
  const error = validateCard(check) || (!changed && !text ? 'Bạn chưa sửa gì. Sửa nội dung hoặc ghi chú cho Admin.' : '');
  return { proposed, note: text, error };
}
// Câu sau khi duyệt: chỉ chữ và đáp án lấy từ đề xuất, ghép về ô gốc theo chữ người gửi đã thấy (seen).
// Trả null nếu câu đã đổi sau khi gửi đề xuất (không ghép được).
export function applyProposal(card, proposed) {
  const base = normalizeCard(card);
  if (!Array.isArray(proposed?.seen)) return normalizeCard({ ...card, question: proposed?.question, choices: proposed?.choices, correct: proposed?.correct });
  const where = proposed.seen.map(value => (value ? base.choices.indexOf(String(value)) : -1));
  if (proposed.seen.some((value, at) => value && where[at] < 0)) return null;
  const choices = [...base.choices];
  proposed.seen.forEach((value, at) => { if (value) choices[where[at]] = String(proposed.choices?.[at] ?? ''); });
  const correct = Number(proposed.correct) === -1 ? base.correct : where[Number(proposed.correct)];
  if (!(correct >= 0)) return null;
  return normalizeCard({ ...card, question: proposed.question, choices, correct });
}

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
  const applied = applyProposal(item.card, item.proposed);
  if (!applied) return `<li class="proposal-item" data-proposal-item="${id}">${head}<p class="practice-proposal-note">Câu đã được sửa sau khi gửi đề xuất, không ghép được.</p>${note}<div class="proposal-actions"><button type="button" class="outline-btn" data-proposal-reject="${id}">Bỏ đề xuất</button></div></li>`;
  const changes = cardChanges(item.card, applied);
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
