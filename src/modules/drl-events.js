// Sự kiện điểm rèn luyện (ĐRL): gom bài trùng, xếp Sắp / Đang / Đã kết thúc, tính điểm phiếu ĐRL.
// Dữ liệu lấy từ Firestore drlEvents (drl-events-store.js) từ 2026-12-11. Phần đọc CSV của Google Sheet cũ chỉ còn dùng trong test:
// headers=1: bắt Google lấy đúng 1 dòng tiêu đề (không có thì Google tự gộp hơn chục dòng đầu vào tiêu đề, mất dữ liệu).
// Cột: Ngày quét · CLB · Link bài · Ngày đăng · Nội dung · Số điểm · Tiêu chí · Bắt đầu · Kết thúc · Học kì (ngày dd/mm/yyyy).
// Phần parse / gom / lọc là hàm thuần để test (tests/drl-events.test.mjs).
import { SEMESTER_DATES } from '../data/semester-calendar.js';
import { DRL_FORM } from '../data/drl-criteria.js';

export const DRL_SHEET_ID = '1jpHWTIi8f7V2LgUwqBVpzywAAzr3jLhv1JBEONyFeS8';
export const DRL_DATA_SHEET = 'Sự kiện ĐRL';
export const DRL_CLUB_SHEET = 'Danh sách CLB';
export const sheetCsvUrl = name => `https://docs.google.com/spreadsheets/d/${DRL_SHEET_ID}/gviz/tq?tqx=out:csv&headers=1&sheet=${encodeURIComponent(name)}`;
export const DRL_CSV_URL = sheetCsvUrl(DRL_DATA_SHEET);
const CACHE_KEY = 'myhome-drl-events-v4';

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
    // Đếm theo kí tự (không theo mã UTF-16) để không cắt đôi chữ đậm kiểu 𝐀 → hết dấu "�".
    const chars = Array.from(piece || '');
    if (piece) return chars.length > max ? `${chars.slice(0, max - 1).join('').trimEnd()}…` : piece;
  }
  return 'Sự kiện';
}

// Tóm tắt nội dung cho phần chi tiết ngày: bỏ emoji, gộp khoảng trắng, cắt ngắn.
export function summaryText(content, max = 240) {
  const text = stripEmoji(content).replace(/\s+/g, ' ').trim();
  const chars = Array.from(text);
  return chars.length > max ? `${chars.slice(0, max - 1).join('').trimEnd()}…` : text;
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
      start: start || end, end, semester: read(row, 'semester'),
      // Cột "Cách tính": "Trừ nếu không tham gia" → absent; trống = cộng khi tham gia.
      rule: /tr[uừ]/i.test(fold(read(row, 'rule'))) ? 'absent' : ''
    };
  });
}

export const parseDrlCsv = text => rowsToEvents(parseCsv(text));

// Bài đăng lại (trang khác / bài khác của cùng sự kiện) — dùng khi quét (bỏ dòng mới) và khi gộp nhóm hiển thị (groupEvents: hiện bài đăng sớm nhất): cùng Bắt đầu + Kết thúc + Số điểm + Tiêu chí
// và tên có chung ≥ 2 từ khoá (bỏ dấu, bỏ số và các từ chung như "thông báo", "tổ chức", "năm học"…).
const COMMON_WORDS = new Set('thong bao to chuc nam hoc dang ky tham gia su kien drl diem ren luyen hiu tai va cho cac nhung ngay thu tu den tu tu tu duoc cong mua ve sinh vien truong dai quoc te hong bang clb khoa minigame cuoc thi chuong trinh hoat dong the cua mot trong voi la co hoac'.split(' '));
const keyWords = event => new Set(fold(shortTitle(event.content || event.title || '')).replace(/[^a-z0-9]+/g, ' ').split(' ').filter(word => word.length > 1 && !/\d/.test(word) && !COMMON_WORDS.has(word)));
const samePoints = (a, b) => String(a || '').replace('+', '').trim() === String(b || '').replace('+', '').trim();
const sharedKeyWords = (a, b) => { const words = keyWords(a); return [...keyWords(b)].filter(word => words.has(word)).length; };
export function isRepost(event, existing) {
  return existing.some(other => !differentCode(other, event) && other.start === event.start && other.end === event.end && samePoints(other.points, event.points) && other.criterion === event.criterion
    && sharedKeyWords(other, event) >= 2);
}
// So sự kiện nhiều CLB cùng đăng (anh chốt 2026-12-23), dùng khi nhập bài quét:
//   • same: cùng tên + Bắt đầu, Kết thúc, Số điểm, Tiêu chí đều có và giống nhau → trùng, bỏ qua.
//   • maybe: cùng tên nhưng thiếu ngày/điểm/tiêu chí, hoặc ngày lệch / chồng lấn (bắt đầu cách ≤ 3 ngày), hoặc khác điểm/tiêu chí;
//     hoặc ngày, điểm, tiêu chí giống hết mà tên chỉ chung 1 từ khoá → nhờ Haiku kiểm.
//   • none: còn lại. Hai mã phiếu khác nhau luôn là hai sự kiện.
// Tên so bằng NFKD để chữ đậm trang trí (𝐆𝐈𝐀́𝐍𝐆) về chữ thường.
const nameFold = value => fold(String(value || '').normalize('NFKD'));
const nameOf = event => shortTitle(String(event.content || event.title || '').normalize('NFKD'));
const nameKeyWords = event => new Set(nameFold(nameOf(event)).replace(/[^a-z0-9]+/g, ' ').split(' ').filter(word => word.length > 1 && !/\d/.test(word) && !COMMON_WORDS.has(word)));
const sharedNameKeyWords = (a, b) => { const words = nameKeyWords(a); return [...nameKeyWords(b)].filter(word => words.has(word)).length; };
const dayMs = iso => Date.parse(`${iso}T00:00:00Z`);
const datesNear = (a, b) => {
  if (!a.start || !b.start) return true;
  const overlap = a.start <= (b.end || b.start) && b.start <= (a.end || a.start);
  return overlap || Math.abs(dayMs(a.start) - dayMs(b.start)) <= 3 * 86400000;
};
export function crossClubMatch(event, existing) {
  const maybe = [];
  const full = item => Boolean(item.start && item.end && String(item.points || '').trim() && item.criterion);
  for (const other of existing) {
    if (!other || other.key === event.key || differentCode(other, event)) continue;
    const shared = sharedNameKeyWords(other, event);
    const named = shared >= 2 || similarTitle(nameFold(nameOf(other)), nameFold(nameOf(event)));
    const sameFacts = full(event) && full(other) && other.start === event.start && other.end === event.end && samePoints(other.points, event.points) && other.criterion === event.criterion;
    if (named && sameFacts) return { kind: 'same', of: other };
    if ((sameFacts && shared === 1) || (named && datesNear(event, other))) maybe.push(other);
  }
  return maybe.length ? { kind: 'maybe', candidates: maybe.slice(0, 3) } : { kind: 'none' };
}
// Bỏ qua (Admin đã xem, bài không ghi rõ): vẫn hiện ở lịch để Member tự quyết.
export const hasDrl = item => Boolean(item.points || item.criterion || item.skipped);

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
    const group = groups.find(entry => !differentCode(entry, item) && entry.start === item.start && entry.end === item.end && entry.points === item.points && entry.criterion === item.criterion && (similarTitle(entry.title, item.title) || sharedKeyWords(entry, item) >= 2));
    if (group) { group.others.push(item); if (item.rule === 'absent') group.rule = 'absent'; }
    else groups.push({ ...item, others: [] });
  }
  return groups;
}

// Nhãn "Sắp bắt đầu": sự kiện bắt đầu trong SOON_DAYS ngày tới (không tính hôm nay).
export const SOON_DAYS = 3;
export function daysUntil(fromIso, toIso) {
  if (!fromIso || !toIso) return NaN;
  return Math.round((new Date(`${toIso}T00:00:00Z`) - new Date(`${fromIso}T00:00:00Z`)) / 86400000);
}
export function withStatus(item, todayIso) {
  const ongoing = item.start <= todayIso && todayIso <= item.end;
  const startsIn = daysUntil(todayIso, item.start);
  return { ...item, ongoing, soon: !ongoing && startsIn >= 1 && startsIn <= SOON_DAYS ? startsIn : 0 };
}

// Danh sách dưới lịch: đang diễn ra trước, rồi sắp diễn ra (Kết thúc ≥ hôm nay); đã qua thì bỏ.
export function upcomingDrlEvents(items, todayIso, { onlyDrl = true, marks = null, showHidden = false } = {}) {
  const kept = items.filter(item => item.end && item.end >= todayIso && (!onlyDrl || hasDrl(item)));
  return withMarks(groupEvents(kept), marks, showHidden)
    .map(item => withStatus(item, todayIso))
    .sort((a, b) => (a.ongoing === b.ongoing ? 0 : a.ongoing ? -1 : 1) || (a.ongoing ? a.end.localeCompare(b.end) : a.start.localeCompare(b.start)) || a.title.localeCompare(b.title));
}

// Một sự kiện trong cơ sở dữ liệu drlEvents (drl-events-store.js).
export const EVENT_FIELDS = ['key', 'club', 'stt', 'link', 'postedAt', 'postedTime', 'scannedAt', 'title', 'content', 'pinned', 'points', 'criterion', 'start', 'end', 'semester', 'rule', 'needsReview', 'note', 'skipped', 'updateOf'];
// Dạng dùng ở web (giống dòng sheet cũ): thiếu trường thì để chuỗi rỗng.
// Bỏ qua mà không có ngày diễn ra: hiện ở ngày đăng bài.
export const toItem = data => {
  const start = data.start || (data.skipped ? data.postedAt || '' : '');
  return { ...Object.fromEntries(EVENT_FIELDS.map(field => [field, data[field] ?? ''])), pinned: Boolean(data.pinned), needsReview: Boolean(data.needsReview), skipped: Boolean(data.skipped), start, end: data.end || start };
};

// Danh sách Sự kiện ở Phòng khách (chọn hôm nay): Sắp diễn ra (gần nhất trước) · Đang diễn ra (sắp hết hạn trước) · Đã kết thúc (mới nhất trước).
export function drlEventSections(items, todayIso, { onlyDrl = true, marks = null, showHidden = false } = {}) {
  const groups = withMarks(groupEvents(items.filter(item => item.start && (!onlyDrl || hasDrl(item)))), marks, showHidden).map(item => withStatus(item, todayIso));
  return {
    upcoming: groups.filter(item => item.start > todayIso).sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title)),
    ongoing: groups.filter(item => item.ongoing).sort((a, b) => a.end.localeCompare(b.end) || a.title.localeCompare(b.title)),
    ended: groups.filter(item => item.end < todayIso).sort((a, b) => b.end.localeCompare(a.end) || a.title.localeCompare(b.title))
  };
}
// Bài Haiku chưa điền đủ (cờ "cần điền"), mới đăng trước: Admin bấm vào để điền tay.
export const drlNeedsFilling = items => items.filter(item => item.needsReview).sort((a, b) => (b.postedAt || '').localeCompare(a.postedAt || ''));

// Sự kiện của một ngày (ngày nằm trong Bắt đầu–Kết thúc).
export function drlEventsOn(items, iso, { onlyDrl = true, marks = null, showHidden = false } = {}) {
  return withMarks(groupEvents(items.filter(item => item.start && item.start <= iso && iso <= item.end && (!onlyDrl || hasDrl(item)))), marks, showHidden)
    .sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
}

// Danh sách ĐRL dưới dòng ngày (một danh sách duy nhất): chọn hôm nay → mọi sự kiện đang/sắp diễn ra;
// chọn ngày khác → chỉ sự kiện của ngày đó.
export function drlEventsForDay(items, iso, todayIso, options = {}) {
  if (iso === todayIso) return upcomingDrlEvents(items, todayIso, options);
  return drlEventsOn(items, iso, options).map(item => withStatus(item, todayIso));
}

// 6 chữ (từ) đầu của tên sự kiện, dài hơn thì thêm "…" — hiện trong ô lịch.
export function firstWords(title, words = 6) {
  const parts = String(title || '').trim().split(/\s+/).filter(Boolean);
  return parts.length > words ? `${parts.slice(0, words).join(' ')} …` : parts.join(' ');
}

// Ngày có sự kiện ĐRL → tên rút gọn các sự kiện ngày đó (theo ngày bắt đầu). Map dùng như Set (has/size).
export function drlEventDays(items, { onlyDrl = true, marks = null } = {}) {
  const days = new Map();
  const kept = withMarks(groupEvents(items.filter(item => item.start && (!onlyDrl || hasDrl(item)))), marks, false)
    .sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
  for (const item of kept) {
    const cursor = new Date(`${item.start}T00:00:00`); const last = new Date(`${item.end}T00:00:00`);
    for (let guard = 0; cursor <= last && guard < 400; guard += 1) {
      const iso = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
      if (!days.has(iso)) days.set(iso, []);
      days.get(iso).push({ short: firstWords(item.title), full: item.title });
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
// Mã hoạt động trên phiếu ĐRL của trường (vd HDHT252620260610-132, HDPT26271CLB012), ghi trong ghi chú sự kiện nhập từ phiếu.
// Hai hoạt động khác mã là hai sự kiện riêng dù trùng tên (vd 2 lần "Tình huống tài chính" cùng ngày).
export const phieuCode = item => String(item?.note || '').match(/\b(HD[A-Z]{2}\d{4}[0-9A-Z-]{3,})\b/)?.[1] || '';
const differentCode = (a, b) => { const left = phieuCode(a); const right = phieuCode(b); return Boolean(left && right && left !== right); };
export function drlEventKey(item) {
  const link = String(item?.link || '');
  const code = !link && phieuCode(item);
  if (code) return `c${code}`;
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
export const markSnapshot = item => ({ title: item.title || '', points: item.points || '', criterion: item.criterion || '', semester: item.semester || '', link: item.link || '', start: item.start || '', end: item.end || '', club: item.club || '', rule: item.rule || '' });

// Năm học theo ngày: từ tháng 8 là năm học mới (25/08/2026 → 2026-2027).
export function schoolYear(iso) {
  const match = String(iso || '').match(/^(\d{4})-(\d{2})/);
  if (!match) return '';
  const year = Number(match[1]);
  return Number(match[2]) >= 8 ? `${year}-${year + 1}` : `${year - 1}-${year}`;
}
const pointValue = points => { const number = Number(String(points || '').trim().replace(',', '.')); return Number.isFinite(number) ? number : 0; };
const criterionOrder = value => { const match = String(value || '').match(/\d+/); return match ? Number(match[0]) : 99; };
// 5 tiêu chí ĐRL (tên rút gọn ~4 chữ, điểm tối đa) lấy từ phiếu đánh giá (src/data/drl-criteria.js).
export const DRL_CRITERIA = DRL_FORM.filter(section => /^TC\d$/.test(section.code)).map(section => ({ code: section.code, name: section.short, max: section.max }));
// Xếp loại (Điều 11).
export function drlRank(total) {
  if (total >= 90) return 'Xuất sắc';
  if (total >= 80) return 'Tốt';
  if (total >= 65) return 'Khá';
  if (total >= 50) return 'Trung bình';
  if (total >= 35) return 'Yếu';
  return 'Kém';
}
const extraNumber = value => { const number = Number(value); return Number.isFinite(number) ? number : 0; };
// Điểm một ô của phiếu từ giá trị anh đã nhập (events = tổng điểm sự kiện đã tham gia của tiêu chí).
function partScore(part, value, eventsTotal) {
  switch (part.kind) {
    case 'fixed': return part.points || 0;
    case 'events': return eventsTotal;
    case 'check': return value ? part.points || 0 : 0;
    case 'count': return Math.max(0, Math.round(extraNumber(value))) * (part.points || 0);
    case 'deduct': return -Math.abs(extraNumber(value));
    default: return extraNumber(value); // choice, number
  }
}
// Điểm một học kì theo phiếu (0.6.73: hiện điểm vượt trần ở shown, vd 45/20; tổng vẫn tính theo trần): mỗi mục ≤ mức tối đa của mục, mỗi phần trong 0..tối đa (Điểm trừ ≤ 0),
// tổng = TC1..TC5 + Điểm thưởng + Điểm trừ, trong 0..100. criteria = các tiêu chí của drlTracking (sự kiện đã tham gia).
export function drlScore(criteria = [], extra = {}) {
  const byCode = new Map(criteria.map(entry => [entry.criterion, entry]));
  const sections = DRL_FORM.map(section => {
    const events = byCode.get(section.code) || { total: 0, items: [] };
    const items = section.items.map(item => {
      const parts = item.parts.map(part => ({ ...part, value: extra?.[part.id], score: partScore(part, extra?.[part.id], events.total || 0) }));
      const raw = parts.reduce((sum, part) => sum + part.score, 0);
      const score = item.max ? Math.min(item.max, raw) : raw;
      // shown: điểm hiện ra cho anh xem, KHÔNG cắt trần (vd 45/20) để biết đã dư bao nhiêu; score vẫn cắt trần để tính tổng.
      return { ...item, parts, raw, score, shown: item.max ? Math.max(0, raw) : raw, capped: Boolean(item.max) && raw > item.max };
    });
    const raw = items.reduce((sum, item) => sum + item.score, 0);
    const score = section.max ? Math.max(0, Math.min(section.max, raw)) : Math.min(0, raw);
    const shown = section.max ? Math.max(0, items.reduce((sum, item) => sum + item.shown, 0)) : score;
    return { ...section, items, events: events.items || [], raw, score, shown, capped: Boolean(section.max) && shown > section.max };
  });
  const total = Math.max(0, Math.min(100, sections.reduce((sum, section) => sum + section.score, 0)));
  // Tổng hiện ra: chưa đủ 100 thì đúng bằng tổng tính theo trần (điểm dư của tiêu chí không bù cho tiêu chí khác,
  // vd TC1 76 mà các tiêu chí khác 0 thì vẫn 40). Đã đạt 100 thì cộng cả điểm dư của các tiêu chí (vd 165/100).
  // Xếp loại vẫn theo total.
  const shownTotal = total >= 100 ? Math.max(100, sections.reduce((sum, section) => sum + section.shown, 0)) : total;
  return { sections, total, shownTotal, rank: drlRank(total) };
}
// Học kì hiện tại theo lịch HIU (3 học kì/năm từ 2025-2026): "HKII 2026-2027".
export function currentSemesterLabel(todayIso) {
  let number = 0;
  Object.entries(SEMESTER_DATES).forEach(([key, value]) => { if ((value.from || value.start) <= todayIso) number = Number(key.replace(/\D/g, '')) || number; });
  if (!number) return '';
  const first = 2025 + Math.floor((number - 1) / 3);
  return `HK${['I', 'II', 'III'][(number - 1) % 3]} ${first}-${first + 1}`;
}
// Thứ tự học kì theo nhãn "HKII 2026-2027" (năm đầu × 10 + số học kì); nhãn không rõ năm → 0 (xếp cuối).
// Sự kiện nhập từ phiếu không có ngày nên không thể xếp theo ngày mới nhất.
const semesterRank = label => { const match = String(label || '').match(/HK(I{1,3})\s+(\d{4})-\d{4}/); return match ? Number(match[2]) * 10 + match[1].length : 0; };
// "TC3", "tc 3", "TC1.4" → "TC1".."TC5"; không nhận ra thì giữ nguyên.
const criterionCode = value => { const match = String(value || '').match(/(\d+)/); return match && Number(match[1]) >= 1 && Number(match[1]) <= 5 ? `TC${Number(match[1])}` : (value || 'Chưa rõ TC'); };
// Theo dõi ĐRL: các sự kiện đã tham gia, chia theo học kì (kèm năm học) rồi theo tiêu chí, cộng điểm.
// Mỗi học kì luôn có đủ 5 tiêu chí (chưa có hoạt động thì 0 điểm).
// events = sự kiện đọc từ sheet (bảng chính): dấu đã tham gia lấy thông tin mới nhất của sheet (điểm, tiêu chí, cách tính…),
// sự kiện không còn trong sheet thì dùng ảnh chụp lưu kèm dấu.
// Sự kiện kiểu "absent" (trừ điểm nếu KHÔNG tham gia): chưa tick "Đã tham gia" → tự trừ (missed); đã tick → 0 (excused).
// Thứ tự trong mỗi tiêu chí (anh chốt 2026-12-22): tick "Đã tham gia" sau thì nằm dưới (joinedAt, từ 0.7.6).
// Dấu tick cũ chưa có joinedAt: xếp lên trên, theo ngày bắt đầu sự kiện.
const byJoinOrder = (a, b) => Boolean(a.joinedAt) - Boolean(b.joinedAt)
  || (a.joinedAt && b.joinedAt ? a.joinedAt.localeCompare(b.joinedAt) : 0)
  || (a.start || '').localeCompare(b.start || '');
export function drlTracking(marks, { ensure = '', events = [] } = {}) {
  const groups = groupEvents(events);
  const current = new Map(groups.map(group => [drlEventKey(group), markSnapshot(group)]));
  // Dấu tick lưu theo khoá của bất kỳ bài nào trong nhóm (bài đăng lại) → quy về khoá bài cũ nhất, mỗi nhóm tính 1 lần.
  const groupKey = new Map(groups.flatMap(group => [group, ...group.others].map(item => [drlEventKey(item), drlEventKey(group)])));
  const joinedMarks = new Map();
  for (const [key, mark] of Object.entries(marks || {})) if (mark?.joined) { const main = groupKey.get(key) || key; if (!joinedMarks.has(main)) joinedMarks.set(main, mark); }
  const joined = [...joinedMarks].map(([key, mark]) => {
    const item = { key, ...mark, ...(current.get(key) || {}) };
    return item.rule === 'absent' ? { ...item, excused: true, value: 0 } : { ...item, value: pointValue(item.points) };
  });
  const missed = groups.filter(group => group.rule === 'absent')
    .map(group => ({ group, key: drlEventKey(group), mark: groupMark(group, marks) }))
    .filter(({ mark }) => !mark?.joined)
    .map(({ group, key }) => ({ key, ...markSnapshot(group), rule: 'absent', missed: true, value: pointValue(group.points) }));
  const semesters = new Map();
  for (const item of [...joined, ...missed]) {
    const year = schoolYear(item.start || item.end);
    // Học kì đã ghi kèm năm học (sự kiện nhập từ phiếu, vd "HKIII 2025-2026") thì giữ nguyên, khỏi suy năm từ ngày.
    const label = /\d{4}-\d{4}/.test(item.semester || '') ? item.semester : [item.semester || 'Chưa rõ học kì', year].filter(Boolean).join(' ');
    const semester = semesters.get(label) || { label, latest: '', total: 0, criteria: new Map(DRL_CRITERIA.map(entry => [entry.code, { criterion: entry.code, name: entry.name, max: entry.max, total: 0, items: [] }])) };
    semester.total += item.value;
    if ((item.start || '') > semester.latest) semester.latest = item.start || '';
    const name = criterionCode(item.criterion);
    const criterion = semester.criteria.get(name) || { criterion: name, name: '', max: 0, total: 0, items: [] };
    criterion.total += item.value;
    criterion.items.push(item);
    semester.criteria.set(name, criterion);
    semesters.set(label, semester);
  }
  // Học kì hiện tại luôn có khối (để tự bổ sung điểm) kể cả khi chưa tick sự kiện nào.
  if (ensure && semesters.has(ensure)) semesters.get(ensure).latest = '9999'; // học kì hiện tại luôn đứng đầu
  if (ensure && !semesters.has(ensure)) semesters.set(ensure, { label: ensure, latest: '9999', total: 0, criteria: new Map(DRL_CRITERIA.map(entry => [entry.code, { criterion: entry.code, name: entry.name, max: entry.max, total: 0, items: [] }])) });
  return [...semesters.values()]
    .sort((a, b) => (b.latest === '9999') - (a.latest === '9999') || semesterRank(b.label) - semesterRank(a.label) || b.latest.localeCompare(a.latest))
    .map(semester => ({
      label: semester.label, total: semester.total,
      criteria: [...semester.criteria.values()].sort((a, b) => criterionOrder(a.criterion) - criterionOrder(b.criterion))
        .map(entry => ({ ...entry, items: entry.items.sort(byJoinOrder) }))
    }));
}

// --- Tải sheet (cache localStorage; chỉ tải lại khi Admin bấm Cập nhật / Lưu, xem drlNeedsReload) ---
export function readDrlCache() {
  try { const data = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); return data && Array.isArray(data.items) ? data : null; } catch { return null; }
}
const writeCache = data => { try { localStorage.setItem(CACHE_KEY, JSON.stringify(data)); } catch { /* bộ nhớ đầy: bỏ qua */ } };
// Cần tải lại CSV khi: chưa có cache, hoặc lần cập nhật gần nhất (shared/drlScan.scannedAt) mới hơn lúc tải cache.
export const drlNeedsReload = (cache, scannedAt = '') => !cache?.fetchedAt || Boolean(scannedAt && scannedAt > cache.fetchedAt);

// Trả về { items, fetchedAt }. Mặc định đọc cơ sở dữ liệu drlEvents (drl-events-store.js).
// fetcher (CSV sheet cũ, chỉ còn dùng trong test): sheet chưa chia sẻ công khai thì Google trả trang đăng nhập (HTML) → báo lỗi.
export async function loadDrlEvents({ force = false, fetcher = null, source = null } = {}) {
  const cache = readDrlCache();
  if (!force && cache) return cache;
  if (!fetcher) {
    const items = await (source || (await import('./drl-events-store.js')).fetchDrlEvents)();
    const data = { items, fetchedAt: new Date().toISOString() };
    writeCache(data);
    return data;
  }
  const response = await fetcher(DRL_CSV_URL, { cache: 'no-store' });
  const text = response.ok ? await response.text() : '';
  if (!response.ok || /^\s*</.test(text)) throw new Error('Chưa tải được sự kiện');
  // Chưa có trang tổng thì Google trả trang đầu tiên của file (Danh sách CLB): coi như chưa có sự kiện.
  const ready = fold(text.split('\n')[0]).includes('noi dung');
  const data = { items: ready ? parseDrlCsv(text) : [], fetchedAt: new Date().toISOString() };
  writeCache(data);
  return data;
}
