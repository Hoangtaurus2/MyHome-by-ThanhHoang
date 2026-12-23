// Chỉ nhận tài khoản Gmail khi đăng kí mới (0.7.4): hàm kiểm email, web đăng xuất kèm câu báo, luật Firestore chặn.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GMAIL_ONLY_MESSAGE, isGmailAddress } from '../src/modules/access-policy.js';

assert.equal(isGmailAddress('ban.hoc@gmail.com'), true);
assert.equal(isGmailAddress('Ban.Hoc@GMAIL.COM'), true);
assert.equal(isGmailAddress(' a@gmail.com '), true);
for (const email of ['', 'a@hiu.vn', 'a@googlemail.com', 'a@gmail.com.vn', 'a@sub.gmail.com', 'a@b@gmail.com', '@gmail.com', 'a gmail.com']) {
  assert.equal(isGmailAddress(email), false, email);
}
assert.equal(GMAIL_ONLY_MESSAGE, 'My Home chỉ hỗ trợ đăng nhập bằng tài khoản Gmail (@gmail.com).');

const store = readFileSync(new URL('../src/modules/user-store.js', import.meta.url), 'utf8');
// Hồ sơ đã có trả về trước, rồi mới kiểm Gmail: tài khoản cũ không bị ảnh hưởng.
assert.ok(store.indexOf('if (existing.exists()) return existing.data();') < store.indexOf('isGmailAddress(user.email)'));
const auth = readFileSync(new URL('../src/modules/auth.js', import.meta.url), 'utf8');
assert.match(auth, /myhome\/gmail-only/);
assert.match(auth, /await signOut\(auth\)/);
assert.match(auth, /export const takeLoginNotice = \(\) =>/);
const mainSource = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
assert.match(mainSource, /const notice = guestVisit \? takeLoginNotice\(\) : '';\n\s*if \(notice && !document\.querySelector\('\[data-guest-login-dialog\]'\)\) openGuestLogin\(\{ notice, infoHtml: guestInfoHtml\(\) \}\);/);
assert.match(readFileSync(new URL('../src/modules/guest-login.js', import.meta.url), 'utf8'), /Chỉ hỗ trợ tài khoản Gmail \(@gmail\.com\)\./);
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
assert.match(rules, /allow create: if signedIn\(\) && request\.auth\.uid == uid && validProfile\(\) && signsUpWithGmail\(\)/);
assert.match(rules, /email\.lower\(\)\.matches\('\^\[\^@\]\+@gmail\[\.\]com\$'\)/);
console.log('PASS gmail-only');
