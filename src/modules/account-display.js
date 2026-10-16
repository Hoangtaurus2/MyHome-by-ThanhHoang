// Cách hiển thị tài khoản trong menu: chữ trên avatar và dòng "Loại · mail".
import { greetingName } from './greeting.js';

export const ACCOUNT_TYPE_ORDER = ['admin', 'mod', 'member', 'user', 'guest'];
export const ACCOUNT_TYPE_LABELS = { admin: 'Admin', mod: 'Mod', member: 'Member', user: 'User', guest: 'Guest' };

export function accountInitial(account) {
  const name = greetingName(account) || String(account?.name || '').trim();
  return name ? name.charAt(0).toLocaleUpperCase('vi') : '?';
}

// Tài khoản thử nghiệm của Admin: "<tên gọi> <Loại>", ví dụ "Hoàng Mod".
export function testAccountName(rootAccount, role) {
  return `${greetingName(rootAccount) || 'Admin'} ${ACCOUNT_TYPE_LABELS[role] || role}`;
}

export function accountSubtitle(account) {
  const role = account?.role || 'user';
  const label = ACCOUNT_TYPE_LABELS[role] || role;
  if (role === 'guest') return `${label} · Chỉ xem`;
  if (account?.email) return `${label} · ${account.email}`;
  return `${label} · Tài khoản thử nghiệm`;
}
