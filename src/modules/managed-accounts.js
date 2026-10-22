import { collection, getDocs, onSnapshot, query, where } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, ensureAppCheck, functions } from '../firebase.js';
import { escapeHtml } from './access-policy.js';

const roleLabels = { admin: 'Admin', mod: 'Mod', member: 'Member', user: 'User' };
const requestId = action => `${action}_${crypto.randomUUID()}`;
// Cloud Functions bắt buộc App Check: bật App Check (lần đầu) trước khi gọi.
const callFunction = (name, data) => { ensureAppCheck(); return httpsCallable(functions, name)(data); };

export function allowedChildRoles(account) {
  if (account?.status !== 'active') return [];
  if (account.role === 'admin') return ['mod', 'member', 'user'];
  if (account.role === 'mod' && Number(account.depth || 0) < 2) return ['member', 'user'];
  return [];
}

export function subscribeManagedChildren(account, listener, onError) {
  if (!account?.uid || !allowedChildRoles(account).length) {
    listener([]);
    return () => {};
  }
  const childQuery = query(collection(db, 'managedAccounts'), where('parentUid', '==', account.uid));
  return onSnapshot(childQuery, snapshot => listener(snapshot.docs.map(item => ({ uid: item.id, ...item.data() }))), onError);
}

export async function createManagedChild({ role, displayName, reason = '' }) {
  return (await callFunction('createManagedAccount', { requestId: requestId('create'), role, displayName, reason })).data;
}

export async function requestManagedToken(targetUid) {
  return (await callFunction('issueManagedAccountToken', { requestId: requestId('switch'), targetUid })).data;
}

export async function disableManagedChild(targetUid, reason) {
  return (await callFunction('disableManagedAccount', { requestId: requestId('disable'), targetUid, reason })).data;
}

const TEST_ACCOUNT_ROLES = ['mod', 'member', 'user'];

// Admin chuyển nhanh sang một loại tài khoản: dùng tài khoản con đang hoạt động cùng loại và cùng tên, chưa có thì tạo mới.
export async function findOrCreateTestChild(rootUid, role, displayName) {
  if (!TEST_ACCOUNT_ROLES.includes(role)) throw new Error('Loại tài khoản không hợp lệ.');
  const snapshot = await getDocs(query(collection(db, 'managedAccounts'), where('parentUid', '==', rootUid), where('role', '==', role)));
  const existing = snapshot.docs.map(item => ({ uid: item.id, ...item.data() })).filter(item => item.status === 'active' && item.displayName === displayName);
  if (existing.length) return existing[0].uid;
  return (await createManagedChild({ role, displayName, reason: 'Tài khoản thử nghiệm của Admin' })).uid;
}

export function renderManagedAccounts(account, children = []) {
  const roles = allowedChildRoles(account);
  if (!roles.length && !children.length) return '';
  return `<section class="managed-accounts" aria-label="Chuyển tài khoản">
    <strong>Tài khoản con</strong>
    <div class="managed-account-list">${children.length ? children.map(child => `<button type="button" class="preview-role" data-managed-account="${escapeHtml(child.uid)}"><span><strong>${escapeHtml(child.displayName || roleLabels[child.role])}</strong><small>${roleLabels[child.role] || child.role}</small></span><i aria-hidden="true">›</i></button>`).join('') : '<small>Chưa có tài khoản con.</small>'}</div>
    <form class="managed-account-create" data-managed-create>
      <input name="displayName" maxlength="80" required placeholder="Tên tài khoản con">
      <select name="role">${roles.map(role => `<option value="${role}">${roleLabels[role]}</option>`).join('')}</select>
      <button type="submit" class="admin-entry">Tạo tài khoản</button>
      <small data-managed-message role="status"></small>
    </form>
  </section>`;
}
