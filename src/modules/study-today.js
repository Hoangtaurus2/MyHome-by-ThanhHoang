// Cầu nối nhỏ giữa Phòng học và menu Tài khoản: Phòng học báo số liệu học (kể cả phần chưa kịp lưu lên tài khoản)
// để mục Lịch sử hiện đúng số ngay, không phải đọc lại database.
let provider = null;

// fn(uid) → { 'YYYY-MM-DD': { cards, seconds, decks: [deckId] } } hoặc null nếu chưa có số liệu của tài khoản đó.
export function setStudyActivityProvider(fn) { provider = typeof fn === 'function' ? fn : null; }
export function studyActivityFor(uid) {
  try { return uid && provider ? provider(uid) : null; } catch { return null; }
}

// Gộp danh sách bộ thẻ (không trùng).
export const unionDecks = (...lists) => [...new Set(lists.flatMap(list => Array.isArray(list) ? list.filter(item => typeof item === 'string') : []))];
