import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { boardEntry, boardName, buildBoard, previousDay } from '../functions/src/fire-rules.js';
import { vnToday } from '../functions/src/leaderboard-job.js';
import { leaderboardHtml } from '../src/modules/leaderboard.js';

// Tên = tên lót + tên, bỏ biệt danh.
assert.equal(boardName('Trần Thanh Hoàng (Taurus)'), 'Thanh Hoàng');
assert.equal(boardName('An'), 'An');
assert.equal(boardName(''), 'Bạn học');

// Ngày theo giờ Việt Nam: 0:05 ngày 11/12 (giờ VN) = 17:05 ngày 10/12 UTC → tính cho 10/12.
assert.equal(vnToday(new Date('2026-12-10T17:05:00Z')), '2026-12-11');
assert.equal(previousDay('2026-12-11'), '2026-12-10');
assert.equal(previousDay('2027-01-01'), '2026-12-31');

// Tập trung = thẻ hôm đó, Kỉ luật = phút luyện tập, Bền bỉ = lửa đầu ngày hôm nay (đã gồm hôm qua).
const days = { '2026-12-09': { cards: 60, room: { a: 400 } }, '2026-12-10': { cards: 75, practice: { a: 700, b: 530 } } };
const entry = boardEntry({ name: 'Nguyễn Văn An', days, snapshot: { fire: 3, day: '2026-12-09' } }, '2026-12-10');
assert.deepEqual(entry, { name: 'Văn An', focus: 75, discipline: 20, endurance: 5 });
// Bị phạt lần 3 trong ngày: Tập trung, Kỉ luật về 0.
assert.deepEqual(boardEntry({ name: 'B', days, snapshot: { fire: 0, day: '2026-12-10', penaltyDay: '2026-12-10' }, penaltyDay: '2026-12-10' }, '2026-12-10'), { name: 'B', focus: 0, discipline: 0, endurance: 0 });

// Mỗi hạng mục 10 người, cao xuống thấp, 0 điểm không lên bảng.
const many = Array.from({ length: 12 }, (_, index) => ({ name: `N${String(index).padStart(2, '0')}`, focus: index, discipline: 0, endurance: 12 - index }));
const board = buildBoard(many, '2026-12-10');
assert.equal(board.focus.length, 10);
assert.deepEqual(board.focus[0], { name: 'N11', value: 11 });
assert.equal(board.discipline.length, 0);
assert.deepEqual(board.endurance[0], { name: 'N00', value: 12 });

// Giao diện: 3 cột, ngày dd/mm, Guest thấy lời nhắc đăng nhập.
const html = leaderboardHtml(board);
assert.match(html, /Ngày 10\/12/);
assert.match(html, /Tập trung[\s\S]*Kỉ luật[\s\S]*Bền bỉ/);
assert.match(leaderboardHtml(null, { signedIn: false }), /Đăng nhập để xem bảng xếp hạng/);
const living = readFileSync(new URL('../src/modules/living-room.js', import.meta.url), 'utf8');
assert.match(living, /showLeaderboard\(!showPersonal\)/);
const functions = readFileSync(new URL('../functions/index.js', import.meta.url), 'utf8');
assert.match(functions, /schedule: '5 0 \* \* \*', timeZone: 'Asia\/Ho_Chi_Minh'/);
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
assert.match(rules, /match \/shared\/leaderboard \{\s*allow read: if isActive\(\);\s*allow write: if false;/);
console.log('PASS leaderboard');
