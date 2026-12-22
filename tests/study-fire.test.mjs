import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIRE_START, GIFTS, activeGifts, giftBonus, giftUntil, dayKept, fireBadgeMarkup, fireCardLimit, fireInfo, nextDay, rollFire, showsFire } from '../src/modules/study-fire.js';

// Ai thấy lửa: User, Member. Mod, Admin, Guest thì không.
assert.deepEqual(['user', 'member', 'mod', 'admin', 'guest'].map(showsFire), [true, true, false, false, false]);

// Trước 10/12/2026: giữ lửa = ≥ 20 thẻ VÀ ≥ 5 phút ngồi học (cộng các máy).
const old = '2026-11-30';
const kept = { cards: 20, room: { a: 200, b: 100 } };
assert.equal(dayKept(kept, old), true);
assert.equal(dayKept({ cards: 19, room: { a: 900 } }, old), false);
assert.equal(dayKept({ cards: 500, room: { a: 299 } }, old), false);
assert.equal(dayKept(undefined, old), false);
// Từ 10/12/2026 (0.6.53): đạt 1 trong 3 — 50 thẻ, hoặc 20 phút học, hoặc 20 phút luyện tập (cộng các máy).
assert.equal(dayKept({ cards: 50 }, '2026-12-10'), true);
assert.equal(dayKept({ cards: 49, room: { a: 1199 }, practice: { p: 1199 } }, '2026-12-10'), false);
assert.equal(dayKept({ room: { a: 600, b: 600 } }, '2026-12-11'), true);
assert.equal(dayKept({ practice: { p: 700, q: 500 } }, '2026-12-11'), true);
assert.equal(dayKept(kept, '2026-12-11'), false, 'luật cũ 20 thẻ + 5 phút không còn đủ');
assert.equal(dayKept(undefined), false);

// Giới hạn (0.6.53): 200 + 20 × lửa, không có trần.
assert.deepEqual([0, 1, 2, 3, 10, 30, 100].map(fireCardLimit), [200, 220, 240, 260, 400, 800, 2200]);

assert.equal(nextDay('2026-11-30'), '2026-12-01');
assert.equal(nextDay('2026-12-31'), '2027-01-01');

// Bắt đầu từ 0 ngày 24/11/2026; học thì +1, nghỉ thì −1, không xuống dưới 0.
const days = { '2026-11-24': kept, '2026-11-25': kept, '2026-11-26': kept, '2026-11-28': kept };
assert.deepEqual(rollFire(null, days, FIRE_START), { fire: 0, day: FIRE_START });
assert.deepEqual(rollFire(null, days, '2026-11-27'), { fire: 3, day: '2026-11-27' });
// 27 nghỉ (−1 = 2), 28 học (+1 = 3), 29 nghỉ (= 2).
assert.equal(rollFire(null, days, '2026-11-30').fire, 2);
// Nghỉ lâu thì tắt hẳn, không âm.
assert.equal(rollFire(null, days, '2026-12-20').fire, 0);
// Đi tiếp từ bản lưu, bản lưu hỏng thì làm lại từ đầu.
assert.equal(rollFire({ fire: 10, day: '2026-12-01' }, { '2026-12-01': kept }, '2026-12-03').fire, 10);
assert.deepEqual(rollFire({ fire: 'x', day: 'hôm qua' }, {}, FIRE_START), { fire: 0, day: FIRE_START });

// Hôm nay: giới hạn theo lửa đầu ngày; đạt thì số hiện cộng thêm 1 ngay.
const info = fireInfo({ fire: 4, day: '2026-12-01' }, { '2026-12-01': { cards: 3 } }, '2026-12-01');
assert.deepEqual(info, { start: 4, keptToday: false, fire: 4, limit: 280, gifts: [] });
assert.deepEqual(fireInfo({ fire: 4, day: '2026-12-01' }, { '2026-12-01': kept }, '2026-12-01'), { start: 4, keptToday: true, fire: 5, limit: 280, gifts: [] });

// Huy hiệu: 🔥 + số; lửa 0 là xám; User có dòng số thẻ, Member thì không.
assert.match(fireBadgeMarkup(info, 'user'), /🔥<\/span><b>4<\/b>/);
assert.match(fireBadgeMarkup(info, 'user'), /hôm nay học được 280 thẻ/);
assert.doesNotMatch(fireBadgeMarkup(info, 'member'), /học được/);
assert.match(fireBadgeMarkup({ ...info, fire: 0 }, 'user'), /study-fire is-off/);
assert.doesNotMatch(fireBadgeMarkup({ ...info, fire: 0 }, 'user'), /<b>/);

// Thanh đầu trang: User, Member thấy lửa thay số token; Phòng học báo số liệu hôm nay cho lửa.
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
assert.match(main, /showsFire\(role\) \? '<span class="study-fire-slot" data-study-fire hidden><\/span>' : '<span class="read-meter"/);
const study = readFileSync(new URL('../src/modules/study-room.js', import.meta.url), 'utf8');
assert.match(study, /noteFireToday\(uid, withLocalTime\(uid, activityData\(\), now\)\[dayOf\(now\)\]\)/);
assert.match(study, /await ensureFire\(uid, role\);/);
// Quà Admin tặng: 🐝 +100, 🦉 +200 thẻ/ngày; tặng 2 ngày = hôm nay + mai; đang còn thì nối tiếp.
assert.deepEqual(Object.values(GIFTS).map(gift => `${gift.emoji} ${gift.name} ${gift.bonus}`), ['🐝 Chăm chỉ 100', '🦉 Cú đêm 200', '📚 Mọt sách 300', '🎓 Học bá 400', '🥇 Quán quân 500']);
assert.equal(giftBonus({ bee: '2026-11-30', owl: '2026-11-30', books: '2026-11-30' }, '2026-11-26'), 600);
assert.equal(giftUntil(undefined, '2026-11-24', 2), '2026-11-25');
assert.equal(giftUntil('2026-11-20', '2026-11-24', 1), '2026-11-24');
assert.equal(giftUntil('2026-11-25', '2026-11-24', 2), '2026-11-27');
const gifts = { bee: '2026-11-25', owl: '2026-11-23' };
assert.deepEqual(activeGifts(gifts, '2026-11-25').map(gift => gift.key), ['bee']);
assert.equal(giftBonus(gifts, '2026-11-26'), 0);
assert.equal(giftBonus({ bee: '2026-11-30', owl: '2026-11-30' }, '2026-11-26'), 300);
const gifted = fireInfo({ fire: 4, day: '2026-12-01' }, {}, '2026-12-01', { bee: '2026-12-02' });
assert.equal(gifted.limit, 380);
// Vi phạm lần 3: bản lưu { fire: 0, day: hôm nay, penaltyDay: hôm nay } — hôm nay không tính, mai đi tiếp từ 0.
const big = { cards: 300 };
assert.deepEqual(fireInfo({ fire: 0, day: '2026-12-12', penaltyDay: '2026-12-12' }, { '2026-12-12': big }, '2026-12-12').fire, 0);
assert.equal(rollFire({ fire: 0, day: '2026-12-12', penaltyDay: '2026-12-12' }, { '2026-12-12': big, '2026-12-13': big }, '2026-12-14').fire, 1);
assert.equal(rollFire({ fire: 0, day: '2026-12-12', penaltyDay: '2026-12-12' }, {}, '2026-12-12').penaltyDay, '2026-12-12');
const { crittersFor, giftValueText } = await import('../src/modules/critters.js');
assert.equal(giftValueText({ key: 'bee', until: '2026-11-25' }), '🐝 Chăm chỉ: +100 thẻ/ngày · đến hết 25/11');
assert.equal(giftValueText({ key: 'owl' }), '🦉 Cú đêm: +200 thẻ/ngày');
// Quà còn hạn thì thả con vật tương ứng (ong quanh nút Phòng học, cú quanh nút Thư viện).
assert.deepEqual(crittersFor(gifted.gifts), ['bee']);
assert.deepEqual(crittersFor([{ key: 'bee' }, { key: 'owl' }]), ['bee', 'owl']);
assert.deepEqual(crittersFor([]), []);
const critterSource = readFileSync(new URL('../src/modules/critters.js', import.meta.url), 'utf8');
assert.match(critterSource, /bee: \{ route: 'living-room' \}, owl: \{ route: 'library' \}, books: \{ route: 'study-room' \}, grad: \{ button: '\[data-vault-search\]' \}, gold: \{ button: '\[data-account-toggle\]' \}/);
assert.match(fireBadgeMarkup(gifted, 'user'), /🐝 Chăm chỉ \+100 thẻ đến 02\/12/);
// Chỉ Admin ghi được quà; chủ tài khoản vẫn ghi các mục khác của mình.
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
assert.match(rules, /allow write: if isAdmin\(\) \|\| \(ownsActiveProfile\(uid\) && !\(subcollection in \['gifts', 'guard', 'ankiStats', 'studyProof'\]\)/);
// Mốc lửa chỉ máy chủ ghi; web không ghi ankiStats/fire.
assert.match(rules, /match \/ankiStats\/\{docId\} \{\s*allow write: if ownsActiveProfile\(uid\) && docId != 'fire';/);
assert.doesNotMatch(readFileSync(new URL('../src/modules/study-fire.js', import.meta.url), 'utf8'), /setDoc/);
const { giftDaysLeft, giftCells } = await import('../src/modules/study-fire.js');
assert.equal(giftDaysLeft('2026-11-24', '2026-11-24'), 1);
assert.equal(giftDaysLeft('2026-11-25', '2026-11-24'), 2);
assert.equal(giftDaysLeft('2026-12-01', '2026-11-30'), 2);
const cells = giftCells({ owl: '2026-11-26', bee: '2026-11-20', gold: '2026-11-24' }, '2026-11-24');
assert.deepEqual(cells.map(cell => `${cell.emoji}${cell.left}`), ['🐝0', '🦉3', '📚0', '🎓0', '🥇1']);
assert.match(cells[1].title, /Cú đêm \+200, còn 3 ngày/);
assert.deepEqual(giftCells({}, '2026-11-24').map(cell => cell.left), [0, 0, 0, 0, 0]);
assert.match(rules, /match \/\{path=\*\*\}\/gifts\/\{giftId\} \{\n\s+allow read: if isAdmin\(\);/);
const { adminReadsMarkup } = await import('../src/modules/read-usage-view.js');
const table = adminReadsMarkup([{ uid: 'u', name: 'A', email: 'a@x', role: 'user', gifts: cells, today: 0, month: 0, lastMonth: 0 }]);
assert.match(table, /<th>Tài khoản<\/th><th>.*Vai trò.*<\/th><th>Quà<\/th>/);
assert.match(table, /<button type="button" class="admin-gift-cell" data-admin-gift="bee" data-uid="u"[^>]*><span aria-hidden="true">🐝<\/span><\/button>/);
assert.match(table, /<button type="button" class="admin-gift-cell is-on" data-admin-gift="owl" data-uid="u"[^>]*><span aria-hidden="true">🦉<\/span><b>3<\/b><\/button>/);
const adminSource = readFileSync(new URL('../src/modules/admin-users.js', import.meta.url), 'utf8');
assert.ok(adminSource.indexOf("closest('[data-admin-gift]')") < adminSource.indexOf("closest('[data-read-user]')"), 'bấm ô quà không mở hàng');
assert.ok(adminSource.indexOf("closest('[data-admin-gift-clear]')") < adminSource.indexOf("closest('[data-read-user]')"), 'bấm cục tẩy không mở hàng');
assert.match(table, /data-admin-gift-clear data-uid="u" title="Thu hết quà"/);
assert.doesNotMatch(adminReadsMarkup([{ uid: 'v', name: 'B', email: '', role: 'user', gifts: giftCells({}, '2026-11-24'), today: 0, month: 0, lastMonth: 0 }]), /data-admin-gift-clear/);
console.log('PASS study fire');

// Bảng chuỗi (0.6.34): mỗi ngày từ FIRE_START đến hôm nay, mới nhất ở đầu, STT từ ngày đầu.
{
  const { fireRows, hoursText, fireTableMarkup } = await import('../src/modules/study-fire.js');
  const rows = fireRows({ '2026-11-24': kept, '2026-11-26': { cards: 5, room: { a: 3900 } } }, '2026-11-26');
  assert.deepEqual(rows.map(row => [row.no, row.day, row.cards, row.seconds, row.kept]), [
    [3, '2026-11-26', 5, 3900, false],
    [2, '2026-11-25', 0, 0, false],
    [1, '2026-11-24', 20, 300, true]
  ]);
  assert.deepEqual([0, 59, 300, 3599, 3900, 7260].map(hoursText), ['0 phút', '0 phút', '5 phút', '59 phút', '1 giờ 05', '2 giờ 01']);
  const html = fireTableMarkup({ fire: 7 }, rows);
  assert.match(html, /🔥 7 ngày/);
  assert.match(html, /<td>26\/11<\/td><td>5<\/td><td>1 giờ 05<\/td>/);
  assert.equal((html.match(/class="is-kept"/g) || []).length, 1);
  // Lửa bấm được (mở bảng) và có lớp is-kept khi hôm nay đã giữ lửa.
  assert.match(fireBadgeMarkup({ fire: 3, keptToday: true, limit: 140 }, 'user'), /study-fire is-kept" role="button" tabindex="0"/);
}
