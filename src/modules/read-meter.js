// Đếm lượt đọc Firestore của từng tài khoản (ước tính phía app, xem firestore-metered.js).
//   readUsage/{uid} { days: { 'YYYY-MM-DD': n } chỉ giữ tháng này, months: { 'YYYY-MM': tổng } }
//   Đếm trên máy, ~5 phút hoặc khi rời trang mới ghi gộp một lần (tốn vài lượt ghi mỗi phiên).
//   Hiển thị = số đếm × 1,2 (cộng 20% cho phần không đếm được: Console, Cloud Functions, sai số).
import { deleteField, doc, increment, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
// Nạp firebase.js trễ (chỉ trong trình duyệt) để các module/test dùng bộ đếm không phải khởi động Firebase.
let fb = null;
const firebaseReady = typeof window !== 'undefined' ? import('../firebase.js').then(module => { fb = module; return module; }) : Promise.resolve(null);

export const READ_MARKUP = 1.2;
export const FREE_READS_PER_DAY = 50000;
// Giá tham khảo khi vượt hạn miễn phí (USD / 100.000 lượt đọc); kiểm tra lại ở trang giá Firebase.
export const USD_PER_100K_READS = 0.06;
export const READ_EVENT = 'myhome-reads';
const FLUSH_MS = 5 * 60 * 1000;

const pad = value => String(value).padStart(2, '0');
export const dayKey = (now = new Date()) => `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
export const monthKey = (now = new Date()) => dayKey(now).slice(0, 7);
export const shown = value => Math.round((Number(value) || 0) * READ_MARKUP);

// pending: uid → { 'YYYY-MM-DD': n }
const pending = new Map();
let timer = null;
let notifyQueued = false;

function notify() {
  if (notifyQueued || typeof window === 'undefined') return;
  notifyQueued = true;
  setTimeout(() => { notifyQueued = false; window.dispatchEvent(new Event(READ_EVENT)); }, 300);
}

export function addReads(count = 1) {
  const n = Math.max(0, Math.round(Number(count) || 0));
  const uid = fb?.auth?.currentUser?.uid;
  if (!n || !uid || fb.isGuestFirebaseSession()) return;
  const day = dayKey();
  const entry = pending.get(uid) || {};
  entry[day] = (entry[day] || 0) + n;
  pending.set(uid, entry);
  if (!timer && typeof setTimeout === 'function') timer = setTimeout(() => { timer = null; flushReads(); }, FLUSH_MS);
  notify();
}

export const pendingReads = (uid, day = dayKey()) => pending.get(uid)?.[day] || 0;
export const pendingMonthReads = (uid, month = monthKey()) => Object.entries(pending.get(uid) || {}).filter(([day]) => day.startsWith(month)).reduce((sum, [, n]) => sum + n, 0);

// Ghi bằng kết nối gốc: tài khoản con bị đóng (deleteApp) vẫn ghi được; luật cho chủ tài khoản hoặc Admin ghi.
export async function flushReads() {
  if (timer) { clearTimeout(timer); timer = null; }
  if (!(await firebaseReady)) return;
  const jobs = [...pending.entries()];
  pending.clear();
  await Promise.all(jobs.map(async ([uid, days]) => {
    const months = {};
    for (const [day, n] of Object.entries(days)) months[day.slice(0, 7)] = (months[day.slice(0, 7)] || 0) + n;
    try {
      await setDoc(doc(fb.rootFirestore, 'readUsage', uid), {
        days: Object.fromEntries(Object.entries(days).map(([day, n]) => [day, increment(n)])),
        months: Object.fromEntries(Object.entries(months).map(([month, n]) => [month, increment(n)])),
        updatedAt: serverTimestamp()
      }, { merge: true });
    } catch {
      // Ghi lỗi (mất mạng…): cộng lại để lần sau ghi tiếp.
      const entry = pending.get(uid) || {};
      for (const [day, n] of Object.entries(days)) entry[day] = (entry[day] || 0) + n;
      pending.set(uid, entry);
    }
  }));
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => { flushReads(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushReads(); });
}

// Sang tháng mới: bỏ số từng ngày của tháng cũ, chỉ giữ tổng tháng (tổng đã được cộng dần sẵn).
export function staleDays(data, now = new Date()) {
  const month = monthKey(now);
  return Object.keys(data?.days || {}).filter(day => !day.startsWith(month));
}

export function summarizeUsage(data, uid = '', now = new Date()) {
  const month = monthKey(now); const today = dayKey(now);
  const days = Object.fromEntries(Object.entries(data?.days || {}).filter(([day]) => day.startsWith(month)));
  const extraToday = uid ? pendingReads(uid, today) : 0;
  if (extraToday) days[today] = (days[today] || 0) + extraToday;
  const months = { ...(data?.months || {}) };
  const extraMonth = uid ? pendingMonthReads(uid, month) : 0;
  if (extraMonth) months[month] = (months[month] || 0) + extraMonth;
  return { today: days[today] || 0, month: months[month] || 0, days, months };
}

// Theo dõi số của chính mình (1 listener, không đi qua bộ đếm để khỏi tự đếm vòng).
let own = { uid: '', data: null, stop: null };
export function watchOwnUsage(uid) {
  if (own.uid === uid) return;
  own.stop?.();
  own = { uid, data: null, stop: null };
  if (!uid) return notify();
  const current = own;
  firebaseReady.then(module => {
    if (!module || own !== current) return;
    current.stop = onSnapshot(doc(module.rootFirestore, 'readUsage', uid), snapshot => {
    current.data = snapshot.data() || null;
    const stale = staleDays(current.data);
    if (stale.length) setDoc(snapshot.ref, { days: Object.fromEntries(stale.map(day => [day, deleteField()])) }, { merge: true }).catch(() => {});
    notify();
    }, () => {});
  });
}
export const ownUsage = () => summarizeUsage(own.data, own.uid);
export const ownUsageUid = () => own.uid;
