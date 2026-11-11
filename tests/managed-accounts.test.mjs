import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  allowedManagedChildRoles,
  canCreateManagedChild,
  canIssueManagedToken,
  normalizeManagedDisplayName,
  validateRequestId
} from '../functions/src/managed-account-policy.js';

const admin = { uid: 'admin-1', role: 'admin', status: 'active', rootUid: 'admin-1', depth: 0 };
const mod = { uid: 'mod-1', role: 'mod', status: 'active', rootUid: 'admin-1', parentUid: 'admin-1', depth: 1, isManaged: true };
const member = { uid: 'member-1', role: 'member', status: 'active', rootUid: 'admin-1', parentUid: 'mod-1', depth: 2, isManaged: true };
const foreignUser = { uid: 'user-2', role: 'user', status: 'active', rootUid: 'other-root', parentUid: 'other-root', depth: 1, isManaged: true };

assert.deepEqual(allowedManagedChildRoles(admin), ['mod', 'member', 'user']);
assert.deepEqual(allowedManagedChildRoles(mod), []);
assert.deepEqual(allowedManagedChildRoles(member), []);
assert.equal(canCreateManagedChild(admin, 'mod'), true);
assert.equal(canCreateManagedChild(admin, 'admin'), false);
assert.equal(canCreateManagedChild(mod, 'member'), false);
assert.equal(canCreateManagedChild(mod, 'user'), false);
assert.equal(canCreateManagedChild(mod, 'mod'), false);
assert.equal(canCreateManagedChild({ ...mod, status: 'suspended' }, 'user'), false);
assert.equal(canCreateManagedChild({ ...mod, depth: 2 }, 'user'), false);

assert.equal(canIssueManagedToken(admin, mod), true);
assert.equal(canIssueManagedToken(admin, member), true);
assert.equal(canIssueManagedToken(mod, member), false);
assert.equal(canIssueManagedToken(mod, foreignUser), false);
assert.equal(canIssueManagedToken(member, mod), false);
assert.equal(canIssueManagedToken(admin, { ...member, status: 'disabled' }), false);
assert.equal(canIssueManagedToken(admin, { ...member, parentUid: 'other-mod' }), true);

assert.equal(normalizeManagedDisplayName('  Tài khoản học tập  '), 'Tài khoản học tập');
assert.throws(() => normalizeManagedDisplayName('   '), /displayName/);
assert.throws(() => normalizeManagedDisplayName('x'.repeat(81)), /displayName/);
assert.equal(validateRequestId('create_018f47c0-1234-7abc-8def-1234567890ab'), true);
assert.equal(validateRequestId('short'), false);

const firebaseJson = JSON.parse(readFileSync(new URL('../firebase.json', import.meta.url), 'utf8'));
assert.equal(firebaseJson.functions.source, 'functions');
assert.equal(firebaseJson.functions.runtime, 'nodejs22');

const functionsSource = readFileSync(new URL('../functions/index.js', import.meta.url), 'utf8');
for (const name of ['createManagedAccount', 'issueManagedAccountToken', 'disableManagedAccount']) {
  assert.match(functionsSource, new RegExp(`export const ${name}`));
}
assert.match(functionsSource, /minInstances:\s*0/);
assert.match(functionsSource, /maxInstances:\s*1/);
assert.match(functionsSource, /concurrency:\s*1/);
assert.match(functionsSource, /timeoutSeconds:\s*30/);
assert.match(functionsSource, /enforceAppCheck: !skipLocalAppCheck/);
assert.match(functionsSource, /MANAGED_ACCOUNTS_ENABLED/);
assert.match(functionsSource, /requestId/);
assert.match(functionsSource, /rateLimits/);
assert.match(functionsSource, /auditLogs/);

const mainSource = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
assert.doesNotMatch(mainSource, /data-preview-role|PREVIEW_ROLES|writePreviewRole/);
assert.match(mainSource, /data-managed-account/);
assert.match(mainSource, /data-return-parent/);

const firebaseSource = readFileSync(new URL('../src/firebase.js', import.meta.url), 'utf8');
assert.match(firebaseSource, /inMemoryPersistence/);
assert.match(firebaseSource, /setPersistence\(session\.auth, inMemoryPersistence\)/);
assert.match(firebaseSource, /initializeAppCheck/);
assert.match(firebaseSource, /new ReCaptchaEnterpriseProvider\(appCheckSiteKey\)/);
assert.match(firebaseSource, /initializeFirebaseAppCheck\(rootApp\)/);
assert.match(firebaseSource, /initializeFirebaseAppCheck\(app\)/);
assert.match(firebaseSource, /location\.hostname === 'localhost'/);
assert.match(firebaseSource, /location\.hostname === '127\.0\.0\.1'/);
assert.doesNotMatch(firebaseSource, /FIREBASE_APPCHECK_DEBUG_TOKEN\s*=\s*['"]/);
assert.doesNotMatch(functionsSource, /saveResult\(gate\.requestRef, \{ token/);
assert.match(functionsSource, /async function releaseRequest/);
assert.match(functionsSource, /if \(gate\.repeated\) return gate\.result;/);
assert.match(functionsSource, /catch \(error\) \{[\s\S]*?releaseRequest\(gate\.requestRef\)/);
assert.match(functionsSource, /batch\.create\(db\.collection\('auditLogs'\)\.doc\(\), auditRecord/);
assert.match(functionsSource, /batch\.update\(gate\.requestRef, \{ status: 'completed'/);
assert.match(functionsSource, /functionRequests\/\$\{actorUid\}_\$\{action\}_\$\{requestId\}/);
assert.match(functionsSource, /PROCESSING_TTL_MS/);
assert.match(functionsSource, /saved\.data\(\)\.expiresAt/);
assert.match(functionsSource, /const gate = await guardRequest\(actorUid, 'create', requestId\);\n  if \(gate\.repeated\) return gate\.result;[\s\S]*?children\.size/);
assert.match(functionsSource, /async function assertActiveLineage/);
assert.match(functionsSource, /await assertActiveLineage\(target\)/);

console.log('PASS managed account policy and safeguards');
