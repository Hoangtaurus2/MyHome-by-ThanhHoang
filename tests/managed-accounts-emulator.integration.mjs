// Kiểm thử đầu-cuối Managed Accounts trên Firebase Emulator (project demo-my-home-local).
// Chạy: npm run test:local-e2e   (tự bật/tắt Auth + Firestore + Functions emulator)
import assert from 'node:assert/strict';
import { deleteApp, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider, connectAuthEmulator, getAuth, inMemoryPersistence,
  setPersistence, signInWithCredential, signInWithCustomToken
} from 'firebase/auth';
import {
  collection, connectFirestoreEmulator, doc, getDoc, getDocs, getFirestore,
  query, runTransaction, serverTimestamp, where
} from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import { createProfileFromGoogleUser } from '../src/modules/access-policy.js';

const projectId = process.env.GCLOUD_PROJECT || 'demo-my-home-local';
assert.ok(projectId.startsWith('demo-'), 'chỉ chạy trên project demo-');
const config = { apiKey: 'demo-api-key', authDomain: `${projectId}.firebaseapp.com`, projectId, appId: '1:000000000000:web:0000000000000000local' };
const BOOTSTRAP_EMAIL = 'your-admin@gmail.com';
let counter = 0;
const rid = action => `${action}_${crypto.randomUUID()}`;

function session(name = `s${counter++}`) {
  const app = initializeApp(config, name);
  const auth = getAuth(app);
  const db = getFirestore(app);
  const functions = getFunctions(app, 'asia-southeast1');
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  connectFunctionsEmulator(functions, '127.0.0.1', 5001);
  const call = (fn, data) => httpsCallable(functions, fn)(data).then(result => result.data);
  return { app, auth, db, call };
}

// Giống src/modules/user-store.js: ensureUserProfile
async function ensureUserProfile(s, user) {
  const ref = doc(s.db, 'users', user.uid);
  return runTransaction(s.db, async tx => {
    const existing = await tx.get(ref);
    if (existing.exists()) return existing.data();
    const profile = createProfileFromGoogleUser(user);
    const bootstrap = user.email?.toLowerCase() === BOOTSTRAP_EMAIL && user.emailVerified
      && user.providerData?.some(p => p.providerId === 'google.com');
    const created = {
      ...profile,
      role: bootstrap ? 'admin' : 'user',
      status: bootstrap ? 'active' : 'pending',
      accountType: bootstrap ? 'staff' : profile.accountType,
      titleCode: bootstrap ? 'administrator' : profile.titleCode,
      title: bootstrap ? 'Quản trị viên' : profile.title,
      createdAt: serverTimestamp(), updatedAt: serverTimestamp()
    };
    tx.set(ref, created);
    return created;
  });
}

async function googleLogin(email, sub) {
  const s = session();
  const idToken = JSON.stringify({ sub, email, email_verified: true, name: email.split('@')[0] });
  const { user } = await signInWithCredential(s.auth, GoogleAuthProvider.credential(idToken));
  const profile = await ensureUserProfile(s, user);
  return { ...s, user, profile };
}

async function managedLogin(parent, targetUid) {
  const { token, uid } = await parent.call('issueManagedAccountToken', { requestId: rid('switch'), targetUid });
  assert.equal(uid, targetUid);
  const s = session();
  await setPersistence(s.auth, inMemoryPersistence);
  const { user } = await signInWithCustomToken(s.auth, token);
  return { ...s, user };
}

const denied = async (promise, code, label) => {
  await assert.rejects(promise, error => String(error.code).endsWith(code), label);
};

// 1. Admin gốc đăng nhập Google (email bootstrap) → admin/active
const admin = await googleLogin(BOOTSTRAP_EMAIL, `admin-${Date.now()}`);
assert.equal(admin.profile.role, 'admin');
assert.equal(admin.profile.status, 'active');
console.log('✓ Admin bootstrap đăng nhập: admin/active');

// 2. Admin tạo Mod, Member, User
const mod = await admin.call('createManagedAccount', { requestId: rid('create'), role: 'mod', displayName: 'Mod thử' });
const member = await admin.call('createManagedAccount', { requestId: rid('create'), role: 'member', displayName: 'Member thử' });
const user = await admin.call('createManagedAccount', { requestId: rid('create'), role: 'user', displayName: 'User thử' });
assert.deepEqual([mod.role, member.role, user.role], ['mod', 'member', 'user']);
assert.equal(mod.parentUid, admin.user.uid);
console.log('✓ Admin tạo được Mod, Member, User');

// 3. Gửi lại cùng requestId → không tạo trùng
const repeatId = rid('create');
const first = await admin.call('createManagedAccount', { requestId: repeatId, role: 'user', displayName: 'Lặp' });
const again = await admin.call('createManagedAccount', { requestId: repeatId, role: 'user', displayName: 'Lặp' });
assert.equal(first.uid, again.uid);
console.log('✓ Gửi lặp cùng requestId không tạo trùng tài khoản');

// 4. Admin không tạo được Admin con
await denied(admin.call('createManagedAccount', { requestId: rid('create'), role: 'admin', displayName: 'X' }), 'permission-denied', 'admin con');
console.log('✓ Không tạo được Admin con');

// 5. Admin thấy danh sách tài khoản con
const children = await getDocs(query(collection(admin.db, 'managedAccounts'), where('parentUid', '==', admin.user.uid)));
assert.ok(children.size >= 4);
console.log(`✓ Admin đọc được ${children.size} tài khoản con`);

// 6. Chuyển sang Mod: UID thật của Mod, quyền của Mod
const modSession = await managedLogin(admin, mod.uid);
assert.equal(modSession.user.uid, mod.uid);
const modProfile = (await getDoc(doc(modSession.db, 'users', mod.uid))).data();
assert.equal(modProfile.role, 'mod');
await denied(getDoc(doc(modSession.db, 'users', admin.user.uid)), 'permission-denied', 'mod đọc hồ sơ admin');
await denied(getDocs(collection(modSession.db, 'users')), 'permission-denied', 'mod liệt kê users');
console.log('✓ Chuyển sang Mod: đúng UID, không đọc được hồ sơ Admin / danh sách users');

// 7. Mod tạo Member, User; không tạo được Mod
const modMember = await modSession.call('createManagedAccount', { requestId: rid('create'), role: 'member', displayName: 'Member của Mod' });
await modSession.call('createManagedAccount', { requestId: rid('create'), role: 'user', displayName: 'User của Mod' });
await denied(modSession.call('createManagedAccount', { requestId: rid('create'), role: 'mod', displayName: 'X' }), 'permission-denied', 'mod tạo mod');
const modChildren = await getDocs(query(collection(modSession.db, 'managedAccounts'), where('parentUid', '==', mod.uid)));
assert.equal(modChildren.size, 2);
console.log('✓ Mod tạo được Member/User, không tạo được Mod, thấy đúng 2 tài khoản con');

// 8. Mod không chuyển sang/vô hiệu hóa tài khoản không thuộc mình
await denied(modSession.call('issueManagedAccountToken', { requestId: rid('switch'), targetUid: user.uid }), 'permission-denied', 'mod chuyển sang user của admin');
await denied(modSession.call('disableManagedAccount', { requestId: rid('disable'), targetUid: member.uid }), 'permission-denied', 'mod vô hiệu member của admin');
console.log('✓ Mod không đụng được tài khoản con của Admin');

// 9. Mod chuyển sang Member của mình (cấp 2)
const memberOfMod = await managedLogin(modSession, modMember.uid);
assert.equal(memberOfMod.user.uid, modMember.uid);
await denied(memberOfMod.call('createManagedAccount', { requestId: rid('create'), role: 'user', displayName: 'X' }), 'permission-denied', 'member tạo con');
console.log('✓ Mod chuyển sang Member của mình; Member không tạo được tài khoản con');

// 10. User không ghi được audit log, không đọc dữ liệu người khác
const userSession = await managedLogin(admin, user.uid);
await denied(getDoc(doc(userSession.db, 'users', mod.uid)), 'permission-denied', 'user đọc hồ sơ mod');
await denied(getDocs(collection(userSession.db, 'auditLogs')), 'permission-denied', 'user đọc toàn bộ audit');
console.log('✓ User không đọc được hồ sơ người khác / audit log');

// 11. Vô hiệu hóa User → không chuyển sang được nữa
const disabled = await admin.call('disableManagedAccount', { requestId: rid('disable'), targetUid: user.uid, reason: 'test' });
assert.equal(disabled.status, 'disabled');
await denied(admin.call('issueManagedAccountToken', { requestId: rid('switch'), targetUid: user.uid }), 'permission-denied', 'chuyển sang user đã vô hiệu');
console.log('✓ Vô hiệu hóa User; không chuyển sang được nữa');

// 12. Vô hiệu hóa Mod → Member của Mod cũng bị khóa (active-lineage)
await admin.call('disableManagedAccount', { requestId: rid('disable'), targetUid: mod.uid, reason: 'test' });
await denied(admin.call('issueManagedAccountToken', { requestId: rid('switch'), targetUid: modMember.uid }), 'permission-denied', 'chuyển sang member khi mod bị khóa');
console.log('✓ Khóa Mod thì nhánh con của Mod cũng không dùng được');

// 13. Tài khoản Google lạ → user/pending, không tạo được tài khoản con
const stranger = await googleLogin('nguoila@example.com', `stranger-${Date.now()}`);
assert.equal(stranger.profile.role, 'user');
assert.equal(stranger.profile.status, 'pending');
await denied(stranger.call('createManagedAccount', { requestId: rid('create'), role: 'user', displayName: 'X' }), 'permission-denied', 'pending tạo con');
console.log('✓ Tài khoản Google mới: user/pending, không tạo được tài khoản con');

for (const s of [admin, modSession, memberOfMod, userSession, stranger]) await deleteApp(s.app);
console.log('\nPASS Managed Accounts end-to-end trên Emulator');
process.exit(0);
