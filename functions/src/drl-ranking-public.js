// Bảng xếp hạng ĐRL công khai (0.7.25): mỗi lần drlScores/{uid} đổi, máy chủ ghi lại shared/drlRanking
// { semester, rows: [{ name, total, rank }] } cho Khách xem — chỉ tên lót + tên, tổng điểm, xếp loại (không email, không mã tài khoản).
export const publicRankingRows = docs => docs
  .map(item => ({ name: String(item.name || ''), total: Number(item.total) || 0, rank: String(item.rank || '') }))
  .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'vi'));

export async function rebuildDrlRankingPublic(db, semester) {
  if (!semester) return;
  const snapshot = await db.collection('drlScores').where('semester', '==', semester).get();
  await db.doc('shared/drlRanking').set({ semester, rows: publicRankingRows(snapshot.docs.map(item => item.data())), updatedAt: new Date() });
}

// Lần chạy đêm: dựng lại theo học kì của điểm vừa ghi gần nhất (để bảng có sẵn dù đêm đó chưa ai đổi điểm).
export async function rebuildLatestDrlRankingPublic(db) {
  const latest = await db.collection('drlScores').orderBy('updatedAt', 'desc').limit(1).get();
  await rebuildDrlRankingPublic(db, latest.docs[0]?.data()?.semester || '');
}
