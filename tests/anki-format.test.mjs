import assert from 'node:assert/strict';
import { indentLines, stripFormat, toggleFormat } from '../src/modules/anki-format.js';
import { richText } from '../src/modules/anki-view.js';
import { cardPreview, emptyCard, normalizeCard } from '../src/modules/anki-cards.js';

// Hiển thị: giữ khoảng trắng/thụt lề (pre-wrap), đổi dấu thành định dạng, không cho chèn HTML.
assert.equal(richText(''), '');
assert.equal(richText('- NU: Sụn sườn\n      Mào chậu'), '<span class="rich-text">- NU: Sụn sườn\n      Mào chậu</span>');
assert.equal(richText('**đậm** *nghiêng* __gạch__ ~~bỏ~~ ==sáng=='), '<span class="rich-text"><strong>đậm</strong> <em>nghiêng</em> <u>gạch</u> <s>bỏ</s> <mark>sáng</mark></span>');
assert.equal(richText('***cả hai***'), '<span class="rich-text"><strong><em>cả hai</em></strong></span>');
assert.equal(richText('2 * 3 * 4'), '<span class="rich-text">2 * 3 * 4</span>');
assert.equal(richText('**<img src=x onerror=alert(1)>**'), '<span class="rich-text"><strong>&lt;img src=x onerror=alert(1)&gt;</strong></span>');
assert.equal(richText('**không\nqua dòng**'), '<span class="rich-text">**không\nqua dòng**</span>');
assert.equal(stripFormat('**Cơ** *ngang* bụng'), 'Cơ ngang bụng');
assert.equal(cardPreview({ ...emptyCard('flip'), front: '**Cơ ngang bụng**, NU?' }), 'Cơ ngang bụng, NU?');

// Bật/tắt định dạng cho đoạn chọn.
const apply = (value, start, end, marker) => { const edit = toggleFormat(value, start, end, marker); return { value: value.slice(0, edit.from) + edit.text + value.slice(edit.to), sel: value.slice(0, edit.from) + edit.text + value.slice(edit.to) && [edit.selStart, edit.selEnd] }; };
assert.deepEqual(apply('Cơ delta', 3, 8, '**'), { value: 'Cơ **delta**', sel: [5, 10] });
assert.deepEqual(apply('Cơ **delta**', 5, 10, '**'), { value: 'Cơ delta', sel: [3, 8] });
assert.deepEqual(apply('Cơ **delta**', 3, 12, '**'), { value: 'Cơ delta', sel: [3, 8] });
assert.equal(apply('Cơ **delta**', 5, 10, '*').value, 'Cơ ***delta***');
assert.equal(apply('Cơ ***delta***', 6, 11, '*').value, 'Cơ **delta**');
assert.equal(apply('Cơ **delta**', 3, 12, '*').value, 'Cơ ***delta***');
assert.equal(apply('a\n   b c\n\nd', 0, 11, '__').value, '__a__\n   __b c__\n\n__d__');
assert.deepEqual(apply('ab', 1, 1, '~~'), { value: 'a~~~~b', sel: [3, 3] });

// Tab thụt lề, Shift+Tab bỏ thụt lề.
const indent = (value, start, end, out) => { const edit = indentLines(value, start, end, out); return value.slice(0, edit.from) + edit.text + value.slice(edit.to); };
assert.equal(indent('NU: a', 4, 4), 'NU: \ta');
assert.equal(indent('a\nb', 0, 3), '\ta\n\tb');
assert.equal(indent('\ta\n    b', 1, 7, true), 'a\nb');

// Lưu thẻ: bỏ dòng trống đầu/cuối nhưng giữ thụt lề dòng đầu.
assert.equal(normalizeCard({ ...emptyCard('flip'), front: '\n\n   Thụt lề\n  ', back: 'x' }).front, '   Thụt lề');
console.log('anki-format ok');
