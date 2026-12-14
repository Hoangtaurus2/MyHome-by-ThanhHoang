// Ẩn / Xoá thẻ của riêng từng người khi học (anh chốt 2026-12-14, 0.6.71).
//   Ẩn: thẻ biến mất khỏi bộ thẻ của người đó, hiện lại được ở Cài đặt bộ thẻ.
//   Xoá (Member): thẻ biến mất khỏi bộ thẻ của người đó + gửi yêu cầu cho Admin/Mod.
//     Admin/Mod đồng ý: thẻ ẩn khỏi bộ thẻ chung. Từ chối: bộ thẻ chung giữ nguyên, chỉ người yêu cầu không thấy.
//   Admin/Mod bấm Xoá: ẩn thẳng khỏi bộ thẻ chung (trình soạn thẻ có nút "Hiện lại thẻ").
// Dữ liệu: hidden[deckId] = { cardId: 'hidden' | 'deleted' } (users/{uid}/ankiHidden/{deckId}).

export const cardIdOf = itemId => String(itemId).split(':')[0];

// Bỏ các câu hỏi thuộc thẻ đã Ẩn / Xoá của người học.
export function withoutHidden(itemIds, cards = {}) {
  if (!cards || !Object.keys(cards).length) return itemIds;
  return itemIds.filter(itemId => !cards[cardIdOf(itemId)]);
}

// Số thẻ đang Ẩn (không tính thẻ đã Xoá) trong các bộ thẻ.
export const hiddenCount = (hidden = {}, deckIds = []) => deckIds.reduce((sum, deckId) =>
  sum + Object.values(hidden?.[deckId] || {}).filter(kind => kind === 'hidden').length, 0);

// Bỏ mọi câu hỏi của một thẻ khỏi hàng đợi (thẻ lật hai chiều, thẻ che ảnh nhiều ô dùng chung mã thẻ).
export function dropCardFromQueue(queue, deckId, cardId) {
  const keep = entry => !(entry.deckId === deckId && cardIdOf(entry.itemId) === cardId);
  return { main: queue.main.filter(keep), learning: queue.learning.filter(keep) };
}

// Bảng phím tắt màn học thẻ (hiện khi bật bóng đèn).
export const STUDY_SHORTCUTS = [
  ['Space · Enter · →', 'Hiện đáp án; đã hiện thì chấm Được'],
  ['1 · 2 · 3 · 4', 'Chấm Lại · Khó · Được · Dễ (sau khi hiện đáp án)'],
  ['↓ · ↑', 'Chấm Lại · Dễ'],
  ['←', 'Quay lại thẻ vừa chấm']
];
