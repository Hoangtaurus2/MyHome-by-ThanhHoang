// Ghi chú ở Phòng khách: mỗi ghi chú một thẻ riêng.
//   Có tài khoản: users/{uid}/notes/list { items: [{ id, text, createdAt, updatedAt }] } (theo tài khoản, có trong sao lưu).
//   Không có tài khoản (Guest): lưu trong trình duyệt.
import { doc, runTransaction, serverTimestamp } from './firestore-metered.js';
import { listenDoc } from './live-listeners.js';
import { db } from '../firebase.js';
import { cleanNotes, upsertNote } from './notes-data.js';

const LOCAL_KEY = 'myhome-notes';
const LEGACY_KEY = 'myhome-daily-note';
const notesRef = uid => doc(db, 'users', uid, 'notes', 'list');
const readLocal = () => { try { return cleanNotes(JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]')); } catch { return []; } };
const writeLocal = items => { try { localStorage.setItem(LOCAL_KEY, JSON.stringify(items)); } catch { /* trình duyệt chặn lưu */ } };

// Ghi chú cũ (một ô "Note hôm nay" lưu trong trình duyệt) được chuyển thành thẻ đầu tiên, một lần.
function takeLegacyNote() {
  try {
    const text = (localStorage.getItem(LEGACY_KEY) || '').trim();
    localStorage.removeItem(LEGACY_KEY);
    return text;
  } catch { return ''; }
}

export function subscribeNotes(uid, onChange, onError) {
  const legacy = takeLegacyNote();
  if (!uid) {
    if (legacy) writeLocal(upsertNote(readLocal(), { text: legacy }));
    onChange(readLocal());
    return () => {};
  }
  if (legacy) saveNote(uid, { text: legacy }).catch(() => {});
  return listenDoc(notesRef(uid), snapshot => onChange(cleanNotes(snapshot.data()?.items)), onError);
}

async function updateNotes(uid, change) {
  if (!uid) { const next = change(readLocal()); writeLocal(next); return next; }
  return runTransaction(db, async transaction => {
    const snapshot = await transaction.get(notesRef(uid));
    const next = change(cleanNotes(snapshot.data()?.items));
    transaction.set(notesRef(uid), { items: next, updatedAt: serverTimestamp() });
    return next;
  });
}

export const saveNote = (uid, note) => updateNotes(uid, items => upsertNote(items, note));
export const removeNote = (uid, id) => updateNotes(uid, items => items.filter(item => item.id !== id));
