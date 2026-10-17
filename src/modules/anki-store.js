// Dữ liệu Anki trên Firestore — thiết kế để tốn ít lượt đọc/ghi:
//   shared/ankiIndex                    — mục lục mọi bộ thẻ (1 lượt đọc cho cả Thư viện / Phòng học)
//   ankiDecks/{deckId}                  — cả bộ thẻ của một buổi trong 1 tài liệu, có số phiên bản
//   ankiImages/{imageId}                — ảnh đã nén, không bao giờ sửa (sửa ảnh = ảnh mới)
//   users/{uid}/ankiProgress/{group}    — tiến độ của từng người, gom theo học phần + giảng viên
//   users/{uid}/ankiActivity/{year}     — số thẻ / thời gian học mỗi ngày (lịch học)
// Bộ thẻ và ảnh được nhớ trên máy (anki-cache.js): chỉ tải lại khi Admin/Mod sửa.
import { doc, getDoc, increment, onSnapshot, runTransaction, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, firebaseProjectId } from '../firebase.js';
import { cacheGet, cacheSet } from './anki-cache.js';
import { deckItemIds, newId, normalizeCard } from './anki-cards.js';

export { canEditAnki, canStudyAnki } from './anki-cards.js';

const indexRef = () => doc(db, 'shared', 'ankiIndex');
const deckRef = deckId => doc(db, 'ankiDecks', deckId);
const cacheKey = (kind, id) => `${kind}:${firebaseProjectId || 'local'}:${id}`;

export function subscribeAnkiIndex(onChange, onError) {
  return onSnapshot(indexRef(), snapshot => onChange({ ...(snapshot.data()?.decks || {}) }), onError);
}

const cleanDeck = (deckId, data) => ({ ...data, id: deckId, cards: (data?.cards || []).map(normalizeCard) });

// Bộ thẻ để học: dùng bản trên máy nếu cùng phiên bản với mục lục.
export async function loadDeck(deckId, version = 0) {
  const key = cacheKey('deck', deckId);
  const cached = await cacheGet(key);
  if (cached && cached.version === version && version) return cached;
  const snapshot = await getDoc(deckRef(deckId));
  if (!snapshot.exists()) return null;
  const deck = cleanDeck(deckId, snapshot.data());
  await cacheSet(key, deck);
  return deck;
}

// Bản mới nhất cho trình soạn (không dùng bản trên máy).
export async function loadDeckForEdit(deckId) {
  const snapshot = await getDoc(deckRef(deckId));
  return snapshot.exists() ? cleanDeck(deckId, snapshot.data()) : null;
}

// Lưu cả bộ thẻ và cập nhật mục lục trong một lần (Admin/Mod).
export async function saveDeck(deckId, meta, cards, status, uid = '') {
  const clean = cards.map(normalizeCard);
  return runTransaction(db, async transaction => {
    const snapshot = await transaction.get(deckRef(deckId));
    const version = (Number(snapshot.data()?.version) || 0) + 1;
    const info = {
      courseId: String(meta.courseId), lecturerId: String(meta.lecturerId), slug: String(meta.slug),
      number: Number(meta.number) || 0, date: String(meta.date || ''), title: String(meta.title || '').slice(0, 300),
      status: status === 'published' ? 'published' : 'draft', version
    };
    transaction.set(deckRef(deckId), { ...info, cards: clean, updatedAt: serverTimestamp(), updatedBy: uid });
    transaction.set(indexRef(), { decks: { [deckId]: { ...info, cards: clean.length, itemIds: deckItemIds(clean), updatedAt: new Date().toISOString() } }, updatedAt: serverTimestamp() }, { merge: true });
    const deck = { ...info, id: deckId, cards: clean };
    await cacheSet(cacheKey('deck', deckId), deck);
    return deck;
  });
}

export async function uploadImage({ dataUrl, width, height }, deckId, uid = '') {
  const id = `img_${newId(14)}`;
  await setDoc(doc(db, 'ankiImages', id), { data: dataUrl, width, height, deckId, createdBy: uid, createdAt: serverTimestamp() });
  await cacheSet(cacheKey('image', id), dataUrl);
  return id;
}

const pendingImages = new Map();
export function loadImage(id) {
  if (!id) return Promise.resolve('');
  if (pendingImages.has(id)) return pendingImages.get(id);
  const task = (async () => {
    const key = cacheKey('image', id);
    const cached = await cacheGet(key);
    if (cached) return cached;
    const snapshot = await getDoc(doc(db, 'ankiImages', id));
    const data = snapshot.data()?.data || '';
    if (data) await cacheSet(key, data);
    return data;
  })();
  task.catch(() => pendingImages.delete(id));
  pendingImages.set(id, task);
  return task;
}

// Tiến độ: { slug: { itemId: state } } cho một học phần + giảng viên.
export async function loadProgress(uid, group) {
  const snapshot = await getDoc(doc(db, 'users', uid, 'ankiProgress', group));
  return snapshot.data()?.decks || {};
}

// Chỉ ghi các câu vừa học (gộp vào bản đang có).
export async function saveProgress(uid, group, changes) {
  if (!Object.keys(changes).length) return;
  await setDoc(doc(db, 'users', uid, 'ankiProgress', group), { decks: changes, updatedAt: serverTimestamp() }, { merge: true });
}

export async function loadActivity(uid, year) {
  const snapshot = await getDoc(doc(db, 'users', uid, 'ankiActivity', String(year)));
  return snapshot.data()?.days || {};
}

export async function addActivity(uid, days) {
  const byYear = {};
  for (const [date, entry] of Object.entries(days)) {
    if (!entry.cards && !entry.seconds) continue;
    const year = date.slice(0, 4);
    byYear[year] = { ...(byYear[year] || {}), [date]: { cards: increment(entry.cards || 0), seconds: increment(entry.seconds || 0) } };
  }
  await Promise.all(Object.entries(byYear).map(([year, values]) => setDoc(doc(db, 'users', uid, 'ankiActivity', year), { days: values, updatedAt: serverTimestamp() }, { merge: true })));
}
