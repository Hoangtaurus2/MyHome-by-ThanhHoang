import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isTauriApp } from '../src/modules/tauri-app.js';

// Không có window (Node) và trình duyệt thường: giữ đăng nhập web như cũ.
assert.equal(isTauriApp(), false);
globalThis.window = {};
assert.equal(isTauriApp(), false);
globalThis.window = { __TAURI_INTERNALS__: {} };
assert.equal(isTauriApp(), true);
delete globalThis.window;

const auth = readFileSync(new URL('../src/modules/auth.js', import.meta.url), 'utf8');
assert.match(auth, /if \(isTauriApp\(\)\)[\s\S]*signInWithCredential\(auth, credential\)[\s\S]*signInWithPopup\(auth, provider, signInResolver\)/);

// Thư viện Tauri chỉ được import động; file khoá OAuth và mã App Check không được lên git.
const app = readFileSync(new URL('../src/modules/tauri-app.js', import.meta.url), 'utf8');
assert.doesNotMatch(app, /^import /m);
const gitignore = readFileSync(new URL('../.gitignore', import.meta.url), 'utf8');
assert.match(gitignore, /^src-tauri\/google-oauth-client\.json$/m);
assert.match(gitignore, /^src-tauri\/appcheck-debug-token\.txt$/m);

// Lỗi đổi loại tài khoản phải còn sau khi giao diện vẽ lại.
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
assert.match(main, /accountTypeError = accountSwitchErrorText\(error\)/);
assert.match(main, /accountTypeMessage\.textContent = accountTypeError/);

// Nút Obsidian chỉ hiện với Admin trong app; bản web không tải phần hộp thoại Obsidian.
const library = readFileSync(new URL('../src/modules/library.js', import.meta.url), 'utf8');
assert.match(library, /isAdmin\(\) && isTauriApp\(\)/);
assert.match(main, /obsidianAction = canSwitchTypes && isTauriApp\(\)/);
assert.doesNotMatch(main + library, /^import .*(obsidian-dialog|search-palette)/m);
assert.match(main, /event\.metaKey \|\| event\.ctrlKey/);
assert.match(main, /title="\$\{searchHint\}" aria-label="\$\{searchHint\}"/);
assert.match(main, /\[data-vault-search\]'\)\?\.addEventListener\('click', toggleSearch\)/);

console.log('PASS tauri app detection and sign-in branch');

// Link ngoài trong app mở bằng trình duyệt mặc định, sau khi bộ chặn mở thử link đã chạy.
assert.match(main, /if \(isTauriApp\(\)\) routeExternalLinks\(\);/);
assert.match(app, /a\[target="_blank"\]\[href\][\s\S]*event\.defaultPrevented[\s\S]*openLink\)\(link\.href\)/);

// Icon Slide (và nút Mở Slide khi soạn bài) trong app: mở file Drive đã đồng bộ trên máy trước, không có mới mở web.
assert.match(library, /resource === 'slide' \? ' data-local-file' : ''/);
assert.match(app, /'localFile' in link\.dataset \? openDriveFile : openLink/);
const builder = readFileSync(new URL('../src/modules/lesson-builder-dialog.js', import.meta.url), 'utf8');
assert.match(builder, /\[data-lesson-slide\]'\)\) \{ openDriveFile\(slideUrl\)/);
console.log('PASS slide opens local Drive file first');
