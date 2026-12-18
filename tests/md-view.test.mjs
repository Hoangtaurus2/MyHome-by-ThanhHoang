import assert from 'node:assert/strict';
import { inlineHtml, markdownHtml, hasMath } from '../src/modules/md-view.js';

// Công thức $…$ vẽ bằng KaTeX, không còn chữ thô "\times".
const line = inlineHtml('Tần số từ $3 \\times 10^{16}$ Hz đến $3 \\times 10^{19}$ Hz');
assert.match(line, /class="katex"/);
assert.doesNotMatch(line, /\\times/);
assert.match(line, /Hz đến/);

// Bên nguồn sửa được: công thức là khối không sửa, giữ chữ gốc trong data-raw; chữ đậm thành <strong>.
const edit = inlineHtml('**Tia X** có $10^{-12}$ s', { editable: true });
assert.match(edit, /<strong>Tia X<\/strong>/);
assert.match(edit, /contenteditable="false" data-raw="\$10\^\{-12\}\$"/);

// Không nhận nhầm tiền tệ / dấu $ lẻ; chữ có < > được thoát.
assert.equal(hasMath('giá $5 và $ 6'), false);
assert.equal(inlineHtml('a < b'), 'a &lt; b');

// Cả file: tiêu đề, danh sách lồng, bảng, (Slide N) nhỏ, link Obsidian chỉ giữ nhãn.
const html = markdownHtml(`# Bài
## I. X quang <span style="font-size:0.6em">(Slide 3)</span>
* **Lịch sử:** Röntgen
  * Bước sóng: $0,01 \\text{ nm}$
  * Tần số
* Ý hai

| A | B |
|---|---|
| [[x/y#z|nhãn]] | $\\alpha$ |

$$
E = mc^2
$$`);
assert.match(html, /<h1 data-line="0">Bài<\/h1>/);
assert.match(html, /<span class="md-note" contenteditable="false" data-raw=" &lt;span style=&quot;font-size:0.6em&quot;&gt;\(Slide 3\)&lt;\/span&gt;"> \(Slide 3\)<\/span>/);
assert.match(html, /<ul>\n<li data-line="2"><span class="md-li-text" data-line="2"><strong>Lịch sử:<\/strong> Röntgen<\/span>\n<ul>\n<li data-line="3"><span class="md-li-text" data-line="3">Bước sóng: <span class="md-math" contenteditable="false" data-raw="\$0,01 \\text\{ nm\}\$">/);
assert.match(html, /<li data-line="4"><span class="md-li-text" data-line="4">Tần số<\/span>\n<\/li><\/ul>\n<\/li>\n<li data-line="5"><span class="md-li-text" data-line="5">Ý hai<\/span>\n<\/li><\/ul>/);
assert.match(html, /<th data-cell="7:0">A<\/th>/);
assert.match(html, /<td data-cell="9:0"><span class="md-link" contenteditable="false" data-raw="\[\[x\/y#z\|nhãn\]\]">nhãn<\/span><\/td>/);
assert.match(html, /md-block" contenteditable="false"[\s\S]*katex-display/);
// Dòng thông tin đầu bài: chữ nhỏ xám, không thành gạch đầu dòng.
assert.equal(markdownHtml('- Giảng viên: TS. A\nHọc phần: B'), '<p class="md-meta" data-line="0">Giảng viên: TS. A</p>\n<p class="md-meta" data-line="1">Học phần: B</p>');
console.log('md-view ok');

// Mục con chỉ hiện chữ; mục lớn I, II giữ số.
const heads = markdownHtml('## I. Tia X\n### A. Định nghĩa\n### 1.1. Nguyên lý\n#### a. Cực âm');
assert.match(heads, /<h2 data-line="0">I\. Tia X<\/h2>/);
assert.match(heads, /<h3 data-line="1"><span hidden contenteditable="false" data-raw="A\. "><\/span>Định nghĩa<\/h3>/);
assert.match(heads, /<h3 data-line="2"><span hidden contenteditable="false" data-raw="1\.1\. "><\/span>Nguyên lý<\/h3>/);
assert.match(heads, /<h4 data-line="3"><span hidden contenteditable="false" data-raw="a\. "><\/span>Cực âm<\/h4>/);

// Dàn ý do Claude viết: bỏ A, B, C ở mục; gạch đầu dòng tối đa 2 tầng.
const { tidyOutline } = await import('../src/modules/lesson-builder.js');
assert.equal(tidyOutline('## I. Tia X\n### B. Phân loại\n- Nhóm\n  - Loại 1\n        - Chi tiết'), '## I. Tia X\n### Phân loại\n- Nhóm\n    - Loại 1\n    - Chi tiết');
// Ghi chú ẩn nhiều dòng không làm lệch số dòng.
assert.match(markdownHtml('<!-- a\nb -->\n- Ý'), /<li data-line="2"><span class="md-li-text" data-line="2">Ý/);
console.log('tidyOutline ok');

// 0.6.85: sửa tại chỗ — đọc lại md từ khối đang sửa
import { mdFromEdit } from '../src/modules/md-view.js';
{
  const fake = (name, children = [], raw) => ({ nodeType: 1, nodeName: name, childNodes: children, dataset: raw === undefined ? {} : { raw } });
  const text = value => ({ nodeType: 3, nodeValue: value });
  const node = fake('LI', [fake('STRONG', [text('Đơn vị:')]), text(' Khoa\u00a0KT '), fake('EM', [text('y')]), text(' '), fake('SPAN', [text('x')], '$x^2$')]);
  assert.equal(mdFromEdit(node), '**Đơn vị:** Khoa KT *y* $x^2$');
  // 0.6.86: bôi đậm cả khoảng trắng hai đầu thì dấu ** vẫn sát chữ.
  assert.equal(mdFromEdit(fake('P', [text('a'), fake('STRONG', [text(' đậm ')]), text('b')])), ' a **đậm** b');
  // Một dòng gạch đầu có danh sách con: chỉ đọc chữ của dòng đó.
  assert.equal(mdFromEdit(fake('LI', [fake('SPAN', [text('Cha')]), fake('UL', [fake('LI', [text('Con')])])])), 'Cha');
}
// Khung xem sửa được: công thức riêng dòng vẫn là chip giữ chữ gốc, chữ nghiêng vẽ như khi xem.
assert.match(markdownHtml('Có $$E=mc^2$$ và *nghiêng*'), /<span class="md-math is-display" contenteditable="false" data-raw="\$\$E=mc\^2\$\$">[\s\S]*<em>nghiêng<\/em>/);
console.log('md live ok');

// 0.6.86/0.6.87: thanh định dạng đổi kiểu dòng md.
import { formatLine, indentUnit, bulletMark } from '../src/modules/md-view.js';
{
  const f = formatLine;
  assert.equal(f('Đoạn thường', 'h1'), '# Đoạn thường');
  assert.equal(f('# Tiêu đề', 'h1'), 'Tiêu đề'); // bấm lại cùng cấp → chữ thường
  assert.equal(f('# Tiêu đề', 'h2'), '## Tiêu đề');
  assert.equal(f('### 1.1. Nguyên lý', 'h2'), '## 1.1. Nguyên lý');
  assert.equal(f('1. Định nghĩa', 'h1'), '# 1. Định nghĩa'); // dòng số giữ số
  assert.equal(f('  - Con', 'h3'), '### Con');
  assert.equal(f('- Giảng viên: A', 'h2'), '## Giảng viên: A');
  assert.equal(f('Đoạn', 'bullet'), '- Đoạn');
  assert.equal(f('Đoạn', 'bullet', '  ', '*'), '* Đoạn');
  assert.equal(f('  - Con', 'bullet'), 'Con');
  assert.equal(f('  2. Số', 'bullet'), '  - Số');
  assert.equal(f('## Tiêu đề', 'bullet'), '- Tiêu đề');
  assert.equal(f('- Cha', 'indent'), '  - Cha');
  assert.equal(f('- Cha', 'indent', '    '), '    - Cha');
  assert.equal(f('1. Số', 'indent'), '  1. Số');
  assert.equal(f('Đoạn', 'indent'), '- Đoạn');
  assert.equal(f('## T', 'indent'), '## T');
  assert.equal(f('    - Con', 'outdent'), '  - Con');
  assert.equal(f('- Cha', 'outdent'), 'Cha');
  assert.equal(f('Đoạn', 'outdent'), 'Đoạn');
  assert.equal(f('\t- Con', 'outdent'), '- Con');
  assert.equal(f('* ', 'h1'), '# ');
  assert.equal(f('Phần một', 'h4'), '#### Phần một'); // nút H3 = phần 1, 2, 3
  assert.equal(f('#### Phần', 'h4'), 'Phần');
  assert.equal(indentUnit('- a\n    - b'), '    ');
  assert.equal(indentUnit('- a\n  - b\n    - c'), '  ');
  assert.equal(bulletMark('* a\n* b\n- c'), '*');
}
// Danh sách "thưa" (dòng trống giữa các gạch đầu) vẫn lồng đúng cấp.
assert.match(markdownHtml('- Cha\n\n  - Con\n\n- Cha hai'), /<li data-line="0">[^]*<ul>\n<li data-line="2">[^]*<\/ul>\n<\/li>\n<li data-line="4">/);
console.log('formatLine ok');

// 0.6.88 Enter ở dòng gạch đầu / đánh số: dòng mới cùng cấp ngay dưới, các dòng con thuộc dòng mới, không sinh dòng rỗng thừa.
{
  const { enterItem, enterEmptyItem } = await import('../src/modules/md-view.js');
  const md = ['- **Vận động trị liệu** là các bài tập thể chất nhằm mục đích:', '    - Ngăn ngừa các khiếm khuyết.', '    - Tối ưu hoá sức khoẻ.', '- Chương trình tập'].join('\n');
  // Giữa dòng có con: phần sau dấu nháy thành dòng cùng cấp, con nằm dưới dòng mới.
  assert.equal(enterItem(md, 0, '**Vận động trị liệu** là các bài tập thể chất', 'nhằm mục đích:'),
    ['- **Vận động trị liệu** là các bài tập thể chất', '- nhằm mục đích:', '    - Ngăn ngừa các khiếm khuyết.', '    - Tối ưu hoá sức khoẻ.', '- Chương trình tập'].join('\n'));
  // Cuối dòng có con: dòng mới rỗng cùng cấp, đúng một dòng.
  const end = enterItem(md, 0, '**Vận động trị liệu** là các bài tập thể chất nhằm mục đích:', '').split('\n');
  assert.equal(end.length, 5); assert.equal(end[1], '- '); assert.equal(end[2], '    - Ngăn ngừa các khiếm khuyết.');
  // Dòng con (cấp 2): dòng mới cũng cấp 2.
  assert.equal(enterItem(md, 1, 'Ngăn ngừa', 'các khiếm khuyết.').split('\n')[2], '    - các khiếm khuyết.');
  // Danh sách số: dòng mới +1, các dòng số cùng cấp phía sau +1, dòng con giữ nguyên.
  assert.equal(enterItem(['1. Một hai', '   - con', '2. Ba', '3. Bốn', 'Đoạn', '4. Khác'].join('\n'), 0, 'Một', 'hai'),
    ['1. Một', '2. hai', '   - con', '3. Ba', '4. Bốn', 'Đoạn', '4. Khác'].join('\n'));
  assert.equal(enterItem('Đoạn thường', 0, 'a', 'b'), null);
  // Dòng rỗng: lùi ra một cấp; cấp ngoài cùng thành dòng thường.
  assert.equal(enterEmptyItem('- a\n    - b\n        - ', 2), '- a\n    - b\n    - ');
  assert.equal(enterEmptyItem('- a\n    - ', 1), '- a\n- ');
  assert.equal(enterEmptyItem('- a\n- ', 1), '- a\n');
  assert.equal(enterEmptyItem('1. a\n  2. ', 1, '  '), '1. a\n2. ');
  console.log('enterItem ok');
}

// 0.6.89 Xoá bảng / công thức $$ / đường kẻ trên khung sửa: bỏ dòng md của chúng (trước đây vẽ lại là hiện lại).
{
  const { goneSpanLines, markdownHtml: html } = await import('../src/modules/md-view.js');
  const md = ['Đoạn trước', '| A | B |', '| --- | --- |', '| 1 | 2 |', '| 3 | 4 |', '$$', 'x^2', '$$', '---', 'Đoạn sau'];
  const out = html(md.join('\n'));
  assert.match(out, /class="md-table" data-line="1" data-end="4"/);
  assert.match(out, /class="md-block"[^>]*data-line="5" data-end="7"/);
  assert.match(out, /<hr[^>]*data-line="8" data-end="8"/);
  const spans = [{ start: 1, end: 4, table: true }, { start: 5, end: 7, table: false }, { start: 8, end: 8, table: false }];
  const all = new Map([[1, true], [3, true], [4, true]]);
  const sorted = set => [...set].sort((a, b) => a - b);
  // Không xoá gì: giữ nguyên.
  assert.deepEqual(sorted(goneSpanLines(spans, new Set([1, 5, 8]), all)), []);
  // Xoá cả bảng (khung bảng mất): bỏ 4 dòng kể cả dòng kẻ |---|.
  assert.deepEqual(sorted(goneSpanLines(spans, new Set([5, 8]), new Map([[1, false], [3, false], [4, false]]))), [1, 2, 3, 4]);
  // Khung bảng còn nhưng mất hết ô: cũng bỏ cả bảng.
  assert.deepEqual(sorted(goneSpanLines(spans, new Set([1, 5, 8]), new Map([[1, false], [3, false], [4, false]]))), [1, 2, 3, 4]);
  // Xoá vài hàng: chỉ bỏ hàng đó, giữ tiêu đề và dòng kẻ.
  assert.deepEqual(sorted(goneSpanLines(spans, new Set([1, 5, 8]), new Map([[1, true], [3, false], [4, true]]))), [3]);
  // Xoá công thức $$ (cả 3 dòng) và đường kẻ.
  assert.deepEqual(sorted(goneSpanLines(spans, new Set([1]), all)), [5, 6, 7, 8]);
  console.log('goneSpanLines ok');
}

// 0.6.91 Chữ đỏ (ghi chú của Claude khi Chuẩn hoá): <font color> → khung xem/sửa đỏ, sửa xong ghi lại đúng; Bộ câu hỏi chỉ lấy chữ; Docs giữ màu.
{
  const { inlineHtml: inl, markdownHtml: html, redWrap, RED } = await import('../src/modules/md-view.js');
  const { sourceLines, docHtml } = await import('../src/modules/lesson-builder.js');
  const line = `- Cơ tim ${redWrap('(bổ sung: cần kiểm lại số liệu $x^2$)')} co bóp`;
  assert.match(html(line), /<span class="md-red">\(bổ sung: cần kiểm lại số liệu <span class="md-math/);
  assert.doesNotMatch(html(line), /&lt;font/);
  assert.match(inl('a <font color="#c0392b">b</font>', { live: [] }), /a <span class="md-red">b<\/span>/);
  // Bộ câu hỏi: chữ đỏ giữa dòng thì bỏ thẻ màu, giữ chữ; cả dòng ghi chú đỏ thì bỏ hẳn dòng.
  assert.ok(sourceLines(line).some(item => /Cơ tim \(bổ sung: cần kiểm lại số liệu \$x\^2\$\) co bóp/.test(item.text)));
  assert.ok(!sourceLines(line).some(item => /font/.test(item.text)));
  const noted = sourceLines(`## I. A\n- Ý chính\n- ${redWrap('(Cần kiểm tra: số liệu 70%)')}\n    - ${redWrap('Ghi chú: thuật ngữ')}\n- Ý sau`).map(item => item.text);
  assert.deepEqual(noted, ['## I. A', '- Ý chính', '- Ý sau']);
  // Docs: chữ đỏ.
  assert.match(docHtml(`# Bài\n${line}`), /<span style="color:#c0392b">\(bổ sung/);
  assert.equal(RED, '#c0392b');
  console.log('chữ đỏ ok');
}
