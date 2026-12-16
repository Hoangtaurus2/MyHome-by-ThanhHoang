// Ba dạng thẻ của Anki trên web: trắc nghiệm 5 lựa chọn, thẻ lật, che ảnh.
// Một thẻ có thể sinh nhiều câu hỏi (item): thẻ lật có chiều ngược, che ảnh thì mỗi ô che là một câu.
// Không phụ thuộc Firebase để kiểm thử được.

// Admin/Mod soạn thẻ; Member/Mod/Admin học, User học thử một số thẻ mỗi ngày (trial-usage.js),
// Guest chỉ học thử 20 câu đầu mỗi bài (10 trước 0.6.53) (bản xem trước ankiPreviews, không đọc được cả bộ thẻ).
// Bản xem trước còn có thêm câu hỏi (không đáp án) của tối đa 300 thẻ để Guest thấy kết quả Tra cứu.
// Member tự sửa thẻ cho riêng mình và gửi đề xuất.
import { stripFormat } from './anki-format.js';

export const ANKI_EDITOR_ROLES = ['admin', 'mod'];
export const ANKI_STUDY_ROLES = ['admin', 'mod', 'member', 'user', 'guest'];
export const PREVIEW_ITEMS = 20;
export const PREVIEW_SEARCH_CARDS = 300;
export const isPreviewRole = role => role === 'guest';
export const canEditAnki = role => ANKI_EDITOR_ROLES.includes(role);
export const canStudyAnki = role => ANKI_STUDY_ROLES.includes(role);
export const canProposeAnki = role => role === 'member';
// Mod thêm, sửa, ẩn thẻ và duyệt đề xuất của Member, nhưng không xoá: chỉ Admin xoá thẻ, xoá ảnh, xem và khôi phục lịch sử.
export const canReviewAnki = role => ANKI_EDITOR_ROLES.includes(role);
export const canDeleteAnki = role => role === 'admin';

export const CARD_TYPES = ['mcq', 'flip', 'occlusion'];
export const CARD_TYPE_LABELS = { mcq: 'Trắc nghiệm', flip: 'Thẻ lật', occlusion: 'Che ảnh' };
export const MCQ_CHOICES = 5;
export const MIN_MCQ_CHOICES = 4;
// Các lựa chọn có chữ (bỏ ô E trống của đề 4 lựa chọn).
export const filledChoices = card => (card.choices || []).map((_, index) => index).filter(index => card.choices[index]);
// Câu Đúng/Sai: đúng 2 lựa chọn "Đúng", "Sai" (có thể kèm ".." khi Claude chọn đáp án), các ô sau trống.
export const isTrueFalseCard = card => /^đúng\.*$/iu.test(String(card?.choices?.[0] || '').trim()) && /^sai\.*$/iu.test(String(card?.choices?.[1] || '').trim()) && !(card?.choices || []).slice(2).some(Boolean);
export const CHOICE_LETTERS = ['A', 'B', 'C', 'D', 'E'];
export const MAX_TEXT = 2000;
const MAX_MASKS = 40;

// Bỏ dòng trống đầu/cuối nhưng giữ thụt lề của dòng đầu.
const text = (value, max = MAX_TEXT) => String(value ?? '').replace(/\r\n/g, '\n').replace(/^(\s*\n)+/, '').trimEnd().slice(0, max);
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

// Chuyển bộ thẻ sang bài khác trong buổi (bài đích có bộ thẻ thì hai bộ đổi chỗ).
//   Đổi chỗ hai mục theo khoá (slug trong tiến độ học): trả về { khoá: giá trị | undefined = xoá }, không có gì thì null.
export function swapEntries(map, fromKey, toKey) {
  const from = map?.[fromKey];
  const to = map?.[toKey];
  if (from === undefined && to === undefined) return null;
  return { [toKey]: from, [fromKey]: to };
}
// Phiên bản sau khi chuyển: lớn hơn mọi bản cũ ở cả hai chỗ, để máy nào còn nhớ bộ thẻ cũ ở chỗ đó cũng phải tải lại.
export const movedDeckVersion = (...versions) => Math.max(0, ...versions.map(value => Number(value) || 0)) + 1;

export function emptyCard(type = 'flip') {
  const id = newId();
  if (type === 'mcq') return { id, type, question: '', choices: Array(MCQ_CHOICES).fill(''), correct: 0, explanation: '', image: '', explanationImage: '', explanationImage2: '', keepOrder: false };
  if (type === 'occlusion') return { id, type, title: '', image: '', masks: [], mode: 'all' };
  return { id, type: 'flip', front: '', back: '', frontImage: '', backImage: '', reverse: false };
}

// Làm sạch dữ liệu trước khi lưu (và khi đọc từ database/sao lưu). Thẻ bị ẩn giữ cờ hidden: true.
export function normalizeCard(card = {}) {
  const value = normalizeCardBody(card);
  return card?.hidden === true ? { ...value, hidden: true } : value;
}

function normalizeCardBody(card = {}) {
  const id = /^[A-Za-z0-9_-]{4,40}$/.test(String(card.id || '')) ? String(card.id) : newId();
  if (card.type === 'mcq') {
    const choices = Array.from({ length: MCQ_CHOICES }, (_, index) => text(card.choices?.[index], 500));
    const correct = Number.isInteger(Number(card.correct)) ? Math.min(MCQ_CHOICES - 1, Math.max(0, Number(card.correct))) : 0;
    return { id, type: 'mcq', question: text(card.question), choices, correct, explanation: text(card.explanation), image: imageId(card.image), explanationImage: imageId(card.explanationImage), explanationImage2: imageId(card.explanationImage2), keepOrder: card.keepOrder === true };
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
    // A–D bắt buộc, E để trống được (đề 4 lựa chọn). Câu Đúng/Sai (0.6.75) chỉ có A. Đúng, B. Sai.
    const trueFalse = isTrueFalseCard(value);
    const missing = trueFalse ? -1 : value.choices.slice(0, MIN_MCQ_CHOICES).findIndex(choice => !choice);
    if (missing >= 0) return `Nhập đủ lựa chọn A–D (còn thiếu ${CHOICE_LETTERS[missing]}).`;
    if (!value.choices[value.correct]) return 'Đáp án đúng đang là lựa chọn trống.';
    const filled = value.choices.filter(Boolean);
    if (new Set(filled.map(choice => choice.toLocaleLowerCase('vi'))).size < filled.length) return 'Hai lựa chọn đang trùng nhau.';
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

// Danh sách câu hỏi của một thẻ. Thẻ bị ẩn không sinh câu hỏi nào.
export function cardItems(card) {
  if (card.hidden) return [];
  if (card.type === 'occlusion') return (card.masks || []).map(mask => ({ itemId: `${card.id}:${mask.id}`, cardId: card.id, maskId: mask.id }));
  if (card.type === 'flip' && card.reverse) return [{ itemId: card.id, cardId: card.id }, { itemId: `${card.id}:r`, cardId: card.id, reverse: true }];
  return [{ itemId: card.id, cardId: card.id }];
}

export const deckItemIds = cards => (cards || []).flatMap(card => cardItems(card).map(item => item.itemId));
// Bản xem trước cho Guest: PREVIEW_ITEMS câu đầu của bộ thẻ (đủ đáp án, để học thử)
// + câu hỏi không đáp án của các thẻ tiếp theo (chỉ để hiện kết quả Tra cứu), tổng cộng tối đa PREVIEW_SEARCH_CARDS thẻ.
export function deckPreview(cards) {
  const itemIds = deckItemIds(cards).slice(0, PREVIEW_ITEMS);
  const cardIds = new Set(itemIds.map(itemId => String(itemId).split(':')[0]));
  const visible = (cards || []).filter(card => !card.hidden);
  const study = visible.filter(card => cardIds.has(card.id));
  const extra = visible.filter(card => !cardIds.has(card.id)).slice(0, Math.max(0, PREVIEW_SEARCH_CARDS - study.length)).map(questionOnlyCard);
  return { itemIds, cards: [...study, ...extra] };
}

// Tìm thẻ và phần thông tin của một câu hỏi theo itemId.
export function resolveItem(cards, itemId) {
  const [cardId, part] = String(itemId).split(':');
  const card = (cards || []).find(item => item.id === cardId);
  if (!card || card.hidden) return null;
  if (card.type === 'occlusion') {
    const mask = card.masks.find(item => item.id === part);
    return mask ? { card, mask, itemId } : null;
  }
  if (part === 'r') return card.type === 'flip' && card.reverse ? { card, reverse: true, itemId } : null;
  return { card, itemId };
}

// Thứ tự lựa chọn khi học. Lần đầu gặp thẻ (seen = false): giữ thứ tự A–E như lúc soạn.
//   Gặp lại: xáo ngẫu nhiên mỗi lần, luôn khác thứ tự gốc. Soạn thẻ chọn "giữ nguyên" (ví dụ "Tất cả đều đúng") thì không xáo.
//   Chỉ đổi cách hiện, không đổi dữ liệu thẻ: đáp án đúng, bản dịch, gợi ý vẫn đi theo chỉ số gốc của lựa chọn.
export function choiceOrder(card, random = Math.random, seen = true) {
  const order = filledChoices(card);
  if (card.keepOrder || !seen) return order;
  const original = order.join();
  for (let index = order.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [order[index], order[swap]] = [order[swap], order[index]];
  }
  if (order.length > 1 && order.join() === original) order.push(order.shift());
  return order;
}

// Đoạn văn ngắn hiện trong danh sách thẻ của trình soạn.
export function cardPreview(card) {
  const line = value => stripFormat(String(value || '').trim().split('\n')[0]);
  if (card.type === 'mcq') return line(card.question) || 'Câu hỏi có ảnh';
  if (card.type === 'occlusion') return line(card.title) || `Ảnh che · ${card.masks?.length || 0} ô`;
  return line(card.front) || 'Mặt trước có ảnh';
}

export const cardImages = card => [card.image, card.explanationImage, card.explanationImage2, card.frontImage, card.backImage].filter(Boolean);

// Dán ảnh (Cmd/Ctrl+V) vào ô chữ nào thì ảnh gắn vào phần đó của thẻ.
// Ô Giải thích nhận tối đa 2 ảnh (anh dặn 2026-11-29); các ô khác 1 ảnh.
const PASTE_IMAGE_FIELDS = { mcq: { question: ['image'], explanation: ['explanationImage', 'explanationImage2'] }, flip: { front: ['frontImage'], back: ['backImage'] } };
export const pasteImageSlots = (type, fieldName) => PASTE_IMAGE_FIELDS[type]?.[fieldName] || [];
export const pasteImageField = (type, fieldName) => pasteImageSlots(type, fieldName)[0] || '';
// Dán thêm ảnh: vào chỗ còn trống đầu tiên; đầy rồi thì thay ảnh cuối.
export const pasteImageTarget = (slots, valueOf) => slots.find(name => !valueOf(name)) || slots.at(-1) || '';

// ---------- Member sửa thẻ khi đang học ----------
// Chỉ sửa phần chữ (ảnh, ô che, chiều ngược giữ nguyên) để các câu hỏi và tiến độ học không đổi.
export function cardEditFields(card) {
  if (card.type === 'mcq') return [
    { name: 'question', label: 'Câu hỏi', value: card.question, multiline: true },
    ...card.choices.map((choice, index) => ({ name: `choice${index}`, label: `Lựa chọn ${CHOICE_LETTERS[index]}`, value: choice })),
    { name: 'correct', label: 'Đáp án đúng', value: String(card.correct), options: CHOICE_LETTERS },
    { name: 'explanation', label: 'Giải thích', value: card.explanation, multiline: true }
  ];
  if (card.type === 'occlusion') return [
    { name: 'title', label: 'Tiêu đề', value: card.title, multiline: true },
    ...card.masks.map((mask, index) => ({ name: `mask${index}`, label: `Ô ${index + 1}`, value: mask.label }))
  ];
  return [{ name: 'front', label: 'Mặt trước', value: card.front, multiline: true }, { name: 'back', label: 'Mặt sau', value: card.back, multiline: true }];
}

export function applyCardFields(card, values = {}) {
  const pick = (name, fallback) => (name in values ? values[name] : fallback);
  if (card.type === 'mcq') return normalizeCard({ ...card, question: pick('question', card.question), choices: card.choices.map((choice, index) => pick(`choice${index}`, choice)), correct: Number(pick('correct', card.correct)), explanation: pick('explanation', card.explanation), image: pick('image', card.image), explanationImage: pick('explanationImage', card.explanationImage), explanationImage2: pick('explanationImage2', card.explanationImage2) });
  if (card.type === 'occlusion') return normalizeCard({ ...card, title: pick('title', card.title), masks: card.masks.map((mask, index) => ({ ...mask, label: pick(`mask${index}`, mask.label) })) });
  return normalizeCard({ ...card, front: pick('front', card.front), back: pick('back', card.back), frontImage: pick('frontImage', card.frontImage), backImage: pick('backImage', card.backImage) });
}

const sameCard = (a, b) => JSON.stringify(normalizeCard(a)) === JSON.stringify(normalizeCard(b));

// Bản sửa riêng của Member: edits[cardId] = { base, card }. Chỉ dùng khi thẻ gốc vẫn như lúc sửa;
// Admin đã đồng ý (hoặc tự sửa thẻ) thì thẻ gốc đổi → dùng thẻ gốc.
export function applyCardEdits(cards, edits = {}) {
  return (cards || []).map(card => {
    const edit = edits?.[card.id];
    return edit?.base && edit.card && sameCard(card, edit.base) ? normalizeCard({ ...edit.card, id: card.id, type: card.type }) : card;
  });
}

const IMAGE_LABELS = { image: 'Ảnh câu hỏi', explanationImage: 'Ảnh giải thích', explanationImage2: 'Ảnh giải thích 2', frontImage: 'Ảnh mặt trước', backImage: 'Ảnh mặt sau' };
// Ảnh đổi / thêm / bỏ: from, to là mã ảnh (image: true để hiện ảnh nhỏ thay cho chữ).
const imageChanges = (before, after) => Object.entries(IMAGE_LABELS)
  .filter(([name]) => name in after && (before[name] || '') !== (after[name] || ''))
  .map(([name, label]) => ({ label, from: before[name] || '', to: after[name] || '', image: true }));

// Các phần khác nhau giữa thẻ gốc và bản đề xuất (để Admin xem).
export function cardChanges(original, proposed) {
  const before = Object.fromEntries(cardEditFields(normalizeCard(original)).map(field => [field.name, field]));
  return cardEditFields(normalizeCard(proposed))
    .filter(field => String(before[field.name]?.value ?? '') !== String(field.value ?? ''))
    .map(field => ({ label: field.label, from: field.options ? field.options[Number(before[field.name]?.value)] : before[field.name]?.value || '', to: field.options ? field.options[Number(field.value)] : field.value }))
    .concat(imageChanges(normalizeCard(original), normalizeCard(proposed)));
}

// ---------- Trình soạn: đổi thứ tự, tìm kiếm ----------
export function moveCard(cards, fromIndex, toIndex) {
  const list = [...(cards || [])];
  if (fromIndex < 0 || fromIndex >= list.length) return list;
  const [card] = list.splice(fromIndex, 1);
  list.splice(Math.min(Math.max(0, toIndex), list.length), 0, card);
  return list;
}

// Chỉ giữ câu hỏi, bỏ đáp án (mặt sau, đáp án đúng, giải thích, nhãn ô che) — phần thêm của bản xem trước Guest.
export function questionOnlyCard(card) {
  if (card.type === 'mcq') return { ...card, correct: -1, explanation: '', explanationImage: '', explanationImage2: '' };
  if (card.type === 'occlusion') return { ...card, masks: card.masks.map(mask => ({ ...mask, label: '' })), questionOnly: true };
  return { ...card, back: '', backImage: '', reverse: false };
}

// Tìm không dấu: "co thang bung" khớp "cơ thẳng bụng".
export const searchKey = value => String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/\s+/g, ' ').trim();

const cardTexts = card => card.type === 'mcq' ? [card.question, ...card.choices, card.explanation]
  : card.type === 'occlusion' ? [card.title, ...card.masks.map(mask => mask.label)]
    : [card.front, card.back];

// Thẻ có chữ khớp, giữ thứ tự trong bộ thẻ; match = dòng chữ khớp đầu tiên (để hiện dưới câu hỏi).
export function searchCards(cards, query) {
  const needle = searchKey(query);
  if (!needle) return [];
  return (cards || []).flatMap((card, index) => {
    const lines = cardTexts(card).flatMap(text => String(text || '').split('\n')).filter(Boolean);
    const match = lines.find(line => searchKey(line).includes(needle));
    return match ? [{ card, index, match }] : [];
  });
}

// ---------- Mẫu thẻ (điền nhanh trong trình soạn) ----------
// Mẫu chỉ giữ phần chữ của một dạng thẻ; "…" là chỗ cần điền, con trỏ sẽ đặt sẵn ở đó.
export const TEMPLATE_GAP = '…';
const TEMPLATE_FIELDS = { flip: ['front', 'back'], mcq: ['question', 'choices', 'explanation'], occlusion: ['title'] };
export const DEFAULT_TEMPLATES = [
  { id: 'tpl-co', type: 'flip', name: 'Cơ: NU-BT-TK-CN', fields: { front: 'Cơ …, NU-BT-TK-CN?', back: '- NU: \n- BT: \n- TK: \n- CN: ' } },
  { id: 'tpl-chuc-nang', type: 'flip', name: 'Chức năng cơ', fields: { front: 'Chức năng cơ …?', back: '- ' } },
  { id: 'tpl-so-nan', type: 'flip', name: 'Sờ nắn cơ', fields: { front: 'Sờ nắn cơ …?', back: 'Tư thế bắt đầu: \nYêu cầu bệnh nhân: ' } },
  // Mỗi thẻ một ý: tách từ thẻ NU-BT-TK-CN để ôn từng ý.
  { id: 'tpl-nguyen-uy', type: 'flip', name: 'Cơ: nguyên ủy', fields: { front: 'Cơ …: nguyên ủy?', back: '' } },
  { id: 'tpl-bam-tan', type: 'flip', name: 'Cơ: bám tận', fields: { front: 'Cơ …: bám tận?', back: '' } },
  { id: 'tpl-than-kinh', type: 'flip', name: 'Cơ: thần kinh', fields: { front: 'Cơ …: thần kinh vận động?', back: 'TK ' } },
  { id: 'tpl-hoi-nguoc', type: 'flip', name: 'Hỏi ngược', fields: { front: 'Cơ nào …?', back: '' } },
  { id: 'tpl-so-sanh', type: 'flip', name: 'So sánh', fields: { front: '… và … khác nhau ở điểm nào?', back: '- : \n- : ' } }
];

export function cleanTemplates(value) {
  return (Array.isArray(value) ? value : []).filter(item => item && CARD_TYPES.includes(item.type) && String(item.name || '').trim()).map(item => {
    const fields = {};
    for (const name of TEMPLATE_FIELDS[item.type]) {
      if (name === 'choices') fields.choices = Array.from({ length: MCQ_CHOICES }, (_, index) => text(item.fields?.choices?.[index], 500));
      else fields[name] = String(item.fields?.[name] ?? '').slice(0, MAX_TEXT);
    }
    return { id: /^[A-Za-z0-9_-]{2,40}$/.test(String(item.id || '')) ? String(item.id) : `tpl-${newId(8)}`, type: item.type, name: String(item.name).trim().slice(0, 80), fields };
  }).slice(0, 100);
}

// Lấy phần chữ của thẻ đang soạn làm mẫu.
export function templateFromCard(card, name) {
  const fields = {};
  for (const field of TEMPLATE_FIELDS[card.type] || []) fields[field] = field === 'choices' ? [...(card.choices || [])] : String(card[field] ?? '');
  return cleanTemplates([{ id: `tpl-${newId(8)}`, type: card.type, name, fields }])[0];
}

// Điền mẫu vào thẻ đang soạn (giữ id, ảnh, ô che…).
export function applyTemplate(card, template) {
  if (!template || template.type !== card.type) return card;
  const next = { ...card };
  for (const [field, value] of Object.entries(template.fields || {})) next[field] = Array.isArray(value) ? [...value] : value;
  return next;
}
