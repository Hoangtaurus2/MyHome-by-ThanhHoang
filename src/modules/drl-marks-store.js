// Ô check sự kiện ĐRL của từng Member: users/{uid}/timetable/drlMarks
//   { marks: { [khoá sự kiện]: { registered, joined, duplicate, hidden, title, points, criterion, semester, link, start, end, club, joinedAt } } }
// Bỏ hết ô check thì xoá hẳn khoá đó. Rules: chủ tài khoản đọc/ghi được (nhánh users/{uid}/{subcollection}).
import { deleteField, doc, getDoc, serverTimestamp, setDoc } from './firestore-metered.js';
import { listenDoc } from './live-listeners.js';
import { db } from '../firebase.js';

const marksRef = uid => doc(db, 'users', uid, 'timetable', 'drlMarks');

// onChange(marks, extra): extra = điểm phiếu ĐRL anh chọn/nhập { "<học kì>": { <id ô trong src/data/drl-criteria.js>: giá trị } }.
export function subscribeDrlMarks(uid, onChange, onError) {
  return listenDoc(marksRef(uid), snapshot => onChange(snapshot.data()?.marks || {}, snapshot.data()?.extra || {}), onError);
}

// Lưu một ô của phiếu ĐRL (một học kì); null → xoá. Không đụng field marks.
export async function saveDrlExtra(uid, semester, code, value) {
  await setDoc(marksRef(uid), { extra: { [semester]: { [code]: value === null ? deleteField() : value } }, updatedAt: serverTimestamp() }, { merge: true });
}

export async function saveDrlMark(uid, key, mark) {
  const used = Boolean(mark && (mark.registered || mark.joined || mark.duplicate || mark.hidden));
  await setDoc(marksRef(uid), { marks: { [key]: used ? mark : deleteField() }, updatedAt: serverTimestamp() }, { merge: true });
}

// Giờ Admin cập nhật sự kiện ĐRL xong (quét fanpage hoặc Lưu Chỉnh sự kiện): shared/drlScan { scannedAt }.
// Mọi người đọc 1 lần lúc mở tab để biết có cần tải lại sự kiện không; chỉ Admin ghi (firestore.rules).
const scanRef = () => doc(db, 'shared', 'drlScan');
export async function readDrlScan() {
  return (await getDoc(scanRef())).data()?.scannedAt || '';
}
export async function markDrlScan() {
  const scannedAt = new Date().toISOString();
  await setDoc(scanRef(), { scannedAt, updatedAt: serverTimestamp() });
  return scannedAt;
}
