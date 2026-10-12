import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
globalThis.localStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {}
};
globalThis.sessionStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {}
};

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
assert.match(css, /\.semester-course-item\s*\{[^}]*min-height:\s*0/s);
assert.match(css, /\.semester-course-link\s*\{[^}]*min-height:\s*0/s);
assert.ok(!css.includes('.semester-course-item, .semester-course-link { min-height: 68px; }'));
assert.match(css, /@media \(max-width: 900px\)[\s\S]*?\.semester-drive-grid\s*\{\s*grid-template-columns:\s*1fr;\s*\}/);

const librarySource = readFileSync(new URL('../src/modules/library.js', import.meta.url), 'utf8');
const mainSource = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const lecturerModal = librarySource.match(/function lecturerDriveList\(course\)[\s\S]*?\n}\n\nfunction lecturerSettings/)?.[0] || '';
assert.match(lecturerModal, /<h2 id="lecturer-drive-title">\$\{escapeAttribute\(course\.name\)\}<\/h2>/);
assert.ok(!lecturerModal.includes('Google Drive bài tập'));
assert.ok(!lecturerModal.includes('>Chọn giảng viên<'));
assert.match(lecturerModal, /<header><div><h2 id="lecturer-drive-title">\$\{escapeAttribute\(course\.name\)\}<\/h2><\/div><button/);
assert.ok(!lecturerModal.includes('<p>${course.code} · ${course.name}</p>'));
assert.match(librarySource, /let active = true/);
assert.match(librarySource, /if \(!active\) return/);
assert.match(librarySource, /active = false/);
assert.match(mainSource, /activeRouteCleanup/);

console.log('PASS library semester summary');
