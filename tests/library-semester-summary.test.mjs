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
assert.match(lecturerModal, /copyField\('name'[\s\S]*copyField\('phone'[\s\S]*copyField\('email'/);
assert.ok(!lecturerModal.includes('class="lecturer-contact"'));
assert.match(lecturerModal, /class="drive-logo"/);
assert.match(lecturerModal, /fill="#00ac47"/);
assert.match(lecturerModal, /fill="#ffba00"/);
assert.match(lecturerModal, /fill="#4285f4"/);
// Ngang tên giảng viên: thư mục chính Drive/Audio/Docs/Anki; từng buổi: link nhanh Slide/Photo/Audio/Doc/Anki.
assert.match(lecturerModal, /resourceItem\('Drive'/);
assert.match(readFileSync(new URL('../src/modules/library.js', import.meta.url), 'utf8'), /SESSION_RESOURCES\.map/);
assert.match(lecturerModal, /lecturerResourceKey/);
assert.match(lecturerModal, /resourceControl\('sources'/);
assert.match(readFileSync(new URL('../src/modules/library.js', import.meta.url), 'utf8'), /function sessionResourceStrip/);
assert.match(lecturerModal, /data-resource-link/);
assert.match(lecturerModal, /const openLink = `<a class="lecturer-resource-item is-active"/);
assert.match(lecturerModal, /target="_blank" rel="noopener noreferrer" aria-label="Mở \$\{name\}"/);
// Admin: link Drive đã gắn có nút bút chì để sửa/thay; người khác chỉ thấy link mở.
assert.match(lecturerModal, /if \(!admin\) return openLink;/);
assert.match(lecturerModal, /class="lecturer-resource-edit" data-resource-link=/);
assert.match(lecturerModal, /data-resource-legacy=/);
assert.match(librarySource, /openStackedLinkEditor\(course, key, label, driveLinks\(\)\[key\] \|\| driveLinks\(\)\[legacyKey\] \|\| '', legacyKey\)/);
assert.match(css, /\.lecturer-resource-edit \{[^}]*position: absolute;/);
// Đầu thẻ giảng viên chỉ còn nút Drive: bỏ Audio/Docs/Anki và nút cài đặt bánh răng.
assert.doesNotMatch(lecturerModal, /data-manage-resources/);
assert.doesNotMatch(lecturerModal, /resourceItem\('(Audio|Docs|Anki)'/);
assert.match(lecturerModal, /resourceItem\(name === 'Sources' \? 'Drive' : name/);
assert.ok(!lecturerModal.includes("resourceItem('Test'"));
assert.ok(!lecturerModal.includes("resourceItem('Exam'"));
// Icon nhanh từng buổi to gấp 1,5 lần (30px -> 45px); điện thoại giãn khoảng cách giữa các buổi.
assert.match(css, /\.session-resource \{[^}]*width: 45px; height: 45px;/);
assert.match(css, /@media \(max-width: 640px\)[^@]*\.lecturer-session \{ padding: 12px 0; \}/);
assert.match(lecturerModal, /aria-disabled="true"/);
assert.ok(!lecturerModal.includes("icon('arrow', 16)"));
// Chỉ còn nút Drive, nằm cùng hàng với thông tin giảng viên (kể cả trên điện thoại).
assert.match(css, /\.lecturer-resource-strip\s*\{[^}]*grid-template-columns:\s*minmax\(58px, auto\)/s);
assert.match(css, /\.drive-logo, \.resource-icon\s*\{[^}]*width:\s*32px;[^}]*height:\s*32px;/s);
assert.match(css, /@media \(max-width: 600px\)[\s\S]*?\.lecturer-drive-row \{[^}]*grid-template-columns: 38px minmax\(0, 1fr\) auto;/s);
assert.match(librarySource, /navigator\.clipboard\.writeText/);
assert.match(librarySource, /Đã copy/);
assert.match(css, /\.lecturer-copy-field\s*\{[^}]*cursor:\s*default;/s);
assert.match(css, /\.lecturer-copy-field:hover[^}]*transform:\s*scale\(var\(--hover-frame\)\)/s);
assert.doesNotMatch(css, /\.lecturer-drive-actions\s*\{[^}]*border-left:\s*1px/s);
assert.match(css, /\.lecturer-copy-toast\s*\{[^}]*position:\s*fixed;/s);
assert.match(librarySource, /toast\.style\.left\s*=\s*`\$\{event\.clientX\}px`/);
assert.match(librarySource, /toast\.style\.top\s*=\s*`\$\{event\.clientY \+ 14\}px`/);
assert.match(librarySource, /toast\.classList\.add\('is-visible'\)/);
assert.match(librarySource, /let active = true/);
assert.match(librarySource, /if \(!active\) return/);
assert.match(librarySource, /active = false/);
assert.match(mainSource, /activeRouteCleanup/);

console.log('PASS library semester summary');

// Thư viện (0.7.65): ô tìm kiếm trên cùng, rồi hai tủ sách, rồi "Chương trình đào tạo", hàng học kỳ / học phần / Tài liệu, các ô học kỳ.
{
  const library = (await import('node:fs')).readFileSync(new URL('../src/modules/library.js', import.meta.url), 'utf8');
  assert.match(library, /<h1 id="library-title" class="sr-only">Thư viện<\/h1>/);
  assert.match(library, /return `\$\{searchBox\(\)\}\s*\$\{booksRow\(\)\}\s*<div class="library-section-heading semester-heading">[\s\S]*?<\/div>\s*<div class="curriculum-summary is-compact">[\s\S]*?\$\{libraryDriveCard\(\)\}\s*<\/div>\s*<div class="semester-grid/, 'thứ tự trang đầu Thư viện');
  console.log('PASS library header and search position');
}

// Thẻ học phần: mỗi giảng viên 1 hàng Tên | SĐT | Email; điện thoại xếp dọc, ô trống ẩn.
assert.match(librarySource, /<small\$\{lecturer\.id \? ` class="lecturer-chip" data-lecturer-photo=[\s\S]*?>\$\{lecturer\.name\}<\/small><small class="lecturer-phone\$\{copyChip\([\s\S]*?<small class="lecturer-mail\$\{copyChip\(lecturer\.email/);
// Bấm SĐT/email/tên không mở thẻ và không bắt đầu kéo đổi thứ tự.
assert.match(librarySource, /\[data-copy-chip\], \[data-lecturer-photo\][\s\S]*?pointerdown', event => event\.stopPropagation\(\)[\s\S]*?event\.stopPropagation\(\);/);
assert.match(css, /\.lecturer-chip:hover \{ transform: scale\(var\(--hover-frame\)\)/);
assert.match(css, /\.semester-course-lecturer-row \{[^}]*grid-template-columns: minmax\(0, 230px\) 112px minmax\(0, 1fr\) auto/);
assert.match(css, /@media \(max-width: 640px\) \{\s*\.semester-course-lecturer-row \{ grid-template-columns: minmax\(0, 1fr\) auto;[\s\S]*?small:empty \{ display: none; \}/);

// Ảnh giảng viên: chỉ hiện tấm ảnh (không khung, không tên/SĐT/email, không nút ×); chưa có ảnh thì báo nhỏ.
const photoFn = librarySource.slice(librarySource.indexOf('let lecturerPhotoView'), librarySource.indexOf('function lecturerDriveList'));
assert.match(photoFn, /class="lecturer-photo-view[\s\S]*?<img class="lecturer-photo"/);
assert.doesNotMatch(photoFn, /admin-dialog|<h2|data-close-photo|lecturer\.email|lecturer\.phone/);
assert.match(photoFn, /root\.addEventListener\('click', closeLecturerPhoto\)/);
assert.match(photoFn, /if \(!photo\) \{ if \(!hover\) chipToast\(event, 'Chưa có ảnh'\); return; \}/);
assert.doesNotMatch(librarySource, /Bấm để xem ảnh giảng viên/);
assert.match(librarySource, /pointerenter[\s\S]*?pointerType !== 'mouse'[\s\S]*?openLecturerPhoto\(lecturer, event, \{ hover: true \}\); \}, 500\)/);
assert.match(librarySource, /pointerleave[\s\S]*?is-hover'\)\) closeLecturerPhoto\(\)/);
