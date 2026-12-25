// Tạo chrome-extension/hiu-collector.js từ src/hiu/collector.js (menu Cập nhật TKB của tiện ích, gửi về web chính thức).
// Chạy: node scripts/build-extension.mjs — mỗi khi sửa collector.js hoặc phần đọc bài ĐRL (src/modules/drl-scan.js).
import { readFileSync, writeFileSync } from 'node:fs';
import { extensionPageSource } from '../src/modules/drl-scan.js';

// Lịch HIU luôn gửi về web chính thức.
export const PRODUCTION_ORIGIN = 'https://thanhhoang.web.app';

export function extensionCollector(source = readFileSync(new URL('../src/hiu/collector.js', import.meta.url), 'utf8')) {
  return `// TỰ TẠO từ src/hiu/collector.js bằng scripts/build-extension.mjs — đừng sửa tay.\n(function(MYHOME_ORIGIN){${source}\n})(${JSON.stringify(PRODUCTION_ORIGIN)});\n`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  writeFileSync(new URL('../chrome-extension/hiu-collector.js', import.meta.url), extensionCollector());
  console.log('Đã tạo chrome-extension/hiu-collector.js');
  // Quét ĐRL: hàm đọc bài trong trang CLB (cùng nguồn với app Mac).
  writeFileSync(new URL('../chrome-extension/drl-page.js', import.meta.url), extensionPageSource());
  console.log('Đã tạo chrome-extension/drl-page.js');
}
