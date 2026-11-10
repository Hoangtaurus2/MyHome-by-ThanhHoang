// Tạo chrome-extension/hiu-collector.js từ src/hiu/collector.js (giống nút dấu trang "Lấy lịch HIU", gửi về web chính thức).
// Chạy: node scripts/build-extension.mjs — mỗi khi sửa collector.js.
import { readFileSync, writeFileSync } from 'node:fs';
import { PRODUCTION_ORIGIN } from '../src/hiu/bookmarklet.js';

export function extensionCollector(source = readFileSync(new URL('../src/hiu/collector.js', import.meta.url), 'utf8')) {
  return `// TỰ TẠO từ src/hiu/collector.js bằng scripts/build-extension.mjs — đừng sửa tay.\n(function(MYHOME_ORIGIN){${source}\n})(${JSON.stringify(PRODUCTION_ORIGIN)});\n`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  writeFileSync(new URL('../chrome-extension/hiu-collector.js', import.meta.url), extensionCollector());
  console.log('Đã tạo chrome-extension/hiu-collector.js');
}
