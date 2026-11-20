// Đếm người online và số người đã truy cập (kể cả Guest chưa đăng nhập), hiện ở menu Tài khoản › Thông tin.
//   presence/{mã máy} { seen }: mỗi trình duyệt / app một mã ngẫu nhiên lưu trên máy (không gắn tên, email).
//   Chỉ ghi khi mở trang và khi có thao tác (bấm, gõ, cuộn), tối đa 1 lượt mỗi 10 phút;
//   online = có thao tác trong 30 phút gần nhất. Để trang yên không thao tác thì không ghi gì.
//   Đã truy cập = số mã máy từng ghi (một người dùng 2 máy tính là 2).
//   Lượt truy cập: presenceStats/visits { count } cộng 1 khi có hoạt động sau hơn 30 phút không hoạt động
//   (sáng học, tối học lại = 2 lượt). Giờ hoạt động cuối lưu trên máy, không tốn lượt ghi.
//   Chỉ đếm khi anh mở menu (3 lượt đọc, nhớ 1 phút); không đọc danh sách tài liệu.
import { Timestamp, collection, doc, getCountFromServer, getDocFromServer, increment, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { addReads } from './read-meter.js';

// Nạp firebase.js trễ (chỉ trong trình duyệt) để test không phải khởi động Firebase.
const firestoreReady = () => import('../firebase.js').then(module => module.rootFirestore);

const KEY = 'myhome-visitor-id';
const LAST_ACTIVE_KEY = 'myhome-last-active';
const WRITE_GAP_MS = 10 * 60 * 1000;
export const ONLINE_WINDOW_MS = 30 * 60 * 1000;
const COUNT_CACHE_MS = 60 * 1000;
export const VISITOR_ID_PATTERN = /^[a-z0-9]{16,40}$/;

let memoryId = '';
const newId = () => (globalThis.crypto?.randomUUID?.() || `${Date.now()}${Math.random()}`).replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 32).padEnd(16, '0');
export function visitorId() {
  try {
    let id = localStorage.getItem(KEY) || '';
    if (!VISITOR_ID_PATTERN.test(id)) { id = newId(); localStorage.setItem(KEY, id); }
    return id;
  } catch {
    memoryId ||= newId();
    return memoryId;
  }
}

let started = false;
let lastWrite = 0;
let memoryLastActive = 0;
// Ghi giờ hoạt động mới nhất (trên máy, dùng chung các tab), trả về giờ hoạt động trước đó.
function touch(now) {
  let previous = memoryLastActive;
  try { previous = Number(localStorage.getItem(LAST_ACTIVE_KEY)) || 0; localStorage.setItem(LAST_ACTIVE_KEY, String(now)); } catch { /* không có bộ nhớ trình duyệt */ }
  memoryLastActive = now;
  return previous;
}
export const isNewVisit = (previous, now) => !previous || now - previous > ONLINE_WINDOW_MS;

async function markActive() {
  const now = Date.now();
  const newVisit = isNewVisit(touch(now), now);
  if (!newVisit && now - lastWrite < WRITE_GAP_MS) return;
  lastWrite = now;
  const db = await firestoreReady();
  try { await setDoc(doc(db, 'presence', visitorId()), { seen: serverTimestamp() }); } catch { lastWrite = 0; /* mạng lỗi: thao tác sau ghi lại */ }
  if (newVisit) try { await setDoc(doc(db, 'presenceStats', 'visits'), { count: increment(1) }, { merge: true }); } catch { /* bỏ qua */ }
}

export function startPresence() {
  if (started || typeof window === 'undefined') return;
  started = true;
  markActive();
  for (const type of ['pointerdown', 'keydown', 'wheel', 'touchstart']) window.addEventListener(type, markActive, { passive: true, capture: true });
}

let cache = null;
export async function loadPresenceCounts(now = Date.now()) {
  if (cache && now - cache.at < COUNT_CACHE_MS) return cache;
  const db = await firestoreReady();
  const visitors = collection(db, 'presence');
  const [online, total, visits] = await Promise.all([
    getCountFromServer(query(visitors, where('seen', '>=', Timestamp.fromMillis(now - ONLINE_WINDOW_MS)))),
    getCountFromServer(visitors),
    getDocFromServer(doc(db, 'presenceStats', 'visits')).catch(() => null)
  ]);
  addReads(3);
  cache = { at: now, online: online.data().count, total: total.data().count, visits: Number(visits?.data()?.count) || 0 };
  return cache;
}
