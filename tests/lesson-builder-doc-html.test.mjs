import assert from 'node:assert/strict';
import { docHtml } from '../src/modules/lesson-builder.js';

// Bản chuẩn hoá → HTML cho Google Docs: dòng đầu bài tách riêng, (Slide N) nhỏ xám, bảng có khung.
const html = docHtml(`# SINH LÝ NƠRON
- Thời gian soạn: 19:51 07.11.2026
Học phần Khoa học thần kinh
Tiến sĩ Giảng Viên Ly



## I. Tổng quan
### 1. Khái niệm <span style="font-size:0.6em">(Slide 3)</span>
Hệ thần kinh là:
- Mạng lưới **nơron**
1. Mục tiêu một

| Loại | Ví dụ |
|---|---|
| A | <b> |
`);
assert.match(html, /<h1 style="margin:0pt 0 2pt">SINH LÝ NƠRON<\/h1>/);
assert.match(html, /<ul style="margin:0;padding-left:24pt">\n<li style="margin:0">Thời gian soạn: 19:51 07.11.2026<\/li>\n<\/ul>\n<p style="margin:0">Học phần Khoa học thần kinh<\/p>\n<p style="margin:0">Tiến sĩ Giảng Viên Ly<\/p>/);
assert.match(html, /<h3 style="margin:10pt 0 2pt">1\. Khái niệm&nbsp;&nbsp;&nbsp;<span style="font-size:8pt;font-style:italic[^"]*">\(Slide 3\)<\/span><\/h3>/);
assert.match(html, /<li style="margin:0">Mạng lưới <b>nơron<\/b><\/li>\n<\/ul>\n<ol [^>]*>\n<li style="margin:0">Mục tiêu một<\/li>/);
assert.match(html, /<th [^>]*>Loại<\/th>/);
assert.match(html, /<td [^>]*>&lt;b&gt;<\/td>/);
assert.doesNotMatch(html, /\|---/);
// Số dòng trống trước "## I." trong md (ở đây 3) giữ nguyên trong Docs.
assert.match(html, /<p style="margin:0">Tiến sĩ Giảng Viên Ly<\/p>\n(<p style="margin:0">&nbsp;<\/p>\n){3}<h2/);
console.log('lesson-builder-doc-html: ok');
