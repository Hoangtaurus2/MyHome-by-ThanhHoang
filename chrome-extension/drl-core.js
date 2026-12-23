// Phần thuần (không gọi chrome.*) của trang "Lấy bài viết mới", để test bằng node (tests/drl-extension.test.mjs).
import { hasDrlKey, postTime } from './drl-page.js';

export const SHEET_ID = '1jpHWTIi8f7V2LgUwqBVpzywAAzr3jLhv1JBEONyFeS8';
export const SHEET_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit`;
export const CLUB_CSV = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&headers=1&sheet=${encodeURIComponent('Danh sách CLB')}`;
// Tốc độ delay (giây), từ chậm đến nhanh. Mặc định An toàn.
export const SPEEDS = {
  careful: { scrollMin: 2, scrollMax: 4, gapMin: 8, gapMax: 15 },
  safe: { scrollMin: 1, scrollMax: 2.5, gapMin: 3, gapMax: 8 },
  fast: { scrollMin: 0.5, scrollMax: 1, gapMin: 0, gapMax: 2 }
};
// count 0 = "Tới 2 bài cũ" (mặc định từ 1.5.0, anh chốt 2026-12-23): quét tới khi gặp 2 bài cũ liên tiếp, tối đa KNOWN_MAX bài.
export const UNTIL_OLD = 0;
export const DEFAULTS = { count: UNTIL_OLD, ...SPEEDS.safe };
// Quét có danh sách bài đã lưu (app gửi hoặc tiện ích nhớ): tối đa bao nhiêu bài mỗi CLB.
export const KNOWN_MAX = 20;
// Tiện ích nhớ giờ đăng KEEP_KNOWN bài mới nhất mỗi CLB (drlKnown) để lần sau biết bài nào là cũ.
export const KEEP_KNOWN = 8;
// Gộp giờ đăng (giây) của bài vừa quét vào danh sách đã nhớ của 1 CLB: mới nhất trước, không trùng, giữ KEEP_KNOWN.
export const rememberKnown = (times = [], posts = []) => [...new Set([...times, ...posts.map(post => post.time)].map(Number).filter(t => t > 0))].sort((a, b) => b - a).slice(0, KEEP_KNOWN);
// Gộp 2 bảng { STT: [giờ đăng] } (app gửi + tiện ích nhớ).
export const mergeKnown = (a, b) => { const out = { ...(a || {}) }; for (const [stt, times] of Object.entries(b || {})) out[stt] = rememberKnown(out[stt], times.map(time => ({ time }))); return out; };
// ?known= (base64url của JSON { STT: [giờ đăng giây] }) → object; hỏng / không có → null (quét N bài như cũ).
export function decodeKnown(value) {
  if (!value) return null;
  try {
    const text = decodeURIComponent(escape(atob(value.replace(/-/g, '+').replace(/_/g, '/'))));
    const data = JSON.parse(text);
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    return Object.fromEntries(Object.entries(data).map(([stt, times]) => [String(stt), (Array.isArray(times) ? times : []).map(Number).filter(t => t > 0)]));
  } catch { return null; }
}
// Cài đặt đang khớp mức tốc độ nào ('' = tuỳ chỉnh).
export const speedOf = settings => Object.keys(SPEEDS).find(key => Object.entries(SPEEDS[key]).every(([field, value]) => Number(settings[field]) === value)) || '';

// Thời gian ước tính cho một trang CLB (giây): tải trang ~4 + chờ 2,5 + chờ đọc 1,5 + số lần cuộn × nghỉ cuộn (trung bình) + nghỉ giữa 2 trang (trung bình).
// Facebook hiện sẵn ~3 bài, mỗi lần cuộn thêm ~3 bài.
export const scrollsFor = count => Math.max(0, Math.ceil((count - 3) / 3));
const middle = (low, high) => (Math.max(0, low) + Math.max(low, high)) / 2;
// "Tới 2 bài cũ": ước chừng như 8 bài mỗi CLB.
export function estimateSeconds({ count, scrollMin, scrollMax, gapMin, gapMax }, clubs) {
  if (count === UNTIL_OLD) count = 8;
  const perClub = 4 + 2.5 + 1.5 + scrollsFor(count) * middle(scrollMin, scrollMax);
  const gap = middle(gapMin, gapMax);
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

// Tên file xuất (giờ Việt Nam): drl-thu6-14h30-11.12.2026.json. Tên file không được có dấu ":" nên giờ ghi "14h30", ngày ghi bằng dấu chấm.
export const fileName = date => {
  const vn = new Date(date.getTime() + 7 * 3600e3); const d = vn.toISOString(); const day = vn.getUTCDay();
  return `drl-${day ? `thu${day + 1}` : 'cn'}-${d.slice(11, 13)}h${d.slice(14, 16)}-${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}.json`;
};

// Giờ Việt Nam dễ đọc: "16/12/2026 15:50:12".
export const vnTime = iso => { const at = Date.parse(iso); if (!Number.isFinite(at)) return ''; const d = new Date(at + 7 * 3600e3).toISOString(); return `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)} ${d.slice(11, 19)}`; };
// File xuất (anh chốt 2026-12-16): giờ quét đặt ĐẦU file, tính chung cả lần quét, giờ Việt Nam:
//   "Thời gian quét": { "Bắt đầu": "16/12/2026 15:40:00", "Xong": "16/12/2026 15:50:12" }. App MyHome so giờ "Xong" với giờ máy.
//   Giờ quét lưu trong tiện ích (scannedAt, finishedAt) không ghi lại vào file.
export function exportJson(scan, now = new Date()) {
  const { scannedAt, finishedAt, ...rest } = scan;
  const done = finishedAt || now.toISOString();
  return JSON.stringify({ 'Thời gian quét': { 'Bắt đầu': vnTime(scannedAt || done), 'Xong': vnTime(done) }, source: 'MyHome extension', ...rest }, null, 2);
}
// Mở trang quét khi lần quét gần nhất đã quá 1 tiếng (anh chốt 2026-12-16): báo gọn lần quét đó.
export const STALE_MS = 60 * 60 * 1000;
const WEEKDAYS = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
export function lastScanReport(scan, now = Date.now()) {
  const at = Date.parse(scan?.finishedAt || scan?.scannedAt);
  if (!Number.isFinite(at) || now - at <= STALE_MS) return '';
  const vn = new Date(at + 7 * 3600e3); const d = vn.toISOString();
  const posts = (scan.clubs || []).reduce((sum, club) => sum + (club.posts || []).length, 0);
  const keyed = (scan.clubs || []).reduce((sum, club) => sum + (club.posts || []).filter(post => post.hasKey).length, 0);
  return [`Lần quét gần nhất: ${d.slice(11, 16)}  ${WEEKDAYS[vn.getUTCDay()]}, ${d.slice(8, 10)}-${d.slice(5, 7)}-${d.slice(0, 4)}`,
    `Thời gian quét: ${clock(scan.summary?.seconds || 0)}`, `Số CLB đã quét: ${(scan.clubs || []).length}`, `Số bài đã quét: ${posts}`, `Số bài có ĐRL: ${keyed}`].join('\n');
}
// Quét lại: gộp kết quả mới của các CLB quét lại vào lần quét trước (theo STT), giữ thứ tự danh sách CLB.
export function mergeScan(previous, again, clubs) {
  const byStt = new Map([...(previous?.clubs || []), ...again.clubs].map(club => [club.stt, club]));
  return { ...previous, ...again, scannedAt: previous?.scannedAt || again.scannedAt, finishedAt: again.finishedAt || previous?.finishedAt, clubs: clubs.map(club => byStt.get(club.stt)).filter(Boolean) };
}
// CLB cần quét lại: báo lỗi, hoặc chưa quét tới (dừng giữa chừng).
export const retryClubs = (scan, clubs) => clubs.filter(club => { const done = scan?.clubs.find(item => item.stt === club.stt); return !done || done.status === 'error'; });
