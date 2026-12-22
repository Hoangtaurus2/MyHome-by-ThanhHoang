import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

// Firestore bắt buộc App Check: bật ngay sau khi tạo app gốc, trước khi tạo Firestore.
const firebaseSource = read('src/firebase.js');
assert.match(firebaseSource, /initializeApp\(firebaseConfig\);\n(\/\/.*\n)*const rootAppCheck = initializeFirebaseAppCheck\(rootApp\);\nconst sessionStack = \[createSession\(rootApp\)\];/);
assert.doesNotMatch(firebaseSource, /ensureAppCheck/);
console.log('PASS App Check starts before the first Firestore request');

// Firestore lưu bản sao trong trình duyệt cho kết nối gốc (không áp dụng emulator và phiên phụ).
assert.match(firebaseSource, /persistentLocalCache\(\{ tabManager \}\)/);
// iPhone/iPad dùng chế độ một tab (WebKit chậm với khoá nhiều tab), máy khác giữ nhiều tab.
assert.match(firebaseSource, /isAppleMobile\(\) \? persistentSingleTabManager\(\{ forceOwnership: true \}\) : persistentMultipleTabManager\(\)/);
assert.match(firebaseSource, /if \(useEmulators\) return getFirestore\(app\);[\s\S]*if \(app !== rootApp\) return forceLongPolling \? initializeFirestore\(app, \{ experimentalForceLongPolling: true \}\) : getFirestore\(app\);/);
console.log('PASS Firestore offline cache for the root session');

// Chỉ Phòng khách tải sẵn; các trang khác tải code khi mở.
const main = read('src/main.js');
for (const module of ['library', 'study-room', 'admin-users', 'resource-submissions', 'backup-dialog']) {
  assert.match(main, new RegExp(`import\\('\\./modules/${module}\\.js'\\)`), `${module} tải khi cần`);
  assert.doesNotMatch(main, new RegExp(`from '\\./modules/${module}\\.js'`), `${module} không tải sẵn`);
}
assert.match(main, /from '\.\/modules\/living-room\.js'/);
console.log('PASS pages other than the living room load on demand');

// Font Google không chặn vẽ trang; kết nối sẵn tới Firestore và App Check.
const page = read('index.html');
assert.match(page, /media="print" data-web-font/);
assert.match(read('src/main.js'), /webFont\.media = 'all'/);
for (const host of ['firestore.googleapis.com', 'content-firebaseappcheck.googleapis.com', 'www.google.com']) assert.ok(page.includes(`rel="preconnect" href="https://${host}"`), host);
console.log('PASS fonts do not block first paint; Firebase hosts preconnected');

// Font nạp từ HTML với preconnect, không @import trong CSS.
const html = read('index.html');
const css = read('src/styles.css');
assert.match(html, /<link rel="preconnect" href="https:\/\/fonts\.gstatic\.com" crossorigin \/>/);
assert.match(html, /<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com\/css2\?family=Playfair\+Display/);
assert.doesNotMatch(css, /@import/);
console.log('PASS fonts load from HTML with preconnect');

// Ảnh nền đăng nhập lưu ngay trong web, bản nhỏ cho điện thoại.
assert.doesNotMatch(css, /images\.unsplash\.com\/photo-1524758631624/);
assert.match(css, /url\('\.\/assets\/login-story\.webp'\)/);
assert.match(css, /url\('\.\/assets\/login-story-small\.webp'\)/);
assert.ok(existsSync(new URL('../src/assets/login-story.webp', import.meta.url)));
assert.ok(existsSync(new URL('../src/assets/login-story-small.webp', import.meta.url)));
console.log('PASS login background is self-hosted');

// File có mã băm trong tên được nhớ 1 năm; index.html luôn hỏi lại để nhận bản mới ngay.
const hosting = JSON.parse(read('firebase.json')).hosting;
for (const site of hosting) {
  const header = source => site.headers?.find(item => item.source === source)?.headers?.[0];
  assert.deepEqual(header('/assets/**'), { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }, site.target);
  assert.deepEqual(header('{/,/index.html}'), { key: 'Cache-Control', value: 'no-cache' }, site.target);
}
console.log('PASS long cache for hashed assets, no-cache for index.html');

// Không lấy được mã App Check thì báo người dùng thay vì để trang trống.
assert.match(firebaseSource, /onTokenChanged\(rootAppCheck, \(\) => \{\}, callback\)/);
assert.match(read('src/main.js'), /onAppCheckFailure\(\(\) => \{/);
console.log('PASS App Check failure shows a notice');
