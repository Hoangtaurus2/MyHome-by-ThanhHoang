import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

// App Mac bật CSP (0.7.4): chỉ chạy code đóng gói sẵn trong app và reCAPTCHA của App Check.
const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const { security } = JSON.parse(read('src-tauri/tauri.conf.json')).app;
assert.equal(security.csp['script-src'], "'self' https://www.google.com https://www.gstatic.com");
assert.equal(security.csp['object-src'], "'none'");
assert.ok(security.csp['frame-src'].includes('https://drive.google.com'), 'Sách giải phẫu đọc PDF Drive trong khung');
assert.ok(security.csp['connect-src'].includes('ipc: http://ipc.localhost'), 'lệnh gọi xuống app Mac');
// Tauri thêm nonce vào style-src thì 'unsafe-inline' mất tác dụng, style="…" trong giao diện sẽ hỏng.
assert.deepEqual(security.dangerousDisableAssetCspModification, ['style-src']);

// CSP chặn lệnh viết thẳng trong HTML (onclick="…"), nên giao diện không được dùng kiểu đó.
const files = [...readdirSync(new URL('src/', root), { recursive: true }).filter(name => name.endsWith('.js')).map(name => `src/${name}`), 'index.html'];
for (const file of files) if (!file.endsWith('changelog.js')) assert.doesNotMatch(read(file), /\son(click|load|error|change|input|submit|key\w+|mouse\w+)=["'\\]/, `${file} có lệnh viết trong HTML`);
console.log('PASS app csp');
