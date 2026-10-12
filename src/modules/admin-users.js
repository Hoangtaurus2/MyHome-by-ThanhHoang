import { collection, onSnapshot, updateDoc, doc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase.js';
import { canChangeUserRoleOrStatus, escapeHtml } from './access-policy.js';
import { getSession } from './auth.js';

const roles = ['admin', 'mod', 'user'];
const statuses = ['pending', 'active', 'disabled'];

export function renderAdminUsers() {
  return `<section class="page admin-users"><div class="page-heading"><span class="eyebrow">Quản trị</span><h1>Người dùng</h1><p>Phê duyệt trạng thái và phân vai trò cho các thành viên.</p></div><div class="admin-user-list" data-admin-user-list aria-live="polite">Đang tải người dùng…</div></section>`;
}

export function mountAdminUsers(root) {
  let active = true;
  const list = root.querySelector('[data-admin-user-list]');
  const actor = getSession();
  const unsubscribe = onSnapshot(collection(db, 'users'), snapshot => {
    if (!active) return;
    const users = snapshot.docs.map(item => item.data()).sort((a, b) => (a.email || '').localeCompare(b.email || ''));
    list.innerHTML = users.length ? users.map(user => {
      const editable = canChangeUserRoleOrStatus(actor, user, { ...user, role: 'user', status: 'active' });
      const locked = editable ? '' : ' disabled';
      return `<article class="admin-user-row" data-user-id="${escapeHtml(user.uid)}" data-user-email="${escapeHtml(user.email)}" data-current-role="${escapeHtml(user.role)}" data-current-status="${escapeHtml(user.status)}"><div><strong>${escapeHtml(user.displayName || 'Chưa đặt tên')}</strong><small>${escapeHtml(user.email)}</small></div><label>Vai trò <select data-user-role${locked}>${roles.map(role => `<option value="${role}" ${user.role === role ? 'selected' : ''}>${role}</option>`).join('')}</select></label><label>Trạng thái <select data-user-status${locked}>${statuses.map(status => `<option value="${status}" ${user.status === status ? 'selected' : ''}>${status}</option>`).join('')}</select></label></article>`;
    }).join('') : 'Chưa có người dùng.';
  }, () => { if (active) list.textContent = 'Không thể tải danh sách người dùng.'; });
  list.addEventListener('change', async event => {
    const row = event.target.closest('[data-user-id]');
    if (!row || !event.target.matches('[data-user-role], [data-user-status]')) return;
    const role = row.querySelector('[data-user-role]').value;
    const status = row.querySelector('[data-user-status]').value;
    const current = { uid: row.dataset.userId, email: row.dataset.userEmail, role: row.dataset.currentRole, status: row.dataset.currentStatus };
    if (!canChangeUserRoleOrStatus(actor, current, { ...current, role, status })) return;
    await updateDoc(doc(db, 'users', row.dataset.userId), { role, status, updatedAt: serverTimestamp() });
  });
  return () => { active = false; unsubscribe(); };
}
