// Ba dạng thẻ của Anki trên web: trắc nghiệm 5 lựa chọn, thẻ lật, che ảnh.
// Một thẻ có thể sinh nhiều câu hỏi (item): thẻ lật có chiều ngược, che ảnh thì mỗi ô che là một câu.
// Không phụ thuộc Firebase để kiểm thử được.

// Admin/Mod soạn thẻ; Member/Mod/Admin học. User, Guest chỉ thấy biểu tượng.
export const ANKI_EDITOR_ROLES = ['admin', 'mod'];
export const ANKI_STUDY_ROLES = ['admin', 'mod', 'member'];
export const canEditAnki = role => ANKI_EDITOR_ROLES.includes(role);
export const canStudyAnki = role => ANKI_STUDY_ROLES.includes(role);

export const CARD_TYPES = ['mcq', 'flip', 'occlusion'];
export const CARD_TYPE_LABELS = { mcq: 'Trắc nghiệm', flip: 'Thẻ lật', occlusion: 'Che ảnh' };
export const MCQ_CHOICES = 5;
export const CHOICE_LETTERS = ['A', 'B', 'C', 'D', 'E'];
export const MAX_TEXT = 2000;
const MAX_MASKS = 40;

const text = (value, max = MAX_TEXT) => String(value ?? '').replace(/\r\n/g, '\n').trim().slice(0, max);
const percent = value => Math.round(Math.min(100, Math.max(0, Number(value) || 0)) * 100) / 100;
const imageId = value => /^[A-Za-z0-9_-]{6,64}$/.test(String(value || '')) ? String(value) : '';

export function newId(length = 10) {
  const alphabet = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, byte => alphabet[byte % alphabet.length]).join('');
}

// Một bộ thẻ cho mỗi buổi: cùng khoá với link tài nguyên của buổi (học phần + giảng viên + ngày-giờ).
export const deckIdFor = (courseId, lecturerId, slug) => `${courseId}__${lecturerId}__${slug}`;
export const progressGroupFor = (courseId, lecturerId) => `${courseId}__${lecturerId}`;

export function emptyCard(type = 'flip') {
  const id = newId();
  if (type === 'mcq') return { id, type, question: '', choices: Array(MCQ_CHOICES).fill(''), correct: 0, explanation: '', image: '', keepOrder: false };
  if (type === 'occlusion') return { id, type, title: '', image: '', masks: [], mode: 'all' };
  return { id, type: 'flip', front: '', back: '', frontImage: '', backImage: '', reverse: false };
}

// Làm sạch dữ liệu trước khi lưu (và khi đọc từ database/sao lưu).
export function normalizeCard(card = {}) {
  const id = /^[A-Za-z0-9_-]{4,40}$/.test(String(card.id || '')) ? String(card.id) : newId();
  if (card.type === 'mcq') {
    const choices = Array.from({ length: MCQ_CHOICES }, (_, index) => text(card.choices?.[index], 500));
    const correct = Number.isInteger(Number(card.correct)) ? Math.min(MCQ_CHOICES - 1, Math.max(0, Number(card.correct))) : 0;
    return { id, type: 'mcq', question: text(card.question), choices, correct, explanation: text(card.explanation), image: imageId(card.image), keepOrder: card.keepOrder === true };
  }
  if (card.type === 'occlusion') {
    const masks = (Array.isArray(card.masks) ? card.masks : []).slice(0, MAX_MASKS).map(mask => ({
      id: /^[A-Za-z0-9_-]{2,20}$/.test(String(mask?.id || '')) ? String(mask.id) : newId(6),
      x: percent(mask?.x), y: percent(mask?.y), w: percent(mask?.w), h: percent(mask?.h),
      label: text(mask?.label, 200)
    })).filter(mask => mask.w > 0 && mask.h > 0);
    return { id, type: 'occlusion', title: text(card.title, 300), image: imageId(card.image), masks, mode: card.mode === 'one' ? 'one' : 'all' };
  }
  return { id, type: 'flip', front: text(card.front), back: text(card.back), frontImage: imageId(card.frontImage), backImage: imageId(card.backImage), reverse: card.reverse === true };
}

// Trả về câu báo lỗi (tiếng Việt) nếu thẻ chưa đủ để lưu, hoặc '' nếu được.
export function validateCard(card) {
  const value = normalizeCard(card);
  if (value.type === 'mcq') {
    if (!value.question && !value.image) return 'Nhập câu hỏi.';
    const missing = value.choices.findIndex(choice => !choice);
    if (missing >= 0) return `Nhập đủ 5 lựa chọn (còn thiếu ${CHOICE_LETTERS[missing]}).`;
    if (new Set(value.choices.map(choice => choice.toLocaleLowerCase('vi'))).size < MCQ_CHOICES) return 'Hai lựa chọn đang trùng nhau.';
    return '';
  }
  if (value.type === 'occlusion') {
    if (!value.image) return 'Chọn ảnh để che.';
    if (!value.masks.length) return 'Kéo chuột trên ảnh để vẽ ít nhất một ô che.';
    const missing = value.masks.findIndex(mask => !mask.label);
    if (missing >= 0) return `Nhập đáp án cho ô ${missing + 1}.`;
    return '';
  }
  if (!value.front && !value.frontImage) return 'Nhập mặt trước.';
  if (!value.back && !value.backImage) return 'Nhập mặt sau.';
  return '';
}

// Danh sách câu hỏi của một thẻ.
export function cardItems(card) {
  if (card.type === 'occlusion') return (card.masks || []).map(mask => ({ itemId: `${card.id}:${mask.id}`, cardId: card.id, maskId: mask.id }));
  if (card.type === 'flip' && card.reverse) return [{ itemId: card.id, cardId: card.id }, { itemId: `${card.id}:r`, cardId: card.id, reverse: true }];
  return [{ itemId: card.id, cardId: card.id }];
}

export const deckItemIds = cards => (cards || []).flatMap(card => cardItems(card).map(item => item.itemId));

// Tìm thẻ và phần thông tin của một câu hỏi theo itemId.
export function resolveItem(cards, itemId) {
  const [cardId, part] = String(itemId).split(':');
  const card = (cards || []).find(item => item.id === cardId);
  if (!card) return null;
  if (card.type === 'occlusion') {
    const mask = card.masks.find(item => item.id === part);
    return mask ? { card, mask, itemId } : null;
  }
  if (part === 'r') return card.type === 'flip' && card.reverse ? { card, reverse: true, itemId } : null;
  return { card, itemId };
}

// Xáo thứ tự 5 lựa chọn (trừ khi soạn thẻ yêu cầu giữ nguyên, ví dụ "Tất cả đều đúng").
export function choiceOrder(card, random = Math.random) {
  const order = Array.from({ length: MCQ_CHOICES }, (_, index) => index);
  if (card.keepOrder) return order;
  for (let index = order.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [order[index], order[swap]] = [order[swap], order[index]];
  }
  return order;
}

// Đoạn văn ngắn hiện trong danh sách thẻ của trình soạn.
export function cardPreview(card) {
  const line = value => String(value || '').split('\n')[0];
  if (card.type === 'mcq') return line(card.question) || 'Câu hỏi có ảnh';
  if (card.type === 'occlusion') return line(card.title) || `Ảnh che · ${card.masks?.length || 0} ô`;
  return line(card.front) || 'Mặt trước có ảnh';
}

export const cardImages = card => [card.image, card.frontImage, card.backImage].filter(Boolean);
