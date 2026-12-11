// Cơ sở dữ liệu sự kiện ĐRL (thay trang "Sự kiện ĐRL" của sheet, chốt 2026-12-11): drlEvents/{khoá sự kiện}
//   { key, club, stt, link, postedAt, postedTime, scannedAt, title, content, pinned, points, criterion, start, end, semester, rule, needsReview, note }
//   Khoá = drlEventKey (theo link bài), trùng với khoá ô check của Member. Ai cũng đọc; chỉ Admin ghi (firestore.rules).
// shared/drlImports { files: [tên file JSON đã nhập] }: chỉ Admin, để nút Cập nhật không nhập lại file cũ.
import { arrayUnion, collection, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc, writeBatch } from './firestore-metered.js';
import { db } from '../firebase.js';

export const EVENT_FIELDS = ['key', 'club', 'stt', 'link', 'postedAt', 'postedTime', 'scannedAt', 'title', 'content', 'pinned', 'points', 'criterion', 'start', 'end', 'semester', 'rule', 'needsReview', 'note'];
const eventsRef = () => collection(db, 'drlEvents');
const importsRef = () => doc(db, 'shared', 'drlImports');

// Dạng dùng ở web (giống dòng sheet cũ): thiếu trường thì để chuỗi rỗng.
export const toItem = data => ({ ...Object.fromEntries(EVENT_FIELDS.map(field => [field, data[field] ?? ''])), pinned: Boolean(data.pinned), needsReview: Boolean(data.needsReview), end: data.end || data.start || '' });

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
export const drlEventStore = () => ({
  keys: async () => new Set((await getDocs(eventsRef())).docs.map(snapshot => snapshot.id)),
  save: saveDrlEvents,
  imported: async () => new Set((await getDoc(importsRef())).data()?.files || []),
  markImported: name => setDoc(importsRef(), { files: arrayUnion(name), updatedAt: serverTimestamp() }, { merge: true })
});
