// Ô check sự kiện ĐRL của từng Member: users/{uid}/timetable/drlMarks
//   { marks: { [khoá sự kiện]: { registered, joined, duplicate, hidden, title, points, criterion, semester, link, start, end, club } } }
// Bỏ hết ô check thì xoá hẳn khoá đó. Rules: chủ tài khoản đọc/ghi được (nhánh users/{uid}/{subcollection}).
import { deleteField, doc, serverTimestamp, setDoc } from './firestore-metered.js';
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

