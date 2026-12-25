// Phần thuần (không gọi chrome.*) của trang quét ĐRL (drl.html, app MyHome mở), để test bằng node (tests/drl-extension.test.mjs).
import { hasDrlKey, postTime } from './drl-page.js';

// Từ 1.6.0 (anh chốt 2026-12-25) chỉ app MyHome mở trang quét: app gửi danh sách CLB + giờ đăng các bài đã có (sổ DiemRenLuyen.json).
// Tốc độ An toàn (giây): nghỉ giữa 2 lần cuộn, giữa 2 trang CLB.
export const SPEED = { scrollMin: 1, scrollMax: 2.5, gapMin: 3, gapMax: 8 };
// Quét tới khi gặp 2 bài cũ liên tiếp (không tính bài ghim), tối đa KNOWN_MAX bài mỗi CLB.
export const KNOWN_MAX = 20;
// ?job= (base64url của JSON { clubs: [{ stt, name, url }], known: { STT: [giờ đăng giây] } }) → object; hỏng / không có → null.
export function decodeJob(value) {
  if (!value) return null;
  try {
    const data = JSON.parse(decodeURIComponent(escape(atob(value.replace(/-/g, '+').replace(/_/g, '/')))));
    const clubs = (Array.isArray(data?.clubs) ? data.clubs : [])
      .map(club => ({ stt: String(club?.stt || '').trim(), name: String(club?.name || club?.url || ''), url: String(club?.url || '') }))
      .filter(club => club.stt && /^https:\/\/(www\.)?facebook\.com\//.test(club.url));
    if (!clubs.length) return null;
    const known = data.known && typeof data.known === 'object' && !Array.isArray(data.known) ? data.known : {};
    return { clubs, known: Object.fromEntries(Object.entries(known).map(([stt, times]) => [String(stt), (Array.isArray(times) ? times : []).map(Number).filter(t => t > 0)])) };
  } catch { return null; }
}
export const clock = seconds => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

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
