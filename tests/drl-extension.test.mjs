import assert from 'node:assert/strict';
import { DEFAULTS, SPEEDS, rememberKnown, mergeKnown, speedOf, clock, clubsFrom, estimateSeconds, exportJson, fileName, lastScanReport, mergeScan, postsFrom, retryClubs, scrollsFor, weakPage } from '../chrome-extension/drl-core.js';

// Thời gian ước tính: 37 CLB × (8 giây + số lần cuộn × nghỉ cuộn trung bình) + 36 lần nghỉ giữa 2 trang (trung bình).
assert.equal(scrollsFor(2), 0); assert.equal(scrollsFor(5), 1); assert.equal(scrollsFor(10), 3);
assert.equal(estimateSeconds({ count: 10, scrollMin: 1, scrollMax: 2, gapMin: 0, gapMax: 5 }, 37), Math.round(37 * (8 + 3 * 1.5) + 36 * 2.5));
assert.equal(estimateSeconds({ count: 2, scrollMin: 2, scrollMax: 2, gapMin: 4, gapMax: 4 }, 1), 8);
assert.equal(clock(205), '03:25');
console.log('PASS extension scan estimate');

// Danh sách CLB: chỉ trang đang hoạt động có link Facebook.
const clubs = clubsFrom([['STT', 'Tên trang', 'Link', 'Trạng thái'], ['1', 'HIU', 'https://www.facebook.com/hiu.vn', 'Hoạt động'], ['2', 'Cũ', 'https://www.facebook.com/x', 'Ngừng'], ['3', 'Web', 'https://hiu.vn', 'Hoạt động'], ['4', 'CLB B', 'https://www.facebook.com/b', 'Hoạt động']]);
assert.deepEqual(clubs.map(club => club.stt), ['1', '4']);
console.log('PASS extension club list');

// Bài xuất: giờ đăng tới giây, ghim, có key ĐRL.
const T = Date.UTC(2026, 11, 10, 5, 1, 9) / 1000;
const posts = postsFrom({ posts: [{ u: 'https://www.facebook.com/a/posts/pfbid0AbCdEfGh123', t: T, m: 'Tham gia được cộng ĐRL', pinned: true }, { u: 'https://www.facebook.com/a/posts/9876543210', t: T - 60, m: 'Chào' }] });
assert.deepEqual(posts[0], { link: 'https://www.facebook.com/a/posts/pfbid0AbCdEfGh123', postedAt: '10/12/2026 12:01:09', time: T, pinned: true, hasKey: true, text: 'Tham gia được cộng ĐRL' });
assert.equal(posts[1].hasKey, false);
assert.ok(weakPage(null)); assert.ok(weakPage({ seen: 1 }, 10)); assert.ok(!weakPage({ seen: 1 }, 1)); assert.ok(!weakPage({ seen: 2 }, 2));
assert.equal(fileName(new Date(Date.UTC(2026, 11, 11, 7, 30))), 'drl-thu6-14h30-11.12.2026.json');
assert.equal(fileName(new Date(Date.UTC(2026, 11, 12, 17, 5))), 'drl-cn-00h05-13.12.2026.json');
assert.equal(fileName(new Date(Date.UTC(2026, 11, 13, 17, 0))), 'drl-thu2-00h00-14.12.2026.json');
console.log('PASS extension posts');

// Quét lại: chỉ CLB lỗi / chưa quét tới; gộp kết quả theo STT, giữ thứ tự danh sách.
const first = { scannedAt: 'x', clubs: [{ ...clubs[0], status: 'error', error: 'Trang không trả lời.', posts: [] }] };
assert.deepEqual(retryClubs(first, clubs).map(club => club.stt), ['1', '4']);
const merged = mergeScan(first, { scannedAt: 'y', clubs: [{ ...clubs[1], status: 'ok', posts }, { ...clubs[0], status: 'ok', posts: [] }] }, clubs);
assert.deepEqual(merged.clubs.map(club => [club.stt, club.status]), [['1', 'ok'], ['4', 'ok']]);
assert.equal(merged.scannedAt, 'x');
assert.equal(mergeScan({ scannedAt: 'x', finishedAt: 'a', clubs: [] }, { scannedAt: 'y', finishedAt: 'b', clubs: [] }, clubs).finishedAt, 'b');
{
  const last = { finishedAt: '2026-12-16T08:50:12Z', summary: { seconds: 565 }, clubs: [{ posts: [{ hasKey: true }, { hasKey: false }] }, { posts: [{ hasKey: true }] }] };
  assert.equal(lastScanReport(last, Date.parse('2026-12-16T11:40:00Z')), 'Lần quét gần nhất: 15:50  Thứ Tư, 16-12-2026\nThời gian quét: 09:25\nSố CLB đã quét: 2\nSố bài đã quét: 3\nSố bài có ĐRL: 2');
  assert.equal(lastScanReport(last, Date.parse('2026-12-16T09:30:00Z')), '');
}
{
  const text = exportJson({ scannedAt: '2026-12-16T08:40:00.000Z', finishedAt: '2026-12-16T08:50:12.000Z', clubs: [] });
  const out = JSON.parse(text);
  assert.deepEqual(out['Thời gian quét'], { 'Bắt đầu': '16/12/2026 15:40:00', 'Xong': '16/12/2026 15:50:12' });
  assert.ok(text.indexOf('Thời gian quét') < text.indexOf('source')); assert.equal(out.scannedAt, undefined); assert.equal(out.finishedAt, undefined);
}
assert.deepEqual(retryClubs(merged, clubs), []);
console.log('PASS extension retry merge');


// Tốc độ delay: mặc định An toàn, 5 bài; sửa tay lệch mức nào thì là tuỳ chỉnh.
assert.deepEqual(DEFAULTS, { count: 0, scrollMin: 1, scrollMax: 2.5, gapMin: 3, gapMax: 8 });
assert.equal(estimateSeconds({ ...DEFAULTS }, 1), estimateSeconds({ ...DEFAULTS, count: 8 }, 1));
assert.deepEqual(rememberKnown([300, 100], [{ time: 200 }, { time: 300 }, { time: null }]), [300, 200, 100]);
assert.equal(rememberKnown([], Array.from({ length: 12 }, (_, i) => ({ time: i + 1 }))).length, 8);
assert.deepEqual(mergeKnown({ 1: [5] }, { 1: [7, 5], 2: [3] }), { 1: [7, 5], 2: [3] });
console.log('PASS extension remembers known posts');
assert.equal(speedOf(DEFAULTS), 'safe'); assert.equal(speedOf({ ...SPEEDS.careful, count: 2 }), 'careful');
assert.equal(speedOf({ ...DEFAULTS, gapMax: 9 }), '');
assert.ok(estimateSeconds({ count: 5, ...SPEEDS.careful }, 37) > estimateSeconds({ count: 5, ...SPEEDS.safe }, 37));
console.log('PASS extension speed presets');
