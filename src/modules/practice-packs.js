// Gói câu hỏi Phòng tập theo chương (anh chốt 2026-12-09): giảm lượt đọc Firebase.
//   practiceAdminPacks/{packId} = { version, questions: { [mã câu]: { topic, title?, hidden?, card } } } — đủ đáp án, chỉ Admin (0.7.4).
//   practicePacks/{packId} = bản công khai không có đáp án, lựa chọn xếp lại (functions/src/practice-pack-strip.js). Gói cũ chưa có
//     format thì vẫn còn đáp án: web đọc được (item.answer), lịch đêm tự đổi.
//     packId: bộ + chương ("netter1", "grays8"); câu không thuộc bộ nào gom theo mục ("t-anatomy").
//   shared/practiceIndex = { packs: { [packId]: { version, topics, total } }, images: { [mã ảnh]: 1 } } (xem packSummary)
//     images: ảnh đã nằm ở Storage (practice/<mã ảnh>), ảnh chưa có thì vẫn đọc ở ankiImages như cũ.
// Mở Phòng tập chỉ đọc mục lục (1 lượt); bấm Sẵn sàng đọc các gói đã chọn, gói máy đã nhớ và chưa đổi thì không đọc lại.
// practiceQuestions/{id} vẫn là bản gốc từng câu (Admin sửa, sao lưu); mỗi lần sửa thì gói của câu đó cập nhật theo.
// Không phụ thuộc Firebase để kiểm thử được.
import { normalizeCard } from './anki-cards.js';
import { PRACTICE_DECKS, PRACTICE_TOPICS, cardImage, chapterName, isAnatomyTopic, questionSource, topicKeys } from './practice-questions.js';
import { PACK_MAX_KB, PACK_WARN_KB, answerText, docKb, isPublicPack } from '../../functions/src/practice-pack-strip.js';

export const packIdOf = (id, topic) => {
  const source = questionSource(id);
  return source ? `${source.deck}${source.chapter}` : `t-${topic}`;
};
// Gói → bộ, chương (gói theo mục thì là bộ "other", chương 0).
export function packSource(packId) {
  const match = String(packId || '').match(/^([a-z]+?)(\d+)$/);
  return match && PRACTICE_DECKS[match[1]] ? { deck: match[1], chapter: Number(match[2]) } : { deck: 'other', chapter: 0 };
}

// Thẻ gọn: bỏ ô trống / false cho gói nhẹ (chương 8 Gray's 1.039 câu ≈ 500 KB, giới hạn một mục Firebase là 1 MB).
export function compactCard(card) {
  const value = normalizeCard(card);
  const out = {};
  for (const [key, field] of Object.entries(value)) {
    if (field === '' || field === false || field === null || field === undefined) continue;
    out[key] = Array.isArray(field) ? [...field] : field;
  }
  return out;
}
export const packEntry = item => ({
  topic: String(item.topic || ''),
  ...(item.title ? { title: String(item.title) } : {}),
  ...(item.hidden === true ? { hidden: true } : {}),
  card: compactCard(item.card)
});
// Gói đọc về → danh sách câu như practiceQuestions: [{ id, topic, title, hidden, card, answer }].
// answer: chữ của đáp án đúng nếu gói có đáp án (bản Admin, gói cũ); gói công khai thì '' (hỏi practiceAnswers),
// lúc đó card.correct chỉ là số mặc định, không dùng.
export const packItems = pack => {
  const hasAnswers = !isPublicPack(pack);
  return Object.entries(pack?.questions || {}).map(([id, entry]) => {
    const card = normalizeCard(entry?.card);
    return { id, topic: String(entry?.topic || ''), title: String(entry?.title || ''), hidden: entry?.hidden === true, card, answer: hasAnswers ? answerText(card) : '' };
  });
};

// Câu ra khi làm bài: không ẩn, trắc nghiệm; Giải phẫu thì phải có ảnh (giống quizItems).
const playable = entry => entry && entry.hidden !== true && entry.card?.type === 'mcq' && (!isAnatomyTopic(entry.topic) || Boolean(cardImage(entry.card)));
// Dòng mục lục của một gói: topics = số câu làm bài được theo từng mục (hiện danh sách chương mà không phải tải gói),
// total = số câu kể cả câu ẩn (trang Admin biết gói nào có câu của mục).
// images = số hình khác nhau của các câu làm bài được, theo mục (màn chọn chương ghi "54 hình · 216 câu hỏi", anh dặn 2026-12-10).
export function packSummary(questions = {}, version = 0) {
  const topics = {}, total = {}, seen = {};
  for (const entry of Object.values(questions)) {
    total[entry.topic] = (total[entry.topic] || 0) + 1;
    if (!playable(entry)) continue;
    topics[entry.topic] = (topics[entry.topic] || 0) + 1;
    const image = cardImage(entry.card);
    if (image) (seen[entry.topic] ||= new Set()).add(image);
  }
  const images = Object.fromEntries(Object.entries(seen).map(([topic, set]) => [topic, set.size]));
  // kb: cỡ ước lượng của bản đủ đáp án (bản lớn hơn), Admin thấy dòng nhắc khi gần chạm 1 MB (0.7.4).
  return { version, topics, total, images, kb: docKb('practiceAdminPacks/xxxxxxxxxx', { version, questions }) };
}

// Danh sách câu (đọc từ practiceQuestions) → { packId: { questions } }.
export function buildPacks(list) {
  const packs = {};
  for (const item of list) {
    if (!item?.id || !item.card) continue;
    const packId = packIdOf(item.id, item.topic);
    (packs[packId] ||= { questions: {} }).questions[item.id] = packEntry(item);
  }
  return packs;
}

// Mục lục → { bộ: { chương: số câu } } của một mục (gồm mục con), thứ tự Netter, Gray's, …, Khác.
export function topicChapters(index, topic) {
  const keys = topicKeys(topic);
  const out = {};
  for (const [packId, pack] of Object.entries(index?.packs || {})) {
    const count = keys.reduce((sum, key) => sum + (Number(pack?.topics?.[key]) || 0), 0);
    if (!count) continue;
    const { deck, chapter } = packSource(packId);
    const chapters = (out[deck] ||= {});
    chapters[chapter] = (chapters[chapter] || 0) + count;
  }
  const order = Object.keys(PRACTICE_DECKS);
  const rank = deck => (order.includes(deck) ? order.indexOf(deck) : order.length);
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => rank(a) - rank(b)));
}
// Mục lục → { bộ: { chương: số hình } }. Mục lục cũ chưa có số hình thì trả {} (bấm "Đóng gói lại câu hỏi" là có).
export function topicImages(index, topic) {
  const keys = topicKeys(topic);
  const out = {};
  for (const [packId, pack] of Object.entries(index?.packs || {})) {
    if (!pack?.images) continue;
    const count = keys.reduce((sum, key) => sum + (Number(pack.images[key]) || 0), 0);
    if (!count) continue;
    const { deck, chapter } = packSource(packId);
    (out[deck] ||= {})[chapter] = ((out[deck] ||= {})[chapter] || 0) + count;
  }
  return out;
}
// Các gói cần tải cho bộ + chương đã tick (bộ Khác: các gói theo mục). all = true: mọi gói của mục (trang Admin).
export function topicPacks(index, topic, deck = '', chapters = [], { all = false } = {}) {
  const keys = topicKeys(topic);
  const wanted = new Set(chapters.map(Number));
  return Object.entries(index?.packs || {}).filter(([packId, pack]) => {
    const source = packSource(packId);
    if (all) return keys.some(key => Number(pack?.total?.[key]) > 0);
    if (!keys.some(key => Number(pack?.topics?.[key]) > 0)) return false;
    return source.deck === deck && (deck === 'other' || wanted.has(source.chapter));
  }).map(([packId]) => packId);
}

// Ảnh cần tải trước (ý anh 2026-12-09): ảnh câu đang học và 2 câu kế tiếp, không tải cả chương.
export function aheadImages(list, at, ahead = 2) {
  const out = [];
  for (let index = at; index < Math.min(list.length, at + ahead + 1); index += 1) {
    const image = cardImage(list[index]?.card);
    if (image && !out.includes(image)) out.push(image);
  }
  return out;
}

// Gói lớn cần nhắc Admin (0.7.4, mục 11): một tài liệu Firestore tối đa 1 MiB, gói vượt mức thì không lưu được câu mới vào chương đó.
// Trả về các dòng nhắc "Gray's · chương 8. Đầu và cổ: khoảng 850 KB / tối đa 1.024 KB", gói lớn trước.
const kbText = value => Number(value).toLocaleString('vi-VN');
export function packLabel(packId) {
  const { deck, chapter } = packSource(packId);
  if (deck !== 'other') return `${PRACTICE_DECKS[deck].name} · chương ${chapter}. ${chapterName(deck, chapter)}`;
  const topic = String(packId).replace(/^t-/, '');
  return `Mục ${PRACTICE_TOPICS[topic] || topic}`;
}
export function bigPackNotes(index, warnKb = PACK_WARN_KB) {
  return Object.entries(index?.packs || {}).map(([packId, pack]) => ({ packId, kb: Number(pack?.kb) || 0 }))
    .filter(item => item.kb > warnKb).sort((a, b) => b.kb - a.kb)
    .map(item => `${packLabel(item.packId)}: khoảng ${kbText(item.kb)} KB / tối đa ${kbText(PACK_MAX_KB)} KB`);
}
