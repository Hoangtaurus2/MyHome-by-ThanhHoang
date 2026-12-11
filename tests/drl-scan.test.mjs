import assert from 'node:assert/strict';
import { CLUB_COLUMNS, clubRow, doneReport, hasDrlKey, haikuPrompt, knownPosts, parseHaiku, postTime, scanOrder, scanningReport, semesterOf } from '../src/modules/drl-scan.js';

// Key: không phân biệt hoa thường, dấu.
for (const text of ['Tham gia được cộng ĐRL', 'DRL 3 điểm', 'điểm rèn luyện', 'DIEM REN LUYEN', 'Điểm RL: 2', 'thuộc TC3', 'Tiêu chí 2', '+3 điểm', 'được cộng điểm']) assert.ok(hasDrlKey(text), text);
for (const text of ['Chúc mừng Giáng sinh', 'Hội thao sinh viên 2026', 'tuyển thành viên']) assert.ok(!hasDrlKey(text), text);
console.log('PASS drl scan keys ignore case and accents');

// Giờ đăng giờ Việt Nam, tới giây.
const T = Date.UTC(2026, 11, 10, 5, 1, 9) / 1000; // 12:01:09 ngày 10/12/2026 giờ VN
assert.equal(postTime(T), '10/12/2026 12:01:09');
assert.equal(semesterOf('2026-12-10'), 'HKII');
assert.equal(semesterOf('2026-11-20'), 'HKI');
console.log('PASS drl scan post time and semester');

const post = (id, t, extra = {}) => ({ u: `https://www.facebook.com/x/posts/pfbid0${id}AAAAAAA`, t, m: `bài ${id}`, ...extra });
const none = { links: [], times: [] };
// Lần đầu: 20 bài đầu, cả bài ghim (bài đầu cũ hơn bài sau → ghim), còn lại mới → cũ.
{
  const posts = [post('pin', T - 90 * 86400), ...Array.from({ length: 25 }, (_, i) => post(`p${String(i).padStart(2, '0')}`, T - i * 3600))];
  const { posts: seen, fresh, done } = scanOrder(posts, none);
  assert.equal(seen.length, 20); assert.equal(fresh.length, 20); assert.ok(done);
  assert.ok(seen[0].pinned); assert.ok(!seen[1].pinned);
}
// Facebook có cờ ghim thì dùng cờ.
{
  const { posts: seen } = scanOrder([post('a', T), post('b', T - 10, { pinned: true })], none);
  assert.ok(seen[0].pinned); assert.equal(seen[0].m, 'bài b');
}
// Lần sau: 2 bài cũ liên tiếp thì dừng; bài ghim cũ không tính; 1 bài cũ lẻ thì đi tiếp.
{
  const posts = [post('pin', T - 90 * 86400), post('n1', T), post('o1', T - 100), post('n2', T - 200), post('o2', T - 300), post('o3', T - 400), post('n3', T - 500)];
  const known = { links: ['0pinAAAA', '0o1AAAAA', '0o2AAAAA'], times: [postTime(T - 400)] }; // o3 nhận ra bằng giờ đăng
  const { fresh, done } = scanOrder(posts, known);
  assert.deepEqual(fresh.map(item => item.m), ['bài n1', 'bài n2']); assert.ok(done);
}
// Chưa gặp đủ 2 bài cũ và chưa đủ 20 bài → cuộn tiếp.
assert.equal(scanOrder([post('a', T), post('b', T - 10)], none).done, false);
console.log('PASS drl scan order: pinned, 20 first time, stop at 2 old in a row');

// Data của CLB: đọc bài đã có (mã link + giờ đăng).
{
  const rows = [CLUB_COLUMNS, clubRow(post('k1', T), '2026-12-11')];
  const known = knownPosts(rows);
  assert.deepEqual(known.links, ['0k1AAAAA']); assert.deepEqual(known.times, ['10/12/2026 12:01:09']);
}
// Dòng data: bài không key để trống phần ĐRL; bài thiếu thông tin gắn cờ.
{
  const plain = clubRow(post('a', T, { pinned: true }), '2026-12-11');
  assert.equal(plain.length, CLUB_COLUMNS.length);
  assert.deepEqual(plain.slice(0, 9), ['11/12/2026', '10/12/2026 12:01:09', '', '', '', '', '', 'Ghim', '']);
  const full = clubRow(post('b', T), '2026-12-11', { drl: true, points: '3', criterion: 'TC3', start: '20/12/2026', end: '', ok: true });
  assert.deepEqual(full.slice(2, 9), ['20/12/2026', '20/12/2026', '3', 'TC3', 'HKII', '', '']);
  const flagged = clubRow(post('c', T), '2026-12-11', { drl: true, points: '2', criterion: '', start: '', ok: false, note: 'thiếu tiêu chí, ngày diễn ra' });
  assert.equal(flagged[8], 'Cần xem lại: thiếu tiêu chí, ngày diễn ra');
}
// Chỉ dùng script: bài có key gắn cờ "Có key ĐRL", phần ĐRL để trống.
{
  const keyed = clubRow(post('d', T), '2026-12-11', { drl: false, ok: true, flag: 'Có key ĐRL' });
  assert.deepEqual(keyed.slice(2, 9), ['', '', '', '', '', '', 'Có key ĐRL']);
}
console.log('PASS drl scan club rows and known posts');

// Haiku: prompt có từng bài; kết quả thiếu → gắn cờ; bài không phải ĐRL → để trống.
{
  assert.match(haikuPrompt([post('a', T)], '2026-12-11'), /"i":0/);
  const out = parseHaiku('```json\n[{"i":0,"drl":true,"points":"3","criterion":"tc3","start":"20/12/2026","end":"20/12/2026","missing":[]},{"i":1,"drl":true,"points":"2","criterion":"","start":""},{"i":2,"drl":false,"points":"5"}]\n```', 4);
  assert.deepEqual(out[0], { drl: true, points: '3', criterion: 'TC3', start: '20/12/2026', end: '20/12/2026', ok: true, note: '' });
  assert.equal(out[1].ok, false); assert.equal(out[1].note, 'thiếu tiêu chí, ngày diễn ra');
  assert.equal(out[2].ok, true); assert.equal(out[2].points, '');
  assert.equal(out[3].ok, false);
  assert.equal(parseHaiku('xin lỗi', 1)[0].ok, false);
}
console.log('PASS drl scan haiku prompt and parse');

assert.equal(scanningReport(11, 37, 205000, 4), 'Đang quét: 11/37 CLB\nThời gian: 03:25\nBài mới: 4');
assert.equal(doneReport({ clubs: 37, elapsedMs: 605000, fresh: 12, drl: 3, review: 1 }), 'Đã quét: 37 CLB\nThời gian: 10:05\nBài mới: 12\nSự kiện có điểm rèn luyện: 3\nCần xem lại: 1');
console.log('PASS drl scan reports');

// Script trang CLB dịch được (cú pháp JS hợp lệ) và mang theo scanOrder.
{
  const { clubPageScript } = await import('../src/modules/drl-scan.js');
  const script = clubPageScript({ links: ['abc'], times: [] });
  assert.doesNotThrow(() => new Function(script));
  assert.match(script, /const scanOrder = function scanOrder|const scanOrder = scanOrder\(|scanOrder\(posts, known/);
}
console.log('PASS drl scan page script compiles');

// Báo cáo khi chưa bật Haiku + khi Facebook hạn chế; nhận ra trang yếu.
{
  const { doneReport, weakPage } = await import('../src/modules/drl-scan.js');
  assert.equal(doneReport({ clubs: 16, total: 37, elapsedMs: 605000, fresh: 320, keyed: 80, stoppedAt: 18 }), 'Đã quét: 16/37 CLB\nThời gian: 10:05\nBài mới: 320\nBài có key ĐRL: 80\nFacebook đang hạn chế: dừng ở CLB 18, quét lại sau.');
  assert.ok(weakPage(null)); assert.ok(weakPage({ error: 'x' })); assert.ok(weakPage({ seen: 1, posts: [] })); assert.ok(!weakPage({ seen: 12, posts: [] }));
}
console.log('PASS drl scan stops when Facebook limits pages');

// Tiện ích MyHome: drl-page.js phải đúng bản tạo từ drl-scan.js (chạy node scripts/build-extension.mjs khi sửa).
{
  const { readFileSync } = await import('node:fs');
  const { extensionPageSource } = await import('../src/modules/drl-scan.js');
  assert.equal(readFileSync(new URL('../chrome-extension/drl-page.js', import.meta.url), 'utf8'), extensionPageSource());
  const manifest = JSON.parse(readFileSync(new URL('../chrome-extension/manifest.json', import.meta.url), 'utf8'));
  assert.ok(manifest.host_permissions.includes('https://www.facebook.com/*'));
  assert.match(readFileSync(new URL('../chrome-extension/background.js', import.meta.url), 'utf8'), /import '\.\/drl-bg\.js';/);
}
// Cloud Function ghi sheet: kiểm tra dữ liệu gửi lên.
{
  const { normalizeWrite, sheetRange } = await import('../functions/src/drl-sheet.js');
  assert.deepEqual(normalizeWrite({ tab: '3', header: ['a', 'b'], rows: [['1', 2]] }), { tab: '3', header: ['a', 'b'], rows: [['1', '2']] });
  assert.equal(normalizeWrite({ tab: '3', header: ['a', 'b'], rows: [['1']] }), null);
  assert.equal(normalizeWrite({ tab: '', header: ['a'], rows: [] }), null);
  assert.equal(sheetRange("CLB's", 'A1'), "'CLB''s'!A1");
}
console.log('PASS drl scan extension files and sheet writer');
