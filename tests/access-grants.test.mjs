import assert from 'node:assert/strict';
import {
  PERMISSIONS,
  SCOPE_TYPES,
  canContributeResources,
  canManageResource,
  hasActivePermission,
  grantApplies
} from '../src/modules/access-policy.js';

const now = new Date('2026-10-13T00:00:00Z');
const member = { uid: 'member-1', role: 'member', status: 'active' };
const user = { uid: 'user-1', role: 'user', status: 'active' };
const mod = { uid: 'mod-1', role: 'mod', status: 'active' };
const admin = { uid: 'admin-1', role: 'admin', status: 'active' };
const courseScope = { semesterId: 'hk4', courseId: 'rh3002', lecturerId: 'gv-1' };
const contribution = {
  uid: 'user-1', permission: 'contribute_resources', scopeType: 'course', scopeId: 'rh3002',
  status: 'active', expiresAt: null
};
const management = {
  uid: 'mod-1', permission: 'manage_resources', scopeType: 'course', scopeId: 'rh3002',
  status: 'active', expiresAt: null
};

assert.deepEqual(PERMISSIONS, ['manage_resources', 'review_submissions', 'contribute_resources']);
assert.deepEqual(SCOPE_TYPES, ['global', 'semester', 'course', 'lecturer']);
assert.equal(grantApplies(contribution, 'user-1', 'contribute_resources', courseScope, now), true);
assert.equal(grantApplies({ ...contribution, status: 'revoked' }, 'user-1', 'contribute_resources', courseScope, now), false);
assert.equal(grantApplies({ ...contribution, expiresAt: '2026-10-12T23:59:59Z' }, 'user-1', 'contribute_resources', courseScope, now), false);
assert.equal(grantApplies({ ...contribution, expiresAt: { toDate: () => new Date('2026-10-14T00:00:00Z') } }, 'user-1', 'contribute_resources', courseScope, now), true);
assert.equal(grantApplies(contribution, 'user-1', 'contribute_resources', { ...courseScope, courseId: 'other' }, now), false);
assert.equal(canContributeResources(member, [], courseScope, now), true);
assert.equal(canContributeResources(user, [], courseScope, now), false);
assert.equal(canContributeResources(user, [contribution], courseScope, now), true);
assert.equal(canContributeResources({ ...member, status: 'suspended' }, [], courseScope, now), false);
assert.equal(canManageResource(admin, [], courseScope, now), true);
assert.equal(canManageResource(mod, [management], courseScope, now), true);
assert.equal(canManageResource(mod, [], courseScope, now), false);
assert.equal(canManageResource(user, [management], courseScope, now), false);
assert.equal(hasActivePermission(user, [contribution], 'contribute_resources', now), true);

console.log('PASS scoped access grants');