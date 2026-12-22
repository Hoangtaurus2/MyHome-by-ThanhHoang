// Nút Dịch và Hướng dẫn ở Phòng học: hiện ngay trên thẻ chính (0.5.70). Dịch: xen kẽ từng đoạn gốc–dịch, mỗi lựa chọn kèm bản dịch + gợi ý;
// Hướng dẫn: khung ngay dưới các lựa chọn. Bản soạn sẵn lưu ở cardAids (Claude soạn cùng bộ câu hỏi, bản cũ do Gemini), chưa có thì dịch bằng Google.
// 0.7.4: bỏ hẳn phần gọi Gemini (khoá riêng từng tài khoản, hàm máy chủ cardGuide, geminiKey), không còn nút nào dùng.
import { escapeText, richText } from './anki-view.js';
import { assembleTranslation, cardLanguage, plainText, translationLayout } from './card-tools.js';

// Ai dùng được nút Hướng dẫn: Member, Mod, Admin (nút Dịch thì mọi vai).
export const GUIDE_ROLES = ['member', 'mod', 'admin'];
export const canUseGuide = role => GUIDE_ROLES.includes(role);

const mcqOrder = (current, card) => current.order?.length ? current.order : card.choices.map((_, index) => index).filter(index => card.choices[index]);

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

export function guideErrorMessage(error) {
  const code = String(error?.code || '').replace('functions/', '');
  if (code === 'unauthenticated') return 'Anh cần đăng nhập để xem hướng dẫn.';
  if (['resource-exhausted', 'permission-denied', 'failed-precondition'].includes(code)) return error.message;
  if (code === 'deadline-exceeded') return 'Máy chủ trả lời quá lâu, anh bấm Thử lại.';
  return `Chưa lấy được hướng dẫn${error?.message ? ` (${error.message})` : ''}. Anh bấm Thử lại.`;
}

// ---- Dịch và hướng dẫn hiện ngay trên thẻ chính (0.5.70, bỏ cửa sổ phụ) ----
// Đoạn văn in nghiêng *…* bị cắt thành nhiều đoạn thì dấu * lẻ ở đầu/cuối đoạn hiện ra như chữ: bỏ đi.
const loneStar = text => String(text || '').replace(/^\*(?!\*)|(?<!\*)\*$/g, '');
const wait = text => `<p class="guide-wait">${text}</p>`;
const note = text => `<p class="tr-note">${text}</p>`;
const errorBox = (message, retry) => `<div class="guide-error"><p class="guide-wait is-error">${escapeText(message)}</p><div class="guide-actions"><button type="button" class="outline-btn" ${retry}>Thử lại</button></div></div>`;
const VI_NOTE = 'Thẻ tiếng Việt nên không dịch';

// Xen kẽ từng đoạn: dòng gốc, ngay dưới là dòng dịch (nhỏ, nhạt), rồi tới đoạn kế tiếp. Dòng trống giữ khoảng cách.
export function interleaveRows(rows = []) {
  return `<div class="tr-stack">${rows.map(row => row === null ? '<div class="tr-gap"></div>'
    : row.sentences.map((item, index) => `<div class="tr-orig">${index ? '' : escapeText(row.head)}${richText(loneStar(item.src))}</div>${item.dst ? `<div class="tr-trans">${richText(loneStar(item.dst))}</div>` : ''}`).join('')).join('')}</div>`;
}

// Bản dịch đang có của thẻ: bản soạn sẵn, chưa có thì bản Google Dịch.
function translationData(guide) {
  if (guide.view) return { translation: guide.view.lang === 'vi' ? null : guide.view.translation, hints: guide.view.hints || {}, provider: '' };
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
  const { translation, hints } = data;
  const pairs = translation?.pairs || {};
  if (card.type === 'mcq') {
    mcqOrder(current, card).forEach(choice => {
      const dst = translation?.choices?.[choice];
      const hint = hints[choice];
      if (dst || hint) parts.choices[choice] = `${dst ? `<span class="tr-inline-dst">${richText(dst)}</span>` : ''}${hint ? `<span class="tr-inline-hint">(${escapeText(hint)})</span>` : ''}`;
    });
    if (!translation) { parts.note = note(VI_NOTE); return parts; }
    if (pairs.question) parts.question = interleaveRows(pairs.question);
    if (pairs.explanation) parts.explanation = interleaveRows(pairs.explanation);
    parts.note = '';
    return parts;
  }
  if (!translation) { parts.note = note(VI_NOTE); return parts; }
  const [frontKey, backKey] = reverse ? ['back', 'front'] : ['front', 'back'];
  if (!current.revealed && !pairs[backKey]) { parts.note = note('Thẻ từ vựng: nghĩa chính là đáp án, anh lật thẻ rồi bản dịch mới hiện.'); return parts; }
  if (pairs[frontKey]) parts.front = interleaveRows(pairs[frontKey]);
  if (current.revealed && pairs[backKey]) parts.back = interleaveRows(pairs[backKey]);
  parts.note = '';
  return parts;
}

// Khung hướng dẫn ngay trong thẻ, bên dưới các lựa chọn (chỉ đọc bản soạn sẵn; 0.5.79 bỏ nút "Làm sẵn cho cả bộ").
// guide: { view (bản soạn sẵn: { lang, translation, hints, text }), loading, error, missing }
export function guideBox(current) {
  const guide = current.guide || {};
  const body = guide.view?.text ? `<div class="guide-text">${richText(guide.view.text)}</div>`
    : guide.error ? errorBox(guide.error, 'data-guide-retry')
    : guide.missing ? wait('Thẻ này chưa có hướng dẫn soạn sẵn.')
    : wait('Đang tải hướng dẫn…');
  return `<section class="card-guide-box" data-card-guide aria-label="Hướng dẫn làm bài">${body}</section>`;
}
