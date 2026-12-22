import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FAST_STREAK, MIN_ANSWER_MS, createFastCounter, guardsRole, isLocked, nextStrike, strikeCount, strikeMessage, weekStart } from '../src/modules/study-guard.js';

assert.equal(MIN_ANSWER_MS, 500);
assert.equal(FAST_STREAK, 10);
assert.deepEqual(['user', 'member', 'mod', 'admin', 'guest'].map(guardsRole), [true, true, false, false, false]);

// Thứ Hai của tuần (thứ Năm 10/12/2026 → thứ Hai 7/12; Chủ nhật 13/12 vẫn tuần đó; thứ Hai 14/12 tuần mới).
assert.equal(weekStart(new Date(2026, 11, 10)), '2026-12-07');
assert.equal(weekStart(new Date(2026, 11, 13, 23, 59)), '2026-12-07');
assert.equal(weekStart(new Date(2026, 11, 14, 0, 1)), '2026-12-14');

// 10 thẻ nhanh liên tiếp = 1 lần vi phạm; một thẻ đủ 0,5 giây thì đếm lại.
const counter = createFastCounter();
for (let index = 0; index < 9; index += 1) assert.deepEqual(counter.check(200), { fast: true, strike: false });
assert.deepEqual(counter.check(600), { fast: false, strike: false });
for (let index = 0; index < 9; index += 1) counter.check(100);
assert.deepEqual(counter.check(499), { fast: true, strike: true });
assert.deepEqual(counter.check(100), { fast: true, strike: false }, 'sau 1 lần vi phạm đếm lại từ đầu');

// Lần 1, 2 nhắc nhở/cảnh cáo; lần 3 phạt về 0 (penaltyDay); lần 4 khoá 24 giờ; sang tuần mới tính lại.
const thu5 = new Date(2026, 11, 10, 9);
let saved = null;
saved = nextStrike(saved, thu5); assert.deepEqual(saved, { week: '2026-12-07', count: 1, lockedUntil: null, penaltyDay: null });
saved = nextStrike(saved, thu5); assert.equal(saved.count, 2);
saved = nextStrike(saved, thu5); assert.equal(saved.count, 3); assert.equal(saved.penaltyDay, '2026-12-10'); assert.equal(saved.lockedUntil, null);
saved = nextStrike(saved, thu5); assert.equal(saved.count, 4); assert.equal(saved.lockedUntil, thu5.getTime() + 86_400_000);
assert.equal(isLocked(saved, thu5.getTime() + 1000), true);
assert.equal(isLocked(saved, thu5.getTime() + 86_400_001), false);
assert.equal(strikeCount(saved, new Date(2026, 11, 14, 8)), 0, 'thứ Hai tính lại từ đầu');
assert.equal(nextStrike(saved, new Date(2026, 11, 14, 8)).count, 1);
assert.deepEqual([1, 2, 3, 4].map(count => strikeMessage(count).title), ['Nhắc nhở', 'Cảnh cáo', 'Vi phạm', 'Khoá tài khoản']);

// Phòng học: đo lúc lật/chọn; thẻ nhanh không cộng vào số thẻ; lần 3 về 0 lửa; lần 4 tải lại để hiện trang khoá.
const study = readFileSync(new URL('../src/modules/study-room.js', import.meta.url), 'utf8');
assert.match(study, /if \(!current\.fast\) anki\.pendingActivity\[today\]/);
assert.match(study, /if \(count === 3\) resetFire\(uid\)/);
assert.match(study, /flush\(\)\.then\(\(\) => recordStrike\(uid\)\)/, 'lưu tiến độ trước khi ghi vi phạm (lần 4 khoá ngay)');
assert.match(study, /checkSpeed\(current\);\n    current\.chosen = choice;/);
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
assert.match(main, /guardLocked\(account\.uid\)\) \{ pageRoot\.innerHTML = lockedPageHtml/);
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
assert.match(rules, /match \/guard\/\{docId\}/);
assert.match(rules, /subcollection in \['ankiProgress', 'ankiActivity'\] && studyLocked\(uid\)/);
console.log('PASS study guard');
