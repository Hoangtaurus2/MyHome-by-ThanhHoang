// Dữ liệu Anki trên Firestore — thiết kế để tốn ít lượt đọc/ghi:
//   shared/ankiIndex                    — mục lục mọi bộ thẻ (1 lượt đọc cho cả Thư viện / Phòng học)
//   ankiDecks/{deckId}                  — cả bộ thẻ của một buổi trong 1 tài liệu, có số phiên bản
//   ankiImages/{imageId}                — ảnh đã nén, không bao giờ sửa (sửa ảnh = ảnh mới)
//   users/{uid}/ankiProgress/{group}    — tiến độ của từng người, gom theo học phần + giảng viên
//   users/{uid}/ankiActivity/{year}     — số thẻ / thời gian làm thẻ / các bộ thẻ / giờ ngồi học từng máy mỗi ngày (lịch học, Lịch sử)
//   users/{uid}/ankiCardEdits/{deckId}  — thẻ Member tự sửa (chỉ người đó thấy) { cards: { cardId: { base, card } } }
//   users/{uid}/ankiHidden/{deckId}     — thẻ người học tự Ẩn / Xoá khỏi bộ thẻ của mình { cards: { cardId: 'hidden' | 'deleted' } }
//   ankiCardProposals/{uid__deck__card} — đề xuất sửa thẻ gửi Admin/Mod (pending → approved / rejected)
//   ankiCardProposals/{uid__deck__card__delete} — yêu cầu xoá thẻ khỏi bộ thẻ chung (kind: 'delete')
//   ankiDeckHistory/{deckId}__v{n}      — bản bộ thẻ trước mỗi lần sửa (chỉ thêm, không sửa/xoá), Admin xem và khôi phục
//   ankiPreviews/{deckId}               — 300 câu đầu của bộ thẻ đã đăng cho Guest học thử (ghi cùng lúc với bộ thẻ)
// Bộ thẻ và ảnh được nhớ trên máy (anki-cache.js): chỉ tải lại khi Admin/Mod sửa.
import { FieldPath, arrayUnion, collection, deleteDoc, deleteField, doc, getDoc, getDocs, increment, query, runTransaction, serverTimestamp, setDoc, updateDoc, where, writeBatch } from './firestore-metered.js';
import { listenDoc, listenQuery, sharedSnapshot } from './live-listeners.js';
import { db, firebaseProjectId } from '../firebase.js';
import { cacheGet, cacheSet } from './anki-cache.js';
import { deckLevelMap } from './anki-view.js';
import { DEFAULT_TEMPLATES, PREVIEW_ITEMS, cardItems, cleanTemplates, deckItemIds, deckPreview, isPreviewRole, movedDeckVersion, newId, normalizeCard, progressGroupFor, swapEntries } from './anki-cards.js';
import { searchableEntries } from './card-search.js';

export { canEditAnki, canStudyAnki } from './anki-cards.js';

const indexRef = () => doc(db, 'shared', 'ankiIndex');
const deckRef = deckId => doc(db, 'ankiDecks', deckId);
const historyRef = (deckId, version) => doc(db, 'ankiDeckHistory', `${deckId}__v${version}`);
const previewRef = deckId => doc(db, 'ankiPreviews', deckId);
// Bản nháp thì bản xem trước không có thẻ nào.
const previewDoc = (info, cards) => {
  const preview = info.status === 'published' ? { ...deckPreview(cards), levels: deckLevelMap(cards, cardItems) } : { itemIds: [], cards: [], levels: {} };
  return { courseId: info.courseId, lecturerId: info.lecturerId, slug: info.slug, status: info.status, version: info.version, size: PREVIEW_ITEMS, ...preview };
};
const cacheKey = (kind, id) => `${kind}:${firebaseProjectId || 'local'}:${id}`;

export function subscribeAnkiIndex(onChange, onError) {
  return listenDoc(indexRef(), snapshot => onChange({ ...(snapshot.data()?.decks || {}) }), onError);
}

export async function loadAnkiIndex() {
  // Phòng học / Thư viện đang nghe mục lục thì dùng luôn bản đó, không đọc lại.
  const snapshot = sharedSnapshot(indexRef()) || await getDoc(indexRef());
  return { ...(snapshot.data()?.decks || {}) };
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

// Guest: chỉ đọc được bản xem trước (300 câu đầu) của bộ thẻ đã đăng.
export async function loadPreview(deckId) {
  const snapshot = await getDoc(previewRef(deckId));
  return snapshot.exists() ? cleanDeck(deckId, snapshot.data()) : null;
}

// Ô Tra cứu: mục lục + các bộ thẻ, ưu tiên bản trên máy và vẫn chạy khi mất mạng.
//   Mỗi lần mở chỉ tốn 1 lượt đọc mục lục; bộ thẻ chỉ tải khi có phiên bản mới; gõ phím không đọc gì thêm.
async function loadIndexForSearch() {
  const key = cacheKey('index', 'all');
  // Mất mạng thì dùng ngay bản đã lưu, không chờ Firestore báo lỗi.
  if (navigator.onLine === false) {
    const saved = await cacheGet(key);
    if (saved) return saved;
  }
  try {
    const index = await loadAnkiIndex();
    await cacheSet(key, index);
    return index;
  } catch {
    return (await cacheGet(key)) || {};
  }
}

async function loadPreviewForSearch(deckId, version) {
  const key = cacheKey('preview', deckId);
  const cached = await cacheGet(key);
  if (cached && cached.version === version && version) return cached;
  try {
    const preview = await loadPreview(deckId);
    if (preview) await cacheSet(key, preview);
    return preview;
  } catch {
    return cached || null;
  }
}

async function loadDeckForSearch(deckId, version) {
  try {
    return await loadDeck(deckId, version);
  } catch {
    return (await cacheGet(cacheKey('deck', deckId))) || null;
  }
}

export async function loadSearchDecks(role) {
  const load = isPreviewRole(role) ? loadPreviewForSearch : loadDeckForSearch;
  const decks = await Promise.all(searchableEntries(await loadIndexForSearch(), role).map(async ([id, meta]) => {
    const deck = await load(id, meta.version).catch(() => null);
    return deck ? { id, meta, cards: (deck.cards || []).filter(card => !card.hidden) } : null;
  }));
  return decks.filter(Boolean);
}

// Admin/Mod: bộ thẻ có từ trước (hoặc khôi phục từ file sao lưu) chưa có bản xem trước đúng phiên bản thì tạo lại.
//   Chỉ kiểm tra bộ thẻ đổi phiên bản kể từ lần kiểm tra trước (nhớ trên máy), nên thường tốn 0 lượt đọc.
const previewMark = meta => `${Number(meta?.version) || 0}|${meta?.status || ''}|${PREVIEW_ITEMS}|levels`;
export async function syncPreviews(index) {
  for (const [deckId, meta] of Object.entries(index || {})) {
    const key = cacheKey('previewSync', deckId);
    if ((await cacheGet(key)) === previewMark(meta)) continue;
    const preview = await getDoc(previewRef(deckId));
    if (!(preview.exists() && preview.data().version === meta.version && preview.data().status === meta.status && preview.data().size === PREVIEW_ITEMS && preview.data().levels)) {
      const deck = await loadDeckForEdit(deckId);
      if (deck) await setDoc(previewRef(deckId), previewDoc({ ...deck, version: Number(deck.version) || 0, status: deck.status === 'published' ? 'published' : 'draft' }, deck.cards));
    }
    await cacheSet(key, previewMark(meta));
  }
}

// Bản mới nhất cho trình soạn (không dùng bản trên máy).
export async function loadDeckForEdit(deckId) {
  const snapshot = await getDoc(deckRef(deckId));
  return snapshot.exists() ? cleanDeck(deckId, snapshot.data()) : null;
}

// Trước khi ghi đè bộ thẻ, cất bản đang có vào lịch sử (cùng một lần ghi). Luật Firestore bắt Mod phải có bước này.
export const HISTORY_ACTIONS = ['edit', 'hide', 'review', 'restore'];
async function keepHistory(transaction, deckId, snapshot, editor, action) {
  if (!snapshot.exists()) return;
  const data = snapshot.data();
  const version = Number(data.version) || 0;
  const ref = historyRef(deckId, version);
  if ((await transaction.get(ref)).exists()) return;
  transaction.set(ref, {
    deckId, version, courseId: data.courseId, lecturerId: data.lecturerId, slug: data.slug, number: Number(data.number) || 0,
    date: String(data.date || ''), title: String(data.title || ''), status: data.status === 'published' ? 'published' : 'draft',
    cards: data.cards || [], savedBy: editor.uid, savedByName: String(editor.name || '').slice(0, 120),
    action: HISTORY_ACTIONS.includes(action) ? action : 'edit', savedAt: serverTimestamp()
  });
}
const editorOf = value => (typeof value === 'object' && value ? { uid: String(value.uid || ''), name: value.name || '' } : { uid: String(value || ''), name: '' });

// Lưu cả bộ thẻ và cập nhật mục lục trong một lần (Admin/Mod). editor: uid hoặc { uid, name }.
export async function saveDeck(deckId, meta, cards, status, editorValue = '', action = 'edit') {
  const clean = cards.map(normalizeCard);
  const editor = editorOf(editorValue);
  const uid = editor.uid;
  return runTransaction(db, async transaction => {
    const snapshot = await transaction.get(deckRef(deckId));
    await keepHistory(transaction, deckId, snapshot, editor, action);
    const version = (Number(snapshot.data()?.version) || 0) + 1;
    const info = {
      courseId: String(meta.courseId), lecturerId: String(meta.lecturerId), slug: String(meta.slug),
      number: Number(meta.number) || 0, date: String(meta.date || ''), title: String(meta.title || '').slice(0, 300),
      status: status === 'published' ? 'published' : 'draft', version
    };
    transaction.set(deckRef(deckId), { ...info, cards: clean, updatedAt: serverTimestamp(), updatedBy: uid });
    transaction.set(previewRef(deckId), previewDoc(info, clean));
    transaction.set(indexRef(), { decks: { [deckId]: { ...info, cards: clean.length, itemIds: deckItemIds(clean), updatedAt: new Date().toISOString() } }, updatedAt: serverTimestamp() }, { merge: true });
    const deck = { ...info, id: deckId, cards: clean };
    await cacheSet(cacheKey('deck', deckId), deck);
    return deck;
  }).then(deck => { trimDeckHistory(deckId).catch(() => {}); return deck; });
}

// 0.7.53 (anh chốt): mỗi bộ thẻ chỉ giữ HISTORY_KEEP bản lưu mới nhất (chỉ anh soạn nên không cần nhiều); bản cũ hơn thì xoá (chỉ Admin xoá được).
export const HISTORY_KEEP = 10;
export async function trimDeckHistory(deckId, keep = HISTORY_KEEP) {
  const snapshot = await getDocs(query(collection(db, 'ankiDeckHistory'), where('deckId', '==', deckId)));
  const old = snapshot.docs.sort((a, b) => (Number(b.data().version) || 0) - (Number(a.data().version) || 0)).slice(keep);
  if (!old.length) return 0;
  const batch = writeBatch(db);
  old.forEach(item => batch.delete(item.ref));
  await batch.commit();
  return old.length;
}

// Bản làm sẵn Dịch + Hướng dẫn do Claude soạn cùng câu hỏi (Soạn bài › Bộ câu hỏi, Admin): ghi thẳng cardAids/{deckId}__{cardId}.
export async function saveCardAids(aids) {
  if (!aids?.length) return;
  const batch = writeBatch(db);
  for (const { id, data } of aids) batch.set(doc(db, 'cardAids', id), { ...data, updatedAt: serverTimestamp() });
  await batch.commit();
}

// Đổi tên bài ở Thư viện thì tên bộ thẻ (Phòng học) đổi theo. Lưu như một lần sửa (có lịch sử), giữ nguyên thẻ và trạng thái.
export async function renameDeck(deckId, title, editorValue = '') {
  const value = String(title || '').trim().slice(0, 300);
  const deck = await loadDeckForEdit(deckId);
  if (!deck || !value || deck.title === value) return null;
  return saveDeck(deckId, { ...deck, title: value }, deck.cards || [], deck.status, editorValue, 'edit');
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
  // null = thẻ trở về Mới (hoàn tác lần chấm đầu tiên): xoá khỏi tiến độ.
  const decks = Object.fromEntries(Object.entries(changes).map(([slug, items]) => [slug, Object.fromEntries(Object.entries(items).map(([id, state]) => [id, state === null ? deleteField() : state]))]));
  await setDoc(doc(db, 'users', uid, 'ankiProgress', group), { decks, updatedAt: serverTimestamp() }, { merge: true });
}

// Học lại từ đầu: xoá tiến độ của các bộ thẻ (slug) trong một nhóm, mọi thẻ trở về Mới.
export async function resetProgress(uid, group, slugs) {
  if (!slugs.length) return;
  await setDoc(doc(db, 'users', uid, 'ankiProgress', group), { decks: Object.fromEntries(slugs.map(slug => [slug, deleteField()])), updatedAt: serverTimestamp() }, { merge: true });
}

// Mức câu hỏi đang học của từng bộ thẻ (Nhận biết / Thông hiểu / Vận dụng): users/{uid}/ankiLevels/{deckId} = { pass, levels, levelsPass }.
// pass = lần học (số lần "Học lại từ đầu" + 1); levels = mức anh tự chọn ở lần học levelsPass.
export async function loadLevelPrefs(uid) {
  const snapshot = await getDocs(collection(db, 'users', uid, 'ankiLevels'));
  return Object.fromEntries(snapshot.docs.map(item => [item.id, item.data()]));
}
export async function saveLevelPrefs(uid, deckId, prefs) {
  await setDoc(doc(db, 'users', uid, 'ankiLevels', deckId), { pass: prefs.pass || 1, levels: prefs.levels ?? null, levelsPass: prefs.levelsPass ?? null, updatedAt: serverTimestamp() });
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
    const value = { cards: increment(entry.cards || 0), seconds: increment(entry.seconds || 0) };
    if (entry.decks?.length) value.decks = arrayUnion(...entry.decks);
    byYear[year] = { ...(byYear[year] || {}), [date]: value };
  }
  await Promise.all(Object.entries(byYear).map(([year, values]) => setDoc(doc(db, 'users', uid, 'ankiActivity', year), { days: values, updatedAt: serverTimestamp() }, { merge: true })));
}

// Giờ ngồi học (study-time.js): mỗi máy ghi đè tổng giây của mình trong ngày. days: { ngày: { room: { mã máy: giây } } }.
export async function saveStudyTime(uid, days) {
  const byYear = {};
  for (const [date, entry] of Object.entries(days)) (byYear[date.slice(0, 4)] ||= {})[date] = entry;
  await Promise.all(Object.entries(byYear).map(([year, values]) => setDoc(doc(db, 'users', uid, 'ankiActivity', year), { days: values, updatedAt: serverTimestamp() }, { merge: true })));
}

// Số lần học xong mỗi bộ thẻ (theo mục đang mở trên cây): { nodeId: số lần }.
const completionsRef = uid => doc(db, 'users', uid, 'ankiStats', 'completions');
export async function loadCompletions(uid) {
  const snapshot = await getDoc(completionsRef(uid));
  return snapshot.data()?.nodes || {};
}

export async function addCompletion(uid, nodeId) {
  await setDoc(completionsRef(uid), { nodes: { [nodeId]: increment(1) }, updatedAt: serverTimestamp() }, { merge: true });
}

// ---------- Member sửa thẻ, Admin duyệt ----------
const cardEditsRef = (uid, deckId) => doc(db, 'users', uid, 'ankiCardEdits', deckId);
const proposalRef = id => doc(db, 'ankiCardProposals', id);
export const proposalIdFor = (uid, deckId, cardId) => `${uid}__${deckId}__${cardId}`;

export async function loadMyCardEdits(uid, deckId) {
  const snapshot = await getDoc(cardEditsRef(uid, deckId));
  return snapshot.data()?.cards || {};
}

// Member lưu bản sửa của mình (dùng ngay khi học) và gửi đề xuất cho Admin.
export async function proposeCardEdit({ uid, name, deckId, base, card }) {
  const clean = normalizeCard(card); const original = normalizeCard(base);
  await setDoc(cardEditsRef(uid, deckId), { cards: { [clean.id]: { base: original, card: clean } }, updatedAt: serverTimestamp() }, { merge: true });
  await setDoc(proposalRef(proposalIdFor(uid, deckId, clean.id)), { uid, name: String(name || '').slice(0, 120), deckId, cardId: clean.id, original, proposed: clean, status: 'pending', createdAt: serverTimestamp() });
}

export function subscribePendingProposals(onChange, onError) {
  return listenQuery('ankiCardProposals:pending', query(collection(db, 'ankiCardProposals'), where('status', '==', 'pending')), snapshot => onChange(snapshot.docs.map(item => ({ id: item.id, ...item.data() }))), onError);
}

// Admin/Mod sửa thẳng một thẻ trong bộ thẻ (tăng phiên bản, cập nhật mục lục).
// hide: chỉ ẩn thẻ khỏi bộ thẻ chung (thẻ giữ nguyên nội dung, Admin/Mod hiện lại được trong trình soạn thẻ).
async function replaceDeckCard(deckId, card, uid, extra = () => {}, action = 'edit', { hide = false } = {}) {
  return runTransaction(db, async transaction => {
    const snapshot = await transaction.get(deckRef(deckId));
    if (!snapshot.exists()) throw new Error('Không tìm thấy bộ thẻ.');
    await keepHistory(transaction, deckId, snapshot, { uid }, action);
    const data = snapshot.data();
    const cards = (data.cards || []).map(normalizeCard);
    const index = cards.findIndex(item => item.id === card.id);
    if (index < 0) throw new Error('Thẻ này đã bị xoá khỏi bộ thẻ.');
    cards[index] = normalizeCard(hide ? { ...cards[index], hidden: true } : { ...card, id: cards[index].id, type: cards[index].type, hidden: cards[index].hidden === true });
    const info = { courseId: data.courseId, lecturerId: data.lecturerId, slug: data.slug, number: Number(data.number) || 0, date: String(data.date || ''), title: String(data.title || ''), status: data.status === 'published' ? 'published' : 'draft', version: (Number(data.version) || 0) + 1 };
    transaction.set(deckRef(deckId), { ...info, cards, updatedAt: serverTimestamp(), updatedBy: uid });
    transaction.set(previewRef(deckId), previewDoc(info, cards));
    transaction.set(indexRef(), { decks: { [deckId]: { ...info, cards: cards.length, itemIds: deckItemIds(cards), updatedAt: new Date().toISOString() } }, updatedAt: serverTimestamp() }, { merge: true });
    extra(transaction);
    const deck = { ...info, id: deckId, cards };
    await cacheSet(cacheKey('deck', deckId), deck);
    return deck;
  });
}

export const saveDeckCard = (deckId, card, uid) => replaceDeckCard(deckId, card, uid);
// Admin/Mod bấm Xoá khi học: thẻ ẩn khỏi bộ thẻ chung (không xoá hẳn, trình soạn thẻ có nút "Hiện lại thẻ").
export const removeDeckCard = (deckId, cardId, uid) => replaceDeckCard(deckId, { id: cardId }, uid, () => {}, 'edit', { hide: true });

// ---------- Ẩn / Xoá thẻ của riêng từng người ----------
const hiddenRef = (uid, deckId) => doc(db, 'users', uid, 'ankiHidden', deckId);
export async function loadHiddenCards(uid) {
  const snapshot = await getDocs(collection(db, 'users', uid, 'ankiHidden'));
  return Object.fromEntries(snapshot.docs.map(item => [item.id, { ...(item.data()?.cards || {}) }]));
}
// kind: 'hidden' | 'deleted'; rỗng = hiện lại.
export async function setHiddenCard(uid, deckId, cardId, kind) {
  await setDoc(hiddenRef(uid, deckId), { cards: { [cardId]: kind || deleteField() }, updatedAt: serverTimestamp() }, { merge: true });
}
// Member bấm Xoá: thẻ biến mất khỏi bộ thẻ của mình ngay, kèm yêu cầu cho Admin/Mod.
export const deleteProposalId = (uid, deckId, cardId) => `${proposalIdFor(uid, deckId, cardId)}__delete`;
export async function requestCardDelete({ uid, name, deckId, card }) {
  const original = normalizeCard(card);
  await setHiddenCard(uid, deckId, original.id, 'deleted');
  await setDoc(proposalRef(deleteProposalId(uid, deckId, original.id)), { uid, name: String(name || '').slice(0, 120), deckId, cardId: original.id, kind: 'delete', original, status: 'pending', createdAt: serverTimestamp() });
}

// Admin hoặc Mod duyệt. Đồng ý: thẻ trong bộ thẻ đổi theo đề xuất → mọi Member thấy. Từ chối: bỏ bản sửa riêng của Member đó.
export async function reviewProposal(proposal, approve, reviewerUid) {
  const review = { status: approve ? 'approved' : 'rejected', reviewedBy: reviewerUid, reviewedAt: serverTimestamp() };
  // Yêu cầu xoá. Đồng ý: thẻ ẩn khỏi bộ thẻ chung (mọi người). Từ chối: bộ thẻ chung giữ nguyên, thẻ vẫn chỉ mất ở người đã yêu cầu.
  if (proposal.kind === 'delete') {
    if (approve) return replaceDeckCard(proposal.deckId, { id: proposal.cardId }, reviewerUid, transaction => transaction.update(proposalRef(proposal.id), review), 'review', { hide: true });
    await updateDoc(proposalRef(proposal.id), review);
    return null;
  }
  if (approve) return replaceDeckCard(proposal.deckId, proposal.proposed, reviewerUid, transaction => transaction.update(proposalRef(proposal.id), review), 'review');
  await updateDoc(proposalRef(proposal.id), review);
  // Bản sửa riêng đã mất thì thôi: đề xuất đã được đánh dấu từ chối.
  await setDoc(cardEditsRef(proposal.uid, proposal.deckId), { cards: { [proposal.cardId]: deleteField() }, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
  return null;
}

// ---------- Lịch sử bộ thẻ (Admin) ----------
// Mỗi mục là bộ thẻ ngay trước một lần sửa; mới nhất ở đầu.
export async function listDeckHistory(deckId) {
  const snapshot = await getDocs(query(collection(db, 'ankiDeckHistory'), where('deckId', '==', deckId)));
  return snapshot.docs.map(item => ({ id: item.id, ...item.data(), cards: (item.data().cards || []).map(normalizeCard) }))
    .sort((a, b) => (Number(b.version) || 0) - (Number(a.version) || 0));
}

// Khôi phục = lưu lại bản cũ thành phiên bản mới (bản đang có cũng được cất vào lịch sử, nên khôi phục nhầm vẫn quay lại được).
export function restoreDeckVersion(deckId, entry, editor) {
  const meta = { courseId: entry.courseId, lecturerId: entry.lecturerId, slug: entry.slug, number: entry.number, date: entry.date, title: entry.title };
  return saveDeck(deckId, meta, entry.cards || [], entry.status, editor, 'restore');
}

// ---------- Chuyển bộ thẻ sang bài khác trong buổi (Admin) ----------
// Link tài nguyên và bộ thẻ gắn theo vị trí bài (Bài 1, Bài 2…). Đổi thứ tự bài thì dùng hàm này để đưa bộ thẻ theo bài.
//   from/to: { deckId, slug, title }. Bài đích đã có bộ thẻ thì hai bộ đổi chỗ.
//   Đi theo bộ thẻ: bản xem trước, mục lục, tiến độ học và thẻ tự sửa của mọi người, file Obsidian đã nhớ trên máy này.
//   Lịch sử bộ thẻ cũ vẫn nằm ở chỗ cũ; trước khi chuyển, bản đang có ở mỗi chỗ được cất vào lịch sử của chỗ đó.
export async function moveDeck(from, to, editorValue = '') {
  const [result] = await moveDecks([{ from, to }], editorValue);
  return result || { swapped: false, learners: 0 };
}

// Dời nhiều bộ thẻ một lượt (kéo bài sang buổi khác làm cả dãy bài dịch chỗ).
//   Các bước chạy đúng thứ tự như gọi moveDeck lần lượt, nhưng chỉ kiểm đề xuất một lần,
//   đọc danh sách người dùng một lần, và mỗi người được xử lý song song (trước đây tuần tự từng người × từng bước → rất chậm).
export async function moveDecks(steps, editorValue = '') {
  const list = (steps || []).filter(step => step?.from?.deckId && step?.to?.deckId);
  if (!list.length) return [];
  const editor = editorOf(editorValue);
  const allIds = [...new Set(list.flatMap(step => [step.from.deckId, step.to.deckId]))];
  const pending = await getDocs(query(collection(db, 'ankiCardProposals'), where('status', '==', 'pending')));
  if (pending.docs.some(item => allIds.includes(item.data().deckId))) throw new Error('Còn đề xuất sửa thẻ chưa duyệt ở bộ thẻ này: duyệt xong rồi chuyển.');

  const results = [];
  for (const { from, to } of list) results.push({ swapped: await moveDeckDocs(from, to, editor), learners: 0 });

  // Tiến độ học và thẻ tự sửa của từng người đi theo bộ thẻ: đọc một lần, áp mọi bước trong máy, ghi một lần.
  const groups = [...new Set(list.map(step => progressGroupFor(step.from.courseId, step.from.lecturerId)))];
  const users = await getDocs(collection(db, 'users'));
  const counts = await mapLimit(users.docs, 8, async user => {
    let changed = false;
    await Promise.all(groups.map(async group => {
      const progressRef = doc(db, 'users', user.id, 'ankiProgress', group);
      const progress = await getDoc(progressRef);
      if (!progress.exists()) return;
      const before = { ...(progress.data()?.decks || {}) };
      const after = { ...before };
      list.filter(step => progressGroupFor(step.from.courseId, step.from.lecturerId) === group).forEach(({ from, to }) => {
        const changes = swapEntries(after, from.slug, to.slug);
        if (changes) Object.entries(changes).forEach(([slug, value]) => { if (value === undefined) delete after[slug]; else after[slug] = value; });
      });
      const slugs = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(slug => before[slug] !== after[slug]);
      if (!slugs.length) return;
      const fields = slugs.flatMap(slug => [new FieldPath('decks', slug), after[slug] === undefined ? deleteField() : after[slug]]);
      await updateDoc(progressRef, ...fields, 'updatedAt', serverTimestamp());
      changed = true;
    }));
    // Thẻ tự sửa và thẻ tự Ẩn / Xoá của từng người cũng đi theo bộ thẻ.
    await Promise.all([cardEditsRef, hiddenRef].map(async ref => {
      const snapshots = await Promise.all(allIds.map(id => getDoc(ref(user.id, id))));
      if (!snapshots.some(snapshot => snapshot.exists())) return;
      const before = Object.fromEntries(allIds.map((id, index) => [id, snapshots[index].exists() ? snapshots[index].data() : undefined]));
      const after = { ...before };
      list.forEach(({ from, to }) => { const value = after[from.deckId]; after[from.deckId] = after[to.deckId]; after[to.deckId] = value; });
      await Promise.all(allIds.filter(id => before[id] !== after[id]).map(id => after[id] !== undefined
        ? setDoc(ref(user.id, id), { ...after[id], updatedAt: serverTimestamp() })
        : deleteDoc(ref(user.id, id))));
    }));
    return changed ? 1 : 0;
  });
  list.forEach(({ from, to }) => swapStoredValue(`myhome-deck-obsidian:${from.deckId}`, `myhome-deck-obsidian:${to.deckId}`));
  if (results.length) results[results.length - 1].learners = counts.reduce((sum, value) => sum + value, 0);
  return results;
}

// Chạy fn cho từng phần tử, tối đa `limit` việc cùng lúc.
async function mapLimit(items, limit, fn) {
  const output = new Array(items.length);
  let next = 0;
  const worker = async () => { while (next < items.length) { const index = next; next += 1; output[index] = await fn(items[index], index); } };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return output;
}

// Phần bộ thẻ của một bước chuyển (bộ thẻ, bản xem trước, lịch sử, mục lục) trong một transaction.
async function moveDeckDocs(fromSpot, toSpot, editor) {
  return runTransaction(db, async transaction => {
    let [from, to] = [fromSpot, toSpot];
    let [source, target] = await Promise.all([from, to].map(spot => transaction.get(deckRef(spot.deckId))));
    // Đổi chỗ là đối xứng: chỗ nguồn trống mà chỗ đích có bộ thẻ thì đảo hai bên; cả hai trống thì không làm gì.
    if (!source.exists()) {
      if (!target.exists()) return false;
      [source, target] = [target, source];
      [from, to] = [to, from];
    }
    const snapshots = [source, target].filter(snapshot => snapshot.exists());
    // Đọc hết trước khi ghi (luật của transaction).
    const histories = await Promise.all(snapshots.map(snapshot => transaction.get(historyRef(snapshot.id, Number(snapshot.data().version) || 0))));
    const version = movedDeckVersion(...snapshots.map(snapshot => snapshot.data().version));
    snapshots.forEach((snapshot, index) => {
      if (histories[index].exists()) return;
      const data = snapshot.data();
      transaction.set(histories[index].ref, {
        deckId: snapshot.id, version: Number(data.version) || 0, courseId: data.courseId, lecturerId: data.lecturerId, slug: data.slug, number: Number(data.number) || 0,
        date: String(data.date || ''), title: String(data.title || ''), status: data.status === 'published' ? 'published' : 'draft',
        cards: data.cards || [], savedBy: editor.uid, savedByName: String(editor.name || '').slice(0, 120), action: 'edit', savedAt: serverTimestamp()
      });
    });
    const place = (snapshot, spot) => {
      const data = snapshot.data();
      const cards = (data.cards || []).map(normalizeCard);
      const info = {
        courseId: String(data.courseId), lecturerId: String(data.lecturerId), slug: String(spot.slug),
        // Chuyển bộ thẻ sang buổi khác (kéo bài trong Thư viện): số buổi + ngày theo chỗ mới.
        number: Number(spot.number ?? data.number) || 0, date: String(spot.date ?? data.date ?? ''), title: String(spot.title ?? data.title ?? '').slice(0, 300),
        status: data.status === 'published' ? 'published' : 'draft', version
      };
      transaction.set(deckRef(spot.deckId), { ...info, cards, updatedAt: serverTimestamp(), updatedBy: editor.uid });
      transaction.set(previewRef(spot.deckId), previewDoc(info, cards));
      return { ...info, cards: cards.length, itemIds: deckItemIds(cards), updatedAt: new Date().toISOString() };
    };
    const decks = { [to.deckId]: place(source, to) };
    if (target.exists()) decks[from.deckId] = place(target, from);
    else {
      transaction.delete(deckRef(from.deckId));
      transaction.delete(previewRef(from.deckId));
      decks[from.deckId] = deleteField();
    }
    transaction.set(indexRef(), { decks, updatedAt: serverTimestamp() }, { merge: true });
    return target.exists();
  });
}

function swapStoredValue(fromKey, toKey, storage = globalThis.localStorage) {
  try {
    const changes = swapEntries({ [fromKey]: storage.getItem(fromKey) ?? undefined, [toKey]: storage.getItem(toKey) ?? undefined }, fromKey, toKey);
    Object.entries(changes || {}).forEach(([key, value]) => value === undefined ? storage.removeItem(key) : storage.setItem(key, value));
  } catch { /* máy không có bộ nhớ trình duyệt thì bỏ qua */ }
}

// Mẫu thẻ dùng chung cho người soạn (Admin/Mod): shared/ankiTemplates { items: [...] }. Chưa có thì dùng mẫu có sẵn.
const templatesRef = () => doc(db, 'shared', 'ankiTemplates');
export async function loadTemplates() {
  const snapshot = await getDoc(templatesRef());
  return snapshot.exists() ? cleanTemplates(snapshot.data()?.items) : cleanTemplates(DEFAULT_TEMPLATES);
}
export async function saveTemplates(items, uid = '') {
  const clean = cleanTemplates(items);
  await setDoc(templatesRef(), { items: clean, updatedAt: serverTimestamp(), updatedBy: uid });
  return clean;
}

// Cờ Quan trọng / Tạm dừng / Ẩn của cây Bộ thẻ (deck-flags.js): 1 tài liệu, Admin ghi, mọi người đọc.
// Cùng tài liệu có tags { deckId: key } (tag bộ thẻ, 0.6.76): Admin/Mod ghi riêng trường này.
const flagsRef = () => doc(db, 'shared', 'deckFlags');
export function subscribeDeckFlags(onChange, onError) {
  return listenDoc(flagsRef(), snapshot => onChange({ ...(snapshot.data()?.nodes || {}) }, { ...(snapshot.data()?.tags || {}) }), onError);
}
// Chỉ thay trường nodes, giữ nguyên tags.
export async function saveDeckFlags(nodes, uid = '') {
  await setDoc(flagsRef(), { nodes, updatedAt: serverTimestamp(), updatedBy: uid }, { mergeFields: ['nodes', 'updatedAt', 'updatedBy'] });
}
// Đọc tag mọi bộ thẻ một lần (Soạn bài: hiện sẵn tag của bộ sắp nạp).
export async function loadDeckTags() {
  const snapshot = sharedSnapshot(flagsRef()) || await getDoc(flagsRef());
  return { ...(snapshot.data()?.tags || {}) };
}
// Tag một bộ thẻ (key rỗng = bỏ tag).
export async function saveDeckTag(deckId, key, uid = '') {
  await setDoc(flagsRef(), { tags: { [deckId]: key || deleteField() }, updatedAt: serverTimestamp(), updatedBy: uid }, { merge: true });
}
