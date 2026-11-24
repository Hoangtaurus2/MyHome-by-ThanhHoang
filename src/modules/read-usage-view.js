import { icon } from '../components/icons.js';
// Giao diện lượt đọc Firebase: số nhỏ cạnh nút Tài khoản, chi tiết trong menu Tài khoản, bảng Theo dõi ở trang Quản trị.
import { escapeHtml } from './access-policy.js';
import { FREE_READS_PER_DAY, READ_EVENT, USD_PER_100K_READS, monthKey, ownUsage, ownUsageUid, shown, summarizeUsage } from './read-meter.js';

const fmt = value => Number(value || 0).toLocaleString('vi-VN');
const dayLabel = day => `${day.slice(8, 10)}/${day.slice(5, 7)}`;
const monthLabel = month => `${month.slice(5, 7)}/${month.slice(0, 4)}`;

export function usageDetailMarkup(summary, now = new Date()) {
  const month = monthKey(now);
  const days = Object.entries(summary.days).sort(([a], [b]) => b.localeCompare(a));
  const past = Object.entries(summary.months).filter(([key]) => key !== month).sort(([a], [b]) => b.localeCompare(a));
  return `<dl class="read-usage-totals"><dt>Hôm nay</dt><dd>${fmt(shown(summary.today))}</dd><dt>Tháng ${monthLabel(month)}</dt><dd>${fmt(shown(summary.month))}</dd></dl>`
    + (days.length ? `<details><summary>Từng ngày trong tháng</summary><ul class="read-usage-list">${days.map(([day, n]) => `<li><span>${dayLabel(day)}</span><b>${fmt(shown(n))}</b></li>`).join('')}</ul></details>` : '')
    + (past.length ? `<details><summary>Các tháng trước</summary><ul class="read-usage-list">${past.map(([key, n]) => `<li><span>${monthLabel(key)}</span><b>${fmt(shown(n))}</b></li>`).join('')}</ul></details>` : '');
}

export function updateReadMeter() {
  if (typeof document === 'undefined') return;
  const summary = ownUsage();
  const has = Boolean(ownUsageUid());
  document.querySelectorAll('[data-read-meter]').forEach(element => { element.hidden = !has; element.textContent = has ? `≈ ${fmt(shown(summary.today))}` : ''; });
  document.querySelectorAll('[data-read-meter-detail]').forEach(element => {
    element.hidden = !has;
    if (has) element.innerHTML = `<strong>Token</strong>${usageDetailMarkup(summary)}`;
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
    return { uid, name: user.displayName || user.email || uid, email: user.email || '', role: user.role || '', today: summary.today, month: summary.month, lastMonth: summary.months[previous] || 0, summary };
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
const SORT_COLUMNS = [['role', 'Vai trò'], ['today', 'Hôm nay'], ['month', 'Tháng này'], ['lastMonth', 'Tháng trước']];

// Sắp bảng Thống kê chi tiết: Vai trò admin → mod → member → user; các cột số từ cao xuống thấp.
export function sortReadRows(rows, key = 'month') {
  const rank = role => { const index = ROLE_ORDER.indexOf(role); return index < 0 ? ROLE_ORDER.length : index; };
  const byUsage = (a, b) => (b.month || 0) - (a.month || 0) || (b.today || 0) - (a.today || 0);
  const compare = key === 'role' ? (a, b) => rank(a.role) - rank(b.role) || byUsage(a, b) : (a, b) => (b[key] || 0) - (a[key] || 0) || byUsage(a, b);
  return [...rows].sort(compare);
}

// Bảng Thống kê chi tiết (0.5.84): mỗi tài khoản một hàng; bấm tên mở thêm thông tin + lượt đọc từng ngày ở dưới.
// Cột Quà (0.5.87): cells = giftCells(...) từ study-fire.js; mỗi ô là nút, bấm = tặng thêm 1 ngày (admin-users.js).
// Cục tẩy cuối hàng: thu hết quà của tài khoản (chỉ hiện khi đang có quà, vẫn giữ chỗ để thẳng hàng).
const giftCellsMarkup = (uid, cells = []) => cells.length ? `<div class="admin-gift-cells">${cells.map(cell => `<button type="button" class="admin-gift-cell${cell.left ? ' is-on' : ''}" data-admin-gift="${escapeHtml(cell.key)}" data-uid="${escapeHtml(uid)}" title="${escapeHtml(cell.title)}" aria-label="${escapeHtml(cell.title)}"><span aria-hidden="true">${cell.emoji}</span>${cell.left ? `<b>${cell.left}</b>` : ''}</button>`).join('')}${cells.some(cell => cell.left) ? `<button type="button" class="admin-gift-erase" data-admin-gift-clear data-uid="${escapeHtml(uid)}" title="Thu hết quà" aria-label="Thu hết quà">${icon('eraser', 16)}</button>` : '<span class="admin-gift-erase" aria-hidden="true"></span>'}</div>` : '';
export function adminReadsMarkup(rows, { openUid = '', sortKey = 'month', detail = () => '' } = {}) {
  const head = '<th>Tài khoản</th><th>Quà</th>' + SORT_COLUMNS.map(([key, label]) => `<th${key === sortKey ? ' aria-sort="descending"' : ''}><button type="button" class="read-sort${key === sortKey ? ' is-active' : ''}" data-read-sort="${key}">${label}${key === sortKey ? ' ▾' : ''}</button></th>`).join('');
  const body = rows.length ? rows.map(row => `<tr data-read-user="${escapeHtml(row.uid)}" class="${row.uid === openUid ? 'is-open' : ''}"><td><strong>${escapeHtml(row.name)}</strong><small>${escapeHtml(row.email)}</small></td><td>${giftCellsMarkup(row.uid, row.gifts)}</td><td>${escapeHtml(row.role)}</td><td>${fmt(shown(row.today))}</td><td>${fmt(shown(row.month))}</td><td>${fmt(shown(row.lastMonth))}</td></tr>`
    + (row.uid === openUid ? `<tr class="read-usage-row-detail"><td colspan="6"><div class="admin-row-detail"><div>${detail(row)}</div><div>${row.summary ? usageDetailMarkup(row.summary) : '<p class="admin-empty">Chưa có lượt đọc.</p>'}</div></div></td></tr>` : '')).join('')
    : '<tr><td colspan="6" class="admin-empty">Không có tài khoản phù hợp.</td></tr>';
  return `<div class="read-usage-table-wrap"><table class="read-usage-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}
