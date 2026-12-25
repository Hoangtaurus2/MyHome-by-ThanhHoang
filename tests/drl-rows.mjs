// Dựng sự kiện ĐRL mẫu cho test từ bảng kiểu sheet cũ (Ngày quét · CLB · Link bài · Ngày đăng · Nội dung · Số điểm · Tiêu chí · Bắt đầu · Kết thúc · Học kì · Cách tính).
// Trước 2026-12-25 nằm trong src/modules/drl-events.js (đọc Google Sheet); web giờ đọc database nên chỉ còn test dùng.
import { isoFromVnDate, shortTitle } from '../src/modules/drl-events.js';

// CSV đúng chuẩn: ô trong ngoặc kép có thể chứa dấu phẩy, xuống dòng, "" = một dấu ngoặc kép.
export function parseCsv(text) {
  const rows = []; let row = []; let cell = ''; let quoted = false;
  const source = String(text || '').replace(/^﻿/, '');
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') { cell += '"'; i += 1; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') { row.push(cell); cell = ''; }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[i + 1] === '\n') i += 1;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += char;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(cells => cells.some(value => value.trim()));
}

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
