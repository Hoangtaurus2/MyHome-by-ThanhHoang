// Bảng xếp hạng ở Phòng khách → tab Sự kiện (0.6.53, anh chốt 2026-12-10).
// Cloud Function nightlyLeaderboard (functions/index.js) tính mỗi đêm cho ngày hôm qua và ghi 1 tài liệu shared/leaderboard;
// web đọc 1 lượt mỗi phiên, không làm mới liên tục. User và Member chung một bảng, mỗi hạng mục 10 người.
//   Tập trung = số thẻ học · Kỉ luật = số phút luyện tập (Phòng tập) · Bền bỉ = số lửa. Tên = tên lót + tên.
import { escapeHtml } from './access-policy.js';

export const BOARD_CATEGORIES = [
  { key: 'focus', title: 'Tập trung', unit: 'thẻ', hint: 'Số thẻ học trong ngày' },
  { key: 'discipline', title: 'Kỉ luật', unit: 'phút', hint: 'Số phút luyện tập trong ngày' },
  { key: 'endurance', title: 'Bền bỉ', unit: '🔥', hint: 'Số ngày giữ lửa' }
];

const dayText = day => (typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) ? `${day.slice(8, 10)}/${day.slice(5, 7)}` : '');
const initial = name => escapeHtml(String(name || '?').trim().split(/\s+/).pop()?.[0]?.toUpperCase() || '?');

export function leaderboardHtml(board, { signedIn = true, error = false } = {}) {
  const head = `<header class="panel-header"><div><span class="panel-kicker">Bảng xếp hạng</span><h3>${board?.day ? `Ngày ${dayText(board.day)}` : 'Hôm qua'}</h3></div></header>`;
  if (!signedIn) return `${head}<p class="leaderboard-empty">Đăng nhập để xem bảng xếp hạng.</p>`;
  if (error) return `${head}<p class="leaderboard-empty">Chưa tải được bảng xếp hạng.</p>`;
  if (!board) return `${head}<p class="leaderboard-empty">Bảng xếp hạng có từ ngày mai, tính mỗi đêm cho ngày hôm trước.</p>`;
  const column = ({ key, title, unit, hint }) => {
    const rows = Array.isArray(board[key]) ? board[key] : [];
    const body = rows.length
      ? `<ol>${rows.map((row, at) => `<li class="${at < 3 ? `is-top is-top-${at + 1}` : ''}"><span class="leaderboard-rank">${at + 1}</span><span class="leaderboard-avatar" aria-hidden="true">${initial(row.name)}</span><span class="leaderboard-name">${escapeHtml(row.name)}</span><b>${Number(row.value || 0).toLocaleString('vi-VN')} <small>${unit}</small></b></li>`).join('')}</ol>`
      : '<p class="leaderboard-empty">Chưa có ai.</p>';
    return `<section class="leaderboard-column" aria-label="${title}"><h4 title="${hint}">${title}</h4>${body}</section>`;
  };
  return `${head}<div class="leaderboard-grid">${BOARD_CATEGORIES.map(column).join('')}</div>`;
}

let cached = null;
// Đọc shared/leaderboard một lần mỗi phiên (đổi ngày thì đọc lại).
export async function loadLeaderboard() {
  const today = new Date().toDateString();
  if (cached?.today === today) return cached.board;
  const [{ doc, getDoc }, { db }] = await Promise.all([import('./firestore-metered.js'), import('../firebase.js')]);
  const snapshot = await getDoc(doc(db, 'shared', 'leaderboard'));
  cached = { today, board: snapshot.exists() ? snapshot.data() : null };
  return cached.board;
}
