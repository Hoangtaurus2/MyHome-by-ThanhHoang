// Gói câu hỏi Phòng tập không kèm đáp án (0.7.4, anh chốt 2026-12-22). Dùng chung cho web (practice-packs.js) và Cloud Functions
// (lịch đêm bỏ đáp án khỏi gói cũ). File này không import gì để cả hai bên dùng được.
//   practiceAdminPacks/{packId} = { version, questions: { [mã câu]: { topic, title?, hidden?, card } } }  — đủ đáp án, chỉ Admin đọc.
//   practicePacks/{packId}      = { version, format: 2, questions: { [mã câu]: { topic, title?, card } } } — ai cũng đọc, KHÔNG có đáp án:
//     chỉ câu trắc nghiệm chưa ẩn; card chỉ còn id, type, question, choices, image; bỏ correct, explanation, ảnh giải thích.
//     Lựa chọn xếp theo mã băm (mã câu + chữ), không theo thứ tự gốc: dữ liệu thật có đáp án đúng luôn ở ô A, giữ thứ tự là lộ đáp án.
//   Gói cũ (không có format) vẫn còn đáp án: web mới đọc được, lịch đêm tự đổi sang gói mới.
export const PACK_FORMAT = 2;
export const PACK_WARN_KB = 800; // Admin thấy dòng nhắc trong Cài đặt Phòng tập khi gói vượt mức này
export const PACK_MAX_KB = 1024; // giới hạn một tài liệu Firestore (1 MiB)

// FNV-1a 32 bit: chỉ để xếp thứ tự, không cần bí mật (thứ tự không phụ thuộc vị trí gốc nên không suy ra được đáp án).
export function hashText(text) {
  let hash = 0x811c9dc5;
  for (const char of String(text)) {
    hash ^= char.codePointAt(0);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

// Thứ tự lựa chọn trong gói công khai: chỉ phụ thuộc mã câu + tập chữ lựa chọn.
export function canonicalChoices(id, choices = []) {
  return choices.map(choice => String(choice ?? '')).filter(Boolean)
    .map(text => ({ text, key: hashText(`${id}\u0000${text}`) }))
    .sort((a, b) => a.key - b.key || (a.text < b.text ? -1 : a.text > b.text ? 1 : 0))
    .map(item => item.text);
}

// Một câu trong gói đủ đáp án → bản công khai (null nếu không đưa ra: câu ẩn, không phải trắc nghiệm).
export function publicEntry(id, entry) {
  const card = entry?.card || {};
  if (!entry || entry.hidden === true || card.type !== 'mcq') return null;
  return {
    topic: String(entry.topic || ''),
    ...(entry.title ? { title: String(entry.title) } : {}),
    card: {
      ...(card.id ? { id: String(card.id) } : {}),
      type: 'mcq',
      ...(card.question ? { question: String(card.question) } : {}),
      choices: canonicalChoices(id, card.choices),
      ...(card.image ? { image: String(card.image) } : {})
    }
  };
}
export function publicQuestions(questions = {}) {
  const out = {};
  for (const [id, entry] of Object.entries(questions)) {
    const value = publicEntry(id, entry);
    if (value) out[id] = value;
  }
  return out;
}
export const isPublicPack = pack => Number(pack?.format) === PACK_FORMAT;

// Đáp án đúng của một câu đủ đáp án, theo chữ lựa chọn ('' nếu không có).
export function answerText(card) {
  if (card?.type !== 'mcq' || !Array.isArray(card.choices)) return '';
  const at = Number.isInteger(Number(card.correct)) ? Number(card.correct) : 0;
  return String(card.choices[at] ?? '');
}

// Ước lượng kích thước tài liệu Firestore (byte): https://firebase.google.com/docs/firestore/storage-size
const utf8 = text => { let size = 0; for (const char of String(text)) { const code = char.codePointAt(0); size += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4; } return size; };
export function valueSize(value) {
  if (value === null || value === undefined) return 1;
  if (typeof value === 'boolean') return 1;
  if (typeof value === 'number') return 8;
  if (typeof value === 'string') return utf8(value) + 1;
  if (value instanceof Date || typeof value?.toMillis === 'function') return 8;
  if (Array.isArray(value)) return value.reduce((sum, item) => sum + valueSize(item), 0);
  if (typeof value === 'object') return Object.entries(value).reduce((sum, [key, item]) => sum + utf8(key) + 1 + valueSize(item), 0);
  return 8;
}
export const docSize = (path, data) => utf8(path) + 16 + valueSize(data) + 32;
export const docKb = (path, data) => Math.ceil(docSize(path, data) / 1024);
