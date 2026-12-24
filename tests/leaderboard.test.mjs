import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { advanceAnchor, applyPenalty, boardEntry, boardName, buildBoard, previousDay, rollFire } from '../functions/src/fire-rules.js';
import { buildLeaderboard, vnToday } from '../functions/src/leaderboard-job.js';
import { leaderboardHtml } from '../src/modules/leaderboard.js';

// Tên = tên lót + tên, bỏ biệt danh.
assert.equal(boardName('Trần Thanh Hoàng (Taurus)'), 'Thanh Hoàng');
assert.equal(boardName('An'), 'An');
assert.equal(boardName(''), 'Bạn học');

// Ngày theo giờ Việt Nam: 0:05 ngày 11/12 (giờ VN) = 17:05 ngày 10/12 UTC → tính cho 10/12.
assert.equal(vnToday(new Date('2026-12-10T17:05:00Z')), '2026-12-11');
assert.equal(previousDay('2026-12-11'), '2026-12-10');
assert.equal(previousDay('2027-01-01'), '2026-12-31');

// Chăm chỉ = thẻ hôm đó, Kỉ luật = phút luyện tập, Bền bỉ = lửa đầu ngày hôm nay (đã gồm hôm qua).
const days = { '2026-12-09': { cards: 60, room: { a: 400 } }, '2026-12-10': { cards: 75, practice: { a: 700, b: 530 } } };
const entry = boardEntry({ name: 'Nguyễn Văn An', days, snapshot: { fire: 3, day: '2026-12-09' } }, '2026-12-10');
assert.deepEqual(entry, { name: 'Văn An', focus: 75, discipline: 20, endurance: 5 });
// Bị phạt lần 3 trong ngày: Chăm chỉ, Kỉ luật về 0.
assert.deepEqual(boardEntry({ name: 'B', days, snapshot: { fire: 0, day: '2026-12-10', penaltyDay: '2026-12-10' }, penaltyDay: '2026-12-10' }, '2026-12-10'), { name: 'B', focus: 0, discipline: 0, endurance: 0 });

// Mốc lửa máy chủ ghi mỗi đêm: chậm 2 ngày, web cộng tiếp từ mốc.
{
  const big = { cards: 60 };
  const all = Object.fromEntries(Array.from({ length: 12 }, (_, index) => [`2026-12-${10 + index}`, big])); // 10 → 21/12
  const honest = advanceAnchor({ snapshot: { fire: 3, day: '2026-12-15' }, days: all }, '2026-12-22');
  assert.deepEqual(honest, { fire: 8, day: '2026-12-20' });
  assert.equal(rollFire(honest, all, '2026-12-22').fire, 10);
  // Khai thêm lịch học cho những ngày trước mốc: không tăng lửa.
  assert.deepEqual(advanceAnchor({ snapshot: { fire: 0, day: '2026-12-19' }, days: all }, '2026-12-22'), { fire: 1, day: '2026-12-20' });
  // Số lửa khai khống từ trước (hoặc ngày ở tương lai) bị kéo về mức tối đa có thể.
  assert.equal(advanceAnchor({ snapshot: { fire: 9999, day: '2026-12-20' }, days: {} }, '2026-12-22').fire, 26);
  assert.ok(advanceAnchor({ snapshot: { fire: 9999, day: '2099-01-01' }, days: {} }, '2026-12-22').fire <= 28);
  // Chưa có mốc: tính từ ngày tạo tài khoản, không tính ngày trước đó.
  assert.deepEqual(advanceAnchor({ days: all, since: '2026-12-18' }, '2026-12-22'), { fire: 2, day: '2026-12-20' });
  assert.deepEqual(advanceAnchor({ days: all, since: '2026-12-21' }, '2026-12-22'), { fire: 0, day: '2026-12-21' });
  // Phạt lần 3 ngày 21/12: mốc 20/12 chưa bị ảnh hưởng, lửa hôm nay về 0; ngày hôm sau đi tiếp từ 0.
  assert.deepEqual(advanceAnchor({ snapshot: { fire: 7, day: '2026-12-19' }, days: all, penaltyDay: '2026-12-21' }, '2026-12-22'), { fire: 8, day: '2026-12-20' });
  assert.equal(rollFire(applyPenalty({ fire: 8, day: '2026-12-20' }, '2026-12-21', '2026-12-22'), all, '2026-12-22').fire, 0);
  assert.deepEqual(advanceAnchor({ snapshot: { fire: 8, day: '2026-12-20' }, days: { ...all, '2026-12-22': big }, penaltyDay: '2026-12-21' }, '2026-12-25'), { fire: 1, day: '2026-12-23' });
  // Phạt đã nằm trước mốc thì không trừ lần nữa.
  assert.equal(applyPenalty({ fire: 4, day: '2026-12-20' }, '2026-12-11', '2026-12-22').fire, 4);
}
// Cả lượt chạy đêm với kho giả: ghi mốc cho mọi User/Member (kể cả đang khoá), chỉ người đang hoạt động lên bảng.
{
  const files = {
    'users/a': { displayName: 'Nguyễn Văn An', role: 'user', status: 'active' },
    'users/b': { displayName: 'Lê Bình', role: 'member', status: 'suspended' },
    'users/a/ankiStats/fire': { fire: 500, day: '2026-12-20' },
    'users/a/ankiActivity/2026': { days: { '2026-12-20': { cards: 60 }, '2026-12-21': { cards: 80 } } },
    'users/b/ankiActivity/2026': { days: { '2026-12-20': { cards: 60 }, '2026-12-21': { cards: 80 } } }
  };
  const ref = path => ({ collection: name => ({ doc: id => ref(`${path}/${name}/${id}`) }), get: async () => ({ data: () => files[path], ref: ref(path) }), set: async value => { files[path] = value; } });
  const users = ['a', 'b'].map(id => ({ data: () => files[`users/${id}`], ref: ref(`users/${id}`), createTime: { toDate: () => new Date('2026-12-01T03:00:00Z') } }));
  const db = { collection: () => ({ where: () => ({ get: async () => ({ docs: users }) }) }) };
  const result = await buildLeaderboard(db, new Date('2026-12-21T17:05:00Z')); // 0:05 ngày 22/12 giờ VN
  assert.deepEqual(result.focus, [{ name: 'Văn An', value: 80 }]);
  assert.deepEqual([files['users/a/ankiStats/fire'].fire, files['users/a/ankiStats/fire'].day], [26, '2026-12-20']);
  assert.deepEqual([files['users/b/ankiStats/fire'].fire, files['users/b/ankiStats/fire'].day], [0, '2026-12-20']);
}

// Mỗi hạng mục 10 người, cao xuống thấp, 0 điểm không lên bảng.
const many = Array.from({ length: 12 }, (_, index) => ({ name: `N${String(index).padStart(2, '0')}`, focus: index, discipline: 0, endurance: 12 - index }));
const board = buildBoard(many, '2026-12-10');
assert.equal(board.focus.length, 10);
assert.deepEqual(board.focus[0], { name: 'N11', value: 11 });
assert.equal(board.discipline.length, 0);
assert.deepEqual(board.endurance[0], { name: 'N00', value: 12 });

// Giao diện: 3 cột, ngày dd/mm; công khai (Khách cũng xem).
const html = leaderboardHtml(board);
assert.match(html, /Ngày 10\/12/);
assert.match(html, /Chăm chỉ[\s\S]*Kỉ luật[\s\S]*Bền bỉ/);
assert.doesNotMatch(leaderboardHtml(board), /Đăng nhập/);
const living = readFileSync(new URL('../src/modules/living-room.js', import.meta.url), 'utf8');
// Member (0.7.18): Bảng xếp hạng chung ở tab Lịch học (khung bên phải); vai khác vẫn ở tab Sự kiện.
assert.match(living, /showLeaderboard\(memberRole \? showPersonal : !showPersonal\)/);
assert.match(living, /data-side-leaderboard/);
const functions = readFileSync(new URL('../functions/index.js', import.meta.url), 'utf8');
assert.match(functions, /schedule: '5 0 \* \* \*', timeZone: 'Asia\/Ho_Chi_Minh'/);
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
assert.match(rules, /match \/shared\/leaderboard \{\s*allow read: if true;\s*allow write: if false;/);
console.log('PASS leaderboard');
