import assert from 'node:assert/strict';
import { lessonMovePlan, sessionLoad, weekdayLabel } from '../src/modules/library-link.js';

// Kéo bài 4 (buổi 3) về buổi 2: thêm vào cuối buổi 2, buổi 3 trống.
const back = lessonMovePlan({ sourceTitle: '4. Kéo giãn', lessonIndex: 0, targetTitle: '3. Đề kháng', forward: false });
assert.equal(back.targetTitle, '3. Đề kháng\n4. Kéo giãn');
assert.equal(back.sourceTitle, '');
assert.deepEqual(back.chain, [{ session: 'target', index: 1 }, { session: 'source', index: 0 }]);

// Kéo bài đầu của buổi có 2 bài sang buổi sau: thêm vào đầu, bài còn lại dồn lên.
const fwd = lessonMovePlan({ sourceTitle: '1. A\n2. B', lessonIndex: 0, targetTitle: '3. C', forward: true });
assert.equal(fwd.sourceTitle, '2. B');
assert.equal(fwd.targetTitle, '1. A\n3. C');
assert.deepEqual(fwd.chain, [{ session: 'target', index: 1 }, { session: 'target', index: 0 }, { session: 'source', index: 0 }, { session: 'source', index: 1 }]);
assert.equal(lessonMovePlan({ sourceTitle: '', lessonIndex: 0, targetTitle: 'x', forward: true }), null);

// Thả vào giữa buổi có 3 bài (vạch xanh trước bài thứ 2): chèn đúng chỗ, bài sau dồn xuống.
const mid = lessonMovePlan({ sourceTitle: '4. D\n5. E', lessonIndex: 0, targetTitle: '1. A\n2. B\n3. C', insertIndex: 1 });
assert.equal(mid.targetTitle, '1. A\n4. D\n2. B\n3. C');
assert.equal(mid.sourceTitle, '5. E');
assert.equal(mid.targetIndex, 1);
assert.deepEqual(mid.chain, [{ session: 'target', index: 3 }, { session: 'target', index: 2 }, { session: 'target', index: 1 }, { session: 'source', index: 0 }, { session: 'source', index: 1 }]);
// insertIndex 0 / cuối giống kéo tới / kéo lui.
assert.deepEqual(lessonMovePlan({ sourceTitle: '1. A\n2. B', lessonIndex: 0, targetTitle: '3. C', insertIndex: 0 }), fwd);
assert.deepEqual(lessonMovePlan({ sourceTitle: '4. Kéo giãn', lessonIndex: 0, targetTitle: '3. Đề kháng', insertIndex: 1 }), back);

assert.equal(weekdayLabel('2026-12-23'), 'Thứ 4');
assert.equal(weekdayLabel('2026-12-13'), 'Chủ nhật');
assert.equal(weekdayLabel('2026-12-14'), 'Thứ 2');
assert.equal(weekdayLabel(''), '');

const load = sessionLoad([
  { number: 1, date: '2026-12-13', start: '07:30', end: '09:00', periods: 2, tag: 'theory' },
  { number: 2, date: '2026-12-13', start: '13:50', end: '17:30', tag: 'theory' },
  { number: null, date: '2026-12-15', tag: 'suspended' },
  { number: 3, date: '2026-12-20', start: '07:30', end: '12:00', periods: 5, tag: 'test' },
  { number: 4, date: '2026-12-30', start: '07:30', end: '09:00', tag: 'exam' }
], new Date(2026, 11, 13, 10, 0));
assert.equal(load.count, 3);
assert.equal(load.periods, 2 + 4 + 5);
assert.deepEqual(load.items.map(item => item.done), [true, false, false]);
console.log('PASS lesson move plan + session load');
