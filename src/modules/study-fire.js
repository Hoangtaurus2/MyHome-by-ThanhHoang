// Giữ lửa (0.5.86, luật mới 0.6.53). Luật nằm ở functions/src/fire-rules.js (dùng chung với bảng xếp hạng hằng đêm):
//   - Từ 10/12/2026: đạt 1 trong 3 mục tiêu trong ngày là giữ lửa: học/ôn 50 thẻ, hoặc 20 phút học, hoặc 20 phút luyện tập (Phòng tập).
//     (24/11 → 9/12: phải đủ 20 thẻ VÀ 5 phút học.)
//   - Ngày giữ lửa thì lửa +1, ngày không đạt thì lửa −1; về 0 là tắt, học lại thì lên 1. Mọi người bắt đầu từ 0 (từ ngày 24/11/2026).
//   - User học được 200 + 20 × lửa thẻ mỗi ngày, không có trần. Tính theo lửa đầu ngày nên trong ngày không đổi.
//   - Hiện 🔥 kèm số ngày ở chỗ số token cạnh nút Tài khoản cho User và Member; Mod, Admin không có lửa (vẫn thấy token).
//   - Lửa chỉ để tăng giới hạn thẻ, không liên quan việc lên Member.
//   - Quà Admin tặng theo ngày: 🐝 Chăm chỉ +100 thẻ/ngày (ong bay ở Phòng học), 🦉 Cú đêm +200 thẻ/ngày (cú ở Thư viện), xem critters.js.
//     users/{uid}/gifts/current { bee, owl, books, grad, gold: 'YYYY-MM-DD' } = ngày cuối còn quà; chỉ Admin ghi được (firestore.rules).
// Lưu: users/{uid}/ankiStats/fire { fire, day } = lửa đầu ngày `day`. Mỗi ngày ghi tối đa 1 lần (khi sang ngày mới),
// các ngày ở giữa tính lại từ lịch học users/{uid}/ankiActivity/{năm} (số thẻ days.{ngày}.cards, giờ ngồi học days.{ngày}.room).
import { dayOf, studySeconds, withLocalTime } from './study-time.js';
import { withLocalPractice } from './practice-time.js';
import { BASE_CARDS, FIRE_START, KEEP_CARDS, KEEP_PRACTICE_SECONDS, KEEP_STUDY_SECONDS, STEP_CARDS, cleanSnapshot, dayKept, fireCardLimit, keptOn, nextDay, practiceSeconds, rollFire } from '../../functions/src/fire-rules.js';

export { BASE_CARDS, FIRE_START, KEEP_CARDS, KEEP_PRACTICE_SECONDS, KEEP_STUDY_SECONDS, STEP_CARDS, dayKept, fireCardLimit, nextDay, rollFire };
export const FIRE_EVENT = 'myhome-fire';
// Câu ngắn về luật giữ lửa (hiện ở nhiều chỗ).
export const KEEP_RULE_TEXT = `${KEEP_CARDS} thẻ, hoặc ${KEEP_STUDY_SECONDS / 60} phút học, hoặc ${KEEP_PRACTICE_SECONDS / 60} phút luyện tập`;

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
const pad = value => String(value).padStart(2, '0');

// start: lửa đầu ngày; keptToday: hôm nay đã đạt; fire: số hiện (cộng hôm nay nếu đã đạt); limit: số thẻ User học được hôm nay.
export function fireInfo(snapshot, days = {}, today, gifts = {}) {
  const start = rollFire(snapshot, days, today).fire;
  const keptToday = keptOn(cleanSnapshot(snapshot), days, today);
  return { start, keptToday, fire: start + (keptToday ? 1 : 0), limit: fireCardLimit(start) + giftBonus(gifts, today), gifts: activeGifts(gifts, today) };
}

// ---------- Trạng thái trong trình duyệt ----------
const state = { uid: '', role: '', snapshot: null, days: {}, years: new Set(), gifts: {}, today: null, loading: null };
const store = () => Promise.all([import('./firestore-metered.js'), import('../firebase.js')]);

export const fireReady = uid => Boolean(uid) && state.uid === uid && Boolean(state.snapshot);
export function currentFire(now = new Date()) {
  if (!state.snapshot) return null;
  const today = dayOf(now.getTime());
  const days = withLocalPractice(state.uid, withLocalTime(state.uid, state.today ? { ...state.days, [today]: mergeEntry(state.days[today], state.today) } : state.days, now.getTime()), now.getTime());
  return fireInfo(state.snapshot, days, today, state.gifts);
}
// Số liệu đã lưu trên tài khoản của một ngày (Phòng tập cộng giờ luyện tập của các máy khác).
export const fireDayEntry = (day, uid) => (uid && state.uid === uid && state.snapshot ? state.days[day] : null);
// Vi phạm lần 3 (study-guard.js): lửa về 0 từ hôm nay.
export async function resetFire(uid, now = new Date()) {
  if (!uid) return;
  const today = dayOf(now.getTime());
  const [{ doc, setDoc, serverTimestamp }, { db }] = await store();
  // penaltyDay: hôm nay không được tính giữ lửa (fire-rules.js keptOn).
  await setDoc(doc(db, 'users', uid, 'ankiStats', 'fire'), { fire: 0, day: today, penaltyDay: today, updatedAt: serverTimestamp() });
  if (state.uid === uid && state.snapshot) { state.snapshot = { fire: 0, day: today, penaltyDay: today }; paintFire(); }
}
// Giới hạn thẻ hôm nay của User (chưa tải xong thì tạm 200).
export const currentCardLimit = () => currentFire()?.limit ?? BASE_CARDS;

const mergeEntry = (a = {}, b = {}) => ({
  ...a, ...b,
  cards: Math.max(Number(a?.cards) || 0, Number(b?.cards) || 0),
  room: { ...(a?.room || {}), ...Object.fromEntries(Object.entries(b?.room || {}).map(([dev, s]) => [dev, Math.max(Number(s) || 0, Number(a?.room?.[dev]) || 0)])) }
});

// Tải lửa của tài khoản (một lần mỗi phiên): 1 lượt đọc bản lưu + lịch học các năm cần dùng; sang ngày mới thì ghi bản lưu 1 lần.
export function ensureFire(uid, role = state.role) {
  if (!uid) return Promise.resolve(null);
  if (state.uid !== uid) Object.assign(state, { uid, snapshot: null, days: {}, years: new Set(), gifts: {}, today: null, loading: null });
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
    const rolled = rollFire(saved, withLocalPractice(uid, withLocalTime(uid, days, now.getTime()), now.getTime()), today);
    if (rolled.day !== saved.day) setDoc(fireRef, { fire: rolled.fire, day: rolled.day, updatedAt: serverTimestamp() }).catch(() => {});
    Object.assign(state, { snapshot: rolled, days, years: new Set(years), gifts: giftDoc?.data() || {} });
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
// Bảng chuỗi (0.6.34): mỗi ngày từ FIRE_START đến hôm nay, mới nhất ở đầu; STT đếm từ ngày đầu (= 1).
export function fireRows(days = {}, today, start = FIRE_START) {
  const rows = [];
  for (let day = start, no = 1; day <= today; day = nextDay(day), no += 1) {
    const entry = days[day];
    rows.push({ no, day, cards: Number(entry?.cards) || 0, seconds: studySeconds(entry), practice: practiceSeconds(entry), kept: dayKept(entry, day) });
  }
  return rows.reverse();
}
// 0 → "0 phút", 25 phút → "25 phút", 65 phút → "1 giờ 05".
export const hoursText = seconds => { const minutes = Math.floor(Math.max(0, Number(seconds) || 0) / 60); return minutes < 60 ? `${minutes} phút` : `${Math.floor(minutes / 60)} giờ ${pad(minutes % 60)}`; };
const escapeText = value => String(value).replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char]));

export function fireTableMarkup(info, rows) {
  const body = rows.map(row => `<tr class="${row.kept ? 'is-kept' : ''}"><td>${row.no}</td><td>${row.day.slice(8, 10)}/${row.day.slice(5, 7)}</td><td>${fmt(row.cards)}</td><td>${hoursText(row.seconds)}</td><td>${hoursText(row.practice)}</td><td aria-label="${row.kept ? 'Giữ lửa' : 'Chưa giữ lửa'}">${row.kept ? '🔥' : ''}</td></tr>`).join('');
  return `<div class="admin-dialog-backdrop fire-table-backdrop" data-fire-table><section class="admin-dialog fire-table-dialog" role="dialog" aria-modal="true" aria-label="Chuỗi giữ lửa"><header><div><span class="eyebrow">Giữ lửa</span><h2>🔥 ${info ? info.fire : 0} ngày</h2></div><button type="button" data-fire-close aria-label="Đóng">×</button></header><p class="fire-table-note">${escapeText(`Mỗi ngày đạt 1 trong 3: ${KEEP_RULE_TEXT} là giữ lửa (dòng có 🔥).`)}</p><div class="fire-table-wrap"><table class="fire-table"><thead><tr><th>STT</th><th>Ngày</th><th>Số thẻ</th><th>Giờ học</th><th>Luyện tập</th><th></th></tr></thead><tbody>${body}</tbody></table></div></section></div>`;
}

// Lịch học các năm từ FIRE_START (bản lưu chỉ tải từ năm của nó); tải thiếu năm nào thì đọc thêm năm đó.
async function loadAllDays() {
  const uid = state.uid; const now = new Date();
  const need = [];
  for (let year = Number(FIRE_START.slice(0, 4)); year <= now.getFullYear(); year += 1) if (!state.years?.has(year)) need.push(year);
  if (!need.length) return;
  const [{ doc, getDoc }, { db }] = await store();
  const docs = await Promise.all(need.map(year => getDoc(doc(db, 'users', uid, 'ankiActivity', String(year)))));
  if (state.uid !== uid) return;
  state.days = Object.assign({}, ...docs.map(snapshot => snapshot.data()?.days || {}), state.days);
  need.forEach(year => state.years.add(year));
}

function closeFireTable() {
  document.querySelector('[data-fire-table]')?.remove();
  if (!document.querySelector('.admin-dialog-backdrop')) document.body.classList.remove('modal-open');
}
export async function openFireTable() {
  if (typeof document === 'undefined' || !state.snapshot || document.querySelector('[data-fire-table]')) return;
  await loadAllDays().catch(() => {});
  const now = Date.now(); const today = dayOf(now);
  const days = withLocalPractice(state.uid, withLocalTime(state.uid, state.today ? { ...state.days, [today]: mergeEntry(state.days[today], state.today) } : state.days, now), now);
  document.body.insertAdjacentHTML('beforeend', fireTableMarkup(currentFire(), fireRows(days, today)));
  document.body.classList.add('modal-open');
  document.querySelector('[data-fire-close]')?.focus();
}

let fireClickBound = false;
function bindFireClick() {
  if (fireClickBound || typeof document === 'undefined') return;
  fireClickBound = true;
  document.addEventListener('click', event => {
    if (event.target.closest?.('[data-study-fire] .study-fire')) openFireTable();
    const box = event.target.closest?.('[data-fire-table]');
    if (box && (event.target === box || event.target.closest('[data-fire-close]'))) closeFireTable();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && document.querySelector('[data-fire-table]')) closeFireTable();
    else if ((event.key === 'Enter' || event.key === ' ') && event.target.closest?.('[data-study-fire] .study-fire')) { event.preventDefault(); openFireTable(); }
  });
}

export function fireBadgeMarkup(info, role) {
  if (!info) return '';
  const tip = [`Giữ lửa ${info.fire} ngày`];
  if (role === 'user') tip.push(`hôm nay học được ${fmt(info.limit)} thẻ`);
  tip.push(info.keptToday ? 'hôm nay đã giữ lửa' : `${KEEP_RULE_TEXT} để giữ lửa hôm nay`);
  const gifts = info.gifts || [];
  for (const gift of gifts) tip.push(`${gift.emoji} ${gift.name}${role === 'user' ? ` +${gift.bonus} thẻ` : ''} đến ${gift.until.slice(8, 10)}/${gift.until.slice(5, 7)}`);
  tip.push('bấm để xem chuỗi ngày');
  return `<span class="study-fire${info.fire ? '' : ' is-off'}${info.keptToday ? ' is-kept' : ''}" role="button" tabindex="0" title="${tip.join(' · ')}" aria-label="${tip.join(', ')}"><span class="study-fire-icon" aria-hidden="true">🔥</span>${info.fire ? `<b>${info.fire}</b>` : ''}</span>`; // lửa tắt (0): chỉ 🔥 xám, không số
}

export function paintFire() {
  if (typeof document === 'undefined') return;
  bindFireClick();
  const info = currentFire();
  document.querySelectorAll('[data-study-fire]').forEach(element => {
    element.hidden = !info;
    element.innerHTML = fireBadgeMarkup(info, state.role);
  });  // Quà đổi (vừa tải xong…): báo cho ong/cú ở critters.js.
  window.dispatchEvent(new Event(FIRE_EVENT));
}
