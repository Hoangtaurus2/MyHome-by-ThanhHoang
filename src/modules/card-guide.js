// Nút Dịch ở Phòng học: mở cửa sổ gồm (1) bản dịch giữ ĐÚNG bố cục thẻ (dòng nào ra dòng đó, ô lựa chọn nào ra ô đó)
// để tra nhanh, và (2) hướng dẫn làm bài từ Gemini (gọi qua Firebase Functions, khoá Gemini nằm ở máy chủ).
// Chưa lật thẻ: không gửi đáp án cho Gemini, hướng dẫn không nêu đáp án. Đã lật: giải thích vì sao đúng.
import { CHOICE_LETTERS } from './anki-cards.js';
import { escapeText, richText } from './anki-view.js';
import { plainText } from './card-tools.js';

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
const pairRows = rows => (rows || []).map(row => row === null ? '<div class="tr-gap"></div>' : row.sentences.map((item, index) => `<div class="tr-pair"><div class="tr-src">${index ? '' : escapeText(row.head)}${richText(item.src)}</div><div class="tr-dst">${index ? '' : escapeText(row.head)}${richText(item.dst)}</div></div>`).join('')).join('');
function translationBlock(current, translation) {
  const { card, reverse } = current.resolved;
  const pairs = translation?.pairs || {};
  if (card.type === 'mcq') {
    const order = mcqOrder(current, card);
    const hints = current.guide?.hints;
    return `<div class="tr-block">${pairRows(pairs.question)}</div>
      <ol class="tr-choices">${order.map((choice, position) => `<li class="${current.revealed && choice === card.correct ? 'is-correct' : ''}"><span class="tr-src">${richText(card.choices[choice])}</span><span class="tr-arrow">→</span><span class="tr-dst">${richText(translation?.choices?.[choice] ?? '')}</span>${hints?.[position] ? `<span class="tr-hint">(${escapeText(hints[position])})</span>` : ''}</li>`).join('')}</ol>
      ${current.revealed && card.explanation ? `<div class="tr-block tr-explain">${pairRows(pairs.explanation)}</div>` : ''}`;
  }
  const [frontKey, backKey] = reverse ? ['back', 'front'] : ['front', 'back'];
  return `<div class="tr-block">${pairRows(pairs[frontKey])}</div>${current.revealed ? `<hr class="study-divider"><div class="tr-block">${pairRows(pairs[backKey])}</div>` : ''}`;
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

// guide: { translation, translateError, text, loading, error }
// guide: { showTranslate, showGuide, min, translation, translateError, text, loading, error }
export function guideDialog(current) {
  const guide = current.guide || {};
  const translation = guide.translation
    ? translationBlock(current, guide.translation)
    : guide.translateError
      ? `<p class="guide-wait is-error">${escapeText(guide.translateError)}</p><div class="guide-actions"><button type="button" class="outline-btn" data-translate-retry>Thử lại</button></div>`
      : '<p class="guide-wait">Đang dịch…</p>';
  // Google Dịch tạm chặn nên đã dịch bằng MyMemory: ghi rõ để anh biết bản dịch có thể khác thường ngày.
  const provider = guide.translation?.provider === 'mymemory' ? ' · dự phòng MyMemory (Google Dịch đang tạm chặn)' : '';
  const body = guide.text
    ? `<div class="guide-text">${richText(guide.text)}</div>`
    : guide.error
      ? `<p class="guide-wait is-error">${escapeText(guide.error)}</p><div class="guide-actions">${/khoá Gemini/i.test(guide.error) ? '<button type="button" class="primary-btn" data-gemini-open>Thêm khoá Gemini</button>' : ''}<button type="button" class="outline-btn" data-guide-retry>Thử lại</button></div>`
      : '<p class="guide-wait">Gemini đang soạn hướng dẫn, thường vài giây…</p>';
  const both = guide.showTranslate && guide.showGuide;
  const title = both ? 'Dịch và hướng dẫn' : guide.showGuide ? 'Hướng dẫn làm bài' : 'Dịch';
  const pos = currentGuidePos();
  const sections = [
    guide.showTranslate ? `${both ? `<h3>Bản dịch${guide.translation ? ` <small>${guide.translation.target === 'en' ? 'tiếng Anh' : 'tiếng Việt'}${provider}</small>` : ''}</h3>` : `<p class="guide-note">${guide.translation ? `Bản dịch ${guide.translation.target === 'en' ? 'tiếng Anh' : 'tiếng Việt'}${provider}` : ''}</p>`}
        <div class="guide-translation">${translation}</div>` : '',
    guide.showGuide ? `${both ? '<h3>Hướng dẫn làm bài' : '<p class="guide-note">'}${current.revealed ? '' : ` <small>chưa lật thẻ nên không nêu đáp án</small>`}${both ? '</h3>' : '</p>'}
        ${body}` : ''
  ].join('');
  return `<section class="guide-float${guide.min ? ' is-min' : ''}" role="dialog" aria-labelledby="guide-title" data-guide-dialog style="left:${pos.left}px;top:${pos.top}px;width:${pos.width}px;height:${pos.height}px">
      <header class="guide-head" data-guide-drag title="Kéo để di chuyển"><h2 id="guide-title">${title}</h2><span class="guide-head-actions"><button type="button" class="guide-x" data-guide-min aria-label="${guide.min ? 'Mở rộng' : 'Thu nhỏ'}" data-tip="${guide.min ? 'Mở rộng' : 'Thu nhỏ'}">${guide.min ? '▢' : '–'}</button><button type="button" class="guide-x" data-guide-home aria-label="Về chỗ cũ" data-tip="Về chỗ cũ">⤢</button><button type="button" class="guide-x" data-guide-close aria-label="Đóng (Esc)" data-tip="Đóng (Esc)">×</button></span></header>
      ${guide.min ? '' : `<div class="guide-scroll" data-guide-scroll>${sections}</div>`}
    </section>`;
}
