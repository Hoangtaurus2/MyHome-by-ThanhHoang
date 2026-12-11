import assert from 'node:assert/strict';
import { clock, clubsFrom, estimateSeconds, fileStamp, mergeScan, postsFrom, retryClubs, scrollsFor, weakPage } from '../chrome-extension/drl-core.js';
import { CLUB_COLUMNS, newClubRows } from '../src/modules/drl-scan.js';
import { importExtensionScan } from '../src/modules/drl-scan-run.js';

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
assert.equal(fileStamp(new Date(Date.UTC(2026, 11, 11, 7, 30))), '2026-12-11-1430');
console.log('PASS extension posts');

// Quét lại: chỉ CLB lỗi / chưa quét tới; gộp kết quả theo STT, giữ thứ tự danh sách.
const first = { scannedAt: 'x', clubs: [{ ...clubs[0], status: 'error', error: 'Trang không trả lời.', posts: [] }] };
assert.deepEqual(retryClubs(first, clubs).map(club => club.stt), ['1', '4']);
const merged = mergeScan(first, { scannedAt: 'y', clubs: [{ ...clubs[1], status: 'ok', posts }, { ...clubs[0], status: 'ok', posts: [] }] }, clubs);
assert.deepEqual(merged.clubs.map(club => [club.stt, club.status]), [['1', 'ok'], ['4', 'ok']]);
assert.equal(merged.scannedAt, 'x');
assert.deepEqual(retryClubs(merged, clubs), []);
console.log('PASS extension retry merge');

// Nhập sheet: bỏ bài đã có (mã link hoặc giờ đăng) và bài trùng, bài có key gắn cờ.
const fresh = newClubRows([...posts, posts[1]], { links: [], times: ['10/12/2026 12:00:09'] }, '2026-12-11');
assert.equal(fresh.rows.length, 1); assert.equal(fresh.skipped, 2);
assert.deepEqual([fresh.rows[0][0], fresh.rows[0][1], fresh.rows[0][7], fresh.rows[0][8]], ['11/12/2026', '10/12/2026 12:01:09', 'Ghim', 'Có key ĐRL']);
assert.equal(newClubRows(posts, { links: ['0AbCdEfG'], times: [] }, '2026-12-11').rows.length, 1);
console.log('PASS extension import rows');

// Nhập sheet trên web: ghi từng CLB có bài mới, báo lại số bài.
const writes = [];
globalThis.fetch = async () => ({ ok: true, text: async () => `${CLUB_COLUMNS.join(',')}\n` });
const done = await importExtensionScan({ today: new Date(Date.UTC(2026, 11, 11, 3)), fetchScan: async () => ({ ok: true, scan: merged }), runner: { write: async (tab, header, rows) => { writes.push([tab, rows.length]); return rows.length; } } });
assert.deepEqual(writes, [['4', 2]]);
assert.equal(done.added, 2); assert.equal(done.keyed, 1);
assert.match(done.message, /Đã nhập vào sheet: 2 bài mới \(1 CLB\)/);
await assert.rejects(importExtensionScan({ fetchScan: async () => ({ ok: true, scan: null }), runner: { write: async () => 0 } }), /chưa có kết quả quét/);
console.log('PASS extension import to sheet');
