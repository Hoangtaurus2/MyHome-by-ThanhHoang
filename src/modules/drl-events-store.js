// Cơ sở dữ liệu sự kiện ĐRL (thay trang "Sự kiện ĐRL" của sheet, chốt 2026-12-11): drlEvents/{khoá sự kiện}
//   { key, club, stt, link, postedAt, postedTime, scannedAt, title, content, pinned, points, criterion, start, end, semester, rule, needsReview, note }
//   Khoá = drlEventKey (theo link bài), trùng với khoá ô check của Member. Ai cũng đọc; chỉ Admin ghi (firestore.rules).
// drlPosts/{STT CLB} { posts: [bản gọn của mọi bài đã quét: id, c, t, h, n, f, st, ev] }: chỉ Admin, để so trùng tiêu đề + nội dung (drl-dedupe.js).
// shared/drlImports { files: [tên file JSON đã nhập] }: chỉ Admin, ghi lại tên file đã nhập (từ 2026-12-16 nút Cập nhật so giờ quét trong file, không dựa vào danh sách này).
import { arrayUnion, collection, doc, getDocs, serverTimestamp, setDoc, updateDoc, writeBatch } from './firestore-metered.js';
import { db } from '../firebase.js';
import { EVENT_FIELDS, toItem } from './drl-events.js';
import { keptPosts } from './drl-dedupe.js';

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

// Nơi lưu cho drl-import.js.
const postsRef = () => collection(db, 'drlPosts');
export async function fetchDrlPosts() {
  return (await getDocs(postsRef())).docs.flatMap(snapshot => (snapshot.data().posts || []).map(post => ({ ...post, c: post.c || snapshot.id })));
}
// Thêm bài vào tài liệu của CLB. known: bài đã có (đã đọc lúc nhập) → ghi lại cả danh sách, bỏ bài đăng cũ hơn ~6 tháng
// (mỗi tài liệu Firestore tối đa 1 MB ≈ 500 bài). Không có known thì chỉ thêm (arrayUnion).
export async function saveDrlPosts(posts, known = null) {
  const byClub = new Map();
  const club = post => String(post.c || 'khac').slice(0, 20);
  posts.forEach(post => { if (!byClub.has(club(post))) byClub.set(club(post), []); byClub.get(club(post)).push(post); });
  for (const [name, list] of byClub) {
    if (!known) { await setDoc(doc(postsRef(), name), { posts: arrayUnion(...list), updatedAt: serverTimestamp() }, { merge: true }); continue; }
    const old = known.filter(post => club(post) === name);
    await setDoc(doc(postsRef(), name), { posts: keptPosts(old, list), updatedAt: serverTimestamp() }, { merge: true });
  }
}

export const drlEventStore = () => ({
  events: fetchDrlEvents,
  posts: fetchDrlPosts,
  savePosts: saveDrlPosts,
  save: saveDrlEvents,
  markImported: name => setDoc(importsRef(), { files: arrayUnion(name), updatedAt: serverTimestamp() }, { merge: true })
});
