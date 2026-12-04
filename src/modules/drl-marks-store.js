// Ô check sự kiện ĐRL của từng Member: users/{uid}/timetable/drlMarks
//   { marks: { [khoá sự kiện]: { registered, joined, duplicate, hidden, title, points, criterion, semester, link, start, end, club } } }
// Bỏ hết ô check thì xoá hẳn khoá đó. Rules: chủ tài khoản đọc/ghi được (nhánh users/{uid}/{subcollection}).
import { deleteField, doc, serverTimestamp, setDoc } from './firestore-metered.js';
import { listenDoc } from './live-listeners.js';
import { db } from '../firebase.js';

const marksRef = uid => doc(db, 'users', uid, 'timetable', 'drlMarks');

export function subscribeDrlMarks(uid, onChange, onError) {
  return listenDoc(marksRef(uid), snapshot => onChange(snapshot.data()?.marks || {}), onError);
}

export async function saveDrlMark(uid, key, mark) {
  const used = Boolean(mark && (mark.registered || mark.joined || mark.duplicate || mark.hidden));
  await setDoc(marksRef(uid), { marks: { [key]: used ? mark : deleteField() }, updatedAt: serverTimestamp() }, { merge: true });
}
