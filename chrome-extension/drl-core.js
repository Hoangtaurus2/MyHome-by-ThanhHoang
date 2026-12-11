// Phần thuần (không gọi chrome.*) của trang "Lấy bài viết mới", để test bằng node (tests/drl-extension.test.mjs).
import { hasDrlKey, postTime } from './drl-page.js';

export const SHEET_ID = '1jpHWTIi8f7V2LgUwqBVpzywAAzr3jLhv1JBEONyFeS8';
export const SHEET_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit`;
export const CLUB_CSV = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&headers=1&sheet=${encodeURIComponent('Danh sách CLB')}`;
export const DEFAULTS = { count: 10, scrollSec: 1.3, gapMin: 0, gapMax: 5, format: 'json' };

// Thời gian ước tính cho một trang CLB (giây): tải trang ~4 + chờ 2,5 + chờ đọc 1,5 + số lần cuộn × nghỉ cuộn + nghỉ giữa 2 trang (trung bình).
// Facebook hiện sẵn ~3 bài, mỗi lần cuộn thêm ~3 bài.
export const scrollsFor = count => Math.max(0, Math.ceil((count - 3) / 3));
export function estimateSeconds({ count, scrollSec, gapMin, gapMax }, clubs) {
  const perClub = 4 + 2.5 + 1.5 + scrollsFor(count) * scrollSec;
  const gap = (Math.max(0, gapMin) + Math.max(gapMin, gapMax)) / 2;
  return Math.round(clubs * perClub + Math.max(0, clubs - 1) * gap);
}
export const clock = seconds => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

// "Danh sách CLB" (hàng tiêu đề STT, Tên trang, Link, Trạng thái) → các CLB đang hoạt động có link Facebook.
export function clubsFrom(rows) {
  const [header = [], ...body] = rows;
  const col = name => header.findIndex(cell => String(cell).trim() === name);
  const [stt, name, link, state] = ['STT', 'Tên trang', 'Link', 'Trạng thái'].map(col);
  return body.filter(row => /^https:\/\/(www\.)?facebook\.com\//.test(row[link] || '') && (state < 0 || /hoạt động/i.test(row[state] || 'hoạt động')))
    .map(row => ({ stt: String(row[stt] || '').trim(), name: row[name] || row[link], url: row[link] }));
}

// Kết quả 1 trang CLB → bài để xuất.
export const postsFrom = result => (result?.posts || []).map(post => ({
  link: post.u, postedAt: postTime(post.t), time: post.t, pinned: Boolean(post.pinned), hasKey: hasDrlKey(post.m), text: post.m || ''
}));

// Trang "yếu": không đọc được, hoặc đọc ra ít hơn 2 bài (trừ khi chỉ cần 1 bài). 2 trang yếu liên tiếp = Facebook đang hạn chế.
export const weakPage = (result, max = 20) => !result || Boolean(result.error) || !(Number(result.seen) >= Math.min(2, max));

export const fileStamp = date => { const d = new Date(date.getTime() + 7 * 3600e3).toISOString(); return `${d.slice(0, 10)}-${d.slice(11, 13)}${d.slice(14, 16)}`; };

export function exportJson(scan) {
  return JSON.stringify({ source: 'MyHome extension', ...scan }, null, 2);
}
export const EXCEL_HEADER = ['STT', 'CLB', 'Ngày đăng', 'Ghim', 'Có key ĐRL', 'Đường link', 'Nội dung'];
export function exportRows(scan) {
  return [EXCEL_HEADER, ...scan.clubs.flatMap(club => club.posts.map(post => [club.stt, club.name, post.postedAt, post.pinned ? 'Ghim' : '', post.hasKey ? 'Có' : '', post.link, post.text]))];
}
