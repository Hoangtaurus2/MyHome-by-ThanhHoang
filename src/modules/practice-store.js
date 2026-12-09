// Câu hỏi Phòng tập trên Firestore: practiceQuestions/{id} = { topic, card, createdBy, createdAt, title? }.
// title (tuỳ chọn): tên thẻ nguồn, vd "Các lỗ ở nền sọ: Nhìn từ trên xuống" (câu Netter), hiện cạnh nhãn Trắc nghiệm.
// Ảnh nằm ở ankiImages như ảnh thẻ Anki (nén ~200 KB), câu chỉ giữ mã ảnh.
import { collection, deleteDoc, doc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from './firestore-metered.js';
import { db } from '../firebase.js';
import { newId, normalizeCard } from './anki-cards.js';
import { topicKeys } from './practice-questions.js';

const cache = new Map(); // mục → [{ id, topic, card }], đọc một lần mỗi lần mở trang

export async function loadPracticeQuestions(topic, { fresh = false } = {}) {
  const keys = topicKeys(topic);
  if (!keys.length) return [];
  if (!fresh && cache.has(topic)) return cache.get(topic);
  const snapshot = await getDocs(query(collection(db, 'practiceQuestions'), where('topic', 'in', keys)));
  const list = snapshot.docs.map(item => ({ id: item.id, topic: item.data().topic, title: String(item.data().title || ''), card: normalizeCard(item.data().card) }));
  cache.set(topic, list);
  return list;
}

export async function savePracticeQuestion(topic, card, uid = '') {
  const id = `pq_${newId(14)}`;
  await setDoc(doc(db, 'practiceQuestions', id), { topic, card: normalizeCard(card), createdBy: uid, createdAt: serverTimestamp() });
  cache.clear();
  return id;
}

// Sửa câu đã lưu (anh dặn 2026-12-06): nội dung, đáp án đúng, ảnh, mục.
export async function updatePracticeQuestion(id, topic, card) {
  await updateDoc(doc(db, 'practiceQuestions', id), { topic, card: normalizeCard(card) });
  cache.clear();
}

export async function deletePracticeQuestion(id) {
  await deleteDoc(doc(db, 'practiceQuestions', id));
  cache.clear();
}
