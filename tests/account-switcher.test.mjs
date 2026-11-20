import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { accountInitial, accountSubtitle, ACCOUNT_TYPE_ORDER, testAccountName } from '../src/modules/account-display.js';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

// Chữ trên avatar lấy theo tên gọi
assert.equal(accountInitial({ name: 'Thanh Hoàng', email: 'your-admin@gmail.com', role: 'admin' }), 'H');
assert.equal(accountInitial({ name: 'Mod thử nghiệm', email: '', isManaged: true, role: 'mod' }), 'M');
assert.equal(accountInitial({ name: 'Khách', role: 'guest' }), 'K');
assert.equal(accountInitial({ name: '', email: '' }), '?');

// Dòng dưới tên: Loại tài khoản · mail
assert.equal(accountSubtitle({ role: 'admin', email: 'your-admin@gmail.com' }), 'Admin · your-admin@gmail.com');
assert.equal(accountSubtitle({ role: 'mod', email: '', isManaged: true }), 'Mod · Tài khoản thử nghiệm');
assert.equal(accountSubtitle({ role: 'guest' }), 'Guest · Chỉ xem');
assert.deepEqual(ACCOUNT_TYPE_ORDER, ['admin', 'mod', 'member', 'user', 'guest']);

// Tên tài khoản thử nghiệm theo tên gọi của Admin gốc
const root = { name: 'Thanh Hoàng', email: 'your-admin@gmail.com', role: 'admin' };
assert.equal(testAccountName(root, 'mod'), 'Hoàng Mod');
assert.equal(testAccountName(root, 'member'), 'Hoàng Member');
assert.equal(testAccountName(root, 'user'), 'Hoàng User');
assert.equal(testAccountName({ name: '', email: 'a@b.c' }, 'mod'), 'Admin Mod');

// Không còn hiển thị UID trong menu
const main = read('src/main.js');
assert.doesNotMatch(main, /UID: \$\{/);
assert.doesNotMatch(main, /Đang dùng: \$\{roleLabels\[role\]\}/);
assert.match(main, /escapeHtml\(ACCOUNT_TYPE_LABELS\[role\] \|\| role\)/, 'dưới tên chỉ ghi loại tài khoản');
assert.match(main, /accountInitial\(viewingAccount\)/);
assert.match(main, /data-account-type=/);
assert.match(main, /switchToAccountType\(/);
assert.match(main, /testAccountName\(rootAccount, type\)/);
assert.doesNotMatch(main, /type === role \? '✓' : '›'/, 'không còn mũi tên ở tài khoản không dùng');

// Chuyển loại tài khoản: tài khoản con thật (UID riêng) + Guest là phiên không đăng nhập thật
const auth = read('src/modules/auth.js');
assert.match(auth, /export async function switchToAccountType\(role\)/);
assert.match(auth, /activateGuestFirebaseSession/);
assert.match(auth, /findOrCreateTestChild/);
const firebase = read('src/firebase.js');
assert.match(firebase, /export async function activateGuestFirebaseSession\(\)/);
assert.match(firebase, /guest: true/);
const managed = read('src/modules/managed-accounts.js');
assert.match(managed, /export async function findOrCreateTestChild\(rootUid, role, displayName\)/);
assert.match(managed, /item\.displayName === displayName/);
assert.match(managed, /where\('parentUid', '==', rootUid\)/);

// Database luôn theo phiên đang dùng (không gắn cứng phiên gốc lúc tải trang)
const cloud = read('src/modules/cloud-store.js');
assert.doesNotMatch(cloud, /^const \w+Ref = doc\(db/m);
assert.match(cloud, /const publicLibraryRef = \(\) => doc\(db, 'shared', 'libraryPublic'\)/);

console.log('PASS account switcher and display');
// Nhớ loại tài khoản đang dùng giữa các tab (chỉ lưu tên loại)
assert.match(auth, /myhome-active-account-type:\$\{uid\}/);
assert.match(auth, /writeActiveType\(rootSession\.uid, role\)/);
assert.match(auth, /switchToAccountType\(saved\)/);
assert.doesNotMatch(auth, /localStorage\.setItem\([^)]*token/i);
console.log('PASS remember account type');
