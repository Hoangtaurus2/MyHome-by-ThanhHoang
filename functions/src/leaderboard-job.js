// Bảng xếp hạng hằng đêm (0.6.53): đọc lịch học của User/Member, ghi 1 tài liệu shared/leaderboard.
// Cùng lúc ghi mốc lửa users/{uid}/ankiStats/fire của từng người (0.7.4): web không ghi được tài liệu này nữa.
// Từ 0.7.4 số thẻ / phút từ ngày `since` lấy ở users/{uid}/studyProof (luật giới hạn theo giờ máy chủ), xem fire-rules.js.
// Mỗi người đọc khoảng 5–7 tài liệu (lịch học các năm cần, vài ngày studyProof, bản lưu lửa, chống gian lận). Web chỉ đọc shared/leaderboard (1 lượt).
import { BOARD_ROLES, advanceAnchor, boardEntry, buildBoard, cleanSnapshot, isDay, mergeProofDays, nextDay, previousDay } from './fire-rules.js';

// Ngày hôm nay theo giờ Việt Nam.
export const vnToday = (now = new Date()) => new Date(now.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);

// Ngày bắt đầu dùng studyProof: lần chạy đêm đầu tiên sau khi deploy ghi = ngày kế tiếp (giờ VN), để người đang mở web cũ
// (chưa gửi studyProof) còn một ngày tải lại mà không mất lửa. Đã có thì giữ nguyên.
export async function ensureStudyProofStart(db, now = new Date()) {
  const ref = db.doc('systemConfig/studyProof');
  const saved = (await ref.get()).data();
  if (isDay(saved?.since)) return saved.since;
  const since = nextDay(vnToday(now));
  await ref.set({ since, createdAt: now });
  return since;
}

// Các ngày studyProof cần đọc: từ max(since, mốc lửa) tới hôm nay.
async function loadProofs(ref, from, today) {
  const wanted = [];
  for (let day = from; day <= today && wanted.length < 400; day = nextDay(day)) wanted.push(day);
  const docs = await Promise.all(wanted.map(day => ref.collection('studyProof').doc(day).get()));
  return Object.fromEntries(docs.map((doc, index) => [wanted[index], doc.data()]).filter(([, value]) => value));
}

export async function buildLeaderboard(db, now = new Date(), { since = '' } = {}) {
  const today = vnToday(now);
  const day = previousDay(today);
  const users = await db.collection('users').where('role', 'in', BOARD_ROLES).get();
  const entries = [];
  for (const user of users.docs) {
    const data = user.data();
    const ref = user.ref;
    const [fireDoc, guardDoc] = await Promise.all([ref.collection('ankiStats').doc('fire').get(), ref.collection('guard').doc('strikes').get()]);
    const snapshot = cleanSnapshot(fireDoc.data());
    const years = [];
    for (let year = Math.min(Number(snapshot.day.slice(0, 4)), Number(day.slice(0, 4))); year <= Number(day.slice(0, 4)) + 1; year += 1) years.push(String(year));
    const yearDocs = await Promise.all(years.map(year => ref.collection('ankiActivity').doc(year).get()));
    const activity = Object.assign({}, ...yearDocs.map(doc => doc.data()?.days || {}));
    const proofFrom = snapshot.day > since ? snapshot.day : since;
    const days = isDay(since) && since <= today ? mergeProofDays(activity, await loadProofs(ref, proofFrom > day ? day : proofFrom, today), since) : activity;
    const penaltyDay = guardDoc.data()?.penaltyDay || '';
    // Mốc lửa: ghi cho cả tài khoản đang tạm khoá, để khi mở lại không bù được các ngày đã nghỉ.
    const saved = fireDoc.data() || null;
    const anchor = advanceAnchor({ snapshot: saved, days, penaltyDay, since: user.createTime ? vnToday(user.createTime.toDate()) : '' }, today);
    if (saved?.fire !== anchor.fire || saved?.day !== anchor.day) await fireDoc.ref.set({ ...anchor, updatedAt: now });
    // Tài khoản thử nghiệm của Admin (isManaged) vẫn giữ lửa nhưng không lên bảng (anh chốt 2026-12-25).
    if (data.status === 'active' && !data.isManaged) entries.push(boardEntry({ name: data.displayName, days, snapshot: anchor, penaltyDay }, day));
  }
  return buildBoard(entries, day);
}
