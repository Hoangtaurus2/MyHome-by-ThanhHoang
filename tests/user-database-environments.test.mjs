import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import {
  ROLES,
  STATUSES,
  ACCOUNT_TYPES,
  TITLE_CODES,
  canReadSharedResource,
  canUpdateSharedResource,
  createProfileFromGoogleUser,
  canManageUser,
  canChangeUserRoleOrStatus,
  escapeHtml,
  normalizeProfile
} from '../src/modules/access-policy.js';

const guest = null;
const activeUser = { uid: 'user-1', role: 'user', status: 'active' };
const activeMember = { uid: 'member-1', role: 'member', status: 'active' };
const activeMod = { uid: 'mod-1', role: 'mod', status: 'active' };
const admin = { uid: 'admin-1', role: 'admin', status: 'active' };
const bootstrapAdmin = { uid: 'bootstrap-uid', email: 'your-admin@gmail.com', role: 'admin', status: 'active' };
const publicResource = { visibility: 'public', ownerId: 'owner-1', editorIds: [] };
const authenticatedResource = { visibility: 'authenticated', ownerId: 'owner-1', editorIds: [] };
const restrictedResource = { visibility: 'restricted', ownerId: 'owner-1', editorIds: ['mod-1'] };

assert.equal(canReadSharedResource(guest, publicResource), true);
assert.equal(canReadSharedResource(guest, authenticatedResource), false);
assert.equal(canReadSharedResource(activeUser, authenticatedResource), true);
assert.equal(canReadSharedResource(activeMember, authenticatedResource), true);
assert.equal(canReadSharedResource(activeUser, restrictedResource), false);
assert.equal(canReadSharedResource(activeMod, restrictedResource), true);
assert.equal(canReadSharedResource(admin, restrictedResource), true);
assert.equal(canReadSharedResource({ ...activeUser, status: 'pending' }, publicResource), true);
assert.equal(canReadSharedResource({ ...activeUser, status: 'pending' }, authenticatedResource), false);

const unchangedAclUpdate = { ...restrictedResource, title: 'Updated by Mod' };
assert.equal(canUpdateSharedResource(activeMod, restrictedResource, unchangedAclUpdate), true);
assert.equal(canUpdateSharedResource(activeMod, restrictedResource, { ...unchangedAclUpdate, visibility: 'public' }), false);
assert.equal(canUpdateSharedResource(activeMod, restrictedResource, { ...unchangedAclUpdate, editorIds: [] }), false);
assert.equal(canUpdateSharedResource(activeUser, restrictedResource, unchangedAclUpdate), false);
assert.equal(canUpdateSharedResource(admin, restrictedResource, { ...unchangedAclUpdate, editorIds: [] }), true);

const profile = createProfileFromGoogleUser({ uid: 'new-user', email: 'Person@Example.com', displayName: 'Person', photoURL: 'https://example.com/p.jpg' });
assert.deepEqual(ROLES, ['admin', 'mod', 'member', 'user']);
assert.deepEqual(STATUSES, ['pending', 'active', 'suspended', 'disabled']);
assert.deepEqual(ACCOUNT_TYPES, ['personal', 'contributor', 'staff']);
assert.ok(TITLE_CODES.includes('custom'));
assert.deepEqual(profile, {
  uid: 'new-user',
  email: 'person@example.com',
  displayName: 'Person',
  photoURL: 'https://example.com/p.jpg',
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
});
assert.deepEqual(normalizeProfile({ uid: 'legacy', email: 'OLD@EXAMPLE.COM', role: 'user', status: 'active' }), {
  uid: 'legacy', email: 'old@example.com', role: 'user', status: 'active', accountType: 'personal',
  titleCode: 'custom', title: '', approvedAt: null, approvedBy: null,
  lastLoginAt: null, lastActiveAt: null, isManaged: false, parentUid: null,
  rootUid: 'legacy', depth: 0, ancestorUids: [], schemaVersion: 1
});
assert.equal(canManageUser(admin), true);
assert.equal(canManageUser(activeMod), false);
assert.equal(canChangeUserRoleOrStatus(bootstrapAdmin, bootstrapAdmin, { ...bootstrapAdmin, role: 'user' }), false);
assert.equal(canChangeUserRoleOrStatus(bootstrapAdmin, bootstrapAdmin, { ...bootstrapAdmin, status: 'disabled' }), false);
assert.equal(canChangeUserRoleOrStatus(admin, bootstrapAdmin, { ...bootstrapAdmin, role: 'user' }), true);
assert.equal(escapeHtml('<img src=x onerror="alert(1)">'), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
const authSource = readFileSync(new URL('../src/modules/auth.js', import.meta.url), 'utf8');
assert.match(authSource, /account\?\.status === 'suspended'/);
const userStore = readFileSync(new URL('../src/modules/user-store.js', import.meta.url), 'utf8');
assert.match(userStore, /accountType: bootstrap \? 'staff' : profile\.accountType/);
// Đăng kí bằng Google là User dùng ngay; Admin chỉ duyệt khi nâng quyền.
assert.match(userStore, /status: 'active',/);
const rulesSource = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
assert.match(rulesSource, /request\.resource\.data\.role == 'user' && request\.resource\.data\.status == 'active'\)\);/);
assert.match(userStore, /titleCode: bootstrap \? 'administrator' : profile\.titleCode/);
assert.match(userStore, /title: bootstrap \? 'Quản trị viên' : profile\.title/);

const devEnv = readFileSync(new URL('../.env.development', import.meta.url), 'utf8');
const prodEnv = readFileSync(new URL('../.env.production', import.meta.url), 'utf8');
assert.match(devEnv, /VITE_FIREBASE_PROJECT_ID=my-home-by-thanh-hoang-dev/);
assert.match(prodEnv, /VITE_FIREBASE_PROJECT_ID=my-home-by-thanh-hoang\n/);
assert.ok(!devEnv.includes('MEASUREMENT'));
assert.ok(!prodEnv.includes('MEASUREMENT'));
assert.match(readFileSync(new URL('../.gitignore', import.meta.url), 'utf8'), /!\.env\.development/);
const packageJson = readFileSync(new URL('../package.json', import.meta.url), 'utf8');
assert.match(packageJson, /"deploy:dev": "npm run build:dev && firebase deploy --only hosting:dev,firestore:rules --project my-home-by-thanh-hoang-dev"/);
assert.match(packageJson, /"deploy:production": "npm run build && firebase deploy --only hosting:production,firestore:rules --project my-home-by-thanh-hoang"/);
const firebaseRc = readFileSync(new URL('../.firebaserc', import.meta.url), 'utf8');
assert.match(firebaseRc, /"dev": \[\s*"my-home-by-thanh-hoang-dev"/);
assert.match(firebaseRc, /"production": \[\s*"thanhhoang"/);
const firebaseJson = readFileSync(new URL('../firebase.json', import.meta.url), 'utf8');
assert.match(firebaseJson, /"target": "dev"/);
assert.match(firebaseJson, /"target": "production"/);

const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
assert.match(rules, /match \/users\/\{uid\}/);
assert.match(rules, /match \/sharedResources\/\{resourceId\}/);
assert.match(rules, /data\.role in \['admin', 'mod', 'member', 'user'\]/);
assert.match(rules, /data\.status in \['pending', 'active', 'suspended', 'disabled'\]/);
assert.match(rules, /data\.accountType in \['personal', 'contributor', 'staff'\]/);
assert.match(rules, /match \/accessGrants\/\{grantId\}/);
assert.match(rules, /match \/resourceSubmissions\/\{submissionId\}/);
assert.match(rules, /function reviewerSubmissionUpdate\(\)/);
assert.match(rules, /request\.resource\.data\.ownerUid == resource\.data\.ownerUid/);
assert.match(rules, /request\.resource\.data\.courseId == resource\.data\.courseId/);
assert.match(rules, /request\.resource\.data\.diff\(resource\.data\)\.affectedKeys\(\)\.hasOnly\(\['status', 'reviewedBy', 'reviewedAt', 'reviewNote', 'updatedAt'\]\)/);
assert.match(rules, /request\.resource\.data\.keys\(\)\.hasAll\(\[\s*'ownerUid', 'resourceType', 'semesterId', 'courseId', 'lecturerId', 'url'/s);
assert.match(rules, /match \/auditLogs\/\{logId\} \{\s*allow read: if isAdmin\(\);\s*allow write: if false;/s);
assert.match(rules, /match \/userUsage\/\{uid\} \{\s*allow read: if isAdmin\(\) \|\| ownsActiveProfile\(uid\);\s*allow write: if false;/s);
assert.match(rules, /match \/shared\/libraryPublic \{\s*allow read: if true;\s*allow write: if isAdmin\(\);/s);
assert.match(rules, /match \/shared\/libraryPrivate \{\s*allow read: if isActive\(\);\s*allow write: if isAdmin\(\);/s);
assert.match(rules, /match \/shared\/library \{\s*allow read: if isAdmin\(\);\s*allow write: if isAdmin\(\);/s);
assert.match(rules, /resource\.data\.editorIds\.hasAny\(\[request\.auth\.uid\]\)/);
assert.match(rules, /function ownsActiveProfile\(uid\)/);
assert.match(rules, /function isBootstrapRecovery\(uid\)/);
assert.match(rules, /function validAdminProfileUpdate\(\)/);
assert.match(rules, /isAdmin\(\) && validAdminProfileUpdate\(\)/);
assert.match(rules, /request\.resource\.data\.uid == resource\.data\.uid/);
assert.match(rules, /request\.resource\.data\.email == resource\.data\.email/);
assert.match(rules, /request\.resource\.data\.createdAt == resource\.data\.createdAt/);
assert.match(rules, /request\.resource\.data\.diff\(resource\.data\)\.affectedKeys\(\)\.hasOnly\(\['role', 'status', 'updatedAt'\]\)/);
assert.match(rules, /match \/privateData\/\{document=\*\*\} \{\s*allow read, write: if ownsActiveProfile\(uid\) \|\| isAdmin\(\);/s);
assert.match(rules, /match \/\{subcollection\}\/\{document=\*\*\} \{\s*allow read, write: if ownsActiveProfile\(uid\) \|\| isAdmin\(\);/s);
const publicResources = readFileSync(new URL('../src/modules/public-resources.js', import.meta.url), 'utf8');
assert.match(publicResources, /where\('visibility', '==', 'public'\)/);
assert.match(publicResources, /data-public-login/);
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
assert.match(main, /escapeHtml\(viewingAccount.name\)/);
assert.match(main, /escapeHtml\(accountSubtitle\(viewingAccount\)\)/);
assert.match(main, /document\.body\.insertAdjacentHTML\('afterbegin'.*environment-badge/s);
assert.ok(existsSync(new URL('../src/modules/admin-users.js', import.meta.url)));
assert.ok(existsSync(new URL('../src/modules/public-resources.js', import.meta.url)));

console.log('PASS user database and environment policy');
