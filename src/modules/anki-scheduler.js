// Lịch ôn kiểu Anki (SM-2), chạy hoàn toàn trên trình duyệt — không cần máy chủ.
// Mỗi câu hỏi (item) có một trạng thái nhỏ gọn, lưu trong users/{uid}/ankiProgress:
//   s  : 'l' đang học (thẻ mới) | 'r' ôn tập | 'rl' học lại sau khi quên
//   st : bước học hiện tại (chỉ khi s = 'l' | 'rl')
//   d  : thời điểm đến hạn (ms)
//   i  : khoảng cách ôn (ngày)
//   e  : độ dễ (2.5 = mặc định)
//   n  : số lần đã trả lời · lp: số lần quên · f: ngày học lần đầu (YYYY-MM-DD)
// Không phụ thuộc Firebase để kiểm thử được.

export const RATINGS = [
  { value: 1, key: 'again', label: 'Lại' },
  { value: 2, key: 'hard', label: 'Khó' },
  { value: 3, key: 'good', label: 'Được' },
  { value: 4, key: 'easy', label: 'Dễ' }
];
export const NEW_PER_DAY = 20;
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const LEARN_STEPS = [1, 10];
const RELEARN_STEPS = [10];
const GRADUATING_DAYS = 1;
const EASY_DAYS = 4;
const START_EASE = 2.5;
const MIN_EASE = 1.3;
const HARD_FACTOR = 1.2;
const EASY_BONUS = 1.3;
const MAX_DAYS = 36500;
// Thẻ đang học đến hạn trong vòng 20 phút tới vẫn được hỏi luôn (như Anki), để không phải chờ.
export const LEARN_AHEAD = 20 * MINUTE;

const pad = value => String(value).padStart(2, '0');
export const dateKey = (now = Date.now()) => {
  const date = new Date(now);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};
export const startOfDay = (now = Date.now()) => { const date = new Date(now); date.setHours(0, 0, 0, 0); return date.getTime(); };
export const endOfDay = (now = Date.now()) => startOfDay(now) + DAY - 1;
const roundEase = value => Math.round(value * 100) / 100;
const reviewDue = (now, days) => startOfDay(now) + days * DAY;

function graduate(state, days, now) {
  const ivl = Math.min(MAX_DAYS, Math.max(1, Math.round(days)));
  return { ...state, s: 'r', st: 0, i: ivl, d: reviewDue(now, ivl) };
}

// Trả về trạng thái mới sau khi trả lời. state = null/undefined nghĩa là thẻ mới.
export function answerItem(state, rating, now = Date.now()) {
  const current = state && state.s ? state : { s: 'l', st: 0, i: 0, e: START_EASE, n: 0, lp: 0, f: dateKey(now) };
  const base = { ...current, e: current.e || START_EASE, n: (current.n || 0) + 1, lp: current.lp || 0, f: current.f || dateKey(now) };
  if (base.s === 'l' || base.s === 'rl') {
    const steps = base.s === 'l' ? LEARN_STEPS : RELEARN_STEPS;
    const step = Math.min(base.st || 0, steps.length - 1);
    if (rating === 1) return { ...base, st: 0, d: now + steps[0] * MINUTE };
    if (rating === 2) {
      const minutes = step === 0 && steps.length > 1 ? (steps[0] + steps[1]) / 2 : steps[step] * 1.5;
      return { ...base, st: step, d: now + minutes * MINUTE };
    }
    if (rating === 4) return graduate(base, base.s === 'l' ? EASY_DAYS : (base.i || 1) + 1, now);
    if (step + 1 < steps.length) return { ...base, st: step + 1, d: now + steps[step + 1] * MINUTE };
    return graduate(base, base.s === 'l' ? GRADUATING_DAYS : (base.i || 1), now);
  }
  // Ôn tập
  const ivl = Math.max(1, base.i || 1);
  const overdue = Math.max(0, Math.floor((startOfDay(now) - (base.d || now)) / DAY));
  if (rating === 1) {
    return { ...base, s: 'rl', st: 0, lp: base.lp + 1, e: roundEase(Math.max(MIN_EASE, base.e - 0.2)), i: 1, d: now + RELEARN_STEPS[0] * MINUTE };
  }
  const hard = Math.max(ivl + 1, ivl * HARD_FACTOR);
  const good = Math.max(hard + 1, (ivl + overdue / 2) * base.e);
  const easy = Math.max(good + 1, (ivl + overdue) * base.e * EASY_BONUS);
  if (rating === 2) return graduate({ ...base, e: roundEase(Math.max(MIN_EASE, base.e - 0.15)) }, hard, now);
  if (rating === 4) return graduate({ ...base, e: roundEase(base.e + 0.15) }, easy, now);
  return graduate(base, good, now);
}

export function formatInterval(ms) {
  const minutes = Math.max(1, Math.round(ms / MINUTE));
  if (minutes < 60) return `${minutes} phút`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} giờ`;
  const days = Math.round(ms / DAY);
  if (days < 30) return `${days} ngày`;
  const months = days / 30;
  if (months < 12) return `${String(Math.round(months * 10) / 10).replace('.', ',')} tháng`;
  return `${String(Math.round(days / 365 * 10) / 10).replace('.', ',')} năm`;
}

// Nhãn thời gian dưới 4 nút trả lời, ví dụ { 1: '1 phút', 2: '6 phút', 3: '10 phút', 4: '4 ngày' }.
export function previewIntervals(state, now = Date.now()) {
  return Object.fromEntries(RATINGS.map(({ value }) => {
    const next = answerItem(state, value, now);
    return [value, formatInterval(next.d - now)];
  }));
}

const isLearning = state => state?.s === 'l' || state?.s === 'rl';
export const isDueLearning = (state, now = Date.now(), ahead = LEARN_AHEAD) => isLearning(state) && state.d <= now + ahead;
export const isDueReview = (state, now = Date.now()) => state?.s === 'r' && state.d <= endOfDay(now);
export const introducedToday = (states, now = Date.now()) => states.filter(state => state?.f === dateKey(now)).length;

// Đếm Mới / Đang học / Đến hạn của một bộ thẻ: itemIds = câu hỏi hiện có, progress = { itemId: state }.
export function countDeck(itemIds = [], progress = {}, now = Date.now(), extraNew = 0) {
  let fresh = 0; let learning = 0; let due = 0;
  const states = [];
  for (const id of itemIds) {
    const state = progress[id];
    if (!state) { fresh += 1; continue; }
    states.push(state);
    if (isDueLearning(state, now)) learning += 1;
    else if (isDueReview(state, now)) due += 1;
  }
  const allowance = Math.max(0, NEW_PER_DAY + extraNew - introducedToday(states, now));
  return { newCount: Math.min(fresh, allowance), learningCount: learning, dueCount: due, unseen: fresh };
}

// Hàng đợi một buổi học: thẻ đang học đến hạn trước, rồi ôn tập xen thẻ mới (cứ 4 thẻ ôn thì 1 thẻ mới).
export function buildQueue(decks = [], progressFor = () => ({}), now = Date.now(), extraNew = 0) {
  const learning = []; const reviews = []; const fresh = [];
  for (const deck of decks) {
    const progress = progressFor(deck.id) || {};
    const ids = deck.itemIds || [];
    const { newCount } = countDeck(ids, progress, now, extraNew);
    let taken = 0;
    for (const id of ids) {
      const state = progress[id];
      if (!state) { if (taken < newCount) { fresh.push({ deckId: deck.id, itemId: id }); taken += 1; } continue; }
      if (isDueLearning(state, now)) learning.push({ deckId: deck.id, itemId: id, due: state.d });
      else if (isDueReview(state, now)) reviews.push({ deckId: deck.id, itemId: id, due: state.d });
    }
  }
  learning.sort((a, b) => a.due - b.due);
  reviews.sort((a, b) => a.due - b.due);
  const mixed = [];
  while (reviews.length || fresh.length) {
    for (let index = 0; index < 4 && reviews.length; index += 1) mixed.push(reviews.shift());
    if (fresh.length) mixed.push(fresh.shift());
  }
  return { learning, main: mixed };
}

// Chọn thẻ kế tiếp: thẻ đang học đã đến hạn > hàng chính > thẻ đang học sắp đến hạn (trong 20 phút).
export function nextQueueItem(queue, now = Date.now(), progressFor = () => ({})) {
  const dueAt = entry => progressFor(entry.deckId)?.[entry.itemId]?.d ?? 0;
  queue.learning.sort((a, b) => dueAt(a) - dueAt(b));
  if (queue.learning.length && dueAt(queue.learning[0]) <= now) return queue.learning.shift();
  if (queue.main.length) return queue.main.shift();
  if (queue.learning.length && dueAt(queue.learning[0]) <= now + LEARN_AHEAD) return queue.learning.shift();
  return null;
}
