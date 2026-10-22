import assert from 'node:assert/strict';
import { answerItem, buildQueue, countDeck, dateKey, formatInterval, nextQueueItem, previewIntervals, startOfDay } from '../src/modules/anki-scheduler.js';

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const now = new Date(2026, 9, 17, 9, 0, 0).getTime();

// Thẻ mới: Lại 1 phút, Khó 6 phút, Được 10 phút, Dễ 4 ngày (giống Anki mặc định).
assert.deepEqual(previewIntervals(null, now), { 1: '1 phút', 2: '6 phút', 3: '10 phút', 4: '4 ngày' });
let state = answerItem(null, 3, now);
assert.equal(state.s, 'l');
assert.equal(state.st, 1);
assert.equal(state.d, now + 10 * MINUTE);
assert.equal(state.f, dateKey(now));
// Được lần nữa → ra trường, ôn lại sau 1 ngày (tính từ đầu ngày).
state = answerItem(state, 3, now + 10 * MINUTE);
assert.equal(state.s, 'r');
assert.equal(state.i, 1);
assert.equal(state.d, startOfDay(now) + DAY);
// Ôn đúng hạn: Được nhân độ dễ 2.5.
const tomorrow = startOfDay(now) + DAY + 9 * 60 * MINUTE;
const good = answerItem(state, 3, tomorrow);
assert.equal(good.i, 3);
assert.equal(answerItem(state, 2, tomorrow).i, 2);
assert.equal(answerItem(state, 4, tomorrow).i, 4);
assert.equal(answerItem(state, 4, tomorrow).e, 2.65);
// Quên: học lại 10 phút, độ dễ giảm 0.2, khoảng cách về 1 ngày.
const lapse = answerItem(good, 1, tomorrow);
assert.equal(lapse.s, 'rl');
assert.equal(lapse.lp, 1);
assert.equal(lapse.e, 2.3);
assert.equal(lapse.d, tomorrow + 10 * MINUTE);
assert.equal(answerItem(lapse, 3, tomorrow + 10 * MINUTE).s, 'r');
// Độ dễ không xuống dưới 1.3.
assert.equal(answerItem({ s: 'r', i: 5, e: 1.3, d: tomorrow }, 1, tomorrow).e, 1.3);

assert.equal(formatInterval(30 * 1000), '1 phút');
assert.equal(formatInterval(90 * MINUTE), '2 giờ');
assert.equal(formatInterval(3 * DAY), '3 ngày');
assert.equal(formatInterval(45 * DAY), '1,5 tháng');
assert.equal(formatInterval(400 * DAY), '1,1 năm');

// Đếm: không giới hạn thẻ mới mỗi ngày — mọi câu hỏi chưa học đều là Mới.
const ids = Array.from({ length: 30 }, (_, index) => `c${index}`);
assert.deepEqual(countDeck(ids, {}, now), { newCount: 30, learningCount: 0, dueCount: 0 });
const progress = {
  c0: { s: 'l', st: 0, d: now - MINUTE, f: dateKey(now) },
  c1: { s: 'r', i: 3, d: startOfDay(now), f: '2026-10-01' },
  c2: { s: 'r', i: 3, d: startOfDay(now) + 2 * DAY, f: '2026-10-01' }
};
assert.deepEqual(countDeck(ids, progress, now), { newCount: 27, learningCount: 1, dueCount: 1 });
assert.equal(countDeck(Array.from({ length: 83 }, (_, index) => `v${index}`), {}, now).newCount, 83, 'Bộ 83 thẻ hiện đủ 83 thẻ mới');
// Câu hỏi đã bị xoá khỏi bộ thẻ thì không tính.
assert.equal(countDeck(['c2'], progress, now).learningCount, 0);

// Hàng đợi: thẻ đang học đến hạn trước, ôn tập xen thẻ mới.
const queue = buildQueue([{ id: 'd1', itemIds: ids }], () => progress, now);
assert.equal(queue.learning.length, 1);
assert.equal(queue.main.length, 28, '1 thẻ ôn + 27 thẻ mới, không cắt ở 20');
assert.deepEqual(queue.main.slice(0, 2).map(item => item.itemId), ['c1', 'c3']);
assert.equal(nextQueueItem(queue, now, () => progress).itemId, 'c0');
assert.equal(nextQueueItem(queue, now, () => progress).itemId, 'c1');
// Thẻ đang học còn lâu mới đến hạn thì chưa hỏi.
const later = { learning: [{ deckId: 'd1', itemId: 'x' }], main: [] };
assert.equal(nextQueueItem(later, now, () => ({ x: { s: 'l', d: now + 30 * MINUTE } })), null);
assert.equal(nextQueueItem(later, now, () => ({ x: { s: 'l', d: now + 5 * MINUTE } })).itemId, 'x');

console.log('PASS anki scheduler');
