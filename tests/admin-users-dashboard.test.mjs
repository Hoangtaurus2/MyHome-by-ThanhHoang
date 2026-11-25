import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createProfileFromGoogleUser, TITLE_CODES, TITLE_OPTIONS } from '../src/modules/access-policy.js';
import {
  accountTitle,
  buildAdminUserUpdate,
  buildGrantId,
  buildGrantRecord,
  buildManagedTitleUpdate,
  buildRevokedGrant,
  filterAdminUsers,
  needsConfirmation,
  summarizeAdminUsers,
  summaryMarkup,
  titleChoices,
  titleCodeFor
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

// 0.5.79: tổng quan một dòng, trạng thái lạ chỉ hiện khi có, kèm lượt đọc
const line = summaryMarkup(summarizeAdminUsers(users), { today: 1234, month: 5678, limit: 50000 });
assert.match(summaryMarkup(summarizeAdminUsers(users), { today: 0, month: 0, limit: 50000 }, 5100), /Thời gian <b>1 giờ 25 phút<\/b>/);
assert.match(line, /<b>4<\/b> tài khoản · Admin <b>1<\/b> · Mod <b>0<\/b> · Member <b>1<\/b> · User <b>2<\/b>/);
assert.match(line, /Chờ duyệt <b>1<\/b>/); assert.match(line, /Tạm đình chỉ <b>1<\/b>/);
assert.doesNotMatch(line, /Vô hiệu|Đang hoạt động/);
assert.match(line, /Hôm nay: Thời gian <b>—<\/b> · Dữ liệu <b>1\.234<\/b> \/ 50\.000$/);
assert.equal(needsConfirmation({ role: 'user', status: 'active' }, { role: 'user', status: 'active', title: 'x' }), false);
assert.equal(needsConfirmation({ role: 'user', status: 'active' }, { role: 'member', status: 'active' }), true);

// 0.5.80: chức danh chọn từ danh sách, tách khỏi vai trò; mã luôn nằm trong danh sách firestore.rules cho phép.
assert.deepEqual(Object.keys(TITLE_OPTIONS), ['Giảng viên', 'Ban cán sự', 'Sinh viên', 'Cựu sinh viên']);
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
for (const code of Object.values(TITLE_OPTIONS)) { assert.ok(TITLE_CODES.includes(code)); assert.ok(rules.includes(`'${code}'`)); }
assert.equal(createProfileFromGoogleUser({ uid: 'x' }).title, 'Sinh viên');
assert.match(readFileSync(new URL('../functions/index.js', import.meta.url), 'utf8'), /titleCode: 'student',\n\s+title: 'Sinh viên'/);
assert.doesNotMatch(readFileSync(new URL('../src/modules/admin-users.js', import.meta.url), 'utf8'), /form\.role\.addEventListener/);
assert.equal(accountTitle({ role: 'user', titleCode: 'custom', title: '' }), '');
assert.equal(accountTitle({ role: 'user', titleCode: 'student', title: 'Người dùng' }), 'Người dùng');
assert.equal(accountTitle({ role: 'admin', titleCode: 'administrator', title: '' }), 'Quản trị viên');
assert.equal(accountTitle({ role: 'user', titleCode: 'student', title: 'Sinh viên' }), 'Sinh viên');
assert.equal(titleCodeFor('Giảng viên', { titleCode: 'custom', title: '' }), 'lecturer');
assert.equal(titleCodeFor('Cựu sinh viên', { titleCode: 'student', title: 'Sinh viên' }), 'custom');
assert.equal(titleCodeFor('', { titleCode: 'student', title: 'Sinh viên' }), 'custom');
assert.equal(titleCodeFor('Người dùng', { titleCode: 'student', title: 'Người dùng' }), 'student');
assert.equal(titleCodeFor('Quản trị viên', { role: 'admin', titleCode: 'administrator', title: 'Quản trị viên' }), 'administrator');
assert.deepEqual(titleChoices('Quản trị viên'), ['', 'Giảng viên', 'Ban cán sự', 'Sinh viên', 'Cựu sinh viên', 'Quản trị viên']);
assert.equal(titleChoices('').length, 5);

// Tài khoản con: chỉ lưu chức danh.
assert.deepEqual(buildManagedTitleUpdate({ role: 'admin', status: 'disabled', titleCode: 'lecturer', title: ' Giảng viên ' }, () => 'TS'), { titleCode: 'lecturer', title: 'Giảng viên', updatedAt: 'TS' });

console.log('PASS admin user dashboard model');
