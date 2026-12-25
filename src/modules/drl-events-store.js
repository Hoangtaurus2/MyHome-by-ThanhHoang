// Cơ sở dữ liệu sự kiện ĐRL (thay trang "Sự kiện ĐRL" của sheet, chốt 2026-12-11): drlEvents/{khoá sự kiện}
//   { key, club, stt, link, postedAt, postedTime, scannedAt, title, content, pinned, points, criterion, start, end, semester, rule, needsReview, note }
//   Khoá = drlEventKey (theo link bài), trùng với khoá ô check của Member. Ai cũng đọc; chỉ Admin ghi (firestore.rules).
// Từ 2026-12-25 bài đã quét + file đã nhập nằm trong sổ ~/MyHome/Điểm rèn luyện/DiemRenLuyen.json (drl-book.js). Hai chỗ cũ dưới đây
// chỉ còn được đọc 1 lần để dựng sổ lần đầu, không ghi thêm:
//   drlPosts/{STT CLB} { posts: [bản gọn: id, c, t, h, n, f, st, ev] } · shared/drlImports { files: [tên file JSON đã nhập] }.
import { collection, doc, getDoc, getDocs, serverTimestamp, updateDoc, writeBatch } from './firestore-metered.js';
import { db } from '../firebase.js';
import { EVENT_FIELDS, toItem } from './drl-events.js';

const eventsRef = () => collection(db, 'drlEvents');
const importsRef = () => doc(db, 'shared', 'drlImports');

export async function fetchDrlEvents() {
  return (await getDocs(eventsRef())).docs.map(snapshot => toItem({ ...snapshot.data(), key: snapshot.id }));
}

export async function saveDrlEvents(events) {
  for (let start = 0; start < events.length; start += 400) {
    const batch = writeBatch(db);
    for (const event of events.slice(start, start + 400)) {
      const data = Object.fromEntries(EVENT_FIELDS.map(field => [field, event[field] ?? '']));
      batch.set(doc(eventsRef(), event.key), { ...data, content: String(data.content).slice(0, 8000), updatedAt: serverTimestamp() });
    }
    await batch.commit();
  }
}

// Admin chỉnh sự kiện (bảng Chỉnh sự kiện / danh sách Cần điền).
export async function updateDrlEvent(key, fields) {
  await updateDoc(doc(eventsRef(), key), { ...fields, updatedAt: serverTimestamp() });
}

// Dựng sổ ĐRL lần đầu: bài đã quét và tên file đã nhập ở bản cũ.
const postsRef = () => collection(db, 'drlPosts');
export async function fetchDrlPosts() {
  return (await getDocs(postsRef())).docs.flatMap(snapshot => (snapshot.data().posts || []).map(post => ({ ...post, c: post.c || snapshot.id })));
}
export async function fetchDrlImports() {
  const snapshot = await getDoc(importsRef());
  return snapshot.exists() ? (snapshot.data().files || []).map(String) : [];
}

// Phần trên database cho nút Cập nhật (drl-book.js): sự kiện (web đọc) + dữ liệu cũ để dựng sổ.
export const drlRemoteStore = () => ({
  events: fetchDrlEvents,
  save: saveDrlEvents,
  legacyPosts: fetchDrlPosts,
  legacyImported: fetchDrlImports
});
