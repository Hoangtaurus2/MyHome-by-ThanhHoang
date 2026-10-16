import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const auth = readFileSync(new URL('../src/modules/auth.js', import.meta.url), 'utf8');
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');

assert.match(auth, /GoogleAuthProvider/);
assert.match(auth, /signInWithPopup/);
assert.match(auth, /onAuthStateChanged/);
assert.match(auth, /ensureUserProfile/);
assert.match(auth, /Đang chờ phê duyệt/);
assert.match(auth, /data-google-login/);
assert.match(auth, /data-guest-visit>Ghé thăm chút thôi/);
assert.match(auth, /mountLogin\(options = \{\}\)/);
assert.match(auth, /options\.onGuestVisit/);
assert.ok(!auth.includes('PASSWORD_HASH'));
assert.ok(!auth.includes('type="password"'));
assert.ok(!auth.includes('myhome-session'));
assert.ok(!auth.includes('myhome-signed-in-accounts'));
assert.ok(!auth.includes('Người nhà mẫu'));
assert.ok(!main.includes('switchAccount'));
assert.ok(!main.includes('renderAccountList'));

console.log('PASS Firebase profile authentication');
