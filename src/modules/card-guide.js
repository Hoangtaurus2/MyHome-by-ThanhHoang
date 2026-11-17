// Nút Dịch ở Phòng học: mở cửa sổ gồm (1) bản dịch giữ ĐÚNG bố cục thẻ (dòng nào ra dòng đó, ô lựa chọn nào ra ô đó)
// để tra nhanh, và (2) hướng dẫn làm bài từ Gemini (gọi qua Firebase Functions, khoá Gemini nằm ở máy chủ).
// Chưa lật thẻ: không gửi đáp án cho Gemini, hướng dẫn không nêu đáp án. Đã lật: giải thích vì sao đúng.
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

// Bản dịch theo đúng bố cục thẻ đang học.
// Bản dịch gọn: từng câu một, chữ gốc (nhỏ, xám) ngay trên chữ dịch, nên câu nào ra câu đó.
// Lựa chọn trắc nghiệm: mỗi lựa chọn một dòng "gốc → dịch", đúng thứ tự đang hiện trên thẻ.
// Kiểu 3: khối "Bản gốc" ở trên, khối "Bản dịch" ở dưới; mỗi đoạn (cắt ở dấu chấm, phẩy) một hàng, không tự xuống dòng,
// nên hàng thứ mấy của bản gốc ứng với hàng thứ mấy của bản dịch. Hàng dài thì cuộn ngang.
// Đoạn văn in nghiêng *…* bị cắt thành nhiều hàng thì dấu * lẻ ở đầu/cuối hàng hiện ra như chữ: bỏ đi.
const loneStar = text => String(text || '').replace(/^\*(?!\*)|(?<!\*)\*$/g, '');
const lineRows = (rows, side) => rows.map(row => row === null ? '<div class="tr-gap"></div>' : row.sentences.map((item, index) => `<div class="tr-line">${index ? '' : escapeText(row.head)}${richText(loneStar(item[side]))}</div>`).join('')).join('');
const pairRows = rows => rows?.length ? `<div class="tr-side is-src"><div class="tr-label">Bản gốc</div>${lineRows(rows, 'src')}</div><div class="tr-side is-dst"><div class="tr-label">Bản dịch</div>${lineRows(rows, 'dst')}</div>` : '';
// Thẻ tiếng Việt: không có bản dịch, trắc nghiệm vẫn có gợi ý sau mỗi lựa chọn.
// Thẻ lật mà mặt sau là tiếng Việt (thẻ từ vựng "tight" / "chặt chẽ"): bản dịch mặt trước chính là đáp án nên chưa lật thì chưa hiện.
function translationBlock(current, translation, hints = {}) {
  const { card, reverse } = current.resolved;
  const pairs = translation?.pairs || {};
  if (card.type === 'mcq') {
    const order = mcqOrder(current, card);
    const note = translation ? '' : '<p class="guide-note">Thẻ tiếng Việt nên không dịch.</p>';
    return `${note}${translation ? `<div class="tr-block">${pairRows(pairs.question)}</div>` : ''}
      <ol class="tr-choices">${order.map(choice => `<li class="${current.revealed && choice === card.correct ? 'is-correct' : ''}"><div class="tr-src">${richText(card.choices[choice])}</div>${translation?.choices?.[choice] ? `<div class="tr-dst">${richText(translation.choices[choice])}</div>` : ''}${hints[choice] ? `<div class="tr-hint">(${escapeText(hints[choice])})</div>` : ''}</li>`).join('')}</ol>
      ${current.revealed && card.explanation && pairs.explanation ? `<div class="tr-block tr-explain">${pairRows(pairs.explanation)}</div>` : ''}`;
  }
  if (!translation) return '<p class="guide-note">Thẻ tiếng Việt nên không dịch.</p>';
  const [frontKey, backKey] = reverse ? ['back', 'front'] : ['front', 'back'];
  if (!current.revealed && !pairs[backKey]) return '<p class="guide-note">Thẻ từ vựng: nghĩa chính là đáp án, anh lật thẻ rồi bản dịch mới hiện.</p>';
  return `<div class="tr-block">${pairRows(pairs[frontKey])}</div>${current.revealed && pairs[backKey] ? `<hr class="study-divider"><div class="tr-block">${pairRows(pairs[backKey])}</div>` : ''}`;
}

// ---- Khung nổi: kéo bằng thanh tiêu đề, kéo góc dưới phải để đổi cỡ; nhớ vị trí trong trình duyệt ----
const POS_KEY = 'myhome-guide-pos';
let guidePos = null; // { left, top, width, height, moved }
const viewport = () => ({ w: typeof window !== 'undefined' ? window.innerWidth : 1280, h: typeof window !== 'undefined' ? window.innerHeight : 800 });
// Mặc định: đứng sát mép phải, không che thẻ (màn hình hẹp thì nằm nửa dưới).
export function defaultGuidePos({ w, h } = viewport()) {
  if (w < 900) return { left: 8, top: Math.round(h * 0.42), width: w - 16, height: Math.round(h * 0.56), moved: false };
  const width = Math.min(440, Math.round(w * 0.34));
  return { left: w - width - 16, top: 84, width, height: Math.min(h - 100, 560), moved: false };
}
// Giữ khung trong màn hình (thanh tiêu đề luôn còn chỗ để kéo lại).
export function clampGuidePos(pos, { w, h } = viewport()) {
  const width = Math.min(Math.max(pos.width, 300), w - 16);
  const height = Math.min(Math.max(pos.height, 220), h - 16);
  return { ...pos, width, height, left: Math.min(Math.max(pos.left, 8 - width + 120), w - 120), top: Math.min(Math.max(pos.top, 8), h - 56) };
}
export function currentGuidePos() {
  if (!guidePos) {
    try { const saved = JSON.parse(localStorage.getItem(POS_KEY) || 'null'); if (saved?.moved) guidePos = saved; } catch { /* không đọc được thì dùng mặc định */ }
  }
  return clampGuidePos(guidePos?.moved ? guidePos : defaultGuidePos());
}
export function saveGuidePos(pos) {
  guidePos = { ...pos, moved: true };
  try { localStorage.setItem(POS_KEY, JSON.stringify(guidePos)); } catch { /* trình duyệt chặn lưu */ }
}
export function resetGuidePos() {
  guidePos = null;
  try { localStorage.removeItem(POS_KEY); } catch { /* bỏ qua */ }
}
// Khung đang ở chỗ mặc định bên phải và màn hình đủ rộng: dời thẻ sang trái chừa chỗ (khỏi che chữ gốc).
export const guideDocked = () => !guidePos?.moved && viewport().w >= 900;

// Gắn kéo/đổi cỡ cho khung nổi (gọi sau mỗi lần vẽ lại). Trả về hàm gỡ.
export function attachGuideDrag(root, onDockChange = () => {}) {
  const panel = root.querySelector('[data-guide-dialog]');
  const handle = panel?.querySelector('[data-guide-drag]');
  if (!panel || !handle) return () => {};
  const onDown = event => {
    if (event.button !== 0 || event.target.closest('button')) return;
    event.preventDefault();
    const startX = event.clientX, startY = event.clientY;
    const start = { left: panel.offsetLeft, top: panel.offsetTop };
    const wasDocked = guideDocked();
    const move = moveEvent => {
      const pos = clampGuidePos({ left: start.left + moveEvent.clientX - startX, top: start.top + moveEvent.clientY - startY, width: panel.offsetWidth, height: panel.offsetHeight });
      panel.style.left = `${pos.left}px`;
      panel.style.top = `${pos.top}px`;
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      saveGuidePos({ left: panel.offsetLeft, top: panel.offsetTop, width: panel.offsetWidth, height: panel.offsetHeight });
      if (wasDocked) onDockChange();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  // Đổi cỡ bằng góc dưới phải (CSS resize): lưu cỡ mới khi thả chuột.
  let size = `${panel.offsetWidth}x${panel.offsetHeight}`;
  const onResizeEnd = () => {
    const now = `${panel.offsetWidth}x${panel.offsetHeight}`;
    if (now === size) return;
    size = now;
    const wasDocked = guideDocked();
    saveGuidePos({ left: panel.offsetLeft, top: panel.offsetTop, width: panel.offsetWidth, height: panel.offsetHeight });
    if (wasDocked) onDockChange();
  };
  handle.addEventListener('pointerdown', onDown);
  panel.addEventListener('pointerup', onResizeEnd);
  return () => { handle.removeEventListener('pointerdown', onDown); panel.removeEventListener('pointerup', onResizeEnd); };
}

// guide: { showTranslate, showGuide, min, view (bản làm sẵn: { lang, translation, hints, text }), loading, error,
//         translation (Google, khi chưa có bản làm sẵn), translating, translateError, lang }
// prep: tiến độ nút "Làm sẵn cho cả bộ" { running, done, total, message } | null; canPrep: tài khoản có khoá Gemini (Member+).
export function guideDialog(current, { prep = null, canPrep = false } = {}) {
  const guide = current.guide || {};
  const view = guide.view;
  const lang = view?.lang || guide.lang || 'en';
  const wait = text => `<p class="guide-wait">${text}</p>`;
  const errorBox = (message, retry) => `<p class="guide-wait is-error">${escapeText(message)}</p><div class="guide-actions">${/khoá Gemini/i.test(message) ? '<button type="button" class="primary-btn" data-gemini-open>Thêm khoá Gemini</button>' : ''}<button type="button" class="outline-btn" ${retry}>Thử lại</button></div>`;
  let translation;
  if (view) translation = translationBlock(current, view.lang === 'vi' ? null : view.translation, view.hints);
  else if (guide.translation) translation = translationBlock(current, guide.translation);
  else if (lang === 'vi' && !guide.loading) translation = translationBlock(current, null);
  else if (guide.translateError || (guide.error && !guide.translating)) translation = errorBox(guide.translateError || guide.error, guide.translateError ? 'data-translate-retry' : 'data-guide-retry');
  else translation = wait(guide.loading ? 'Đang tải bản dịch…' : 'Đang dịch…');
  const provider = view ? (view.lang === 'vi' ? '' : ' · soạn sẵn')
    : guide.translation?.provider === 'mymemory' ? ' · dự phòng MyMemory (Google Dịch đang tạm chặn)' : guide.translation ? ' · Google Dịch' : '';
  const body = view?.text
    ? `<div class="guide-text">${richText(view.text)}</div>`
    : guide.error ? errorBox(guide.error, 'data-guide-retry')
    : guide.missing ? '<p class="guide-wait">Thẻ này chưa có hướng dẫn soạn sẵn.</p>'
    : wait(guide.loading ? 'Đang tải hướng dẫn…' : 'Gemini đang soạn hướng dẫn, thường vài giây…');
  const both = guide.showTranslate && guide.showGuide;
  const title = both ? 'Dịch và hướng dẫn' : guide.showGuide ? 'Hướng dẫn làm bài' : 'Dịch';
  const pos = currentGuidePos();
  const translateHead = `Bản dịch${lang === 'vi' ? '' : ` <small>tiếng Việt${provider}</small>`}`;
  const sections = [
    guide.showTranslate ? `${both ? `<h3>${translateHead}</h3>` : lang === 'vi' ? '' : `<p class="guide-note">Bản dịch tiếng Việt${provider}</p>`}
        <div class="guide-translation">${translation}</div>` : '',
    guide.showGuide ? `${both ? '<h3>Hướng dẫn làm bài <small>có đáp án</small></h3>' : '<p class="guide-note">Có nêu đáp án</p>'}
        ${body}` : '',
    canPrep ? prepBar(prep) : ''
  ].join('');
  return `<section class="guide-float${guide.min ? ' is-min' : ''}" role="dialog" aria-labelledby="guide-title" data-guide-dialog style="left:${pos.left}px;top:${pos.top}px;width:${pos.width}px;height:${pos.height}px">
      <header class="guide-head" data-guide-drag title="Kéo để di chuyển"><h2 id="guide-title">${title}</h2><span class="guide-head-actions"><button type="button" class="guide-x" data-guide-min aria-label="${guide.min ? 'Mở rộng' : 'Thu nhỏ'}" data-tip="${guide.min ? 'Mở rộng' : 'Thu nhỏ'}">${guide.min ? '▢' : '–'}</button><button type="button" class="guide-x" data-guide-home aria-label="Về chỗ cũ" data-tip="Về chỗ cũ">⤢</button><button type="button" class="guide-x" data-guide-close aria-label="Đóng (Esc)" data-tip="Đóng (Esc)">×</button></span></header>
      ${guide.min ? '' : `<div class="guide-scroll" data-guide-scroll>${sections}</div>`}
    </section>`;
}

// Dòng cuối khung: làm sẵn cả bộ thẻ đang học (chạy dần từng thẻ, Gemini giới hạn thì chờ rồi làm tiếp).
function prepBar(prep) {
  if (prep?.running) return `<div class="guide-prep"><span>${escapeText(prep.message || `Đang làm sẵn ${prep.done}/${prep.total} thẻ…`)}</span><button type="button" class="text-btn" data-prep-stop>Dừng</button></div>`;
  return `<div class="guide-prep">${prep?.message ? `<span>${escapeText(prep.message)}</span>` : '<span>Admin: làm sẵn bằng Gemini cho các thẻ chưa có bản soạn sẵn của bộ này.</span>'}<button type="button" class="outline-btn" data-prep-deck>Làm sẵn cho cả bộ</button></div>`;
}
