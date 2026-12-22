import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { MAP_FILE, TASKS, buildMap, exportsOf, purposeOf } from '../scripts/ban-do-code.mjs';

// Bản đồ code phải khớp code hiện tại, để không dẫn nhầm chỗ.
const root = new URL('../', import.meta.url);
for (const [task, files] of TASKS) for (const file of files) assert.ok(existsSync(new URL(file, root)), `Mục "${task}" trỏ tới file không còn: ${file}`);
const map = buildMap();
assert.ok(readFileSync(new URL(MAP_FILE, root), 'utf8') === map, 'Bản đồ code đã cũ: chạy npm run map');
for (const line of map.split('\n')) assert.ok(!/^\*\*.+\*\*: $/.test(line), `Thiếu dòng chú thích đầu file: ${line}`);
assert.equal(purposeOf('// Việc A.\n// Thêm.\nimport x;'), 'Việc A. Thêm.');
assert.deepEqual(exportsOf('export const a = 1;\nexport async function b() {}\nexport { c as d };', 'x.js'), ['a', 'b', 'd']);
console.log('PASS ban do code');
