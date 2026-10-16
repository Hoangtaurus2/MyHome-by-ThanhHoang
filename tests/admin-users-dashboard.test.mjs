import assert from 'node:assert/strict';
import {
  buildAdminUserUpdate,
  buildGrantId,
  buildGrantRecord,
  buildRevokedGrant,
  filterAdminUsers,
  summarizeAdminUsers
} from '../src/modules/admin-users.js';

const users = [
  { uid: 'admin', email: 'admin@example.com', role: 'admin', status: 'active', accountType: 'staff' },
  { uid: 'member', email: 'member@example.com', displayName: 'Bạn Member', role: 'member', status: 'active', accountType: 'contributor' },
  { uid: 'suspended', email: 'suspended@example.com', role: 'user', status: 'suspended', accountType: 'personal' },
  { uid: 'pending', email: 'pending@example.com', role: 'user', status: 'pending', accountType: 'personal' }
];

assert.deepEqual(summarizeAdminUsers(users), {
  total: 4,
  roles: { admin: 1, mod: 0, member: 1, user: 2 },
  statuses: { pending: 1, active: 2, suspended: 1, disabled: 0 }
});
assert.deepEqual(filterAdminUsers(users, { role: 'member', status: 'all', accountType: 'all', query: '' }).map(user => user.uid), ['member']);
assert.deepEqual(filterAdminUsers(users, { role: 'all', status: 'suspended', accountType: 'personal', query: '' }).map(user => user.uid), ['suspended']);
assert.deepEqual(filterAdminUsers(users, { role: 'all', status: 'all', accountType: 'all', query: 'bạn' }).map(user => user.uid), ['member']);

const update = buildAdminUserUpdate(
  { uid: 'pending', role: 'user', status: 'pending', accountType: 'personal', titleCode: 'student', title: 'Sinh viên' },
  { role: 'member', status: 'active', accountType: 'contributor', titleCode: 'contributor', title: 'Cộng tác viên học liệu' },
  'admin-1'
);
assert.deepEqual(Object.keys(update).sort(), ['accountType', 'approvedAt', 'approvedBy', 'lastActiveAt', 'lastLoginAt', 'role', 'schemaVersion', 'status', 'title', 'titleCode', 'updatedAt']);
assert.equal(update.approvedBy, 'admin-1');
assert.equal(update.status, 'active');
assert.equal(update.schemaVersion, 2);
assert.equal(update.lastLoginAt, null);
assert.equal(update.lastActiveAt, null);
assert.equal(buildAdminUserUpdate({ status: 'active' }, { status: 'suspended' }, 'admin-1').approvedAt, null);

const legacyUpdate = buildAdminUserUpdate(
  { uid: 'legacy', email: 'legacy@example.com', role: 'user', status: 'active' },
  { role: 'member', status: 'active', accountType: 'contributor', titleCode: 'contributor', title: 'Cộng tác viên' },
  'admin-1'
);
assert.equal(legacyUpdate.approvedAt, null);
assert.equal(legacyUpdate.approvedBy, null);
assert.equal(legacyUpdate.schemaVersion, 2);

assert.equal(buildGrantId('user-1', 'contribute_resources', 'course', 'rh3002'), 'user-1_contribute_resources_course_rh3002');
const grant = buildGrantRecord({ uid: 'user-1', permission: 'contribute_resources', scopeType: 'course', scopeId: 'rh3002', reason: 'Phụ trách học liệu', expiresAt: null }, 'admin-1', () => 'SERVER_TIME');
assert.deepEqual(grant, {
  uid: 'user-1', permission: 'contribute_resources', scopeType: 'course', scopeId: 'rh3002', status: 'active',
  reason: 'Phụ trách học liệu', grantedBy: 'admin-1', grantedAt: 'SERVER_TIME', expiresAt: null, revokedBy: null, revokedAt: null
});
assert.deepEqual(buildRevokedGrant(grant, 'admin-1', 'Không còn phụ trách', () => 'REVOKED_TIME'), {
  status: 'revoked', revokedBy: 'admin-1', revokedAt: 'REVOKED_TIME', reason: 'Không còn phụ trách'
});

console.log('PASS admin user dashboard model');
