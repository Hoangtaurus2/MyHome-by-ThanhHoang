// Nút Dịch và Hướng dẫn ở Phòng học: hiện ngay trên thẻ chính (0.5.70). Dịch: xen kẽ từng đoạn gốc–dịch, mỗi lựa chọn kèm bản dịch + gợi ý;
// Hướng dẫn: khung ngay dưới các lựa chọn. Bản soạn sẵn lưu ở cardAids (Gemini/Claude soạn một lần), chưa có thì dịch bằng Google.
// Chưa lật thẻ: guideContent không gửi đáp án cho Gemini. Đã lật: giải thích vì sao đúng.
import { CHOICE_LETTERS } from './anki-cards.js';
import { escapeText, richText } from './anki-view.js';
import { assembleTranslation, cardLanguage, plainText, translationLayout } from './card-tools.js';

const mcqOrder = (current, card) => current.order?.length ? current.order : card.choices.map((_, index) => index).filter(index => card.choices[index]);

// Nội dung gửi Gemini (không kèm đáp án khi chưa lật).
export function guideContent(current) {
  const { card, reverse } = current?.resolved || {};
  if (!card || card.type === 'occlusion') return null;
  const revealed = Boolean(current.revealed);
  if (card.type === 'mcq') {
    const order = mcqOrder(current, card);
    const lines = ['Dạng câu: Trắc nghiệm', `Câu hỏi:\n${plainText(card.question)}`, 'Các phương án:', ...order.map((choice, position) => `${CHOICE_LETTERS[position]}. ${plainText(card.choices[choice])}`)];
    if (revealed) {
      lines.push(`Đáp án trên thẻ: ${CHOICE_LETTERS[order.indexOf(card.correct)]}`);
      if (card.explanation) lines.push(`Giải thích trên thẻ: ${plainText(card.explanation)}`);
    }
    return { kind: 'mcq', revealed, content: lines.join('\n') };
  }
  const front = reverse ? card.back : card.front;
  const back = reverse ? card.front : card.back;
  const lines = ['Dạng câu: Thẻ lật (câu hỏi tự luận ngắn)', `Câu hỏi:\n${plainText(front)}`];
  if (revealed) lines.push(`Câu trả lời trên thẻ:\n${plainText(back)}`);
  return { kind: 'flip', revealed, content: lines.join('\n') };
}

// Gợi ý ngắn cho từng lựa chọn trắc nghiệm (Gemini), hiện cạnh bản dịch: "are trying → đang cố gắng (Thì: hiện tại tiếp diễn)".
// Chỉ gửi câu hỏi + các lựa chọn, không gửi đáp án.
export function hintsContent(current) {
  const { card } = current?.resolved || {};
  if (card?.type !== 'mcq') return null;
  const order = mcqOrder(current, card);
  const lines = [`Câu hỏi:\n${plainText(card.question)}`, 'Các phương án:', ...order.map((choice, position) => `${CHOICE_LETTERS[position]}. ${plainText(card.choices[choice])}`)];
  return { kind: 'mcq', mode: 'hints', revealed: false, content: lines.join('\n'), count: order.length };
}
// Đọc JSON Gemini trả về; trả mảng gợi ý theo thứ tự đang hiện (thiếu thì để trống).
export function parseHints(text, count) {
  let list = [];
  try {
    const raw = String(text || '').replace(/^```(?:json)?\s*|\s*```$/g, '');
    const data = JSON.parse(raw);
    list = Array.isArray(data) ? data : Array.isArray(data?.hints) ? data.hints : [];
  } catch { list = []; }
  return Array.from({ length: count }, (_, index) => String(list[index] ?? '').replace(/^\(|\)$/g, '').trim().slice(0, 80));
}

// ---- Làm sẵn Dịch + Hướng dẫn (anh chốt 2026-11-17) ----
// Mỗi thẻ MỘT lượt Gemini: bản dịch (chỉ thẻ tiếng Anh) + gợi ý từng lựa chọn + hướng dẫn có đáp án; máy chủ lưu ở cardAids.
// Lần sau ai bấm Dịch/Hướng dẫn thì đọc bản đã lưu (1 lượt đọc), không gọi Gemini. Sửa thẻ thì mã nội dung (hash) đổi nên làm lại.
export const AID_VERSION = 2; // tăng khi đổi lời dặn Gemini hoặc cách cắt câu để mọi bản cũ được làm lại (2: cắt theo dấu phẩy)
export const aidDocId = (deckId, cardId, reverse = false) => `${deckId}__${cardId}${reverse ? '__r' : ''}`;
// Mã nội dung thẻ (FNV-1a 32 bit), chỉ để biết thẻ đã sửa hay chưa.
export function cardHash(card, reverse = false) {
  const body = card?.type === 'mcq' ? [card.question, ...(card.choices || []), card.correct, card.explanation] : [card?.front, card?.back];
  const text = JSON.stringify([AID_VERSION, card?.type, reverse, ...body]);
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) { hash ^= text.charCodeAt(index); hash = Math.imul(hash, 0x01000193) >>> 0; }
  return `h${hash.toString(16).padStart(8, '0')}`;
}
const filledOrder = card => (card.choices || []).map((_, index) => index).filter(index => card.choices[index]);
// Nội dung gửi Gemini cho lượt làm sẵn: cả thẻ kèm đáp án; phương án theo thứ tự gốc (không theo thứ tự đang xáo).
export function prepPayload({ deckId, card, reverse = false }) {
  if (!card || card.type === 'occlusion') return null;
  const lang = cardLanguage(card, reverse);
  const pieces = lang === 'en' ? translationLayout(card).pieces : [];
  const lines = [];
  let choices = 0;
  if (card.type === 'mcq') {
    const order = filledOrder(card);
    choices = order.length;
    lines.push('Dạng thẻ: Trắc nghiệm', `Câu hỏi:\n${plainText(card.question)}`, 'Các phương án (gợi ý trả về đúng thứ tự này):', ...order.map(index => `- ${plainText(card.choices[index])}`), `Đáp án trên thẻ: "${plainText(card.choices[card.correct])}"`);
    if (card.explanation) lines.push(`Giải thích trên thẻ: ${plainText(card.explanation)}`);
  } else {
    const [front, back] = reverse ? [card.back, card.front] : [card.front, card.back];
    lines.push('Dạng thẻ: Thẻ lật (hỏi - đáp)', `Câu hỏi:\n${plainText(front)}`, `Câu trả lời trên thẻ:\n${plainText(back)}`);
  }
  if (pieces.length) lines.push(`Các câu cần dịch (${pieces.length} câu, JSON):`, JSON.stringify(pieces));
  return { mode: 'prep', kind: card.type, revealed: true, content: lines.join('\n'), deckId, cardId: card.id, reverse, hash: cardHash(card, reverse), lang, pieces: pieces.length, choices };
}
// Bản đã lưu còn dùng được cho thẻ này không (thẻ chưa sửa).
export const aidFits = (aid, card, reverse = false) => Boolean(aid?.guide) && aid.hash === cardHash(card, reverse);
// Đổi bản đã lưu thành dữ liệu cho khung nổi: { translation, hints (theo chỉ số lựa chọn gốc), text, lang }.
export function aidView(aid, card) {
  const lang = aid.lang === 'vi' ? 'vi' : 'en';
  const translation = lang === 'en' ? assembleTranslation(translationLayout(card).layout, aid.translations || [], 'gemini') : null;
  const hints = {};
  if (card.type === 'mcq') filledOrder(card).forEach((choice, position) => { if (aid.hints?.[position]) hints[choice] = aid.hints[position]; });
  return { lang, translation, hints, text: String(aid.guide || '') };
}
export async function fetchAid(deckId, cardId, reverse = false) {
  const [{ doc, getDoc }, { db }] = await Promise.all([import('./firestore-metered.js'), import('../firebase.js')]);
  const snapshot = await getDoc(doc(db, 'cardAids', aidDocId(deckId, cardId, reverse)));
  return snapshot.exists() ? snapshot.data() : null;
}
// Mọi bản đã lưu của một bộ thẻ (nút "Làm sẵn cho cả bộ" bỏ qua thẻ đã có).
export async function fetchDeckAids(deckId) {
  const [{ collection, getDocs, query, where }, { db }] = await Promise.all([import('./firestore-metered.js'), import('../firebase.js')]);
  const snapshot = await getDocs(query(collection(db, 'cardAids'), where('deckId', '==', deckId)));
  return new Map(snapshot.docs.map(item => [item.id, item.data()]));
}
export async function requestPrep(payload) {
  const [{ httpsCallable }, { functions }] = await Promise.all([import('firebase/functions'), import('../firebase.js')]);
  const result = await httpsCallable(functions, 'cardGuide', { timeout: 95_000 })(payload);
  return result.data?.aid || null;
}
// Gemini giới hạn: { daily, retryAfter } do máy chủ gửi kèm lỗi resource-exhausted.
export const geminiLimit = error => String(error?.code || '').replace('functions/', '') === 'resource-exhausted' && error?.details ? { daily: error.details.daily === true, retryAfter: Number(error.details.retryAfter) || 60 } : null;

export async function requestGuide(payload) {
  const [{ httpsCallable }, { functions }] = await Promise.all([import('firebase/functions'), import('../firebase.js')]);
  const result = await httpsCallable(functions, 'cardGuide', { timeout: 95_000 })(payload);
  return String(result.data?.text || '');
}

export function guideErrorMessage(error) {
  const code = String(error?.code || '').replace('functions/', '');
  if (code === 'unauthenticated') return 'Anh cần đăng nhập để xem hướng dẫn.';
  if (['resource-exhausted', 'permission-denied', 'failed-precondition'].includes(code)) return error.message;
  if (code === 'deadline-exceeded') return 'Gemini trả lời quá lâu, anh bấm Thử lại.';
  return `Chưa lấy được hướng dẫn${error?.message ? ` (${error.message})` : ''}. Anh bấm Thử lại.`;
}

// ---- Dịch và hướng dẫn hiện ngay trên thẻ chính (0.5.70, bỏ cửa sổ phụ) ----
// Đoạn văn in nghiêng *…* bị cắt thành nhiều đoạn thì dấu * lẻ ở đầu/cuối đoạn hiện ra như chữ: bỏ đi.
const loneStar = text => String(text || '').replace(/^\*(?!\*)|(?<!\*)\*$/g, '');
const wait = text => `<p class="guide-wait">${text}</p>`;
const note = text => `<p class="tr-note">${text}</p>`;
const errorBox = (message, retry) => `<div class="guide-error"><p class="guide-wait is-error">${escapeText(message)}</p><div class="guide-actions">${/khoá Gemini/i.test(message) ? '<button type="button" class="primary-btn" data-gemini-open>Thêm khoá Gemini</button>' : ''}<button type="button" class="outline-btn" ${retry}>Thử lại</button></div></div>`;
const VI_NOTE = 'Thẻ tiếng Việt nên không dịch';

// Xen kẽ từng đoạn: dòng gốc, ngay dưới là dòng dịch (nhỏ, nhạt), rồi tới đoạn kế tiếp. Dòng trống giữ khoảng cách.
export function interleaveRows(rows = []) {
  return `<div class="tr-stack">${rows.map(row => row === null ? '<div class="tr-gap"></div>'
    : row.sentences.map((item, index) => `<div class="tr-orig">${index ? '' : escapeText(row.head)}${richText(loneStar(item.src))}</div>${item.dst ? `<div class="tr-trans">${richText(loneStar(item.dst))}</div>` : ''}`).join('')).join('')}</div>`;
}

// Bản dịch đang có của thẻ: bản soạn sẵn, chưa có thì bản Google Dịch.
function translationData(guide) {
  if (guide.view) return { translation: guide.view.lang === 'vi' ? null : guide.view.translation, hints: guide.view.hints || {}, provider: guide.view.lang === 'vi' ? '' : 'soạn sẵn' };
  if (guide.translation) return { translation: guide.translation, hints: {}, provider: guide.translation.provider === 'mymemory' ? 'dự phòng MyMemory (Google Dịch đang tạm chặn)' : 'Google Dịch' };
  return null;
}

// Các phần thay vào thẻ chính khi bật Dịch:
//   question / explanation / front / back: HTML xen kẽ gốc–dịch (không có thì thẻ giữ chữ gốc);
//   choices[chỉ số gốc]: phần nối sau lựa chọn trên cùng một dòng (bản dịch + gợi ý trong ngoặc);
//   note: ghi chú nhỏ (nguồn bản dịch, thẻ tiếng Việt, đang tải, lỗi).
// Thẻ lật mà mặt sau là tiếng Việt (thẻ từ vựng "tight" / "chặt chẽ"): bản dịch mặt trước chính là đáp án nên chưa lật thì chưa hiện.
export function translatedParts(current) {
  const guide = current.guide || {};
  const { card, reverse = false } = current.resolved;
  const lang = guide.view?.lang || guide.lang || cardLanguage(card, reverse);
  const parts = { choices: {}, note: '' };
  const data = translationData(guide);
  if (!data) {
    if (lang === 'vi' && !guide.loading) parts.note = note(VI_NOTE);
    else if (guide.translateError || (guide.error && !guide.translating)) parts.note = errorBox(guide.translateError || guide.error, guide.translateError ? 'data-translate-retry' : 'data-guide-retry');
    else parts.note = wait(guide.loading ? 'Đang tải bản dịch…' : 'Đang dịch…');
    return parts;
  }
  const { translation, hints, provider } = data;
  const pairs = translation?.pairs || {};
  const source = provider ? note(`Bản dịch tiếng Việt · ${provider}`) : '';
  if (card.type === 'mcq') {
    mcqOrder(current, card).forEach(choice => {
      const dst = translation?.choices?.[choice];
      const hint = hints[choice];
      if (dst || hint) parts.choices[choice] = `${dst ? `<span class="tr-inline-dst">${richText(dst)}</span>` : ''}${hint ? `<span class="tr-inline-hint">(${escapeText(hint)})</span>` : ''}`;
    });
    if (!translation) { parts.note = note(VI_NOTE); return parts; }
    if (pairs.question) parts.question = interleaveRows(pairs.question);
    if (pairs.explanation) parts.explanation = interleaveRows(pairs.explanation);
    parts.note = source;
    return parts;
  }
  if (!translation) { parts.note = note(VI_NOTE); return parts; }
  const [frontKey, backKey] = reverse ? ['back', 'front'] : ['front', 'back'];
  if (!current.revealed && !pairs[backKey]) { parts.note = note('Thẻ từ vựng: nghĩa chính là đáp án, anh lật thẻ rồi bản dịch mới hiện.'); return parts; }
  if (pairs[frontKey]) parts.front = interleaveRows(pairs[frontKey]);
  if (current.revealed && pairs[backKey]) parts.back = interleaveRows(pairs[backKey]);
  parts.note = source;
  return parts;
}

// Khung hướng dẫn ngay trong thẻ, bên dưới các lựa chọn.
// guide: { view (bản soạn sẵn: { lang, translation, hints, text }), loading, error, missing }
// prep: tiến độ nút "Làm sẵn cho cả bộ" { running, done, total, message } | null; canPrep: Admin có khoá Gemini.
export function guideBox(current, { prep = null, canPrep = false } = {}) {
  const guide = current.guide || {};
  const body = guide.view?.text ? `<div class="guide-text">${richText(guide.view.text)}</div>`
    : guide.error ? errorBox(guide.error, 'data-guide-retry')
    : guide.missing ? wait('Thẻ này chưa có hướng dẫn soạn sẵn.')
    : wait('Đang tải hướng dẫn…');
  return `<section class="card-guide-box" data-card-guide aria-label="Hướng dẫn làm bài"><h3>Hướng dẫn làm bài <small>có đáp án</small></h3>${body}${canPrep ? prepBar(prep) : ''}</section>`;
}

// Dòng cuối khung hướng dẫn: làm sẵn cả bộ thẻ đang học (chạy dần từng thẻ, Gemini giới hạn thì chờ rồi làm tiếp).
function prepBar(prep) {
  if (prep?.running) return `<div class="guide-prep"><span>${escapeText(prep.message || `Đang làm sẵn ${prep.done}/${prep.total} thẻ…`)}</span><button type="button" class="text-btn" data-prep-stop>Dừng</button></div>`;
  return `<div class="guide-prep">${prep?.message ? `<span>${escapeText(prep.message)}</span>` : '<span>Admin: làm sẵn bằng Gemini cho các thẻ chưa có bản soạn sẵn của bộ này.</span>'}<button type="button" class="outline-btn" data-prep-deck>Làm sẵn cho cả bộ</button></div>`;
}
