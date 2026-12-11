import assert from 'node:assert/strict';
import { clock, clubsFrom, estimateSeconds, exportRows, fileStamp, postsFrom, scrollsFor, weakPage, EXCEL_HEADER } from '../chrome-extension/drl-core.js';
import { xlsx } from '../chrome-extension/xlsx.js';

// Thời gian ước tính: 37 CLB × (8 giây + số lần cuộn × nghỉ cuộn) + 36 lần nghỉ giữa 2 trang.
assert.equal(scrollsFor(2), 0); assert.equal(scrollsFor(5), 1); assert.equal(scrollsFor(10), 3);
assert.equal(estimateSeconds({ count: 10, scrollSec: 1.3, gapMin: 0, gapMax: 5 }, 37), Math.round(37 * (8 + 3 * 1.3) + 36 * 2.5));
assert.equal(estimateSeconds({ count: 2, scrollSec: 2, gapMin: 4, gapMax: 4 }, 1), 8);
assert.equal(clock(205), '03:25');
console.log('PASS extension scan estimate');

// Danh sách CLB: chỉ trang đang hoạt động có link Facebook.
const clubs = clubsFrom([['STT', 'Tên trang', 'Link', 'Trạng thái'], ['1', 'HIU', 'https://www.facebook.com/hiu.vn', 'Hoạt động'], ['2', 'Cũ', 'https://www.facebook.com/x', 'Ngừng'], ['3', 'Web', 'https://hiu.vn', 'Hoạt động']]);
assert.deepEqual(clubs, [{ stt: '1', name: 'HIU', url: 'https://www.facebook.com/hiu.vn' }]);
console.log('PASS extension club list');

// Bài xuất: giờ đăng tới giây, ghim, có key ĐRL.
const T = Date.UTC(2026, 11, 10, 5, 1, 9) / 1000;
const posts = postsFrom({ posts: [{ u: 'https://www.facebook.com/a/posts/1', t: T, m: 'Tham gia được cộng ĐRL', pinned: true }, { u: 'https://www.facebook.com/a/posts/2', t: T - 60, m: 'Chào' }] });
assert.deepEqual(posts[0], { link: 'https://www.facebook.com/a/posts/1', postedAt: '10/12/2026 12:01:09', time: T, pinned: true, hasKey: true, text: 'Tham gia được cộng ĐRL' });
assert.equal(posts[1].hasKey, false);
assert.ok(weakPage(null)); assert.ok(weakPage({ seen: 1 }, 10)); assert.ok(!weakPage({ seen: 1 }, 1)); assert.ok(!weakPage({ seen: 2 }, 2));
assert.equal(fileStamp(new Date(Date.UTC(2026, 11, 11, 7, 30))), '2026-12-11-1430');
const rows = exportRows({ clubs: [{ stt: '1', name: 'HIU', posts }] });
assert.deepEqual(rows[0], EXCEL_HEADER); assert.deepEqual(rows[1].slice(0, 5), ['1', 'HIU', '10/12/2026 12:01:09', 'Ghim', 'Có']);
console.log('PASS extension export rows');

// Excel: file zip hợp lệ (bắt đầu bằng PK), có trang tính và chữ tiếng Việt.
const file = xlsx(rows);
assert.equal(String.fromCharCode(file[0], file[1]), 'PK');
assert.ok(new TextDecoder().decode(file).includes('Tham gia được cộng ĐRL'));
console.log('PASS extension excel file');
