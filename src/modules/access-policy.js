// Luật vai trò và quyền dùng chung (Admin, Mod, Member, User): ai làm được gì, hồ sơ mới khi đăng kí Google, escapeHtml.
export const ROLES = ['admin', 'mod', 'member', 'user'];
export const STATUSES = ['pending', 'active', 'suspended', 'disabled'];
export const ACCOUNT_TYPES = ['personal', 'contributor', 'staff'];
export const TITLE_CODES = ['student', 'lecturer', 'contributor', 'moderator', 'administrator', 'class_leader', 'club_member', 'custom'];
// Chức danh: ghi chú để mọi người biết nhau, không liên quan quyền (quyền theo vai trò). Kèm mã titleCode;
//   firestore.rules chỉ nhận mã trong TITLE_CODES, chức danh không có mã riêng thì dùng custom.
export const TITLE_OPTIONS = Object.freeze({ 'Giảng viên': 'lecturer', 'Ban cán sự': 'class_leader', 'Sinh viên': 'student', 'Cựu sinh viên': 'custom' });
export const PERMISSIONS = ['manage_resources', 'review_submissions', 'contribute_resources'];
export const SCOPE_TYPES = ['global', 'semester', 'course', 'lecturer'];
export const BOOTSTRAP_EMAIL = 'your-admin@gmail.com';

function grantExpiry(grant) {
  return grant?.expiresAt?.toDate ? grant.expiresAt.toDate() : grant?.expiresAt ? new Date(grant.expiresAt) : null;
}

export function hasActivePermission(profile, grants = [], permission, now = new Date()) {
  return isActiveMember(profile) && grants.some(grant => grant.uid === profile.uid
    && grant.permission === permission
    && grant.status === 'active'
    && (!grantExpiry(grant) || grantExpiry(grant) > now));
}

export function grantApplies(grant, uid, permission, scope = {}, now = new Date()) {
  if (!grant || grant.uid !== uid || grant.permission !== permission || grant.status !== 'active') return false;
  if (grantExpiry(grant) && grantExpiry(grant) <= now) return false;
  if (grant.scopeType === 'global') return true;
  const scopeFields = { semester: 'semesterId', course: 'courseId', lecturer: 'lecturerId' };
  const field = scopeFields[grant.scopeType];
  return Boolean(field && grant.scopeId && grant.scopeId === scope[field]);
}

export function canContributeResources(profile, grants = [], scope = {}, now = new Date()) {
  if (!isActiveMember(profile)) return false;
  if (profile.role === 'admin' || profile.role === 'mod' || profile.role === 'member') return true;
  return grants.some(grant => grantApplies(grant, profile.uid, 'contribute_resources', scope, now));
}

export function canManageResource(profile, grants = [], scope = {}, now = new Date()) {
  if (isAdmin(profile)) return true;
  return isActiveMember(profile) && profile.role === 'mod'
    && grants.some(grant => grantApplies(grant, profile.uid, 'manage_resources', scope, now));
}

export function normalizeProfile(profile = {}) {
  return {
    ...profile,
    email: String(profile.email || '').toLowerCase(),
    accountType: profile.accountType || 'personal',
    titleCode: profile.titleCode || 'custom',
    title: profile.title || '',
    approvedAt: profile.approvedAt ?? null,
    approvedBy: profile.approvedBy ?? null,
    lastLoginAt: profile.lastLoginAt ?? null,
    lastActiveAt: profile.lastActiveAt ?? null,
    isManaged: profile.isManaged === true,
    parentUid: profile.parentUid || null,
    rootUid: profile.rootUid || profile.uid || null,
    depth: Number(profile.depth || 0),
    ancestorUids: Array.isArray(profile.ancestorUids) ? profile.ancestorUids : [],
    schemaVersion: profile.schemaVersion || 1
  };
}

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

// Chỉ nhận tài khoản Gmail khi đăng kí mới (0.7.4, anh chốt 2026-12-22). Tài khoản con do máy chủ tạo và hồ sơ đã có không bị ảnh hưởng.
export const GMAIL_ONLY_MESSAGE = 'My Home chỉ hỗ trợ đăng nhập bằng tài khoản Gmail (@gmail.com).';
export const isGmailAddress = email => /^[^@\s]+@gmail\.com$/i.test(String(email || '').trim());

export function createProfileFromGoogleUser(user) {
  return {
    uid: user.uid,
    email: String(user.email || '').toLowerCase(),
    displayName: user.displayName || '',
    photoURL: user.photoURL || '',
    role: 'user',
    status: 'active',
    accountType: 'personal',
    titleCode: 'student',
    title: 'Sinh viên',
    approvedAt: null,
    approvedBy: null,
    lastLoginAt: null,
    lastActiveAt: null,
    schemaVersion: 2
  };
}
