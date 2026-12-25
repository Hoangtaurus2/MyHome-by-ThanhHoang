import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { KNOWN_MAX, SPEED, clock, decodeJob, exportJson, fileName, postsFrom, weakPage } from '../chrome-extension/drl-core.js';

assert.equal(clock(205), '03:25');
assert.equal(KNOWN_MAX, 20);
assert.deepEqual(SPEED, { scrollMin: 1, scrollMax: 2.5, gapMin: 3, gapMax: 8 });

// Bài xuất: giờ đăng tới giây, ghim, có key ĐRL.
const T = Date.UTC(2026, 11, 10, 5, 1, 9) / 1000;
const posts = postsFrom({ posts: [{ u: 'https://www.facebook.com/a/posts/pfbid0AbCdEfGh123', t: T, m: 'Tham gia được cộng ĐRL', pinned: true }, { u: 'https://www.facebook.com/a/posts/9876543210', t: T - 60, m: 'Chào' }] });
assert.deepEqual(posts[0], { link: 'https://www.facebook.com/a/posts/pfbid0AbCdEfGh123', postedAt: '10/12/2026 12:01:09', time: T, pinned: true, hasKey: true, text: 'Tham gia được cộng ĐRL' });
assert.equal(posts[1].hasKey, false);
assert.ok(weakPage(null)); assert.ok(weakPage({ seen: 1 }, 10)); assert.ok(!weakPage({ seen: 1 }, 1)); assert.ok(!weakPage({ seen: 2 }, 2));
assert.equal(fileName(new Date(Date.UTC(2026, 11, 11, 7, 30))), 'drl-thu6-14h30-11.12.2026.json');
assert.equal(fileName(new Date(Date.UTC(2026, 11, 12, 17, 5))), 'drl-cn-00h05-13.12.2026.json');
{
  const text = exportJson({ scannedAt: '2026-12-16T08:40:00.000Z', finishedAt: '2026-12-16T08:50:12.000Z', clubs: [] });
  const out = JSON.parse(text);
  assert.deepEqual(out['Thời gian quét'], { 'Bắt đầu': '16/12/2026 15:40:00', 'Xong': '16/12/2026 15:50:12' });
  assert.ok(text.indexOf('Thời gian quét') < text.indexOf('source')); assert.equal(out.scannedAt, undefined);
}
console.log('PASS extension posts + export');

// App gửi việc quét qua ?job= (base64url JSON): CLB có link Facebook + giờ đăng bài đã có. Hỏng → null (trang báo mở từ app).
{
  const encode = data => Buffer.from(JSON.stringify(data), 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const job = decodeJob(encode({ clubs: [{ stt: 1, name: 'HIU - Đại học Quốc tế Hồng Bàng', url: 'https://www.facebook.com/hiu.vn' }, { stt: '2', name: 'Web', url: 'https://hiu.vn' }], known: { 1: [30, '20', -1] } }));
  assert.deepEqual(job, { clubs: [{ stt: '1', name: 'HIU - Đại học Quốc tế Hồng Bàng', url: 'https://www.facebook.com/hiu.vn' }], known: { 1: [30, 20] } });
  assert.equal(decodeJob(''), null); assert.equal(decodeJob('!!!'), null); assert.equal(decodeJob(encode({ clubs: [] })), null);
}
// Không còn quét tay, không đọc Google Sheet.
{
  const page = readFileSync(new URL('../chrome-extension/drl.js', import.meta.url), 'utf8');
  const popup = readFileSync(new URL('../chrome-extension/popup.html', import.meta.url), 'utf8');
  const manifest = JSON.parse(readFileSync(new URL('../chrome-extension/manifest.json', import.meta.url), 'utf8'));
  assert.doesNotMatch(page, /docs\.google|data-start|drlKnown'\s*\]?\s*\)\s*;?\s*$/m);
  assert.doesNotMatch(popup, /data-open-drl/);
  assert.ok(!manifest.host_permissions.some(host => host.includes('docs.google.com')));
}
console.log('PASS extension scan only from the app');
