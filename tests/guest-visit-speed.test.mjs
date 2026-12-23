import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

// 0.7.9: không còn bước bấm "Ghé thăm": chưa đăng nhập là vào thẳng Phòng khách; hộp đăng nhập chỉ hiện khi bấm nút Guest.
const auth = read('src/modules/auth.js');
assert.doesNotMatch(read('src/main.js'), /renderLogin\(\)|data-guest-visit/);
assert.match(read('src/main.js'), /\[data-guest-login\]'\)\?\.addEventListener\('click', \(\) => openGuestLogin\(/);
console.log('PASS guests land in the living room without a welcome screen');

// Khách mở lần đầu (chưa có bản lưu ĐRL): tải sheet ngay, không chờ Firestore.
const living = read('src/modules/living-room.js');
assert.match(living, /if \(!drlCache\) applyDrl\(loadDrlEvents\(\{ force: true \}\)\);\n\s*readDrlScan\(\)/);
console.log('PASS DRL sheet loads in parallel with Firestore on first visit');

// Chế độ gỡ lỗi chỉ bật khi có ?debug=1; không có thì debugMark không làm gì.
globalThis.location = { search: '' };
const { debugMark } = await import('../src/modules/debug-timing.js');
assert.doesNotThrow(() => debugMark('x'));
assert.match(read('src/modules/debug-timing.js'), /\[\?&\]debug=1/);
console.log('PASS debug timing only with ?debug=1');

// Auth khởi động không kèm bộ đăng nhập popup/chuyển trang (iPhone không chờ iframe Google).
const firebaseSource = read('src/firebase.js');
assert.doesNotMatch(firebaseSource, /auth: getAuth\(app\)/);
assert.match(firebaseSource, /initializeAuth\(app, \{ persistence: app === rootApp \? \[indexedDBLocalPersistence, browserLocalPersistence\] : inMemoryPersistence \}\)/);
assert.match(firebaseSource, /getRedirectResult\(sessionStack\[0\]\.auth, browserPopupRedirectResolver\)/);
assert.match(auth, /signInWithPopup\(auth, provider, signInResolver\)/);
assert.match(auth, /if \(!isTauriApp\(\)\) setTimeout\(warmUpSignIn, 300\);/);
console.log('PASS auth starts without waiting for the Google sign-in iframe');

// Khung đăng nhập Google chỉ tải khi vừa quay về từ đăng nhập chuyển trang (iPhone không đứng trang).
assert.match(firebaseSource, /if \(sessionStorage\.getItem\(AUTH_REDIRECT_KEY\) !== '1'\) return;[\s\S]*getRedirectResult/);
assert.match(auth, /sessionStorage\.setItem\(AUTH_REDIRECT_KEY, '1'\);\n\s*await signInWithRedirect\(auth, provider, signInResolver\)/);
console.log('PASS sign-in iframe only loads after a redirect sign-in');

// WebKit (iPhone, Safari, app Mac): Firestore ép long polling (lỗi Safari 26.4+, firebase-js-sdk #9789).
assert.match(firebaseSource, /function isWebKitEngine\(\)/);
assert.match(firebaseSource, /initializeFirestore\(app, \{ experimentalForceLongPolling: true \}\)/);
assert.match(firebaseSource, /forceLongPolling \? \{ experimentalForceLongPolling: true \} : \{\}/);
console.log('PASS Firestore forces long polling on WebKit');

// Việc không cần cho lần vẽ đầu chạy sau khi trang đã hiện.
const mainSource = read('src/main.js');
assert.doesNotMatch(mainSource, /^(startPresence|startCurriculumSync|startCourseOrderSync)\(/m);
assert.match(mainSource, /whenIdle\(\(\) => setTimeout\(startPresence, 3000\)\)/);
assert.match(mainSource, /whenIdle\(\(\) => startCourseOrderSync\(rootDb\)\)/);
console.log('PASS non-essential startup work is deferred');

// Co chữ tên trong ô lịch: không đọc kích thước trong vòng lặp từng 0,25px (mỗi lần buộc tính lại bố cục cả trang,
// ~700 lần mỗi lần vẽ lịch → iPhone đứng ~20 giây).
const livingSource = read('src/modules/living-room.js');
assert.doesNotMatch(livingSource, /while \(span\.scrollWidth > span\.clientWidth/);
assert.match(livingSource, /const fitFontSizes = spans =>/);
console.log('PASS calendar text fitting does not force layout per step');
