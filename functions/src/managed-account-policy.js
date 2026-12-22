// Luật tài khoản con: vai nào tạo được vai nào, kiểm tra tên và mã yêu cầu.
export const MANAGED_ROLE_CHILDREN = Object.freeze({
  admin: Object.freeze(['mod', 'member', 'user']),
  // Chỉ Admin tạo tài khoản con (và chỉ Admin nâng vai User → Member → Mod).
  mod: Object.freeze([]),
  member: Object.freeze([]),
  user: Object.freeze([])
});

export const MAX_MANAGED_DEPTH = 2;

export function allowedManagedChildRoles(actor) {
  if (!actor || actor.status !== 'active') return [];
  return [...(MANAGED_ROLE_CHILDREN[actor.role] || [])];
}

export function canCreateManagedChild(actor, role) {
  const nextDepth = Number(actor?.depth || 0) + 1;
  return nextDepth <= MAX_MANAGED_DEPTH && allowedManagedChildRoles(actor).includes(role);
}

export function canIssueManagedToken(actor, target) {
  if (!actor || !target || actor.status !== 'active' || target.status !== 'active' || !target.isManaged) return false;
  if (actor.rootUid !== target.rootUid || actor.uid === target.uid) return false;
  // Chỉ Admin đăng nhập thay tài khoản con.
  return actor.role === 'admin' && actor.depth < target.depth;
}

export function normalizeManagedDisplayName(value) {
  const name = String(value || '').trim().replace(/\s+/g, ' ');
  if (!name || name.length > 80) throw new Error('displayName must contain 1-80 characters');
  return name;
}

export function validateRequestId(value) {
  return typeof value === 'string' && /^[a-z][a-z0-9_-]{7,95}$/i.test(value);
}
