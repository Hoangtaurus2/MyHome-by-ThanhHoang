// Giữ lửa (0.5.86). Luật anh Hoàng chốt ngày 2026-11-24:
//   - Một ngày giữ lửa = trong ngày học/ôn ít nhất 20 thẻ VÀ ngồi học (tương tác) ít nhất 5 phút (giờ ngồi học của study-time.js).
//   - Ngày giữ lửa thì lửa +1, ngày không đạt thì lửa −1; về 0 là tắt, học lại thì lên 1. Mọi người bắt đầu từ 0 (từ ngày 24/11/2026).
//   - User học được 100 + 20 × (lửa − 1) thẻ mỗi ngày (lửa 0 hoặc 1 đều 100), không có trần. Tính theo lửa đầu ngày nên trong ngày không đổi.
//   - Hiện 🔥 kèm số ngày ở chỗ số token cạnh nút Tài khoản cho User và Member; Mod, Admin không có lửa (vẫn thấy token).
//   - Lửa chỉ để tăng giới hạn thẻ, không liên quan việc lên Member.
//   - Quà Admin tặng theo ngày: 🐝 Chăm chỉ +100 thẻ/ngày (ong bay ở Phòng học), 🦉 Cú đêm +200 thẻ/ngày (cú ở Thư viện), xem critters.js.
//     users/{uid}/gifts/current { bee, owl, books, grad, gold: 'YYYY-MM-DD' } = ngày cuối còn quà; chỉ Admin ghi được (firestore.rules).
// Lưu: users/{uid}/ankiStats/fire { fire, day } = lửa đầu ngày `day`. Mỗi ngày ghi tối đa 1 lần (khi sang ngày mới),
// các ngày ở giữa tính lại từ lịch học users/{uid}/ankiActivity/{năm} (số thẻ days.{ngày}.cards, giờ ngồi học days.{ngày}.room).
import { dayOf, studySeconds, withLocalTime } from './study-time.js';

export const FIRE_START = '2026-11-24';
export const FIRE_EVENT = 'myhome-fire';
export const KEEP_CARDS = 20;
export const KEEP_SECONDS = 5 * 60;
export const BASE_CARDS = 100;
export const STEP_CARDS = 20;

export const GIFTS = {
  bee: { emoji: '🐝', name: 'Chăm chỉ', bonus: 100 },
  owl: { emoji: '🦉', name: 'Cú đêm', bonus: 200 },
  books: { emoji: '📚', name: 'Mọt sách', bonus: 300 },
  grad: { emoji: '🎓', name: 'Học bá', bonus: 400 },
  gold: { emoji: '🥇', name: 'Quán quân', bonus: 500 }
};
export const GIFT_KEYS = Object.keys(GIFTS);
const isDay = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
// Quà còn hạn hôm nay: [{ key, emoji, name, bonus, until }].
export const activeGifts = (gifts, today) => GIFT_KEYS.filter(key => isDay(gifts?.[key]) && gifts[key] >= today).map(key => ({ key, ...GIFTS[key], until: gifts[key] }));
// Số ngày quà còn lại, tính cả hôm nay (hết hôm nay = 1).
export const giftDaysLeft = (until, today) => { const ms = day => { const [y, m, d] = day.split('-').map(Number); return Date.UTC(y, m - 1, d); }; return Math.max(0, Math.round((ms(until) - ms(today)) / 86400000) + 1); };
// Ô quà ở cột Quà của Quản trị: đủ 5 ô theo thứ tự GIFT_KEYS. Không có quà thì ô mờ (left 0), có quà thì sáng kèm số ngày còn lại (tính cả hôm nay).
export const giftCells = (gifts, today) => { const active = Object.fromEntries(activeGifts(gifts, today).map(gift => [gift.key, gift])); return GIFT_KEYS.map(key => { const gift = active[key]; const left = gift ? giftDaysLeft(gift.until, today) : 0; return { key, emoji: GIFTS[key].emoji, left, title: left ? `${GIFTS[key].name} +${GIFTS[key].bonus}, còn ${left} ngày · bấm để thêm 1 ngày` : `Tặng ${GIFTS[key].name} +${GIFTS[key].bonus} · bấm để tặng 1 ngày` }; }); };
export const giftBonus = (gifts, today) => activeGifts(gifts, today).reduce((sum, gift) => sum + gift.bonus, 0);
// Tặng thêm `days` ngày: đang còn quà thì nối tiếp sau ngày cuối, hết rồi thì tính từ hôm nay (tặng 2 ngày = hôm nay + mai).
export function giftUntil(current, today, days) {
  const count = Math.max(1, Math.min(365, Math.floor(Number(days) || 0)));
  let day = isDay(current) && current >= today ? nextDay(current) : today;
  for (let index = 1; index < count; index += 1) day = nextDay(day);
  return day;
}

export const showsFire = role => role === 'user' || role === 'member';
export const dayKept = entry => (Number(entry?.cards) || 0) >= KEEP_CARDS && studySeconds(entry) >= KEEP_SECONDS;
export const fireCardLimit = fire => BASE_CARDS + STEP_CARDS * Math.max(0, (Number(fire) || 0) - 1);

const pad = value => String(value).padStart(2, '0');
export const nextDay = day => { const [y, m, d] = day.split('-').map(Number); const date = new Date(y, m - 1, d + 1); return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`; };

const cleanSnapshot = value => {
  const day = typeof value?.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.day) && value.day >= FIRE_START ? value.day : FIRE_START;
  return { fire: Math.max(0, Math.floor(Number(value?.fire) || 0)), day };
};

// Lửa đầu ngày `today`, đi tiếp từ bản lưu { fire, day } qua từng ngày đã qua.
export function rollFire(snapshot, days = {}, today) {
  let { fire, day } = cleanSnapshot(snapshot);
  while (day < today) {
    fire = dayKept(days[day]) ? fire + 1 : Math.max(0, fire - 1);
    day = nextDay(day);
  }
  return { fire, day: day > today ? day : today };
}

// start: lửa đầu ngày; keptToday: hôm nay đã đạt; fire: số hiện (cộng hôm nay nếu đã đạt); limit: số thẻ User học được hôm nay.
export function fireInfo(snapshot, days = {}, today, gifts = {}) {
  const start = rollFire(snapshot, days, today).fire;
  const keptToday = dayKept(days[today]);
  return { start, keptToday, fire: start + (keptToday ? 1 : 0), limit: fireCardLimit(start) + giftBonus(gifts, today), gifts: activeGifts(gifts, today) };
}

// ---------- Trạng thái trong trình duyệt ----------
const state = { uid: '', role: '', snapshot: null, days: {}, gifts: {}, today: null, loading: null };
const store = () => Promise.all([import('./firestore-metered.js'), import('../firebase.js')]);

export const fireReady = uid => Boolean(uid) && state.uid === uid && Boolean(state.snapshot);
export function currentFire(now = new Date()) {
  if (!state.snapshot) return null;
  const today = dayOf(now.getTime());
  const days = withLocalTime(state.uid, state.today ? { ...state.days, [today]: mergeEntry(state.days[today], state.today) } : state.days, now.getTime());
  return fireInfo(state.snapshot, days, today, state.gifts);
}
// Giới hạn thẻ hôm nay của User (chưa tải xong thì tạm 100).
export const currentCardLimit = () => currentFire()?.limit ?? BASE_CARDS;

const mergeEntry = (a = {}, b = {}) => ({
  ...a, ...b,
  cards: Math.max(Number(a?.cards) || 0, Number(b?.cards) || 0),
  room: { ...(a?.room || {}), ...Object.fromEntries(Object.entries(b?.room || {}).map(([dev, s]) => [dev, Math.max(Number(s) || 0, Number(a?.room?.[dev]) || 0)])) }
});

// Tải lửa của tài khoản (một lần mỗi phiên): 1 lượt đọc bản lưu + lịch học các năm cần dùng; sang ngày mới thì ghi bản lưu 1 lần.
export function ensureFire(uid, role = state.role) {
  if (!uid) return Promise.resolve(null);
  if (state.uid !== uid) Object.assign(state, { uid, snapshot: null, days: {}, gifts: {}, today: null, loading: null });
  state.role = role || state.role;
  if (state.snapshot) { paintFire(); return Promise.resolve(currentFire()); }
  if (state.loading) return state.loading;
  state.loading = (async () => {
    const [{ doc, getDoc, setDoc, serverTimestamp }, { db }] = await store();
    const fireRef = doc(db, 'users', uid, 'ankiStats', 'fire');
    const [fireDoc, giftDoc] = await Promise.all([getDoc(fireRef), getDoc(doc(db, 'users', uid, 'gifts', 'current')).catch(() => null)]);
    const saved = cleanSnapshot(fireDoc.data());
    const now = new Date();
    const today = dayOf(now.getTime());
    const years = [];
    for (let year = Number(saved.day.slice(0, 4)); year <= now.getFullYear(); year += 1) years.push(year);
    const docs = await Promise.all(years.map(year => getDoc(doc(db, 'users', uid, 'ankiActivity', String(year)))));
    const days = Object.assign({}, ...docs.map(snapshot => snapshot.data()?.days || {}));
    if (state.uid !== uid) return null;
    const rolled = rollFire(saved, withLocalTime(uid, days, now.getTime()), today);
    if (rolled.day !== saved.day) setDoc(fireRef, { fire: rolled.fire, day: rolled.day, updatedAt: serverTimestamp() }).catch(() => {});
    Object.assign(state, { snapshot: rolled, days, gifts: giftDoc?.data() || {} });
    paintFire();
    return currentFire();
  })().catch(() => { state.loading = null; return null; });
  return state.loading;
}

// Phòng học báo số liệu hôm nay (kể cả phần chưa lưu) để lửa sáng lên ngay khi vừa đạt.
export function noteFireToday(uid, entry) {
  if (!fireReady(uid) || !entry) return;
  const before = currentFire()?.fire;
  state.today = entry;
  if (currentFire()?.fire !== before) paintFire();
}

const fmt = value => Number(value || 0).toLocaleString('vi-VN');
export function fireBadgeMarkup(info, role) {
  if (!info) return '';
  const tip = [`Giữ lửa ${info.fire} ngày`];
  if (role === 'user') tip.push(`hôm nay học được ${fmt(info.limit)} thẻ`);
  tip.push(info.keptToday ? 'hôm nay đã giữ lửa' : `học ${KEEP_CARDS} thẻ và ${KEEP_SECONDS / 60} phút để giữ lửa hôm nay`);
  const gifts = info.gifts || [];
  for (const gift of gifts) tip.push(`${gift.emoji} ${gift.name}${role === 'user' ? ` +${gift.bonus} thẻ` : ''} đến ${gift.until.slice(8, 10)}/${gift.until.slice(5, 7)}`);
  return `<span class="study-fire${info.fire ? '' : ' is-off'}" title="${tip.join(' · ')}" aria-label="${tip.join(', ')}"><span class="study-fire-icon" aria-hidden="true">🔥</span>${info.fire ? `<b>${info.fire}</b>` : ''}</span>`; // lửa tắt (0): chỉ 🔥 xám, không số
}

export function paintFire() {
  if (typeof document === 'undefined') return;
  const info = currentFire();
  document.querySelectorAll('[data-study-fire]').forEach(element => {
    element.hidden = !info;
    element.innerHTML = fireBadgeMarkup(info, state.role);
  });  // Quà đổi (vừa tải xong…): báo cho ong/cú ở critters.js.
  window.dispatchEvent(new Event(FIRE_EVENT));
}
