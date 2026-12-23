import assert from 'node:assert/strict';
import { hasDrlKey, haikuPrompt, parseHaiku, postTime, scanOrder } from '../src/modules/drl-scan.js';

// Key: không phân biệt hoa thường, dấu.
for (const text of ['Tham gia được cộng ĐRL', 'DRL 3 điểm', 'điểm rèn luyện', 'DIEM REN LUYEN', 'Điểm RL: 2', 'thuộc TC3', 'Tiêu chí 2', '+3 điểm', 'được cộng điểm']) assert.ok(hasDrlKey(text), text);
for (const text of ['Chúc mừng Giáng sinh', 'Hội thao sinh viên 2026', 'tuyển thành viên']) assert.ok(!hasDrlKey(text), text);
console.log('PASS drl scan keys ignore case and accents');

// Giờ đăng giờ Việt Nam, tới giây.
const T = Date.UTC(2026, 11, 10, 5, 1, 9) / 1000; // 12:01:09 ngày 10/12/2026 giờ VN
assert.equal(postTime(T), '10/12/2026 12:01:09');
console.log('PASS drl scan post time');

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

// Haiku: prompt có từng bài; kết quả thiếu → gắn cờ; bài không phải ĐRL → để trống; bài Haiku không trả → chờ.
{
  assert.match(haikuPrompt([post('a', T)], '2026-12-11'), /"i":0/);
  const out = parseHaiku('```json\n[{"i":0,"drl":true,"points":"3","criterion":"tc3","start":"20/12/2026","end":"20/12/2026","missing":[]},{"i":1,"drl":true,"points":"2","criterion":"","start":""},{"i":2,"drl":false,"points":"5"}]\n```', 4);
  assert.deepEqual(out[0], { drl: true, points: '3', criterion: 'TC3', start: '20/12/2026', end: '20/12/2026', ok: true, note: '' });
  assert.equal(out[1].ok, false); assert.equal(out[1].note, 'thiếu tiêu chí, ngày diễn ra');
  assert.equal(out[2].ok, true); assert.equal(out[2].points, '');
  // Haiku bỏ sót / trả lỗi: bài để chờ gửi lại, không thành "cần điền".
  assert.deepEqual(out[3], { pending: true });
  assert.deepEqual(parseHaiku('xin lỗi', 1)[0], { pending: true });
}
console.log('PASS drl scan haiku prompt and parse');

// Tiện ích MyHome: drl-page.js phải đúng bản tạo từ drl-scan.js (chạy node scripts/build-extension.mjs khi sửa).
{
  const { readFileSync } = await import('node:fs');
  const { extensionPageSource } = await import('../src/modules/drl-scan.js');
  assert.equal(readFileSync(new URL('../chrome-extension/drl-page.js', import.meta.url), 'utf8'), extensionPageSource());
  const manifest = JSON.parse(readFileSync(new URL('../chrome-extension/manifest.json', import.meta.url), 'utf8'));
  assert.ok(manifest.host_permissions.includes('https://www.facebook.com/*'));
  // 0.7.12: bỏ đường quét cũ qua web (drl-bg.js), không còn ai gửi 'drl-scan-page'.
  assert.doesNotMatch(readFileSync(new URL('../chrome-extension/background.js', import.meta.url), 'utf8'), /drl-bg/);
}
console.log('PASS drl scan extension files');
