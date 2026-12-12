import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { accountInfoMarkup, accountSection, formatDuration, presenceLine, studyHistoryMarkup, todayLine, todayStudy } from '../src/modules/account-menu.js';
import { buildLabel, renderLatestInfo } from '../src/modules/app-info.js';
import { mergeAnkiActivity } from '../src/modules/backup-merge.js';
import { unionDecks } from '../src/modules/study-today.js';
import { VISITOR_ID_PATTERN, isNewVisit } from '../src/modules/presence.js';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const now = new Date(2026, 10, 20, 9, 0);

// Dòng Lịch sử hôm nay: x bộ thẻ, y thẻ, z token (token = lượt đọc × 1,2)
const activity = {
  '2026-11-20': { cards: 42, seconds: 900, decks: ['a', 'b', 'a'] },
  '2026-11-19': { cards: 10, seconds: 120, decks: ['c'] },
  '2026-10-05': { cards: 5, seconds: 30 }
};
const usage = { today: 100, days: { '2026-11-20': 100, '2026-11-18': 50 }, months: { '2026-11': 150, '2026-10': 1000 } };
const today = todayStudy(activity, usage, now);
assert.deepEqual(today, { decks: 3, cards: 42, seconds: 0, tokens: 120 });
assert.equal(todayLine({ decks: 2, cards: 42, seconds: 2520, tokens: 1200 }), 'Hôm nay học 42 phút, 2 bộ thẻ, 42 thẻ, dữ liệu 1.200');
assert.equal(todayStudy({ '2026-11-20': { cards: 1, seconds: 60, room: { da: 1000, db: 500 } } }, {}, now).seconds, 1500);
assert.deepEqual(todayStudy({}, {}, now), { decks: 0, cards: 0, seconds: 0, tokens: 0 });

// Lịch sử tổng: năm, từng tháng, từng ngày trong tháng (gồm cả ngày chỉ có token)
const history = studyHistoryMarkup(activity, usage, now);
assert.match(history, /Năm 2026/);
assert.match(history, /<td>11\/2026<\/td><td>3<\/td><td>52<\/td>/);
assert.match(history, /<td>10\/2026<\/td><td>0<\/td><td>5<\/td><td>—<\/td><td>1\.200<\/td>/);
// Từng ngày: lịch tuần như Quản trị › Chi tiết (mũ = Thời gian, chân = Dữ liệu), 2026-11-26.
assert.match(history, /<summary>Chi tiết tháng 11\/2026<\/summary><div class="usage-calendar">/);
assert.match(history, /title="18\/11: Thời gian 0:00 · Dữ liệu 60"><b>18<\/b><span class="usage-day-marks"><sup><\/sup><sub>60<\/sub>/);
assert.match(studyHistoryMarkup({}, {}, now), /Chưa có lịch sử học/);
assert.equal(formatDuration(45), '45 giây');
assert.equal(formatDuration(900), '15 phút');
assert.equal(formatDuration(3900), '1 giờ 5 phút');

// Mục gập/mở và thông tin tài khoản (escape)
const section = accountSection('account', 'Tài khoản', 'tóm tắt', '<p>x</p>', true);
assert.match(section, /<details class="account-section" data-account-section="account" open>/);
assert.ok(!accountInfoMarkup({ name: '<img>', role: 'member', status: 'active' }).includes('<img>'));
assert.match(accountInfoMarkup({ name: 'Hoàng Member', role: 'member', status: 'active' }), /Member.*Đang hoạt động/);
assert.equal(presenceLine({ online: 3, total: 120, visits: 1450 }), 'Online 3\nLượt truy cập 1.450');

// Thông tin: bản mới nhất mở sẵn, các bản cũ trong "Xem tất cả"
const many = [1, 2, 3].map(n => ({ version: `0.0.${4 - n}`, date: '2026-10-20', title: `Bản ${n}`, status: 'released', changes: { added: ['x'] } }));
// Tên bản: yy.dd.mm.vxx, xx = lượt phát hành trong ngày.
assert.equal(buildLabel([{ date: '2026-11-22' }, { date: '2026-11-22' }, { date: '2026-11-21' }]), '22.11.26.v02');
assert.equal(buildLabel([{ date: '2026-11-23' }, { date: '2026-11-22' }]), '23.11.26.v01');
assert.equal(buildLabel([]), '');
const info = renderLatestInfo(many);
assert.match(info.split('version-more')[0], /class="version-item" data-latest open/);
assert.match(info, /Xem tất cả 3 phiên bản/);

// Bộ thẻ đã học mỗi ngày: gộp không trùng, khôi phục sao lưu giữ lại
assert.deepEqual(unionDecks(['a'], ['a', 'b'], undefined), ['a', 'b']);
assert.deepEqual(mergeAnkiActivity({ 2026: { '2026-11-20': { cards: 3, seconds: 9, decks: ['a'] } } }, { 2026: { '2026-11-20': { cards: 2, seconds: 5, decks: ['b'] } } }), { 2026: { '2026-11-20': { cards: 3, seconds: 9, decks: ['a', 'b'] } } });
const store = read('src/modules/anki-store.js');
assert.match(store, /value\.decks = arrayUnion\(\.\.\.entry\.decks\)/);
const room = read('src/modules/study-room.js');
assert.match(room, /decks: unionDecks\(entry\.decks, \[current\.deckId\]\)/);
assert.match(room, /setStudyActivityProvider\(/);

// Menu: mở ra chỉ thấy tên + loại; bấm mới hiện 3 mục
const main = read('src/main.js');
assert.match(main, /data-account-expand/);
assert.match(main, /data-account-details\$\{accountExpanded \? '' : ' hidden'\}/, 'bấm dòng tên mới hiện phần chuyển loại / thông tin tài khoản');
assert.doesNotMatch(main, /accountSection\('account'/, 'không còn ô Tài khoản riêng');
assert.ok(main.indexOf("accountSection('history'") < main.indexOf("accountSection('info'"), 'thứ tự Lịch sử → Thông tin');
assert.match(main, /My Home <span data-build-label>\$\{escapeHtml\(buildLabel\(changelog \|\| \[\]\)\)\}<\/span><br><span class=\"presence-lines\" data-presence-line>/, 'Thông tin: dòng My Home rồi hai dòng online / tổng lượt');
// Nhật ký phiên bản (~100 KB) tải sau khi trang hiện, không nằm trong code lúc mở trang.
assert.match(main, /import\('\.\/data\/changelog\.js'\)/);
assert.doesNotMatch(read('src/modules/app-info.js'), /from '\.\.\/data\/changelog\.js'/);
assert.match(main, /canSwitchTypes \? '' : accountInfoMarkup\(viewingAccount\)/);
// Admin gốc: dãy vai trò ngang ngay dưới tên (2026-11-25).
assert.match(main, /<\/button>\$\{accountTypeSwitcher\}<div class="account-details"/, 'dãy vai trò nằm ngay dưới dòng tên');
assert.match(main, /class="role-row-item\$\{type === role \? ' is-current' : ''\}" data-account-type=/);

// Đếm online: mã máy ngẫu nhiên, luật chỉ cho ghi giờ máy chủ
assert.match('0123456789abcdef0123', VISITOR_ID_PATTERN);
assert.doesNotMatch('abc', VISITOR_ID_PATTERN);
const rules = read('firestore.rules');
assert.match(rules, /match \/presence\/\{visitorId\}/);
assert.match(rules, /request\.resource\.data\.keys\(\)\.hasOnly\(\['seen'\]\)/);
assert.match(rules, /request\.resource\.data\.seen == request\.time/);
// Lượt truy cập: quay lại sau hơn 30 phút không hoạt động là lượt mới
const morning = new Date(2026, 10, 20, 7, 0).getTime();
assert.equal(isNewVisit(0, morning), true);
assert.equal(isNewVisit(morning, morning + 20 * 60 * 1000), false);
assert.equal(isNewVisit(morning, morning + 12 * 3600 * 1000), true, 'sáng học, tối học lại = 2 lượt');
assert.match(rules, /match \/presenceStats\/visits/);
assert.match(rules, /request\.resource\.data\.count == resource\.data\.count \+ 1/);
console.log('PASS account menu');
