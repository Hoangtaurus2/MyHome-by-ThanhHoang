// Giờ ngồi học ở Phòng học (0.5.81). Luật anh Hoàng chốt ngày 2026-11-22:
//   - Chỉ đếm khi màn hình thẻ học (trắc nghiệm, lật, che ảnh) đang mở và trang đang hiện; Guest không đếm.
//   - Hoạt động = bấm, chạm, gõ phím, cuộn, di chuột. Trang tự chạy (đọc thẻ…) không tính.
//   - Quá 2 phút không hoạt động thì tạm dừng và quãng nghỉ đó chỉ tính 1 phút; có hoạt động lại thì đếm tiếp, cộng dồn.
//     Máy ngủ / tắt rồi mở lại cũng tính như vậy.
//   - Rời sang trang AI bằng nút AI dưới thẻ: quãng vắng tính tối đa 2 phút, chưa quay lại thì tạm dừng.
//   - Rời màn hình thẻ, tự chuyển tab, thu nhỏ: ngừng ngay. Nhiều tab trên một máy chỉ tính một (dùng chung trạng thái trên máy).
// Trạng thái nằm ở localStorage theo tài khoản. Lên Firestore: users/{uid}/ankiActivity/{năm} days.{ngày}.room.{mã máy} = tổng giây
//   của máy đó trong ngày (ghi đè, không cộng dồn) nên ghi lại nhiều lần không bị trùng; nhiều máy thì cộng các mã máy.
export const IDLE_MS = 2 * 60_000;
export const IDLE_CREDIT_MS = 60_000;
export const SAVE_EVERY_MS = 10 * 60_000;
const KEEP_DAYS = 35;

const pad = value => String(value).padStart(2, '0');
export const dayOf = ms => { const date = new Date(ms); return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`; };

// Quãng giữa hai lần hoạt động được tính bao nhiêu.
export const creditMs = gap => (gap <= 0 ? 0 : gap <= IDLE_MS ? gap : IDLE_CREDIT_MS);

// Đang ở trang AI (mở bằng nút AI): tính tối đa 2 phút.
export const awayCreditMs = gap => Math.min(IDLE_MS, Math.max(0, gap));
const liveCredit = (state, now) => (state.away ? awayCreditMs : creditMs)(now - state.last);

// Cộng một quãng vào từng ngày, qua nửa đêm thì tách hai ngày.
export function addSpan(days, start, ms) {
  const next = { ...days };
  let at = start; let left = ms;
  while (left > 0) {
    const date = new Date(at);
    const midnight = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime();
    const part = Math.min(left, midnight - at);
    const day = dayOf(at);
    next[day] = (next[day] || 0) + part;
    at += part; left -= part;
  }
  return next;
}

const roomSeconds = entry => Object.values(entry?.room || {}).reduce((sum, value) => sum + (Number(value) || 0), 0);
// Thời gian học của một ngày: chỉ giờ ngồi học (cộng các máy); ngày trước 0.5.81 chưa có nên bằng 0.
export const studySeconds = roomSeconds;

export function studyTotals(days = {}, now = new Date()) {
  const today = dayOf(now.getTime()); const month = today.slice(0, 7);
  return {
    today: studySeconds(days?.[today]),
    month: Object.entries(days || {}).filter(([day]) => day.startsWith(month)).reduce((sum, [, entry]) => sum + studySeconds(entry), 0),
    // Tổng từ trước đến nay (days gộp mọi năm thì là tổng mọi năm).
    total: Object.values(days || {}).reduce((sum, entry) => sum + studySeconds(entry), 0)
  };
}

export const clockText = ms => {
  const seconds = Math.floor(Math.max(0, ms) / 1000);
  return `${Math.floor(seconds / 3600)}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
};

const memory = new Map();
const browserStorage = {
  getItem: key => { try { return localStorage.getItem(key); } catch { return memory.get(key) ?? null; } },
  setItem: (key, value) => { try { localStorage.setItem(key, value); } catch { memory.set(key, value); } }
};
const randomId = () => Math.random().toString(36).slice(2, 10).padEnd(8, '0');
const keyOf = uid => `myhome-study-time-${uid}`;

function readState(uid, storage) {
  let saved = null;
  try { saved = JSON.parse(storage.getItem(keyOf(uid)) || 'null'); } catch { /* hỏng: làm lại từ đầu */ }
  return { dev: `d${randomId()}`, days: {}, saved: {}, last: 0, open: false, away: false, owner: '', wroteAt: 0, ...(saved && typeof saved === 'object' ? saved : {}) };
}

export function createStudyTime({ uid, storage = browserStorage, tab = randomId() }) {
  const read = () => readState(uid, storage);
  const write = state => storage.setItem(keyOf(uid), JSON.stringify(state));
  const settle = (state, now) => { if (state.open) state.days = addSpan(state.days, state.last, liveCredit(state, now)); };
  return {
    // Có hoạt động (hoặc vừa mở màn hình thẻ).
    activity(now) {
      const state = read();
      settle(state, now);
      write({ ...state, open: true, away: false, owner: tab, last: now, wroteAt: state.wroteAt || now });
    },
    // Vừa bấm nút AI rồi rời sang trang AI.
    leaveForAi(now) {
      const state = read();
      if (!state.open || state.owner !== tab) return;
      settle(state, now);
      write({ ...state, away: true, last: now });
    },
    // Rời màn hình thẻ / ẩn trang. Tab khác đang học thì không đụng tới.
    stop(now) {
      const state = read();
      if (!state.open || state.owner !== tab) return;
      settle(state, now);
      write({ ...state, open: false, away: false, last: now });
    },
    paused(now) { const state = read(); return !state.open || now - state.last > IDLE_MS; },
    todayMs(now) {
      const state = read();
      const days = state.open ? addSpan(state.days, state.last, liveCredit(state, now)) : state.days;
      return days[dayOf(now)] || 0;
    },
    device: () => read().dev,
    // Các ngày có số mới chưa lưu: { ngày: { room: { mã máy: giây } } }.
    unsaved() {
      const state = read();
      return Object.fromEntries(Object.entries(state.days)
        .map(([day, ms]) => [day, Math.round(ms / 1000)])
        .filter(([day, seconds]) => seconds && state.saved[day] !== seconds)
        .map(([day, seconds]) => [day, { room: { [state.dev]: seconds } }]));
    },
    saveDue(now) { const state = read(); return state.wroteAt > 0 && now - state.wroteAt >= SAVE_EVERY_MS; },
    markSaved(days, now) {
      const state = read();
      const saved = { ...state.saved };
      for (const [day, entry] of Object.entries(days)) saved[day] = entry.room[state.dev];
      // Bỏ ngày cũ đã lưu xong cho gọn máy.
      const oldest = dayOf(now - KEEP_DAYS * 86_400_000);
      const keep = Object.keys(state.days).filter(day => day >= oldest || saved[day] !== Math.round(state.days[day] / 1000));
      write({ ...state, wroteAt: now, days: Object.fromEntries(keep.map(day => [day, state.days[day]])), saved: Object.fromEntries(keep.filter(day => day in saved).map(day => [day, saved[day]])) });
    }
  };
}

// Lịch học đọc từ tài khoản + số mới nhất trên máy này (kể cả phần chưa lưu).
export function withLocalTime(uid, days = {}, now = Date.now(), storage = browserStorage) {
  if (!uid || !storage.getItem(keyOf(uid))) return days;
  const state = readState(uid, storage);
  const local = state.open ? addSpan(state.days, state.last, liveCredit(state, now)) : state.days;
  const next = { ...days };
  for (const [day, ms] of Object.entries(local)) {
    const seconds = Math.max(Math.round(ms / 1000), Number(next[day]?.room?.[state.dev]) || 0);
    if (seconds) next[day] = { ...(next[day] || {}), room: { ...(next[day]?.room || {}), [state.dev]: seconds } };
  }
  return next;
}
