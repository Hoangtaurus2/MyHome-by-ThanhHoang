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
    if (has) element.innerHTML = `<strong>Lượt đọc Firebase</strong><small>Ước tính, đã cộng 20% chi phí phát sinh</small>${usageDetailMarkup(summary)}`;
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

export function adminReadsMarkup(rows, openUid = '') {
  if (!rows.length) return '<h2>Theo dõi lượt đọc</h2><p class="admin-muted">Chưa có số liệu. Số liệu xuất hiện sau khi tài khoản dùng app vài phút.</p>';
  const today = rows.reduce((sum, row) => sum + shown(row.today), 0);
  const month = rows.reduce((sum, row) => sum + shown(row.month), 0);
  const cost = estimateMonthCost(rows);
  const head = `<h2>Theo dõi lượt đọc</h2><p class="admin-muted">Ước tính từ app, đã cộng 20% chi phí phát sinh. Hôm nay toàn app <b>${fmt(today)}</b> / ${fmt(FREE_READS_PER_DAY)} lượt miễn phí · Tháng này <b>${fmt(month)}</b> · Chi phí ước tính tháng này <b>${cost.usd ? `$${cost.usd.toFixed(2)}` : '0đ (trong hạn miễn phí)'}</b></p>`;
  const body = rows.map(row => `<tr data-read-user="${escapeHtml(row.uid)}" class="${row.uid === openUid ? 'is-open' : ''}"><td><strong>${escapeHtml(row.name)}</strong><small>${escapeHtml(row.email)}</small></td><td>${escapeHtml(row.role)}</td><td>${fmt(shown(row.today))}</td><td>${fmt(shown(row.month))}</td><td>${fmt(shown(row.lastMonth))}</td></tr>`
    + (row.uid === openUid ? `<tr class="read-usage-row-detail"><td colspan="5">${usageDetailMarkup(row.summary)}</td></tr>` : '')).join('');
  return `${head}<div class="read-usage-table-wrap"><table class="read-usage-table"><thead><tr><th>Tài khoản</th><th>Vai trò</th><th>Hôm nay</th><th>Tháng này</th><th>Tháng trước</th></tr></thead><tbody>${body}</tbody></table></div>`;
}
