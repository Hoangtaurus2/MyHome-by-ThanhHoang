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

// 0.6.75: Google Docs không hiểu LaTeX: công thức $…$ thành chữ thường, số mũ/chỉ số nhỏ (app và Obsidian vẫn vẽ $…$).
{
  const { texHtml } = await import('../src/modules/lesson-builder.js');
  assert.equal(texHtml('36^{\\circ}'), '36°');
  assert.equal(texHtml('\\rightarrow'), '→');
  assert.equal(texHtml('3 \\times 10^{16}'), '3 × 10<sup>16</sup>');
  assert.equal(texHtml('H_2O'), 'H<sub>2</sub>O');
  assert.equal(texHtml('\\frac{a+b}{2}'), '(a+b)/2');
  assert.equal(texHtml('\\text{nhiệt độ} \\ge 37'), 'nhiệt độ ≥ 37');
  const doc = docHtml('- Nhiệt độ da $36^{\\circ}$C, can thiệp $\\rightarrow$ kết quả, giá $5 nghìn và $3');
  assert.match(doc, /Nhiệt độ da 36°C, can thiệp → kết quả/);
  assert.doesNotMatch(doc, /\\\\circ|\\\\rightarrow/);
}
console.log('lesson-builder-doc-html (LaTeX): ok');
