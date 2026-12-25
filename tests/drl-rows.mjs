// Dựng sự kiện ĐRL mẫu cho test từ bảng kiểu sheet cũ (Ngày quét · CLB · Link bài · Ngày đăng · Nội dung · Số điểm · Tiêu chí · Bắt đầu · Kết thúc · Học kì · Cách tính).
// Trước 2026-12-25 nằm trong src/modules/drl-events.js (đọc Google Sheet); web giờ đọc database nên chỉ còn test dùng.
import { isoFromVnDate, parseCsv, shortTitle } from '../src/modules/drl-events.js';

const COLUMNS = { scannedAt: 'Ngày quét', club: 'CLB', link: 'Link bài', postedAt: 'Ngày đăng', content: 'Nội dung', points: 'Số điểm', criterion: 'Tiêu chí', start: 'Bắt đầu', end: 'Kết thúc', semester: 'Học kì', rule: 'Cách tính' };
const fold = value => String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

export function rowsToEvents(rows) {
  const [header = [], ...body] = rows;
  const index = Object.fromEntries(Object.entries(COLUMNS).map(([key, name]) => [key, header.findIndex(cell => fold(cell).trim() === fold(name))]));
  const read = (row, key) => index[key] >= 0 ? String(row[index[key]] || '').trim() : '';
  return body.map(row => {
    const start = isoFromVnDate(read(row, 'start'));
    const end = isoFromVnDate(read(row, 'end')) || start;
    return {
      club: read(row, 'club'), link: read(row, 'link'), postedAt: isoFromVnDate(read(row, 'postedAt')), scannedAt: isoFromVnDate(read(row, 'scannedAt')),
      content: read(row, 'content'), title: shortTitle(read(row, 'content')), points: read(row, 'points'), criterion: read(row, 'criterion'),
      start: start || end, end, semester: read(row, 'semester'),
      // Cột "Cách tính": "Trừ nếu không tham gia" → absent; trống = cộng khi tham gia.
      rule: /tr[uừ]/i.test(fold(read(row, 'rule'))) ? 'absent' : ''
    };
  });
}

export const parseDrlCsv = text => rowsToEvents(parseCsv(text));
