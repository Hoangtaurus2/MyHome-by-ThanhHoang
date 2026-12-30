import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { redoMoves, stageFile } from '../src/modules/lesson-builder.js';

// Soạn lại theo slide mới: cất Nội dung + Chuẩn hoá cũ vào thư mục "Bản cũ …" trong thư mục ẩn của bài.
const folder = '.soan-bai/HK/Môn/GV/B1 Bài';
const moves = redoMoves(folder, new Date(2026, 11, 17, 9, 5));
assert.deepEqual(moves, [
  [`${folder}/1. Nội dung.md`, `${folder}/Bản cũ 09h05 17.12.2026/1. Nội dung.md`],
  [stageFile(folder, 'normalize'), `${folder}/Bản cũ 09h05 17.12.2026/2. Chuẩn hoá.md`]
]);
assert.equal(moves[1][0], 'HK/Môn/GV/B1 Bài.md', 'Chuẩn hoá là file thấy được trong Obsidian');

// Chuột phải: mọi nút sửa được của bài học (cả nút trống, Soạn, Obsidian) đều vào sửa.
const library = readFileSync(new URL('../src/modules/library.js', import.meta.url), 'utf8');
for (const attr of ['data-admin-link', 'data-session-link', 'data-lesson-build', 'data-obsidian-session']) {
  assert.match(library.match(/ADMIN_EDIT_SELECTOR = '([^']+)'/)[1], new RegExp(`\\[${attr}\\]`));
}
// 0.7.53: nút Anki chỉ mở Phòng học (mọi vai), sửa thẻ ở Soạn bài › Câu hỏi.
assert.doesNotMatch(library, /data-anki-edit=|openAnkiEditor/);
assert.match(library, /openLessonBuild\(build, \{ redo: true \}\)/);
const dialog = readFileSync(new URL('../src/modules/lesson-builder-dialog.js', import.meta.url), 'utf8');
assert.match(dialog, /if \(redo\) await redoLesson\(\)/);
console.log('PASS lesson admin right-click edit');

// Xoá trắng buổi: nút hiện khi đang sửa tên bài, bấm 2 lần, xoá link + bộ thẻ + tên bài.
assert.match(library, /data-clear-session=/);
assert.match(library, /Bấm lần nữa để xác nhận xoá/);
const clearFn = library.slice(library.indexOf('const clearSession = async'), library.indexOf('const saveSessionTitle = async'));
assert.match(clearFn, /updateDriveLinks/);
assert.match(clearFn, /saveDeck\(deckId, \{ \.\.\.meta, title: '' \}, \[\], 'draft'/);
assert.match(clearFn, /saveAdminPlanTitle\(plan, key, ''\)/);
console.log('PASS clear session');

// Nút Soạn / Obsidian / Audio chưa có nội dung thì viền đứt (is-empty), không sáng.
assert.match(library, /is-build \$\{links\[docsKey\] \? 'is-active' : 'is-empty'\}/);
assert.match(library, /is-obsidian \$\{ready \? 'is-active' : 'is-empty'\}/);
assert.match(library, /resource === 'audio' && !\(admin && editing\)\) return `<button type="button" class="session-resource \$\{tone\} \$\{url \? 'is-active' : 'is-empty'\}"/);
console.log('PASS empty lesson buttons are not lit');
