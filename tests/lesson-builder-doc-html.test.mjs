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
// 0.7.0: giống khung Chuẩn hoá trong app — dòng thông tin nhỏ xám không chấm đầu, chương màu nâu, mục bỏ số đầu.
assert.match(html, /<h1 style="[^"]*font-size:20pt[^"]*">SINH LÝ NƠRON<\/h1>/);
assert.match(html, /<p style="[^"]*font-size:10pt;color:#77776f[^"]*">Thời gian soạn: 19:51 07.11.2026<\/p>/);
assert.doesNotMatch(html, /<li[^>]*>Thời gian soạn/);
assert.match(html, /<h2 style="[^"]*color:#ae6248[^"]*">I\. Tổng quan<\/h2>/);
assert.match(html, /<h3 style="[^"]*">Khái niệm&nbsp;&nbsp;&nbsp;<span style="font-size:8pt;font-style:italic[^"]*">\(Slide 3\)<\/span><\/h3>/);
assert.match(html, /<li style="[^"]*">Mạng lưới <b>nơron<\/b><\/li><\/ul><ol [^>]*start="1">/);
assert.match(html, /<th [^>]*>Loại<\/th>/);
assert.match(html, /<td [^>]*>&lt;b&gt;<\/td>/);
assert.doesNotMatch(html, /\|---/);
assert.doesNotMatch(html, /&nbsp;<\/p><h2/); // khoảng cách bằng lề, không chèn dòng trống
// Danh sách lồng đúng cấp theo thụt lề (4 dấu cách hoặc tab), dòng trống giữa hai gạch đầu không cắt danh sách.
{
  const nested = docHtml('- Một\n    - Một a\n\n    - Một b\n\t\t- Sâu\n- Hai');
  assert.match(nested, /<li[^>]*>Một<ul[^>]*><li[^>]*>Một a<\/li><li[^>]*>Một b<ul[^>]*><li[^>]*>Sâu<\/li><\/ul><\/li><\/ul><\/li><li[^>]*>Hai<\/li><\/ul>/);
  assert.match(nested, /font-family:Inter/);
}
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
