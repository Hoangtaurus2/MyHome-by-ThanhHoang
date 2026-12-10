// Chống gian lận khi học thẻ ở Phòng học (0.6.53, anh chốt 2026-12-10). Áp dụng cho User và Member (người có lửa, lên Bảng xếp hạng).
//   - Từ lúc thẻ hiện ra đến lúc bấm Space (lật) hoặc chọn đáp án phải ít nhất 0,5 giây; nhanh hơn thì thẻ đó không được tính
//     (không cộng vào số thẻ trong ngày, giữ lửa, Tập trung).
//   - 10 thẻ nhanh liên tiếp = 1 lần vi phạm. Lần 1 nhắc nhở · lần 2 cảnh cáo · lần 3 vi phạm: Tập trung, Kỉ luật, Bền bỉ về 0
//     (lửa về 0, hôm nay không tính) · lần 4 trở đi: khoá tài khoản 24 giờ.
//   - Số lần vi phạm tính theo tuần: hết Chủ nhật thì xoá, thứ Hai tính lại từ đầu.
// Lưu: users/{uid}/guard/strikes { week: 'YYYY-MM-DD' (thứ Hai), count, lockedUntil: Timestamp | null, penaltyDay, updatedAt }.
//   firestore.rules: chủ tài khoản chỉ được tăng số lần trong tuần, không được rút ngắn thời gian khoá; đang khoá thì không ghi
//   được tiến độ học, lịch học (ankiProgress, ankiActivity).
import { dayOf } from './study-time.js';

export const MIN_ANSWER_MS = 500;
export const FAST_STREAK = 10;
export const LOCK_MS = 24 * 60 * 60 * 1000;
export const GUARD_ROLES = ['user', 'member'];
export const guardsRole = role => GUARD_ROLES.includes(role);

const pad = value => String(value).padStart(2, '0');
// Thứ Hai của tuần chứa `now` (giờ máy).
export function weekStart(now = new Date()) {
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
const millis = value => (typeof value?.toMillis === 'function' ? value.toMillis() : Number(value) || 0);
export const strikeCount = (saved, now = new Date()) => (saved?.week === weekStart(now) ? Math.max(0, Math.floor(Number(saved.count) || 0)) : 0);
export const lockedUntilMs = saved => millis(saved?.lockedUntil);
export const isLocked = (saved, now = Date.now()) => lockedUntilMs(saved) > Number(now);

// Bản ghi sau một lần vi phạm nữa. lockedUntil là số ms (lưu lên thì đổi sang Timestamp).
export function nextStrike(saved, now = new Date()) {
  const count = strikeCount(saved, now) + 1;
  const today = dayOf(now.getTime());
  return {
    week: weekStart(now),
    count,
    lockedUntil: count >= 4 ? now.getTime() + LOCK_MS : (isLocked(saved, now.getTime()) ? lockedUntilMs(saved) : null),
    penaltyDay: count === 3 ? today : (typeof saved?.penaltyDay === 'string' ? saved.penaltyDay : null)
  };
}

export function strikeMessage(count) {
  if (count <= 1) return { title: 'Nhắc nhở', text: `Bạn đang bấm quá nhanh (dưới 0,5 giây mỗi thẻ). Những thẻ này không được tính. Hãy đọc kỹ từng thẻ nhé.` };
  if (count === 2) return { title: 'Cảnh cáo', text: 'Lần thứ 2 trong tuần bạn bấm quá nhanh liên tục. Lần sau sẽ bị trừ toàn bộ Tập trung, Kỉ luật và Bền bỉ.' };
  if (count === 3) return { title: 'Vi phạm', text: 'Lần thứ 3 trong tuần. Tập trung, Kỉ luật và Bền bỉ đã về 0 (lửa về 0, hôm nay không tính). Lần sau tài khoản sẽ bị khoá 24 giờ.' };
  return { title: 'Khoá tài khoản', text: 'Bạn vi phạm lần thứ 4 trong tuần. Tài khoản bị khoá 24 giờ.' };
}

// Đếm thẻ nhanh liên tiếp trong một lượt học. Trả về { fast, strike }: fast = thẻ này không tính; strike = vừa đủ 10 thẻ nhanh liên tiếp.
export function createFastCounter() {
  let streak = 0;
  return {
    check(elapsedMs) {
      if (elapsedMs >= MIN_ANSWER_MS) { streak = 0; return { fast: false, strike: false }; }
      streak += 1;
      if (streak >= FAST_STREAK) { streak = 0; return { fast: true, strike: true }; }
      return { fast: true, strike: false };
    },
    reset() { streak = 0; }
  };
}

// ---------- Trạng thái của tài khoản đang mở ----------
const state = { uid: '', saved: null, loading: null };
const store = () => Promise.all([import('./firestore-metered.js'), import('../firebase.js')]);

export function loadGuard(uid) {
  if (!uid) return Promise.resolve(null);
  if (state.uid === uid && (state.saved || state.loading)) return state.loading || Promise.resolve(state.saved);
  Object.assign(state, { uid, saved: null });
  state.loading = (async () => {
    const [{ doc, getDoc }, { db }] = await store();
    const snapshot = await getDoc(doc(db, 'users', uid, 'guard', 'strikes'));
    if (state.uid === uid) state.saved = snapshot.data() || {};
    return state.saved;
  })().catch(() => { state.loading = null; return null; }).finally(() => { if (state.uid === uid) state.loading = null; });
  return state.loading;
}
export const guardLocked = (uid, now = Date.now()) => Boolean(uid) && state.uid === uid && isLocked(state.saved, now);
export const guardLockedUntil = () => lockedUntilMs(state.saved);

// Ghi thêm một lần vi phạm; trả về số lần trong tuần (để hiện thông báo).
export async function recordStrike(uid, now = new Date()) {
  if (!uid) return 0;
  await loadGuard(uid);
  const next = nextStrike(state.uid === uid ? state.saved : null, now);
  const [{ doc, setDoc, serverTimestamp, Timestamp }, { db }] = await store();
  const data = { ...next, lockedUntil: next.lockedUntil ? Timestamp.fromMillis(next.lockedUntil) : null, updatedAt: serverTimestamp() };
  state.saved = { ...next };
  await setDoc(doc(db, 'users', uid, 'guard', 'strikes'), data);
  return next.count;
}

export function lockedPageHtml(until) {
  const time = new Date(until);
  const text = `${pad(time.getHours())}:${pad(time.getMinutes())} ngày ${pad(time.getDate())}/${pad(time.getMonth() + 1)}`;
  return `<section class="page guard-locked" role="alert"><div class="panel guard-locked-card"><span class="eyebrow">Tài khoản tạm khoá</span><h1>Tạm khoá 24 giờ</h1><p>Tài khoản vi phạm quy định học thẻ 4 lần trong tuần (bấm quá nhanh liên tục). Bạn dùng lại được lúc <b>${text}</b>.</p></div></section>`;
}

// Hộp thông báo vi phạm: chặn phím (Space không học tiếp) đến khi bấm "Đã hiểu" ít nhất 2 giây sau khi hiện.
export function showStrikeNotice(count) {
  if (typeof document === 'undefined') return Promise.resolve();
  const { title, text } = strikeMessage(count);
  return new Promise(resolve => {
    document.body.insertAdjacentHTML('beforeend', `<div class="admin-dialog-backdrop guard-notice${count >= 3 ? ' is-severe' : ''}" style="z-index:1000" data-guard-notice><section class="admin-dialog" role="alertdialog" aria-modal="true" aria-label="${title}"><header><div><span class="eyebrow">Học thẻ</span><h2>${title}</h2></div></header><p>${text}</p><footer><button type="button" class="primary-btn" data-guard-ok disabled>Đã hiểu</button></footer></section></div>`);
    const box = document.body.lastElementChild;
    const button = box.querySelector('[data-guard-ok]');
    const block = event => { event.stopPropagation(); if (event.key !== 'Tab') event.preventDefault(); if (event.key === 'Enter' && !button.disabled) done(); };
    const done = () => { box.remove(); document.removeEventListener('keydown', block, true); resolve(); };
    document.addEventListener('keydown', block, true);
    setTimeout(() => { button.disabled = false; button.focus(); }, 2000);
    button.addEventListener('click', done);
  });
}
