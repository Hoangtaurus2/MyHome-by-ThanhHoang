import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const auth = readFileSync(new URL('../src/modules/auth.js', import.meta.url), 'utf8');
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');

assert.match(auth, /GoogleAuthProvider/);
assert.match(auth, /signInWithPopup/);
assert.match(auth, /onAuthStateChanged/);
assert.match(auth, /ensureUserProfile/);
assert.match(auth, /Đang chờ phê duyệt/);
// 0.7.9: không còn màn đăng nhập; Guest bấm nút trên thanh đầu trang mới hiện hộp đăng nhập (guest-login.js).
const guestLogin = readFileSync(new URL('../src/modules/guest-login.js', import.meta.url), 'utf8');
assert.match(guestLogin, /data-google-login>Tiếp tục bằng Google/);
assert.match(guestLogin, /data-guest-later>Để sau/);
assert.match(guestLogin, /await authenticate\(\)/);
assert.doesNotMatch(auth, /renderLogin|mountLogin|data-guest-visit/);
assert.ok(!auth.includes('PASSWORD_HASH'));
assert.ok(!auth.includes('type="password"'));
assert.ok(!auth.includes('myhome-session'));
assert.ok(!auth.includes('myhome-signed-in-accounts'));
assert.ok(!auth.includes('Người nhà mẫu'));
assert.ok(!main.includes('switchAccount'));
assert.ok(!main.includes('renderAccountList'));

console.log('PASS Firebase profile authentication');
