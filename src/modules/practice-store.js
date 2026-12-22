// Câu hỏi Phòng tập trên Firestore: practiceQuestions/{id} = { topic, card, createdBy, createdAt, title? }.
// hidden (tuỳ chọn, true): Admin ẩn cả bộ câu cùng tên thẻ, không ra khi làm bài (anh dặn 2026-12-09).
// title (tuỳ chọn): tên thẻ nguồn, vd "Các lỗ ở nền sọ: Nhìn từ trên xuống" (câu Netter), hiện cạnh nhãn Trắc nghiệm.
// Từ 0.6.51 (anh chốt 2026-12-09) học và trang Admin đọc câu qua GÓI THEO CHƯƠNG (practice-packs.js) thay vì từng câu:
//   mở Phòng tập đọc mục lục 1 lượt, gói đã nhớ trên máy và chưa đổi thì không đọc lại.
// Từ 0.7.4 gói người học đọc (practicePacks) không có đáp án; Admin đọc bản đủ ở practiceAdminPacks; mỗi lần sửa ghi cả hai.
//   practiceQuestions chỉ Admin đọc. Người học hỏi đáp án qua practice-answers.js (Cloud Function practiceAnswers).
// Ảnh: ảnh mới và ảnh đã chuyển nằm ở Firebase Storage practice/<mã ảnh> (webp ≤ 1600px), xem bằng địa chỉ thẳng,
//   không tốn lượt đọc; ảnh chưa chuyển vẫn đọc ở ankiImages như cũ.
import { collection, deleteDoc, doc, getDoc, getDocs, limit, query, runTransaction, serverTimestamp, setDoc, updateDoc, where, writeBatch } from './firestore-metered.js';
import { auth, currentStorage, db, firebaseProjectId, storageObjectUrl } from '../firebase.js';
import { newId, normalizeCard, validateCard } from './anki-cards.js';
import { cacheGet, cacheSet } from './anki-cache.js';
import { cardImage, topicKeys } from './practice-questions.js';
import { applyProposal } from './practice-proposals.js';
import { buildPacks, packEntry, packIdOf, packItems, packSummary, topicPacks } from './practice-packs.js';
import { PACK_FORMAT, isPublicPack, publicQuestions } from '../../functions/src/practice-pack-strip.js';
import { rememberAnswers } from './practice-answers.js';

const indexRef = () => doc(db, 'shared', 'practiceIndex');
const packRef = packId => doc(db, 'practicePacks', packId);
const adminPackRef = packId => doc(db, 'practiceAdminPacks', packId);
const packKey = (packId, admin = false) => `practice-${admin ? 'admin-' : ''}pack:${firebaseProjectId || 'local'}:${packId}`;
let index = null; // mục lục, đọc một lần mỗi phiên (Admin sửa thì đọc lại)

export async function loadPracticeIndex({ fresh = false } = {}) {
  if (index && !fresh) return index;
  const snapshot = await getDoc(indexRef());
  const data = snapshot.exists() ? snapshot.data() : {};
  index = { packs: data.packs || {}, images: data.images || {} };
  return index;
}

// Gói máy đã nhớ (IndexedDB) mà cùng phiên bản với mục lục thì dùng luôn, không đọc Firebase.
// Gói nhớ từ bản cũ không có format: đó là gói còn đáp án (đúng như lúc tải về), vẫn dùng được.
async function loadPack(packId, version, admin = false) {
  const key = packKey(packId, admin);
  const cached = await cacheGet(key);
  if (cached && version && cached.version === version) return cached;
  let data = (await getDoc(admin ? adminPackRef(packId) : packRef(packId))).data();
  // Admin: gói cũ chưa có bản đủ đáp án (trước lần chạy đêm đầu tiên) thì gói công khai cũ chính là bản đủ.
  if (admin && !data) { const old = (await getDoc(packRef(packId))).data(); data = old && !isPublicPack(old) ? old : null; }
  const value = { version: data?.version || version || 0, ...(isPublicPack(data) ? { format: PACK_FORMAT } : {}), questions: data?.questions || {} };
  await cacheSet(key, value);
  return value;
}

// Câu của các gói đã chọn (bộ + chương), chỉ các mục thuộc topic. Gói cũ còn đáp án thì nhớ luôn đáp án (khỏi hỏi máy chủ).
export async function loadPracticePacks(topic, packIds, { admin = false } = {}) {
  const current = await loadPracticeIndex();
  const keys = topicKeys(topic);
  const packs = await Promise.all(packIds.map(packId => loadPack(packId, current.packs[packId]?.version, admin)));
  const items = packs.flatMap(packItems).filter(item => keys.includes(item.topic));
  rememberAnswers(items);
  return items;
}

// Trang Admin: mọi câu của mục (kể cả câu ẩn), đọc qua bản đủ đáp án.
export async function loadPracticeQuestions(topic, { fresh = false } = {}) {
  const current = await loadPracticeIndex({ fresh });
  return loadPracticePacks(topic, topicPacks(current, topic, '', [], { all: true }), { admin: true });
}

// Sửa một gói trong một lần ghi: đọc bản đủ + mục lục, sửa danh sách câu, ghi lại bản đủ, gói công khai (bỏ đáp án) và dòng mục lục.
async function changePack(packId, mutate) {
  const version = Date.now();
  await runTransaction(db, async transaction => {
    const adminSnapshot = await transaction.get(adminPackRef(packId));
    const packSnapshot = await transaction.get(packRef(packId));
    const indexSnapshot = await transaction.get(indexRef());
    const old = packSnapshot.data();
    if (!adminSnapshot.exists() && old && isPublicPack(old)) throw new Error('gói câu hỏi thiếu bản đủ đáp án. Bấm "Đóng gói lại câu hỏi" rồi thử lại');
    const questions = { ...((adminSnapshot.exists() ? adminSnapshot.data() : old)?.questions || {}) };
    mutate(questions);
    const packs = { ...(indexSnapshot.data()?.packs || {}) };
    if (Object.keys(questions).length) {
      transaction.set(adminPackRef(packId), { version, questions });
      transaction.set(packRef(packId), { version, format: PACK_FORMAT, questions: publicQuestions(questions) });
      packs[packId] = packSummary(questions, version);
    } else { transaction.delete(adminPackRef(packId)); transaction.delete(packRef(packId)); delete packs[packId]; }
    if (indexSnapshot.exists()) transaction.update(indexRef(), { packs, updatedAt: serverTimestamp() });
    else transaction.set(indexRef(), { packs, images: {}, updatedAt: serverTimestamp() });
  });
  index = null;
}
const keepMarks = (entry, old) => ({ ...entry, ...(old?.title ? { title: old.title } : {}), ...(old?.hidden ? { hidden: true } : {}) });

export async function savePracticeQuestion(topic, card, uid = '') {
  const id = `pq_${newId(14)}`;
  await setDoc(doc(db, 'practiceQuestions', id), { topic, card: normalizeCard(card), createdBy: uid, createdAt: serverTimestamp() });
  await changePack(packIdOf(id, topic), questions => { questions[id] = packEntry({ topic, card }); });
  return id;
}

// Sửa câu đã lưu (anh dặn 2026-12-06): nội dung, đáp án đúng, ảnh, mục. fromTopic: mục cũ (đổi mục thì câu có thể sang gói khác).
export async function updatePracticeQuestion(id, topic, card, fromTopic = topic) {
  await updateDoc(doc(db, 'practiceQuestions', id), { topic, card: normalizeCard(card) });
  const from = packIdOf(id, fromTopic), to = packIdOf(id, topic);
  let old = null;
  if (from !== to) await changePack(from, questions => { old = questions[id]; delete questions[id]; });
  await changePack(to, questions => { questions[id] = keepMarks(packEntry({ topic, card }), old || questions[id]); });
}

export async function deletePracticeQuestion(id, topic) {
  await deleteDoc(doc(db, 'practiceQuestions', id));
  await changePack(packIdOf(id, topic), questions => { delete questions[id]; });
}

// ---------- Đề xuất sửa câu (practice-proposals.js) ----------
export async function sendPracticeProposal(item, { proposed, note }) {
  const user = auth.currentUser;
  if (!user) throw new Error('Cần đăng nhập để gửi đề xuất.');
  await setDoc(doc(db, 'practiceProposals', `${user.uid}__${item.id}`), {
    uid: user.uid, name: String(user.displayName || 'Người dùng').slice(0, 120), questionId: item.id, topic: item.topic, title: String(item.title || '').slice(0, 120),
    proposed, note, status: 'pending', createdAt: serverTimestamp()
  });
}
// Admin: đề xuất đang chờ, cũ trước. withCards: kèm câu hiện tại để so sánh (câu đã xoá thì card rỗng).
export async function loadPracticeProposals({ withCards = false } = {}) {
  const snapshot = await getDocs(query(collection(db, 'practiceProposals'), where('status', '==', 'pending'), limit(100)));
  const items = snapshot.docs.map(entry => ({ id: entry.id, ...entry.data() })).sort((a, b) => (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0));
  if (!withCards) return items;
  const ids = [...new Set(items.map(item => item.questionId))];
  const cards = new Map(await Promise.all(ids.map(async id => { const question = (await getDoc(doc(db, 'practiceQuestions', id))).data(); return [id, question ? normalizeCard(question.card) : null]; })));
  return items.map(item => ({ ...item, card: cards.get(item.questionId) }));
}
export async function reviewPracticeProposal(proposal, approve, uid) {
  if (approve) {
    const fail = text => { throw Object.assign(new Error(text), { userMessage: text }); };
    const question = (await getDoc(doc(db, 'practiceQuestions', proposal.questionId))).data();
    if (!question) fail('Câu này không còn trong Phòng tập.');
    const card = applyProposal(question.card, proposal.proposed);
    if (!card) fail('Câu đã được sửa sau khi gửi đề xuất, không ghép được. Bỏ đề xuất này.');
    const error = validateCard(card);
    if (error) fail(error);
    await updatePracticeQuestion(proposal.questionId, question.topic, card);
  }
  await updateDoc(doc(db, 'practiceProposals', proposal.id), { status: approve ? 'approved' : 'rejected', reviewedBy: uid, reviewedAt: serverTimestamp() });
}

// Ẩn / hiện lại cả bộ câu (cùng tên thẻ): items = [{ id, topic }].
export async function setPracticeHidden(items, hidden) {
  for (let at = 0; at < items.length; at += 400) {
    const batch = writeBatch(db);
    items.slice(at, at + 400).forEach(item => batch.update(doc(db, 'practiceQuestions', item.id), { hidden }));
    await batch.commit();
  }
  const byPack = new Map();
  for (const item of items) { const packId = packIdOf(item.id, item.topic); byPack.set(packId, [...(byPack.get(packId) || []), item.id]); }
  for (const [packId, ids] of byPack) await changePack(packId, questions => {
    for (const id of ids) {
      if (!questions[id]) continue;
      const { hidden: _old, ...rest } = questions[id];
      questions[id] = hidden ? { ...rest, hidden: true } : rest;
    }
  });
}

// Khôi phục từ file sao lưu: gắn các câu vừa thêm vào gói (mỗi gói đọc 1 lượt, không đọc lại từng câu).
export async function addToPracticePacks(items) {
  const packs = buildPacks(items);
  for (const [packId, pack] of Object.entries(packs)) await changePack(packId, questions => { Object.assign(questions, pack.questions); });
}

// ---------- Ảnh (Storage) ----------
// Ảnh thường (JPEG 1334×2000 ≈ 250 KB) → webp cạnh dài ≤ 1600px (≈ 100 KB). Trình duyệt không nén được webp thì dùng JPEG.
async function uploadBlob(dataUrl, maxSide = 1600) {
  const image = await new Promise((resolve, reject) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = () => reject(new Error('Không đọc được ảnh.')); img.src = dataUrl; });
  const scale = Math.min(1, maxSide / Math.max(image.naturalWidth || 1, image.naturalHeight || 1));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.naturalWidth * scale); canvas.height = Math.round(image.naturalHeight * scale);
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  const encode = (type, quality) => new Promise(resolve => canvas.toBlob(resolve, type, quality));
  const webp = await encode('image/webp', 0.8);
  if (webp?.type === 'image/webp') return webp;
  return encode('image/jpeg', 0.82);
}
async function putPracticeImage(id, dataUrl) {
  const { ref, uploadBytes } = await import('firebase/storage');
  const blob = await uploadBlob(dataUrl);
  await uploadBytes(ref(await currentStorage(), `practice/${id}`), blob, { contentType: blob.type, cacheControl: 'public, max-age=31536000, immutable' });
  await setDoc(indexRef(), { images: { [id]: 1 } }, { merge: true });
  if (index) index.images[id] = 1;
}
// Ảnh Admin thả vào ({ dataUrl }) → Storage, trả về mã ảnh gắn vào câu.
export async function uploadPracticeImage(image) {
  const id = `img_${newId(14)}`;
  await putPracticeImage(id, image.dataUrl);
  return id;
}
// Ảnh trong file sao lưu ([mã ảnh, dataURL]) → Storage, bỏ qua ảnh đã có.
export async function storePracticeImages(images) {
  const current = await loadPracticeIndex({ fresh: true });
  for (const [id, dataUrl] of images) if (!current.images[id]) await putPracticeImage(id, dataUrl);
}

const storageUrl = id => (id && index?.images?.[id] ? storageObjectUrl(`practice/${id}`) : '');
// Địa chỉ hiện ảnh: ảnh ở Storage thì là địa chỉ thẳng (không tốn lượt đọc), ảnh cũ thì đọc ankiImages (máy nhớ sau lần đầu).
export async function practiceImageSrc(id) {
  if (!id) return '';
  await loadPracticeIndex();
  const url = storageUrl(id);
  if (url) return url;
  const { loadImage } = await import('./anki-store.js');
  return loadImage(id);
}
// Tải sẵn ảnh của 2 câu kế tiếp (ý anh 2026-12-09); trình duyệt nhớ ảnh nên tới câu đó hiện ngay.
const warm = new Map();
export function prefetchPracticeImages(ids) {
  for (const id of ids) {
    if (!id || warm.has(id)) continue;
    const url = storageUrl(id);
    if (url) { const img = new Image(); img.decoding = 'async'; img.src = url; warm.set(id, img); }
    else { warm.set(id, null); import('./anki-store.js').then(module => module.loadImage(id)).catch(() => warm.delete(id)); }
    if (warm.size > 40) warm.delete(warm.keys().next().value);
  }
}

// ---------- Đóng gói lại (Admin) ----------
// Đọc mọi câu một lần, chuyển ảnh chưa có sang Storage, ghi lại toàn bộ gói + mục lục.
// Dùng khi chuyển sang cách mới và khi gói bị lệch. Chạy lại được: ảnh đã chuyển thì bỏ qua.
export async function rebuildPracticePacks(onProgress = () => {}) {
  onProgress('Đang đọc câu hỏi…');
  const snapshot = await getDocs(collection(db, 'practiceQuestions'));
  const list = snapshot.docs.map(item => ({ id: item.id, ...item.data() }));
  const old = await loadPracticeIndex({ fresh: true });
  const oldPacks = Object.keys(old.packs);
  const needed = [...new Set(list.map(item => cardImage(normalizeCard(item.card))).filter(Boolean))].filter(id => !old.images[id]);
  const { loadImage } = await import('./anki-store.js');
  let moved = 0, missing = 0, failed = 0;
  for (const id of needed) {
    onProgress(`Đang chuyển ảnh sang Storage ${moved + missing + failed + 1}/${needed.length}…`);
    const data = await loadImage(id).catch(() => '');
    if (!data) { missing += 1; continue; }
    // Storage đôi khi từ chối vài phút sau khi mới cấp quyền: thử lại, vẫn lỗi thì bỏ qua (ảnh đó vẫn xem được từ ankiImages).
    let done = false;
    for (const wait of [0, 3000, 8000, 15000]) {
      if (wait) await new Promise(resolve => setTimeout(resolve, wait));
      try { await putPracticeImage(id, data); done = true; break; } catch (error) { if (!/unauthorized|retry|network/i.test(String(error?.code || error?.message))) throw error; }
    }
    if (done) moved += 1; else failed += 1;
  }
  onProgress('Đang ghi gói câu hỏi…');
  const packs = buildPacks(list);
  const version = Date.now();
  const summary = {};
  for (const [packId, pack] of Object.entries(packs)) {
    await setDoc(adminPackRef(packId), { version, questions: pack.questions });
    await setDoc(packRef(packId), { version, format: PACK_FORMAT, questions: publicQuestions(pack.questions) });
    summary[packId] = packSummary(pack.questions, version);
  }
  for (const packId of oldPacks) if (!packs[packId]) { await deleteDoc(packRef(packId)); await deleteDoc(adminPackRef(packId)); }
  const images = (await loadPracticeIndex({ fresh: true })).images;
  await setDoc(indexRef(), { packs: summary, images, updatedAt: serverTimestamp() });
  index = null;
  return { questions: list.length, packs: Object.keys(packs).length, moved, missing, failed };
}
