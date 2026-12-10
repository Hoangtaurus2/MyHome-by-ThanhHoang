// Bảng xếp hạng hằng đêm (0.6.53): đọc lịch học của User/Member đang hoạt động, ghi 1 tài liệu shared/leaderboard.
// Mỗi người đọc tối đa 3–4 tài liệu (lịch học các năm cần, bản lưu lửa, chống gian lận). Web chỉ đọc shared/leaderboard (1 lượt).
import { BOARD_ROLES, boardEntry, buildBoard, cleanSnapshot, previousDay } from './fire-rules.js';

// Ngày hôm nay theo giờ Việt Nam.
export const vnToday = (now = new Date()) => new Date(now.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);

export async function buildLeaderboard(db, now = new Date()) {
  const day = previousDay(vnToday(now));
  const users = await db.collection('users').where('role', 'in', BOARD_ROLES).get();
  const entries = [];
  for (const user of users.docs) {
    const data = user.data();
    if (data.status !== 'active') continue;
    const ref = user.ref;
    const [fireDoc, guardDoc] = await Promise.all([ref.collection('ankiStats').doc('fire').get(), ref.collection('guard').doc('strikes').get()]);
    const snapshot = cleanSnapshot(fireDoc.data());
    const years = [];
    for (let year = Math.min(Number(snapshot.day.slice(0, 4)), Number(day.slice(0, 4))); year <= Number(day.slice(0, 4)) + 1; year += 1) years.push(String(year));
    const yearDocs = await Promise.all(years.map(year => ref.collection('ankiActivity').doc(year).get()));
    const days = Object.assign({}, ...yearDocs.map(doc => doc.data()?.days || {}));
    entries.push(boardEntry({ name: data.displayName, days, snapshot: fireDoc.data() || null, penaltyDay: guardDoc.data()?.penaltyDay || '' }, day));
  }
  return buildBoard(entries, day);
}
