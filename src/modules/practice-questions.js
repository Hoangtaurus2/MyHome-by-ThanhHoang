// Câu hỏi Phòng tập (anh chốt 2026-12-06): Admin thả ảnh hoặc dán chữ vào "Câu hỏi", dán "Đáp án", Claude soạn
// nhiều câu, chỉ trắc nghiệm (0.6.43, trước đó có cả thẻ lật); Lưu thì vào practiceQuestions, ai cũng xem và học được.
// Không phụ thuộc Firebase/Tauri để kiểm thử được.
import { MCQ_CHOICES, normalizeCard, validateCard } from './anki-cards.js';
import { plainBold } from './lesson-builder.js';

// Mục có câu hỏi: mục cha (Giải phẫu…) gồm câu của chính nó và các mục con.
export const PRACTICE_TOPICS = {
  anatomy: 'Giải phẫu', bone: 'Xương', joint: 'Khớp', muscle: 'Cơ', nerve: 'Thần kinh',
  functional: 'Chức năng', 'fn-head': 'Đầu mặt cổ', 'fn-trunk': 'Thân mình', 'fn-upper': 'Chi trên', 'fn-lower': 'Chi dưới',
  kinesiology: 'Vận động', 'kin-upper': 'Chi trên', 'kin-lower': 'Chi dưới', 'kin-spine': 'Cột sống', 'kin-gait': 'Dáng đi',
  imaging: 'Hình ảnh', 'img-xray': 'X quang', 'img-ct': 'CT', 'img-mri': 'MRI', 'img-us': 'Siêu âm',
  physiology: 'Sinh lý', 'phys-blood': 'Đại cương – Máu', 'phys-organs': 'Cơ quan tạng', 'phys-regulation': 'Điều hoà (Nội tiết – Sinh sản)', 'phys-neuromuscle': 'Thần kinh – Cơ'
};
export const TOPIC_CHILDREN = {
  anatomy: ['bone', 'joint', 'muscle', 'nerve'],
  functional: ['fn-head', 'fn-trunk', 'fn-upper', 'fn-lower'],
  kinesiology: ['kin-upper', 'kin-lower', 'kin-spine', 'kin-gait'],
  imaging: ['img-xray', 'img-ct', 'img-mri', 'img-us'],
  physiology: ['phys-blood', 'phys-organs', 'phys-regulation', 'phys-neuromuscle']
};
export const isPracticeTopic = topic => Object.hasOwn(PRACTICE_TOPICS, topic);
// Giải phẫu (mục cha và Xương, Khớp, Cơ, Thần kinh): chỉ câu trắc nghiệm kèm ảnh (anh dặn 2026-12-06).
export const isAnatomyTopic = topic => topic === 'anatomy' || TOPIC_CHILDREN.anatomy.includes(topic);
// Hình ảnh (chẩn đoán hình ảnh, 0.7.7) cũng chỉ có câu kèm ảnh, như Giải phẫu.
export const isImageTopic = topic => isAnatomyTopic(topic) || topic === 'imaging' || TOPIC_CHILDREN.imaging.includes(topic);
export const topicKeys = topic => (isPracticeTopic(topic) ? [topic, ...(TOPIC_CHILDREN[topic] || [])] : []);
// Tên đầy đủ để Claude biết môn: "Giải phẫu – Xương".
export const topicFullLabel = topic => {
  const parent = Object.keys(TOPIC_CHILDREN).find(key => TOPIC_CHILDREN[key].includes(topic));
  return parent ? `${PRACTICE_TOPICS[parent]} – ${PRACTICE_TOPICS[topic]}` : PRACTICE_TOPICS[topic] || '';
};

// File thả vào: trình duyệt tự đọc được, hay phải nhờ máy Mac đổi sang JPEG (HEIC, RAW, PDF…).
const BROWSER_IMAGES = ['jpg', 'jpeg', 'png', 'gif', 'svg', 'webp'];
const CONVERT_IMAGES = ['heic', 'heif', 'pdf', 'dng', 'cr2', 'cr3', 'nef', 'arw', 'raf', 'orf', 'rw2', 'tif', 'tiff', 'bmp'];
export const fileExtension = name => (String(name || '').match(/\.([A-Za-z0-9]+)$/)?.[1] || '').toLowerCase();
export function fileKind(name, type = '') {
  const ext = fileExtension(name);
  if (BROWSER_IMAGES.includes(ext)) return 'browser';
  if (CONVERT_IMAGES.includes(ext)) return 'convert';
  if (/^image\/(jpeg|png|gif|svg\+xml|webp)$/.test(type)) return 'browser'; // ảnh dán từ bộ nhớ tạm không có tên file
  return '';
}
// Dán (⌘V) file chép từ Finder: lấy file ảnh/PDF trong bộ nhớ tạm. Chỉ có tên file (không có file) thì trả về
// { name } để báo anh kéo thả hoặc bấm Chọn file.
export function pastedFile(data) {
  if (!data) return null;
  const files = [...(data.files || [])];
  for (const item of [...(data.items || [])]) if (item.kind === 'file') { const found = item.getAsFile?.(); if (found) files.push(found); }
  const file = files.find(item => fileKind(item.name, item.type));
  if (file) return { file };
  const text = String(data.getData?.('text/plain') || '').trim();
  return !text.includes('\n') && fileKind(text) ? { name: text } : null;
}
export const ACCEPT_FILES = [...BROWSER_IMAGES, ...CONVERT_IMAGES].map(ext => `.${ext}`).join(',');

// Không có phần giải thích (anh bỏ 2026-12-06).
export const PRACTICE_FORMAT = `Chỉ trả về MỘT JSON đúng dạng sau, không giải thích, không bọc trong \`\`\`:
{"cards":[{"type":"mcq","question":"…","choices":["…","…","…","…"],"correct":0,"image":false}]}`;

// Prompt mẫu anh sửa được trong Cài đặt Phòng tập (anh dặn 2026-12-06). Các chỗ {…} máy tự điền:
// {mon} tên môn, {cau_hoi} phần Câu hỏi (ảnh hoặc chữ), {dap_an} phần Đáp án, {quy_tac_anh} luật riêng khi có / không có ảnh.
// Phần định dạng JSON (PRACTICE_FORMAT) luôn thêm ở cuối để máy đọc được kết quả.
export const PROMPT_PLACEHOLDERS = ['{mon}', '{cau_hoi}', '{dap_an}', '{quy_tac_anh}'];
export const DEFAULT_PROMPT = `Soạn câu hỏi ôn tập môn {mon} cho sinh viên.

{cau_hoi}

Phần "Đáp án" (kiến thức chuẩn):
<dap-an>
{dap_an}
</dap-an>

Yêu cầu:
- Mọi câu bám đúng nội dung phần Đáp án, không thêm kiến thức ngoài (trừ phương án nhiễu).
{quy_tac_anh}
- Chỉ tạo câu trắc nghiệm, số câu đủ bao quát các ý trong Đáp án: mỗi ý ít nhất một câu.
- Câu hỏi ngắn, tự đứng được, không gợi ý đáp án. Mỗi câu 4 lựa chọn, 1 đáp án đúng; phương án nhiễu là khái niệm cùng nhóm, nghe hợp lý; không dùng kiểu "Chỉ…", "không bao giờ…", "Tất cả đều đúng". Đáp án có từ 3 ý trở lên thì có câu tổ hợp 4 mệnh đề (1)–(4), lựa chọn là các tổ hợp như "(1), (2) và (3)".
- Không viết giải thích.
- Không ghi "theo đáp án", "theo ảnh", "theo bài"; không dùng chữ đậm; viết đúng chính tả tiếng Việt.`;

export function practicePrompt({ topic = '', question = '', answer = '', hasImage = false, template = '' }) {
  const asked = String(question || '').trim();
  const label = topicFullLabel(topic);
  const source = hasImage
    ? `Phần "Câu hỏi" là ảnh đính kèm${asked ? `, kèm ghi chú:\n<cau-hoi>\n${asked}\n</cau-hoi>` : '.'}`
    : `Phần "Câu hỏi":\n<cau-hoi>\n${asked}\n</cau-hoi>`;
  const imageRules = hasImage
    ? `- Ảnh cho thấy thứ được nêu trong phần Đáp án. Có câu nhìn ảnh hỏi "đây là gì" (ví dụ "Cấu trúc trong hình là gì?").
- Câu nào phải nhìn ảnh mới trả lời được thì ghi "image": true; câu tự đứng được không cần ảnh thì "image": false.`
    : `- Phần Câu hỏi cho biết anh muốn hỏi gì; hỏi ý đó từ nhiều góc khác nhau, mỗi câu một cách hỏi. Mọi câu ghi "image": false.`;
  const values = { '{mon}': label, '{cau_hoi}': source, '{dap_an}': String(answer || '').trim(), '{quy_tac_anh}': imageRules };
  const base = String(template || '').trim() || DEFAULT_PROMPT;
  let text = base;
  for (const [key, value] of Object.entries(values)) text = text.split(key).join(value);
  // Lỡ xoá chỗ {cau_hoi} / {dap_an} thì vẫn gửi kèm, Claude mới có nội dung để soạn.
  if (!base.includes('{cau_hoi}')) text += `\n\n${source}`;
  if (!base.includes('{dap_an}')) text += `\n\nPhần "Đáp án":\n<dap-an>\n${values['{dap_an}']}\n</dap-an>`;
  return `${text}\n\n${PRACTICE_FORMAT}`;
}

// Đọc kết quả của Claude → [{ card, withImage }] (câu không hợp lệ thì bỏ).
export function parsePracticeQuestions(text) {
  const raw = String(text || '').replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '');
  const start = raw.indexOf('{'), end = raw.lastIndexOf('}');
  let data;
  try { data = JSON.parse(raw.slice(start, end + 1)); } catch { throw new Error('Không đọc được câu hỏi trong kết quả của Claude.'); }
  const items = Array.isArray(data?.cards) ? data.cards : [];
  const out = [];
  for (const item of items) {
    const card = item?.type === 'mcq'
      ? normalizeCard({ type: 'mcq', question: plainBold(item.question), choices: (Array.isArray(item.choices) ? item.choices : []).map(plainBold).slice(0, MCQ_CHOICES - 1), correct: Number(item.correct) || 0, explanation: '' })
      : normalizeCard({ type: 'flip', front: plainBold(item?.front), back: plainBold(item?.back) });
    if (card.type !== 'mcq') continue; // chỉ nhận trắc nghiệm (anh dặn 2026-12-06)
    if (!validateCard(card)) out.push({ card, withImage: item?.image === true });
  }
  if (!out.length) throw new Error('Claude không trả về câu hỏi hợp lệ nào.');
  return out;
}

// Gắn mã ảnh (ankiImages) vào câu: trắc nghiệm ở câu hỏi, thẻ lật ở mặt trước.
export const withImage = (card, imageId) => (card.type === 'mcq' ? { ...card, image: imageId } : { ...card, frontImage: imageId });
// Lựa chọn song ngữ "Xương mũi (Nasal bone)" (câu Netter, anh chốt 2026-12-09): tách nhóm ngoặc cuối cùng
// thành { vi, en } để hiện 2 cột thẳng hàng. Không có ngoặc ở cuối thì trả về null.
export function splitBilingual(text) {
  const value = String(text || '').trim();
  if (!value.endsWith(')')) return null;
  let depth = 0;
  for (let at = value.length - 1; at >= 0; at -= 1) {
    if (value[at] === ')') depth += 1;
    else if (value[at] === '(') depth -= 1;
    if (depth === 0) {
      const vi = value.slice(0, at).trim();
      const en = value.slice(at + 1, -1).trim();
      return vi && en ? { vi, en } : null;
    }
  }
  return null;
}

// Bộ thẻ → Chương (anh dặn 2026-12-09): câu soạn từ sách flash card có mã pq_<bộ><chương>x<thẻ>n<số>,
// vd pq_netter2x5n3 = Netter, chương 2; pq_grays3x40n1 = Gray's, chương 3.
export const PRACTICE_DECKS = {
  netter: { name: 'Netter', chapters: { 1: 'Đầu và cổ', 2: 'Lưng và cột sống', 3: 'Ngực', 4: 'Bụng', 5: 'Chậu hông và đáy chậu', 6: 'Chi trên', 7: 'Chi dưới' } },
  grays: { name: "Gray's", chapters: { 1: 'Tổng quan', 2: 'Lưng', 3: 'Ngực', 4: 'Bụng', 5: 'Chậu hông và đáy chậu', 6: 'Chi dưới', 7: 'Chi trên', 8: 'Đầu và cổ', 9: 'Giải phẫu bề mặt', 10: 'Hệ thần kinh', 11: 'Chẩn đoán hình ảnh' } }
};
export function questionSource(id) {
  const match = String(id || '').match(/^pq_([a-z]+?)(\d+)x/);
  return match && PRACTICE_DECKS[match[1]] ? { deck: match[1], chapter: Number(match[2]) } : null;
}
export const chapterName = (deck, chapter) => PRACTICE_DECKS[deck]?.chapters[chapter] || `Chương ${chapter}`;
// Các bộ đang có câu, mỗi bộ kèm số câu từng chương; câu không thuộc bộ nào gom vào bộ "other" (Khác).
export function deckChapters(list) {
  const out = {};
  for (const item of list) {
    const source = questionSource(item.id) || { deck: 'other', chapter: 0 };
    const deck = (out[source.deck] ||= {});
    deck[source.chapter] = (deck[source.chapter] || 0) + 1;
  }
  // Thứ tự bộ theo PRACTICE_DECKS (Netter trước Gray's), bộ Khác sau cùng.
  const order = Object.keys(PRACTICE_DECKS);
  const rank = deck => (order.includes(deck) ? order.indexOf(deck) : order.length);
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => rank(a) - rank(b)));
}
// Câu của bộ đã chọn, chỉ các chương đã tick.
export const pickQuestions = (list, deck, chapters) => {
  const wanted = new Set(chapters.map(Number));
  return list.filter(item => { const source = questionSource(item.id) || { deck: 'other', chapter: 0 }; return source.deck === deck && wanted.has(source.chapter); });
};

export const cardImage = card => (card?.type === 'mcq' ? card.image : card?.frontImage) || '';

// Câu đưa vào làm bài: bỏ bộ Admin đã ẩn; chỉ trắc nghiệm; Giải phẫu thì thêm điều kiện phải có ảnh.
export const quizItems = (list, topic) => list.filter(item => !item.hidden && item.card?.type === 'mcq' && (!isImageTopic(topic) || cardImage(item.card)));

export function shuffled(list, random = Math.random) {
  const out = [...list];
  for (let at = out.length - 1; at > 0; at -= 1) { const pick = Math.floor(random() * (at + 1)); [out[at], out[pick]] = [out[pick], out[at]]; }
  return out;
}
// Lựa chọn hiện theo thứ tự xáo (bỏ ô trống), nhớ chỗ của đáp án đúng.
export function choiceOrder(card, random = Math.random) {
  const filled = (card.choices || []).map((_, index) => index).filter(index => card.choices[index]);
  return shuffled(filled, random);
}
