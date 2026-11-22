// Menu Tài khoản thu gọn (0.5.75): mở menu chỉ thấy tên + loại tài khoản; bấm vào đó mới hiện 3 mục
//   Tài khoản (Admin: chuyển loại; vai khác: thông tin tài khoản) · Lịch sử · Thông tin.
import { escapeHtml } from './access-policy.js';
import { ACCOUNT_TYPE_LABELS } from './account-display.js';
import { shown } from './read-meter.js';
import { studySeconds } from './study-time.js';

const fmt = value => Number(value || 0).toLocaleString('vi-VN');
const pad = value => String(value).padStart(2, '0');
export const dayKeyOf = (now = new Date()) => `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
const dayLabel = day => `${day.slice(8, 10)}/${day.slice(5, 7)}`;
const monthLabel = month => `${month.slice(5, 7)}/${month.slice(0, 4)}`;
const deckList = entry => (Array.isArray(entry?.decks) ? entry.decks.filter(item => typeof item === 'string') : []);

export function formatDuration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  if (total < 60) return `${total} giây`;
  const hours = Math.floor(total / 3600); const minutes = Math.floor((total % 3600) / 60);
  return hours ? `${hours} giờ${minutes ? ` ${minutes} phút` : ''}` : `${minutes} phút`;
}

// Ô Thời gian: chưa có giờ ngồi học (ngày trước 0.5.81) thì để gạch.
const timeCell = seconds => (seconds ? formatDuration(seconds) : '—');

// Một mục gập/mở trong menu.
export function accountSection(key, title, summary, body, open = false) {
  return `<details class="account-section" data-account-section="${escapeHtml(key)}"${open ? ' open' : ''}><summary><span class="account-section-copy"><strong>${escapeHtml(title)}</strong><small data-account-section-summary="${escapeHtml(key)}">${summary}</small></span><i class="version-chevron" aria-hidden="true">›</i></summary><div class="account-section-body" data-account-section-body="${escapeHtml(key)}">${body}</div></details>`;
}

// Thông tin tài khoản (Member, Mod, User, tài khoản thử nghiệm).
export function accountInfoMarkup(account = {}) {
  const role = account.role || 'user';
  const rows = [
    ['Tên', account.name || '—'],
    ['Email', account.email || (role === 'guest' ? 'Không đăng nhập' : 'Tài khoản thử nghiệm')],
    ['Loại tài khoản', ACCOUNT_TYPE_LABELS[role] || role],
    ['Trạng thái', account.status === 'active' ? 'Đang hoạt động' : (account.status || '—')]
  ];
  return `<dl class="account-info-list">${rows.map(([label, value]) => `<dt>${label}</dt><dd>${escapeHtml(value)}</dd>`).join('')}</dl>`;
}

// Hôm nay: số bộ thẻ, số thẻ, thời gian học, token.
export function todayStudy(activity = {}, usage = {}, now = new Date()) {
  const entry = activity?.[dayKeyOf(now)] || {};
  return { decks: deckList(entry).length, cards: Number(entry.cards) || 0, seconds: studySeconds(entry), tokens: shown(usage?.today) };
}
export const todayLine = ({ decks = 0, cards = 0, seconds = 0, tokens = 0 } = {}) => `Hôm nay học ${formatDuration(seconds)}, ${fmt(decks)} bộ thẻ, ${fmt(cards)} thẻ và dùng ${fmt(tokens)} token`;

// Lịch sử tổng: tháng này từng ngày, các tháng trước trong năm, tổng cả năm.
// activity: { 'YYYY-MM-DD': { cards, seconds, decks, room } } của năm nay (thời gian = giờ ngồi học, xem study-time.js); usage: summarizeUsage() (token = lượt đọc × 1,2).
export function studyHistoryMarkup(activity = {}, usage = {}, now = new Date()) {
  const month = dayKeyOf(now).slice(0, 7); const year = month.slice(0, 4);
  const tokenDays = usage?.days || {}; const tokenMonths = usage?.months || {};
  const dates = [...new Set([...Object.keys(activity || {}), ...Object.keys(tokenDays)])].filter(day => day.startsWith(month)).sort().reverse();
  const dayRows = dates.map(day => {
    const entry = activity?.[day] || {};
    return `<tr><td>${dayLabel(day)}</td><td>${fmt(deckList(entry).length)}</td><td>${fmt(entry.cards)}</td><td>${timeCell(studySeconds(entry))}</td><td>${fmt(shown(tokenDays[day]))}</td></tr>`;
  }).join('');
  const byMonth = {};
  for (const [day, entry] of Object.entries(activity || {})) {
    if (!day.startsWith(year)) continue;
    const key = day.slice(0, 7); const item = byMonth[key] ||= { decks: new Set(), cards: 0, seconds: 0 };
    deckList(entry).forEach(id => item.decks.add(id)); item.cards += Number(entry.cards) || 0; item.seconds += studySeconds(entry);
  }
  for (const key of Object.keys(tokenMonths)) if (key.startsWith(year)) byMonth[key] ||= { decks: new Set(), cards: 0, seconds: 0 };
  const monthKeys = Object.keys(byMonth).sort().reverse();
  const yearTotal = monthKeys.reduce((sum, key) => ({ decks: new Set([...sum.decks, ...byMonth[key].decks]), cards: sum.cards + byMonth[key].cards, seconds: sum.seconds + byMonth[key].seconds, tokens: sum.tokens + shown(tokenMonths[key]) }), { decks: new Set(), cards: 0, seconds: 0, tokens: 0 });
  const monthRow = key => `<tr><td>${monthLabel(key)}</td><td>${fmt(byMonth[key].decks.size)}</td><td>${fmt(byMonth[key].cards)}</td><td>${timeCell(byMonth[key].seconds)}</td><td>${fmt(shown(tokenMonths[key]))}</td></tr>`;
  const head = first => `<thead><tr><th>${first}</th><th>Bộ thẻ</th><th>Thẻ</th><th>Thời gian</th><th>Token</th></tr></thead>`;
  if (!dates.length && !monthKeys.length) return '<p class="account-muted">Chưa có lịch sử học.</p>';
  return `<p class="account-history-total">Năm ${year}: <b>${fmt(yearTotal.decks.size)}</b> bộ thẻ · <b>${fmt(yearTotal.cards)}</b> thẻ · <b>${formatDuration(yearTotal.seconds)}</b> · <b>${fmt(yearTotal.tokens)}</b> token</p>`
    + `<div class="account-history-wrap"><table class="account-history">${head('Tháng')}<tbody>${monthKeys.map(monthRow).join('')}</tbody></table></div>`
    + (dayRows ? `<details class="account-history-days" open><summary>Từng ngày tháng ${monthLabel(month)}</summary><div class="account-history-wrap"><table class="account-history">${head('Ngày')}<tbody>${dayRows}</tbody></table></div></details>` : '');
}

// Hai dòng (0.5.79): "Đang online x" và "Tổng lượt truy cập y" (span có white-space: pre-line).
export const presenceLine = counts => (counts ? `Đang online ${fmt(counts.online)}\nTổng lượt truy cập ${fmt(counts.visits)}` : 'Đang đếm người online…');
