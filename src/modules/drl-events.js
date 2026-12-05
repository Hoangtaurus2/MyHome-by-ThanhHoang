// Sự kiện điểm rèn luyện (ĐRL) đọc từ Google Sheet, tab "Dữ liệu script" (CSV công khai), không dùng Firestore.
// Tab này do nút Cập nhật (app Mac) và skill quét ĐRL ghi; tab "Dữ liệu" cũ là của Muse.
// headers=1: bắt Google lấy đúng 1 dòng tiêu đề (không có thì Google tự gộp hơn chục dòng đầu vào tiêu đề, mất dữ liệu).
// Cột: Ngày quét · CLB · Link bài · Ngày đăng · Nội dung · Số điểm · Tiêu chí · Bắt đầu · Kết thúc · Học kì (ngày dd/mm/yyyy).
// Phần parse / gom / lọc là hàm thuần để test (tests/drl-events.test.mjs).

export const DRL_SHEET_ID = '1jpHWTIi8f7V2LgUwqBVpzywAAzr3jLhv1JBEONyFeS8';
export const DRL_DATA_SHEET = 'Dữ liệu script';
export const DRL_CLUB_SHEET = 'Danh sách CLB';
export const sheetCsvUrl = name => `https://docs.google.com/spreadsheets/d/${DRL_SHEET_ID}/gviz/tq?tqx=out:csv&headers=1&sheet=${encodeURIComponent(name)}`;
export const DRL_CSV_URL = sheetCsvUrl(DRL_DATA_SHEET);
const CACHE_KEY = 'myhome-drl-events-v2';
const CACHE_MS = 30 * 60_000;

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

const COLUMNS = { scannedAt: 'Ngày quét', club: 'CLB', link: 'Link bài', postedAt: 'Ngày đăng', content: 'Nội dung', points: 'Số điểm', criterion: 'Tiêu chí', start: 'Bắt đầu', end: 'Kết thúc', semester: 'Học kì' };
const fold = value => String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

// "13/12/2026" → "2026-12-13"; ô trống hoặc sai dạng → ''.
export function isoFromVnDate(value) {
  const match = String(value || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (!match) return '';
  const [, day, month, year] = match;
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

// Bỏ emoji / ký hiệu trang trí, giữ chữ, số, dấu câu thường.
const stripEmoji = value => String(value || '').replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}️‍⃣]/gu, '');

// Tên ngắn: dòng đầu có chữ của nội dung, bỏ emoji, bỏ phần trong [] / (), cắt ở dấu "|".
export function shortTitle(content, max = 90) {
  for (const line of stripEmoji(content).split(/\n/)) {
    const cleaned = line.replace(/\[[^\]]*\]|\([^)]*\)/g, ' ');
    const piece = cleaned.split('|').map(part => part.replace(/\s+/g, ' ').replace(/^[\s\-–—:·.,"“”]+|[\s\-–—:·,"“”]+$/g, '')).find(part => /\p{L}/u.test(part));
    if (piece) return piece.length > max ? `${piece.slice(0, max - 1).trimEnd()}…` : piece;
  }
  return 'Sự kiện';
}

// Tóm tắt nội dung cho phần chi tiết ngày: bỏ emoji, gộp khoảng trắng, cắt ngắn.
export function summaryText(content, max = 240) {
  const text = stripEmoji(content).replace(/\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

// "3" → "+3", "-5" → "-5"; negative = cảnh báo trừ điểm.
export function pointsLabel(points) {
  const raw = String(points || '').trim().replace(',', '.');
  if (!raw) return { text: '', negative: false };
  const number = Number(raw);
  if (!Number.isFinite(number)) return { text: raw, negative: raw.startsWith('-') };
  return { text: number > 0 ? `+${number}` : String(number), negative: number < 0 };
}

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
      start: start || end, end, semester: read(row, 'semester')
    };
  });
}

export const parseDrlCsv = text => rowsToEvents(parseCsv(text));
export const hasDrl = item => Boolean(item.points || item.criterion);

// Tên gần giống: so theo chữ (bỏ dấu), trùng ≥ 60% từ của tên ngắn hơn, hoặc tên này chứa tên kia.
const words = title => fold(title).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(word => word.length > 1);
export function similarTitle(a, b) {
  const left = words(a); const right = words(b);
  if (!left.length || !right.length) return false;
  const joinedA = left.join(' '); const joinedB = right.join(' ');
  if (joinedA.includes(joinedB) || joinedB.includes(joinedA)) return true;
  const set = new Set(right);
  const shared = new Set(left.filter(word => set.has(word))).size;
  return shared / Math.min(new Set(left).size, set.size) >= 0.6;
}

// Gom bài nhiều trang cùng chia sẻ một sự kiện: cùng Bắt đầu, Kết thúc, Số điểm, Tiêu chí và tên gần giống.
// Bài đại diện là bài đăng sớm nhất; others = các bài còn lại.
export function groupEvents(items) {
  const groups = [];
  const sorted = [...items].sort((a, b) => (a.postedAt || '9999').localeCompare(b.postedAt || '9999'));
  for (const item of sorted) {
    const group = groups.find(entry => entry.start === item.start && entry.end === item.end && entry.points === item.points && entry.criterion === item.criterion && similarTitle(entry.title, item.title));
    if (group) group.others.push(item);
    else groups.push({ ...item, others: [] });
  }
  return groups;
}

// Danh sách dưới lịch: đang diễn ra trước, rồi sắp diễn ra (Kết thúc ≥ hôm nay); đã qua thì bỏ.
export function upcomingDrlEvents(items, todayIso, { onlyDrl = true, marks = null, showHidden = false } = {}) {
  const kept = items.filter(item => item.end && item.end >= todayIso && (!onlyDrl || hasDrl(item)));
  return withMarks(groupEvents(kept), marks, showHidden)
    .map(item => ({ ...item, ongoing: item.start <= todayIso }))
    .sort((a, b) => (a.ongoing === b.ongoing ? 0 : a.ongoing ? -1 : 1) || (a.ongoing ? a.end.localeCompare(b.end) : a.start.localeCompare(b.start)) || a.title.localeCompare(b.title));
}

// Sự kiện của một ngày (ngày nằm trong Bắt đầu–Kết thúc).
export function drlEventsOn(items, iso, { onlyDrl = true, marks = null, showHidden = false } = {}) {
  return withMarks(groupEvents(items.filter(item => item.start && item.start <= iso && iso <= item.end && (!onlyDrl || hasDrl(item)))), marks, showHidden)
    .sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
}

// Danh sách ĐRL dưới dòng ngày (một danh sách duy nhất): chọn hôm nay → mọi sự kiện đang/sắp diễn ra;
// chọn ngày khác → chỉ sự kiện của ngày đó.
export function drlEventsForDay(items, iso, todayIso, options = {}) {
  if (iso === todayIso) return upcomingDrlEvents(items, todayIso, options);
  return drlEventsOn(items, iso, options).map(item => ({ ...item, ongoing: item.start <= todayIso && todayIso <= item.end }));
}

export function drlEventDays(items, { onlyDrl = true, marks = null } = {}) {
  const days = new Set();
  const kept = withMarks(groupEvents(items.filter(item => item.start && (!onlyDrl || hasDrl(item)))), marks, false);
  for (const item of kept) {
    const cursor = new Date(`${item.start}T00:00:00`); const last = new Date(`${item.end}T00:00:00`);
    for (let guard = 0; cursor <= last && guard < 400; guard += 1) {
      days.add(`${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`);
      cursor.setDate(cursor.getDate() + 1);
    }
  }
  return days;
}

// --- Ô check của Member: Đã đăng kí (vẫn hiện), Đã tham gia / Sự kiện trùng / Ẩn sự kiện (ẩn khỏi lịch) ---
export const DRL_MARKS = [
  { field: 'registered', label: 'Đã đăng kí' },
  { field: 'joined', label: 'Đã tham gia' },
  { field: 'duplicate', label: 'Sự kiện trùng' },
  { field: 'hidden', label: 'Ẩn sự kiện' }
];
// Khoá ổn định theo link bài (pfbid / số id); không có link thì băm tên + ngày.
export function drlEventKey(item) {
  const link = String(item?.link || '');
  const pfbid = link.match(/pfbid([0-9A-Za-z]{12})/);
  if (pfbid) return `p${pfbid[1]}`;
  const id = link.match(/(?:reel|videos|posts|story_fbid=)\/?(\d{6,})/);
  if (id) return `n${id[1]}`;
  let hash = 0;
  for (const char of `${link}|${item?.title || ''}|${item?.start || ''}`) hash = (hash * 31 + char.codePointAt(0)) >>> 0;
  return `h${hash.toString(36)}`;
}
export const hiddenByMark = mark => Boolean(mark && (mark.joined || mark.duplicate || mark.hidden));
// Dấu của một nhóm (bài gốc + các bài chia sẻ): gộp dấu của mọi bài trong nhóm.
export function groupMark(group, marks) {
  if (!marks) return null;
  const found = [group, ...(group.others || [])].map(item => marks[drlEventKey(item)]).filter(Boolean);
  if (!found.length) return null;
  return Object.fromEntries(DRL_MARKS.map(({ field }) => [field, found.some(mark => mark[field])]));
}
function withMarks(groups, marks, showHidden) {
  return groups
    .map(group => ({ ...group, key: drlEventKey(group), mark: groupMark(group, marks) }))
    .map(group => ({ ...group, muted: hiddenByMark(group.mark) }))
    .filter(group => showHidden || !group.muted);
}
// Ảnh chụp thông tin sự kiện lưu kèm dấu, để Theo dõi ĐRL vẫn đủ khi sheet đổi.
export const markSnapshot = item => ({ title: item.title || '', points: item.points || '', criterion: item.criterion || '', semester: item.semester || '', link: item.link || '', start: item.start || '', end: item.end || '', club: item.club || '' });

// Năm học theo ngày: từ tháng 8 là năm học mới (25/08/2026 → 2026-2027).
export function schoolYear(iso) {
  const match = String(iso || '').match(/^(\d{4})-(\d{2})/);
  if (!match) return '';
  const year = Number(match[1]);
  return Number(match[2]) >= 8 ? `${year}-${year + 1}` : `${year - 1}-${year}`;
}
const pointValue = points => { const number = Number(String(points || '').trim().replace(',', '.')); return Number.isFinite(number) ? number : 0; };
const criterionOrder = value => { const match = String(value || '').match(/\d+/); return match ? Number(match[0]) : 99; };
// Theo dõi ĐRL: các sự kiện đã tham gia, chia theo học kì (kèm năm học) rồi theo tiêu chí, cộng điểm.
export function drlTracking(marks) {
  const joined = Object.entries(marks || {}).filter(([, mark]) => mark?.joined).map(([key, mark]) => ({ key, ...mark, value: pointValue(mark.points) }));
  const semesters = new Map();
  for (const item of joined) {
    const year = schoolYear(item.start || item.end);
    const label = [item.semester || 'Chưa rõ học kì', year].filter(Boolean).join(' ');
    const semester = semesters.get(label) || { label, latest: '', total: 0, criteria: new Map() };
    semester.total += item.value;
    if ((item.start || '') > semester.latest) semester.latest = item.start || '';
    const name = item.criterion || 'Chưa rõ TC';
    const criterion = semester.criteria.get(name) || { criterion: name, total: 0, items: [] };
    criterion.total += item.value;
    criterion.items.push(item);
    semester.criteria.set(name, criterion);
    semesters.set(label, semester);
  }
  return [...semesters.values()]
    .sort((a, b) => b.latest.localeCompare(a.latest))
    .map(semester => ({
      label: semester.label, total: semester.total,
      criteria: [...semester.criteria.values()].sort((a, b) => criterionOrder(a.criterion) - criterionOrder(b.criterion))
        .map(entry => ({ ...entry, items: entry.items.sort((a, b) => (a.start || '').localeCompare(b.start || '')) }))
    }));
}

// --- Tải sheet (có cache localStorage 30 phút) ---
export function readDrlCache() {
  try { const data = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); return data && Array.isArray(data.items) ? data : null; } catch { return null; }
}
const writeCache = data => { try { localStorage.setItem(CACHE_KEY, JSON.stringify(data)); } catch { /* bộ nhớ đầy: bỏ qua */ } };
export const drlCacheFresh = (cache, now = Date.now()) => Boolean(cache?.fetchedAt) && now - new Date(cache.fetchedAt).getTime() < CACHE_MS;

// Trả về { items, fetchedAt }; sheet chưa chia sẻ công khai thì Google trả trang đăng nhập (HTML) → báo lỗi.
export async function loadDrlEvents({ force = false, fetcher = globalThis.fetch } = {}) {
  const cache = readDrlCache();
  if (!force && drlCacheFresh(cache)) return cache;
  const response = await fetcher(DRL_CSV_URL, { cache: 'no-store' });
  const text = response.ok ? await response.text() : '';
  if (!response.ok || /^\s*</.test(text) || !fold(text.split('\n')[0]).includes('noi dung')) throw new Error('Chưa tải được sự kiện');
  const data = { items: parseDrlCsv(text), fetchedAt: new Date().toISOString() };
  writeCache(data);
  return data;
}
