export const ROLES = ['admin', 'mod', 'user'];
export const STATUSES = ['pending', 'active', 'disabled'];
export const BOOTSTRAP_EMAIL = 'your-admin@gmail.com';

export function isActiveMember(profile) {
  return Boolean(profile && profile.status === 'active' && ROLES.includes(profile.role));
}

export function isAdmin(profile) {
  return isActiveMember(profile) && profile.role === 'admin';
}

export function canManageUser(profile) {
  return isAdmin(profile);
}

export function canChangeUserRoleOrStatus(actor, current, next) {
  if (!isAdmin(actor)) return false;
  return !(actor.uid === current.uid
    && actor.email?.toLowerCase() === BOOTSTRAP_EMAIL
    && current.role === 'admin'
    && current.status === 'active'
    && (next.role !== 'admin' || next.status !== 'active'));
}

export function canReadSharedResource(profile, resource) {
  if (resource?.visibility === 'public') return true;
  if (!isActiveMember(profile)) return false;
  if (resource?.visibility === 'authenticated') return true;
  return resource?.visibility === 'restricted'
    && (isAdmin(profile) || resource.ownerId === profile.uid || resource.editorIds?.includes(profile.uid));
}

export function canUpdateSharedResource(profile, current, next) {
  if (isAdmin(profile)) return true;
  if (!isActiveMember(profile) || profile.role !== 'mod' || !current?.editorIds?.includes(profile.uid)) return false;
  return current.ownerId === next.ownerId
    && sameStringSet(current.editorIds, next.editorIds)
    && current.visibility === next.visibility
    && current.createdBy === next.createdBy
    && current.createdAt === next.createdAt;
}

function sameStringSet(left = [], right = []) {
  return left.length === right.length && left.every(value => right.includes(value));
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

export function createProfileFromGoogleUser(user) {
  return {
    uid: user.uid,
    email: user.email || '',
    displayName: user.displayName || '',
    photoURL: user.photoURL || '',
    role: 'user',
    status: 'pending'
  };
}
