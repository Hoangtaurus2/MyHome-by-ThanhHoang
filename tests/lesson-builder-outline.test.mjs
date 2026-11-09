import assert from 'node:assert/strict';
import { STAGES, cardsPrompt, documentHeadings, fixOutlineLinks, normalizePrompt, outlinePrompt, stageFile } from '../src/modules/lesson-builder.js';

// File 4 nằm cùng thư mục bài, sau 3 file cũ.
assert.equal(stageFile('Học kì IV/Bài', 'outline'), 'Học kì IV/Bài/4. Dàn ý & tổng kết.md');
assert.deepEqual(STAGES.map(stage => stage.id), ['extract', 'normalize', 'cards', 'outline']);

const normalized = `# Neuron
## I. Tổng quan hệ thần kinh
<span style="color:grey">(Slide 3)</span>
### 1. Khái niệm hệ thần kinh
- a
### 2. Thành phần: trung ương và ngoại vi
- b
## II. Synap
### 1. Khái niệm hệ thần kinh
- trùng tên với mục ở phần I
### 2. Chất truyền đạt
- c`;
const headings = documentHeadings(normalized);
assert.equal(headings.length, 6);
assert.equal(headings[2].text, '2. Thành phần trung ương và ngoại vi'); // bỏ dấu ":" như Obsidian
assert.equal(headings[2].parent.text, 'I. Tổng quan hệ thần kinh');

const target = 'Kho/Bài/2. Chuẩn hoá md';
const outline = `### Phần 1
- **[[2. Chuẩn hoá md#I. Tổng quan hệ thần kinh|Tổng quan]]**
    - **[[2. Chuẩn hoá md#I. Tổng quan hệ thần kinh#1. Khái niệm hệ thần kinh|Khái niệm]]**: x
    - **[[2. Chuẩn hoá md#2. Thành phần: trung ương và ngoại vi|Thành phần]]**: y
- **[[2. Chuẩn hoá md#II. Synap|Synap]]**
    - **[[2. Chuẩn hoá md#II. Synap#1. Khái niệm hệ thần kinh|Khái niệm (II)]]**
    - **[[2. Chuẩn hoá md#Chat truyen dat|Chất truyền đạt]]**: Claude ghi sai chữ tiêu đề
    - **[[2. Chuẩn hoá md#Không có mục này|Ma]]**
- [[File khác]] giữ nguyên`;
const result = fixOutlineLinks(outline, normalized, target);
assert.match(result.text, /\[\[Kho\/Bài\/2\. Chuẩn hoá md#I\. Tổng quan hệ thần kinh\|Tổng quan\]\]/);
assert.match(result.text, /\[\[Kho\/Bài\/2\. Chuẩn hoá md#I\. Tổng quan hệ thần kinh#1\. Khái niệm hệ thần kinh\|Khái niệm\]\]/);
assert.match(result.text, /#I\. Tổng quan hệ thần kinh#2\. Thành phần trung ương và ngoại vi\|Thành phần\]\]/);
// Tiêu đề trùng tên: chọn đúng mục nằm dưới phần II.
assert.match(result.text, /#II\. Synap#1\. Khái niệm hệ thần kinh\|Khái niệm \(II\)\]\]/);
// Sai chữ nhưng nhãn khớp tiêu đề → sửa; không khớp gì → chữ thường.
assert.match(result.text, /#II\. Synap#2\. Chất truyền đạt\|Chất truyền đạt\]\]/);
assert.match(result.text, /\*\*Ma\*\*/);
assert.match(result.text, /\[\[File khác\]\] giữ nguyên/);
assert.equal(result.dropped, 1);
assert.equal(result.kept + result.fixed, 6);

// Lời nhắc: chuẩn hoá chỉ viết file 2; dàn ý gửi bản chuẩn hoá; soạn thẻ đọc dàn ý (bỏ link, giữ nhãn) trước bản chuẩn hoá.
assert.match(normalizePrompt('skill', 'md'), /chỉ viết file "2\. Chuẩn hoá md"/);
assert.match(outlinePrompt('---\nname: x\n---\nSKILL', 'BÀI'), /<skill name="chuan-hoa-md">\nSKILL\n<\/skill>[\s\S]*BÀI$/);
const prompt = cardsPrompt('NỘI DUNG', '- **[[Kho/Bài/2. Chuẩn hoá md#II. Synap|Synap]]**');
assert.ok(prompt.indexOf('<dan-y>') < prompt.indexOf('NỘI DUNG'));
assert.match(prompt, /- \*\*Synap\*\*/);
assert.doesNotMatch(cardsPrompt('NỘI DUNG'), /dan-y/);
console.log('lesson-builder-outline ok');

// Tiêu đề #### có cha là ###; bài dùng "#" cho mục chính thì vẫn nhận đúng.
const deep = documentHeadings('# Bài\n## I. A\n### 1. B\n#### a. C');
assert.equal(deep[2].parent.text, '1. B');
assert.equal(documentHeadings('# I. A\n## 1. B\n# II. C')[1].parent.text, 'I. A');
console.log('lesson-builder-outline deep ok');
