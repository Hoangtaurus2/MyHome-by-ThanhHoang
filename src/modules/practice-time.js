// Giờ luyện tập ở Phòng tập (0.6.53, anh chốt 2026-12-10):
//   - Chỉ đếm khi đang làm bài (có câu hỏi trên màn hình, kể cả Tính nhẩm) và trang đang hiện; tạm dừng, đứng ở màn chọn thì không đếm.
//   - Quá 2 phút không bấm, gõ, chạm thì ngừng đếm (để máy tự chạy không tính).
//   - Thi đấu (mở phòng hoặc vào chơi bằng QR) không tính.
//   - Giới hạn mỗi ngày: Guest 10 phút, User 30 phút; Member, Mod, Admin không giới hạn. Chỉ chặn ở web, sang ngày mới tính lại.
//   - Giờ luyện tập cũng là 1 trong 3 cách giữ lửa (20 phút, functions/src/fire-rules.js) và là điểm Kỉ luật ở Bảng xếp hạng.
// Trên máy: localStorage theo tài khoản (Guest dùng chung khoá 'guest'). Lên tài khoản: users/{uid}/ankiActivity/{năm}
//   days.{ngày}.practice.{mã máy} = tổng giây của máy đó trong ngày (ghi đè như giờ ngồi học), lưu mỗi 2 phút và khi dừng.
import { dayOf } from './study-time.js';

export const PRACTICE_LIMITS = { guest: 10 * 60, user: 30 * 60 };
export const PRACTICE_IDLE_MS = 2 * 60_000;
export const PRACTICE_SAVE_MS = 2 * 60_000;
export const practiceLimit = role => PRACTICE_LIMITS[role] ?? Infinity;
export const minutesText = seconds => `${Math.max(0, Math.ceil(seconds / 60))} phút`;

export function practiceLimitMessage(role) {
  if (role === 'guest') return `Hôm nay Khách dùng Phòng tập được ${minutesText(PRACTICE_LIMITS.guest)}, đã hết. Đăng nhập tài khoản User để được ${minutesText(PRACTICE_LIMITS.user)} mỗi ngày.`;
  return `Hôm nay User dùng Phòng tập được ${minutesText(PRACTICE_LIMITS.user)}, đã hết. Mai dùng tiếp, hoặc lên Member để không giới hạn.`;
}

const memory = new Map();
const browserStorage = {
  getItem: key => { try { return localStorage.getItem(key); } catch { return memory.get(key) ?? null; } },
  setItem: (key, value) => { try { localStorage.setItem(key, value); } catch { memory.set(key, value); } }
};
const keyOf = uid => `myhome-practice-time-${uid || 'guest'}`;
const randomId = () => Math.random().toString(36).slice(2, 10).padEnd(8, '0');
const KEEP_DAYS = 35;

export function readPractice(uid, storage = browserStorage) {
  let saved = null;
  try { saved = JSON.parse(storage.getItem(keyOf(uid)) || 'null'); } catch { /* hỏng: làm lại */ }
  return { dev: `p${randomId()}`, days: {}, saved: {}, ...(saved && typeof saved === 'object' ? saved : {}) };
}
const writePractice = (uid, state, storage) => storage.setItem(keyOf(uid), JSON.stringify(state));

// Lịch học + giờ luyện tập mới nhất trên máy này (kể cả phần chưa lưu).
export function withLocalPractice(uid, days = {}, now = Date.now(), storage = browserStorage) {
  if (!uid || !storage.getItem(keyOf(uid))) return days;
  const state = readPractice(uid, storage);
  const next = { ...days };
  for (const [day, seconds] of Object.entries(state.days)) {
    if (day > dayOf(now)) continue;
    const value = Math.max(Number(seconds) || 0, Number(next[day]?.practice?.[state.dev]) || 0);
    if (value) next[day] = { ...(next[day] || {}), practice: { ...(next[day]?.practice || {}), [state.dev]: value } };
  }
  return next;
}

// Giây đã dùng hôm nay: máy này + các máy khác đã lưu lên tài khoản (savedEntry = days[hôm nay] của tài khoản).
export function usedToday(state, savedEntry, now = Date.now()) {
  const others = Object.entries(savedEntry?.practice || {}).filter(([dev]) => dev !== state.dev).reduce((sum, [, value]) => sum + (Number(value) || 0), 0);
  return others + (Number(state.days[dayOf(now)]) || 0);
}

// Đồng hồ luyện tập của một trang Phòng tập. otherSeconds(): giây các máy khác đã lưu hôm nay (Guest = 0).
export function createPracticeClock({ uid = '', role = 'guest', storage = browserStorage, save = null, savedEntry = () => null, onTick = () => {} } = {}) {
  const limit = practiceLimit(role);
  let timer = 0; let onLimit = null; let lastActivity = 0; let lastSave = 0;
  const read = () => readPractice(uid, storage);
  const used = (now = Date.now()) => usedToday(read(), savedEntry(dayOf(now)), now);
  const left = (now = Date.now()) => Math.max(0, limit - used(now));
  const flush = (now = Date.now(), final = false) => {
    if (!uid || !save) return;
    const state = read();
    const unsaved = Object.fromEntries(Object.entries(state.days).filter(([day, seconds]) => seconds && state.saved[day] !== seconds));
    if (!Object.keys(unsaved).length) return;
    lastSave = now;
    Promise.resolve(save(state.dev, unsaved, final)).then(() => {
      const latest = read();
      const saved = { ...latest.saved, ...unsaved };
      const oldest = dayOf(now - KEEP_DAYS * 86_400_000);
      const keep = Object.keys(latest.days).filter(day => day >= oldest);
      writePractice(uid, { ...latest, days: Object.fromEntries(keep.map(day => [day, latest.days[day]])), saved: Object.fromEntries(keep.filter(day => day in saved).map(day => [day, saved[day]])) }, storage);
    }, () => {});
  };
  const tick = () => {
    const now = Date.now();
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    if (now - lastActivity > PRACTICE_IDLE_MS) return;
    const state = read();
    const day = dayOf(now);
    state.days = { ...state.days, [day]: (Number(state.days[day]) || 0) + 1 };
    writePractice(uid, state, storage);
    onTick();
    if (now - lastSave >= PRACTICE_SAVE_MS) flush(now);
    if (left(now) <= 0) { const done = onLimit; stop(); done?.(practiceLimitMessage(role)); }
  };
  const activity = () => { lastActivity = Date.now(); };
  const EVENTS = ['pointerdown', 'keydown', 'touchstart', 'wheel'];
  function start(handler) {
    onLimit = handler;
    lastActivity = Date.now();
    if (timer) return true;
    if (left() <= 0) { onLimit = null; return false; }
    if (!lastSave) lastSave = Date.now();
    timer = setInterval(tick, 1000);
    if (typeof document !== 'undefined') EVENTS.forEach(name => document.addEventListener(name, activity, { passive: true }));
    return true;
  }
  function stop() {
    if (!timer) return;
    clearInterval(timer); timer = 0; onLimit = null;
    if (typeof document !== 'undefined') EVENTS.forEach(name => document.removeEventListener(name, activity));
    flush(Date.now(), true); // dừng/rời Phòng tập: gửi luôn số phút cho Bảng xếp hạng
  }
  return { start, stop, left, used, limited: Number.isFinite(limit), flush, running: () => Boolean(timer), message: () => practiceLimitMessage(role) };
}

// Lưu giờ luyện tập lên tài khoản: days.{ngày}.practice.{mã máy} = giây (ghi đè).
export async function savePracticeTime(uid, dev, days, final = false) {
  const [{ doc, setDoc, serverTimestamp }, { db }] = await Promise.all([import('./firestore-metered.js'), import('../firebase.js')]);
  const byYear = {};
  for (const [day, seconds] of Object.entries(days)) (byYear[day.slice(0, 4)] ||= {})[day] = { practice: { [dev]: seconds } };
  await Promise.all(Object.entries(byYear).map(([year, values]) => setDoc(doc(db, 'users', uid, 'ankiActivity', year), { days: values, updatedAt: serverTimestamp() }, { merge: true })));
  // Số phút cho Bảng xếp hạng / lửa (studyProof, 0.7.4): tự giãn 10 phút một lần; dừng/rời Phòng tập hoặc trang đang ẩn thì gửi ngay.
  const { syncStudyProof } = await import('./study-proof.js');
  syncStudyProof(uid, { force: final || (typeof document !== 'undefined' && document.visibilityState === 'hidden') });
}
