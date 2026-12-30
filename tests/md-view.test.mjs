import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inlineHtml, markdownHtml, hasMath, tableCells, tableAt, tableEdit, insertTable, cellMd } from '../src/modules/md-view.js';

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

// 0.7.9 Soạn bài sửa như Google Docs: Backspace / Delete qua chỗ nối hai dòng, bôi đen nhiều dòng (anh báo "Enter cứ dính dấu chấm, xoá cũng dính dòng").
{
  const { backspaceAt, deleteForwardAt, joinLines, enterItem, linePrefix } = await import('../src/modules/md-view.js');
  // Đúng ví dụ trong ảnh: "- **Trọng tâm và chân đế**:" có 2 dòng con, Enter giữa câu rồi Enter ở đầu dòng mới.
  const photo = ['- **Trọng tâm và chân đế**:', '  - Trọng tâm cơ thể: Center of Mass (CoM)', '  - Chân đế: Base of support', 'trọng tâm là điểm cân bằng', '', '> **Hình:** Minh họa'].join('\n');
  const split = enterItem(photo, 0, '**Trọng tâm**', '**và chân đế**:');
  assert.deepEqual(split.split('\n').slice(0, 3), ['- **Trọng tâm**', '- **và chân đế**:', '  - Trọng tâm cơ thể: Center of Mass (CoM)']); // đúng MỘT dòng mới, con theo phần sau
  const blank = enterItem(split, 1, '', '**và chân đế**:'); // Enter ở đầu dòng: một gạch rỗng phía trên (như Google Docs)
  assert.deepEqual(blank.split('\n').slice(0, 3), ['- **Trọng tâm**', '- ', '- **và chân đế**:']);
  // Backspace ở đầu gạch đầu: lần 1 bỏ dấu chấm tại chỗ (không dính lên dòng trên), lần 2 mới nối vào dòng trên.
  const once = backspaceAt(blank, 2);
  assert.equal(once.line, 2); assert.equal(once.md.split('\n')[2], '**và chân đế**:'); assert.equal(once.md.split('\n')[1], '- ');
  const twice = backspaceAt(once.md, 2);
  assert.equal(twice.line, 1); assert.deepEqual(twice.md.split('\n').slice(0, 3), ['- **Trọng tâm**', '- **và chân đế**:', '  - Trọng tâm cơ thể: Center of Mass (CoM)']);
  // Gạch con: lùi một cấp trước.
  assert.deepEqual(backspaceAt('- a\n  - b\n  - c', 2), { md: '- a\n  - b\n- c', line: 2 });
  // Tiêu đề: thành chữ thường; đoạn thường: nối vào cuối dòng chữ phía trên (bỏ dòng trống giữa), đậm liền nhau gộp lại.
  assert.deepEqual(backspaceAt('## Mục\nchữ', 0), { md: 'Mục\nchữ', line: 0 });
  assert.deepEqual(backspaceAt('- **Trọng**\n\n**tâm** nữa', 2), { md: '- **Trọngtâm** nữa', line: 0 });
  assert.equal(backspaceAt('| a | b |\n|---|---|\n| c | d |\nchữ', 3), null); // ngay dưới bảng: không nối vào ô bảng
  assert.equal(backspaceAt('chữ đầu bài', 0), null);
  // Delete ở cuối dòng: nối dòng dưới lên, bỏ dấu chấm / # của dòng dưới, không để lại "- " trong chữ.
  assert.equal(deleteForwardAt('- Có trọng lực\n  - Vô trọng lực\n- c', 0), '- Có trọng lựcVô trọng lực\n- c');
  assert.equal(deleteForwardAt('- **Trọng tâm**\n- \n- và', 0), '- **Trọng tâm**\n- và'); // nối gạch rỗng = bỏ gạch rỗng
  assert.equal(deleteForwardAt('- \n- và', 0), '- và');
  assert.equal(deleteForwardAt('chữ\n## Mục', 0), 'chữMục');
  assert.equal(deleteForwardAt('chữ\n\n| a |', 0), null);
  // Bôi đen nhiều dòng (qua nhiều cấp, qua tiêu đề): còn một dòng, không còn gạch rỗng; dòng con của dòng cuối giữ nguyên.
  const many = ['### Tác động', '- Tất cả các cử động', '- Từ mặt phẳng:', '  - Có trọng lực', '  - Vô trọng lực', '- **Trọng tâm**'].join('\n');
  assert.equal(joinLines(many, 1, 'Tất ', 3, ' trọng lực'), ['### Tác động', '- Tất trọng lực', '  - Vô trọng lực', '- **Trọng tâm**'].join('\n'));
  assert.equal(joinLines(many, 0, 'Tác ', 1, 'cử động'), ['### Tác cử động', '- Từ mặt phẳng:', '  - Có trọng lực', '  - Vô trọng lực', '- **Trọng tâm**'].join('\n'));
  assert.equal(joinLines(many, 1, 'Tất x', 3, ' trọng lực').split('\n')[1], '- Tất x trọng lực'); // gõ đè: giữ dấu cách sau chữ mới
  assert.equal(joinLines(many, 3, 'a', 3, 'b'), null);
  assert.equal(linePrefix('  - chữ'), '  - '); assert.equal(linePrefix('#### 1.1. Mục'), '#### '); assert.equal(linePrefix('> **Hình:**'), '');
  // Dòng gạch / tiêu đề rỗng có <br> để WebKit (app Mac) đặt được dấu nháy, chữ gõ không chạy sang dòng dưới; đọc lại vẫn rỗng.
  assert.match(markdownHtml('- a\n- '), /<li data-line="1"><span class="md-li-text" data-line="1"><br><\/span>/);
  assert.match(markdownHtml('## '), /<h2 data-line="0"><br><\/h2>/);
  console.log('backspace / delete / bôi đen ok');
}
// Khung sửa: Backspace / Delete / gõ đè / Enter trên vùng chọn nhiều dòng đều đi qua md (lesson-builder-dialog.js).
{
  const dialog = readFileSync(new URL('../src/modules/lesson-builder-dialog.js', import.meta.url), 'utf8');
  assert.match(dialog, /if \(event\.key === 'Enter' && !event\.isComposing && !event\.metaKey && !event\.ctrlKey\) \{ event\.preventDefault\(\); if \(cellsClear\(liveBox\) === 'mixed'\) return; liveJoin\(liveBox\); liveEnter\(liveBox\); return; \}/);
  assert.match(dialog, /if \(\(event\.key === 'Backspace' \|\| event\.key === 'Delete'\) && !event\.isComposing\) \{ if \(liveDelete\(liveBox, event\.key === 'Delete'\)\) event\.preventDefault\(\); return; \}/);
  assert.match(dialog, /if \(cleared === 'mixed' \|\| \(!cleared && liveJoin\(liveBox, event\.key\)\)\) event\.preventDefault\(\)/);
  assert.match(dialog, /block\.tagName === 'LI' && !block\.parentElement\?\.closest\('li'\) && isEmptyPart\(tailEl\)\) \{ undoPush\(before\); itemToPara\(block\); return true; \}/);
  console.log('khung sửa ok');
}
// Bảng trong khung Soạn bài (0.7.10): thêm / xoá dòng, cột, chèn bảng, ô có | và xuống dòng. Bảng 3 mặt phẳng trong ảnh anh gửi.
{
  const PLANES = ['### Hệ thống 3 mặt phẳng', '- Có 3 mặt phẳng.', '',
    '| Mặt phẳng | Tên tiếng Anh | Cách chia thân thể |', '|:---|---|---:|',
    '| Mặt phẳng đứng – dọc | Sagittal plane | Chia thân thể thành phần trái – phải |',
    '| Mặt phẳng đứng – ngang | Frontal (coronal) plane | Chia thân thể thành phần trước – sau |',
    '| Mặt phẳng nằm ngang | Transverse plane | Chia thân thể thành phần trên – dưới |', '', '### Tác động trọng lực'].join('\n');
  const tableLines = md => md.split('\n').filter(line => line.startsWith('|'));
  const t = tableAt(PLANES, 5);
  assert.equal(t.start, 3); assert.equal(t.end, 7); assert.equal(t.head, true); assert.equal(t.rows.length, 4); assert.equal(t.width, 3);
  // Thêm dòng dưới: dòng mới đủ 3 cột, dòng kẻ căn lề giữ nguyên, các dòng khác y nguyên; dấu nháy vào ô cùng cột của dòng mới.
  let r = tableEdit(PLANES, 5, 'rowBelow', 1);
  assert.deepEqual(tableLines(r.md), [tableLines(PLANES)[0], '|:---|---|---:|', tableLines(PLANES)[2], '|  |  |  |', ...tableLines(PLANES).slice(3)]);
  assert.equal(r.line, 6); assert.equal(r.col, 1);
  assert.equal(r.md.split('\n').slice(0, 3).join('\n'), PLANES.split('\n').slice(0, 3).join('\n')); // phần khác của bài không đổi
  // Thêm dòng trên dòng tiêu đề: dòng mới làm tiêu đề, dòng kẻ vẫn ngay dưới.
  r = tableEdit(PLANES, 3, 'rowAbove', 0);
  assert.deepEqual(tableLines(r.md).slice(0, 3), ['|  |  |  |', '|:---|---|---:|', '| Mặt phẳng | Tên tiếng Anh | Cách chia thân thể |']);
  // Xoá dòng tiêu đề: dòng kế lên làm tiêu đề.
  r = tableEdit(PLANES, 3, 'delRow', 0);
  assert.deepEqual(tableLines(r.md).slice(0, 2), ['| Mặt phẳng đứng – dọc | Sagittal plane | Chia thân thể thành phần trái – phải |', '|:---|---|---:|']);
  // Thêm cột phải / xoá cột: mọi dòng đủ cột, căn lề cột cũ giữ.
  r = tableEdit(PLANES, 6, 'colRight', 1);
  assert.ok(tableLines(r.md).every(line => tableCells(line).length === 4));
  assert.deepEqual(tableCells(tableLines(r.md)[1]), [':---', '---', '---', '---:']);
  assert.equal(r.col, 2);
  r = tableEdit(PLANES, 6, 'delCol', 1);
  assert.deepEqual(tableLines(r.md).map(line => tableCells(line).length), [2, 2, 2, 2, 2]);
  assert.deepEqual(tableCells(tableLines(r.md)[1]), [':---', '---:']);
  // Xoá cả bảng (hoặc dòng / cột cuối cùng): bỏ bảng, bớt một dòng trống thừa.
  r = tableEdit(PLANES, 5, 'delTable', 0);
  assert.equal(r.md, ['### Hệ thống 3 mặt phẳng', '- Có 3 mặt phẳng.', '', '### Tác động trọng lực'].join('\n'));
  assert.equal(r.line, null);
  const one = '| a |\n|---|\n| b |';
  assert.equal(tableEdit(one, 0, 'delCol', 0).md, '');
  assert.equal(tableEdit(tableEdit('x\n\n| a |\n|---|', 2, 'delRow', 0).md, 0, 'delRow', 0), null); // hàng cuối xoá xong là hết bảng
  assert.equal(tableEdit('x\n\n| a |\n|---|', 2, 'delRow', 0).md, 'x');
  // Chèn bảng 3 × 3 dưới dòng đang đứng: có dòng trống trước và sau, dấu nháy vào ô đầu.
  r = insertTable('a\nb', 0);
  assert.equal(r.md, 'a\n\n|  |  |  |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |\n\nb');
  assert.equal(r.line, 2); assert.equal(r.col, 0);
  assert.equal(insertTable('a', 0).md, 'a\n\n|  |  |  |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |');
  // Ô có dấu | (thoát \|), link [[a|b]], công thức và xuống dòng <br>: tách cột đúng, ghi lại đúng.
  assert.deepEqual(tableCells('| a \\| b | [[x|y]] | $\\|x\\|$ | c |'), ['a \\| b', '[[x|y]]', '$\\|x\\|$', 'c']); // GFM: | trong công thức cũng phải thoát
  assert.equal(cellMd('p|q [[x|y]]\nz'), 'p\\|q [[x|y]]<br>z');
  assert.equal(cellMd('a||b'), 'a\\|\\|b');
  const html = markdownHtml('| a \\| b | c<br>d |\n|---|---|\n|  | x |');
  assert.match(html, /<th data-cell="0:0">a \| b<\/th>/);
  assert.match(html, /<th data-cell="0:1">c<br data-br>d<\/th>/);
  assert.match(html, /<td data-cell="2:0"><br><\/td>/); // ô trống có <br> để WebKit đặt được dấu nháy
  assert.match(markdownHtml(PLANES), /<td data-cell="6:1">Frontal \(coronal\) plane<\/td>/);
  console.log('bảng ok');
}
// Khung sửa: Tab giữa các ô, Enter trong ô, công cụ bảng, chuột phải, dán vào ô (lesson-builder-dialog.js).
{
  const dialog = readFileSync(new URL('../src/modules/lesson-builder-dialog.js', import.meta.url), 'utf8');
  assert.match(dialog, /event\.key === 'Tab' && !event\.isComposing && !event\.metaKey && !event\.ctrlKey && caretCell\(liveBox\)\) \{ event\.preventDefault\(\); cellTab\(/);
  assert.match(dialog, /if \(!back\) tableOp\(box, cell, 'rowBelow', 0\);/);
  assert.match(dialog, /if \(block\.dataset\.cell\) \{ \/\/ Enter trong ô/);
  assert.match(dialog, /\{ key: 'table', label: icon\('table', 18\)/);
  for (const op of ['rowAbove', 'rowBelow', 'colLeft', 'colRight', 'delRow', 'delCol', 'delTable']) assert.match(dialog, new RegExp(`key: '${op}'`));
  assert.match(dialog, /panel\.addEventListener\('contextmenu'/);
  assert.match(dialog, /\[data-fmt="h2"\], \[data-fmt="h3"\], \[data-fmt="h4"\], \[data-fmt="bullet"\], \[data-fmt="outdent"\], \[data-fmt="indent"\]'\)\.forEach\(button => \{ button\.disabled = inCell; \}\)/);
  const docs = readFileSync(new URL('../src/modules/lesson-builder.js', import.meta.url), 'utf8');
  assert.match(docs, /split\(\/\(\?<!\\\\\)\\\|\/\)/); // Google Docs cũng tách ô theo | chưa thoát
  console.log('khung sửa bảng ok');
}

// 0.7.48: ô Giải thích (Bộ câu hỏi) nhận ra md cần vẽ; bảng có <br> trong ô thành xuống dòng, không còn dấu | thô.
{
  const { hasMarkdown, hasTable } = await import('../src/modules/md-view.js');
  const { explanationText } = await import('../src/modules/anki-view.js');
  const explain = 'II. Đặc tính cần đo\n- Đặc tính cần đo là khái niệm.\n| Đặc tính | Chỉ báo | Công cụ |\n| --- | --- | --- |\n| Thăng bằng | Đứng một chân<br>Vươn tay | BBS |';
  assert.equal(hasTable(explain), true);
  assert.equal(hasMarkdown(explain), true);
  assert.equal(hasMarkdown('Chỉ là một câu chữ thường.'), false);
  assert.equal(hasMarkdown('Có **chữ đậm**'), true);
  const view = markdownHtml(explain);
  assert.match(view, /<table>/);
  assert.match(view, /<li[^>]*>/);
  assert.match(view, /Đứng một chân<br data-br>Vươn tay/);
  assert.doesNotMatch(view, /\| ---|&lt;br&gt;/);
  const study = explanationText(explain);
  assert.match(study, /class="md-view"/);
  assert.match(study, /<table>/);
  assert.doesNotMatch(study, /&lt;br&gt;/);
}

// 0.7.49: tiêu đề phần trong Giải thích chỉ in đậm, bỏ số; gạch đầu dòng dưới nó lùi về cấp 1; danh sách đánh số thật giữ nguyên.
{
  const { explainMd } = await import('../src/modules/md-view.js');
  assert.equal(explainMd('1. Lượng giá chủ quan\n  - Ý một\n    - Ý con'), '**Lượng giá chủ quan**\n- Ý một\n  - Ý con');
  assert.equal(explainMd('### 1.1. Tên mục\n- Ý'), '**Tên mục**\n- Ý');
  assert.equal(explainMd('II. Đặc tính cần đo\n- Ý'), '**Đặc tính cần đo**\n- Ý');
  assert.equal(explainMd('1. A\n2. B'), '1. A\n2. B');
  const view = markdownHtml(explainMd('1. Lượng giá chủ quan\n  - Ý một'));
  assert.match(view, /<p[^>]*><strong>Lượng giá chủ quan<\/strong><\/p>/);
  assert.doesNotMatch(view, /<ol/);
}
