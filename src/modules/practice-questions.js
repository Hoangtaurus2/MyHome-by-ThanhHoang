// Câu hỏi Phòng tập (anh chốt 2026-12-06): Admin thả ảnh hoặc dán chữ vào "Câu hỏi", dán "Đáp án", Claude soạn
// nhiều câu, chỉ trắc nghiệm (0.6.43, trước đó có cả thẻ lật); Lưu thì vào practiceQuestions, ai cũng xem và học được.
// Không phụ thuộc Firebase/Tauri để kiểm thử được.
import { MCQ_CHOICES, normalizeCard, validateCard } from './anki-cards.js';
import { plainBold } from './lesson-builder.js';

// Mục có câu hỏi: mục cha (Giải phẫu…) gồm câu của chính nó và các mục con.
export const PRACTICE_TOPICS = {
  anatomy: 'Giải phẫu', bone: 'Xương', joint: 'Khớp', muscle: 'Cơ', nerve: 'Thần kinh',
  functional: 'Giải phẫu chức năng', 'fn-head': 'Đầu mặt cổ', 'fn-trunk': 'Thân mình', 'fn-upper': 'Chi trên', 'fn-lower': 'Chi dưới',
  physiology: 'Sinh lý', 'phys-blood': 'Đại cương – Máu', 'phys-organs': 'Cơ quan tạng', 'phys-regulation': 'Điều hoà (Nội tiết – Sinh sản)', 'phys-neuromuscle': 'Thần kinh – Cơ'
};
export const TOPIC_CHILDREN = {
  anatomy: ['bone', 'joint', 'muscle', 'nerve'],
  functional: ['fn-head', 'fn-trunk', 'fn-upper', 'fn-lower'],
  physiology: ['phys-blood', 'phys-organs', 'phys-regulation', 'phys-neuromuscle']
};
export const isPracticeTopic = topic => Object.hasOwn(PRACTICE_TOPICS, topic);
// Giải phẫu (mục cha và Xương, Khớp, Cơ, Thần kinh): chỉ câu trắc nghiệm kèm ảnh (anh dặn 2026-12-06).
export const isAnatomyTopic = topic => topic === 'anatomy' || TOPIC_CHILDREN.anatomy.includes(topic);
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

export const PRACTICE_FORMAT = `Chỉ trả về MỘT JSON đúng dạng sau, không giải thích, không bọc trong \`\`\`:
{"cards":[{"type":"mcq","question":"…","choices":["…","…","…","…"],"correct":0,"explanation":"…","image":false}]}`;

export function practicePrompt({ topic = '', question = '', answer = '', hasImage = false }) {
  const asked = String(question || '').trim();
  const label = topicFullLabel(topic);
  const source = hasImage
    ? `Phần "Câu hỏi" là ảnh đính kèm${asked ? `, kèm ghi chú:\n<cau-hoi>\n${asked}\n</cau-hoi>` : '.'}`
    : `Phần "Câu hỏi":\n<cau-hoi>\n${asked}\n</cau-hoi>`;
  const imageRules = hasImage
    ? `- Ảnh cho thấy thứ được nêu trong phần Đáp án. Có câu nhìn ảnh hỏi "đây là gì" (ví dụ "Cấu trúc trong hình là gì?").
- Câu nào phải nhìn ảnh mới trả lời được thì ghi "image": true; câu tự đứng được không cần ảnh thì "image": false.`
    : `- Phần Câu hỏi cho biết anh muốn hỏi gì; hỏi ý đó từ nhiều góc khác nhau, mỗi câu một cách hỏi. Mọi câu ghi "image": false.`;
  return `Soạn câu hỏi ôn tập${label ? ` môn ${label}` : ''} cho sinh viên.

${source}

Phần "Đáp án" (kiến thức chuẩn):
<dap-an>
${String(answer || '').trim()}
</dap-an>

Yêu cầu:
- Mọi câu bám đúng nội dung phần Đáp án, không thêm kiến thức ngoài (trừ phương án nhiễu).
${imageRules}
- Chỉ tạo câu trắc nghiệm, số câu đủ bao quát các ý trong Đáp án: mỗi ý ít nhất một câu.
- Câu hỏi ngắn, tự đứng được, không gợi ý đáp án. Mỗi câu 4 lựa chọn, 1 đáp án đúng; phương án nhiễu là khái niệm cùng nhóm, nghe hợp lý; không dùng kiểu "Chỉ…", "không bao giờ…", "Tất cả đều đúng". Đáp án có từ 3 ý trở lên thì có câu tổ hợp 4 mệnh đề (1)–(4), lựa chọn là các tổ hợp như "(1), (2) và (3)".
- Giải thích của câu trắc nghiệm: 1–2 câu nói vì sao đáp án đúng.
- Không ghi "theo đáp án", "theo ảnh", "theo bài"; không dùng chữ đậm; viết đúng chính tả tiếng Việt.

${PRACTICE_FORMAT}`;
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
      ? normalizeCard({ type: 'mcq', question: plainBold(item.question), choices: (Array.isArray(item.choices) ? item.choices : []).map(plainBold).slice(0, MCQ_CHOICES - 1), correct: Number(item.correct) || 0, explanation: plainBold(item.explanation) })
      : normalizeCard({ type: 'flip', front: plainBold(item?.front), back: plainBold(item?.back) });
    if (card.type !== 'mcq') continue; // chỉ nhận trắc nghiệm (anh dặn 2026-12-06)
    if (!validateCard(card)) out.push({ card, withImage: item?.image === true });
  }
  if (!out.length) throw new Error('Claude không trả về câu hỏi hợp lệ nào.');
  return out;
}

// Gắn mã ảnh (ankiImages) vào câu: trắc nghiệm ở câu hỏi, thẻ lật ở mặt trước.
export const withImage = (card, imageId) => (card.type === 'mcq' ? { ...card, image: imageId } : { ...card, frontImage: imageId });
export const cardImage = card => (card?.type === 'mcq' ? card.image : card?.frontImage) || '';

// Câu đưa vào làm bài: chỉ trắc nghiệm; Giải phẫu thì thêm điều kiện phải có ảnh.
export const quizItems = (list, topic) => list.filter(item => item.card?.type === 'mcq' && (!isAnatomyTopic(topic) || cardImage(item.card)));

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
