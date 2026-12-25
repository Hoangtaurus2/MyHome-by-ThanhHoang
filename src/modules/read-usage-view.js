import { icon } from '../components/icons.js';
// Giao diện lượt đọc Firebase: số nhỏ cạnh nút Tài khoản, chi tiết trong menu Tài khoản, bảng Theo dõi ở trang Quản trị.
import { escapeHtml } from './access-policy.js';
import { WEEKDAY_HEADERS, monthGrid } from './calendar-data.js';
import { dayOf, studySeconds } from './study-time.js';
import { FREE_READS_PER_DAY, READ_EVENT, USD_PER_100K_READS, monthKey, ownUsage, ownUsageUid, shown, summarizeUsage } from './read-meter.js';

const fmt = value => Number(value || 0).toLocaleString('vi-VN');
const dayLabel = day => `${day.slice(8, 10)}/${day.slice(5, 7)}`;
const monthLabel = month => `${month.slice(5, 7)}/${month.slice(0, 4)}`;

// Giờ:phút. clock(5100) = "1:25", clock(5100, 2) = "01:25"; dưới 1 phút mà có học thì tính 1 phút.
export function clockTime(seconds, pad = 1) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  const minutes = total && total < 60 ? 1 : Math.floor(total / 60);
  return `${String(Math.floor(minutes / 60)).padStart(pad, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}
// Giờ học gọn trong ô lịch: "3:18"; chưa học thì trống.
export const shortStudy = seconds => (Number(seconds) > 0 ? clockTime(seconds) : '');

// Lịch tháng (Quản trị › Chi tiết, 0.5.91): đủ ngày trong tháng xếp theo tuần T2 → CN như lịch Phòng khách;
// mỗi ngày: số mũ = giờ ngồi học (giờ:phút), số chân = Dữ liệu (lượt đọc, đã cộng 20%).
export function usageCalendarMarkup(readDays = {}, studyDays = {}, now = new Date()) {
  const today = dayOf(now.getTime());
  const head = WEEKDAY_HEADERS.map(label => `<span class="calendar-weekday">${label}</span>`).join('');
  const cells = monthGrid(now.getFullYear(), now.getMonth()).flat().map(cell => {
    if (!cell.inMonth) return '<span class="usage-day is-outside" aria-hidden="true"></span>';
    const time = shortStudy(studySeconds(studyDays?.[cell.iso])); const reads = Number(readDays?.[cell.iso]) || 0;
    const classes = ['usage-day', cell.iso === today ? 'is-today' : '', cell.iso > today ? 'is-future' : ''].filter(Boolean).join(' ');
    const title = `${dayLabel(cell.iso)}: Thời gian ${time || '0:00'} · Dữ liệu ${fmt(shown(reads))}`;
    return `<span class="${classes}" title="${title}"><b>${cell.day}</b><span class="usage-day-marks"><sup>${time}</sup><sub>${reads ? fmt(shown(reads)) : ''}</sub></span></span>`;
  }).join('');
  return `<div class="usage-calendar"><div class="calendar-head">${head}</div><div class="usage-calendar-days">${cells}</div></div>`;
}

export function usageDetailMarkup(summary, now = new Date(), { studyDays = null } = {}) {
  const month = monthKey(now);
  const days = Object.entries(summary.days).sort(([a], [b]) => b.localeCompare(a));
  const past = Object.entries(summary.months).filter(([key]) => key !== month).sort(([a], [b]) => b.localeCompare(a));
  return `<dl class="read-usage-totals"><dt>Hôm nay</dt><dd>${fmt(shown(summary.today))}</dd><dt>Tháng ${monthLabel(month)}</dt><dd>${fmt(shown(summary.month))}</dd></dl>`
    + (studyDays ? `<details class="usage-calendar-details" open><summary>Chi tiết</summary>${usageCalendarMarkup(summary.days, studyDays, now)}</details>`
      : days.length ? `<details><summary>Từng ngày trong tháng</summary><ul class="read-usage-list">${days.map(([day, n]) => `<li><span>${dayLabel(day)}</span><b>${fmt(shown(n))}</b></li>`).join('')}</ul></details>` : '')
    + (past.length ? `<details><summary>Các tháng trước</summary><ul class="read-usage-list">${past.map(([key, n]) => `<li><span>${monthLabel(key)}</span><b>${fmt(shown(n))}</b></li>`).join('')}</ul></details>` : '');
}

export function updateReadMeter() {
  if (typeof document === 'undefined') return;
  const summary = ownUsage();
  const has = Boolean(ownUsageUid());
  document.querySelectorAll('[data-read-meter]').forEach(element => { element.hidden = !has; element.textContent = has ? `≈ ${fmt(shown(summary.today))}` : ''; });
  document.querySelectorAll('[data-read-meter-detail]').forEach(element => {
    element.hidden = !has;
    if (has) element.innerHTML = `<strong>Dữ liệu</strong>${usageDetailMarkup(summary)}`;
  });
}

if (typeof window !== 'undefined') window.addEventListener(READ_EVENT, updateReadMeter);

// ---------- Trang Quản trị: Theo dõi ----------
// rows: [{ uid, name, email, role, today, month, lastMonth, summary }] (số thật, chưa cộng 20%)
export function buildReadRows(usageByUid = {}, users = [], now = new Date()) {
  const previous = monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const byUid = Object.fromEntries(users.map(user => [user.uid, user]));
  return Object.entries(usageByUid).map(([uid, data]) => {
    const summary = summarizeUsage(data, '', now);
    const user = byUid[uid] || {};
    const total = Object.values(summary.months).reduce((sum, n) => sum + (Number(n) || 0), 0);
    return { uid, name: user.displayName || user.email || uid, email: user.email || '', role: user.role || '', today: summary.today, month: summary.month, lastMonth: summary.months[previous] || 0, total, summary };
  }).sort((a, b) => b.month - a.month || b.today - a.today);
}

// Chi phí ước tính tháng này: chỉ phần vượt 50.000 lượt mỗi ngày (tính trên số đã cộng 20%).
export function estimateMonthCost(rows) {
  const perDay = {};
  for (const row of rows) for (const [day, n] of Object.entries(row.summary.days)) perDay[day] = (perDay[day] || 0) + shown(n);
  const over = Object.values(perDay).reduce((sum, n) => sum + Math.max(0, n - FREE_READS_PER_DAY), 0);
  return { perDay, over, usd: over / 100000 * USD_PER_100K_READS };
}

// Tổng lượt đọc toàn app (đã cộng 20%), hiện trên dòng tổng quan trang Quản trị.
export function adminReadsTotals(rows = []) {
  return { today: rows.reduce((sum, row) => sum + shown(row.today), 0), month: rows.reduce((sum, row) => sum + shown(row.month), 0), limit: FREE_READS_PER_DAY };
}

// Thứ tự vai khi sắp theo cột Vai trò.
export const ROLE_ORDER = ['admin', 'mod', 'member', 'user'];
// Cột Thời gian (giờ ngồi học) và Dữ liệu (lượt đọc) (0.5.91): mặc định Hôm nay, bấm tiêu đề chuyển Tháng này → Tổng → Hôm nay.
export const PERIODS = [['today', 'Hôm nay'], ['month', 'Tháng này'], ['total', 'Tổng']];
export const nextPeriod = period => PERIODS[(PERIODS.findIndex(([key]) => key === period) + 1) % PERIODS.length][0];
const periodLabel = period => (PERIODS.find(([key]) => key === period) || PERIODS[0])[1];
const timeValue = (row, period) => Number(row.study?.[period]) || 0;
const dataValue = (row, period) => Number(row[period]) || 0;

// Sắp bảng Thống kê chi tiết: Vai trò admin → mod → member → user; Thời gian / Dữ liệu từ cao xuống thấp theo mốc đang hiện.
export function sortReadRows(rows, key = 'time', { time = 'today', data = 'today' } = {}) {
  const rank = role => { const index = ROLE_ORDER.indexOf(role); return index < 0 ? ROLE_ORDER.length : index; };
  const byTime = (a, b) => timeValue(b, time) - timeValue(a, time);
  const byData = (a, b) => dataValue(b, data) - dataValue(a, data);
  const compare = key === 'role' ? (a, b) => rank(a.role) - rank(b.role) || byTime(a, b) || byData(a, b)
    : key === 'data' ? (a, b) => byData(a, b) || byTime(a, b)
    : (a, b) => byTime(a, b) || byData(a, b);
  return [...rows].sort(compare);
}

// Ô Ngày tham gia: Timestamp Firestore / Date / số ms → "25/12/2026"; không có thì gạch.
export function joinedCell(value) {
  const ms = typeof value?.toMillis === 'function' ? value.toMillis() : value instanceof Date ? value.getTime() : Number(value?.seconds) * 1000 || Number(value) || 0;
  if (!ms) return '—';
  const day = new Date(ms);
  return `${String(day.getDate()).padStart(2, '0')}/${String(day.getMonth() + 1).padStart(2, '0')}/${day.getFullYear()}`;
}

// Ô Thời gian: "1 giờ 25 phút"; chưa học thì gạch.
export function studyCell(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  if (!total) return '—';
  if (total < 60) return '< 1 phút';
  const hours = Math.floor(total / 3600); const minutes = Math.floor((total % 3600) / 60);
  if (hours >= 100) return `${fmt(hours)} giờ`;
  return hours ? `${hours} giờ${minutes ? ` ${minutes} phút` : ''}` : `${minutes} phút`;
}

// Bảng Thống kê chi tiết (0.5.84): mỗi tài khoản một hàng; bấm tên mở thêm thông tin + lượt đọc từng ngày ở dưới.
// Cột Quà (0.5.87): cells = giftCells(...) từ study-fire.js; mỗi ô là nút, bấm = tặng thêm 1 ngày (admin-users.js).
// Cục tẩy cuối hàng: thu hết quà của tài khoản (chỉ hiện khi đang có quà, vẫn giữ chỗ để thẳng hàng).
const giftCellsMarkup = (uid, cells = []) => cells.length ? `<div class="admin-gift-cells">${cells.map(cell => `<button type="button" class="admin-gift-cell${cell.left ? ' is-on' : ''}" data-admin-gift="${escapeHtml(cell.key)}" data-uid="${escapeHtml(uid)}" title="${escapeHtml(cell.title)}" aria-label="${escapeHtml(cell.title)}"><span aria-hidden="true">${cell.emoji}</span>${cell.left ? `<b>${cell.left}</b>` : ''}</button>`).join('')}${cells.some(cell => cell.left) ? `<button type="button" class="admin-gift-erase" data-admin-gift-clear data-uid="${escapeHtml(uid)}" title="Thu hết quà" aria-label="Thu hết quà">${icon('eraser', 16)}</button>` : '<span class="admin-gift-erase" aria-hidden="true"></span>'}</div>` : '';
export function adminReadsMarkup(rows, { openUid = '', sortKey = 'time', periods = {}, detail = () => '' } = {}) {
  const time = periods.time || 'today'; const data = periods.data || 'today';
  const sortHead = (key, label, period = '') => `<th${key === sortKey ? ' aria-sort="descending"' : ''}><button type="button" class="read-sort${key === sortKey ? ' is-active' : ''}" data-read-sort="${key}"${period ? ` title="Đang xem ${periodLabel(period)}. Bấm để chuyển Hôm nay / Tháng này / Tổng"` : ''}>${label}${key === sortKey ? ' ▾' : ''}${period && period !== 'today' ? `<small class="read-sort-period">${periodLabel(period)}</small>` : ''}</button></th>`;
  // 0.7.20: thêm Ngày tham gia (users/{uid}.createdAt) và ĐRL học kì hiện tại (drlScores/{uid}, chỉ User/Member).
  const head = '<th>Tài khoản</th>' + sortHead('role', 'Vai trò') + '<th>Quà</th><th>Ngày tham gia</th><th>ĐRL</th>' + sortHead('time', 'Thời gian', time) + sortHead('data', 'Dữ liệu', data);
  const body = rows.length ? rows.map(row => `<tr data-read-user="${escapeHtml(row.uid)}" class="${row.uid === openUid ? 'is-open' : ''}"><td><strong>${escapeHtml(row.name)}</strong><small>${escapeHtml(row.email)}</small></td><td>${escapeHtml(row.role)}</td><td>${giftCellsMarkup(row.uid, row.gifts)}</td><td>${joinedCell(row.joined)}</td><td>${row.drl == null ? '—' : fmt(row.drl)}</td><td>${studyCell(timeValue(row, time))}</td><td>${fmt(shown(dataValue(row, data)))}</td></tr>`
    + (row.uid === openUid ? `<tr class="read-usage-row-detail"><td colspan="7"><div class="admin-row-detail"><div>${detail(row)}</div><div><details class="usage-calendar-details" open><summary>Chi tiết</summary>${usageCalendarMarkup(row.summary?.days || {}, row.studyDays || {})}</details></div></div></td></tr>` : '')).join('')
    : '<tr><td colspan="7" class="admin-empty">Không có tài khoản phù hợp.</td></tr>';
  return `<div class="read-usage-table-wrap"><table class="read-usage-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}
