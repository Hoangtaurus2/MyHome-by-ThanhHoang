import assert from 'node:assert/strict';
import { CARDS_SKILL, STAGES, cardsPrompt, documentHeadings, fixOutlineLinks, normalizePrompt, outlinePrompt, stageFile } from '../src/modules/lesson-builder.js';

// Dàn ý là bước 3, cùng thư mục bài.
assert.equal(stageFile('Học kì IV/Bài', 'outline'), 'Học kì IV/Bài/3. Dàn ý.md');
assert.deepEqual(STAGES.map(stage => stage.id), ['extract', 'normalize', 'outline', 'cards']);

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
// Ý con (tiêu đề có mục cha) chỉ để chữ thường, kể cả khi Claude ghi đúng hay sai chữ tiêu đề.
assert.match(result.text, /    - \*\*Khái niệm\*\*: x/);
assert.match(result.text, /    - \*\*Thành phần\*\*: y/);
assert.match(result.text, /    - \*\*Khái niệm \(II\)\*\*/);
assert.match(result.text, /    - \*\*Chất truyền đạt\*\*: Claude/);
assert.match(result.text, /\[\[Kho\/Bài\/2\. Chuẩn hoá md#II\. Synap\|Synap\]\]/);
assert.match(result.text, /\*\*Ma\*\*/);
assert.match(result.text, /\[\[File khác\]\] giữ nguyên/);
assert.equal(result.dropped, 1);
assert.equal(result.kept + result.fixed, 2);
assert.equal(result.plain, 4);

// Lời nhắc: chuẩn hoá chỉ viết file 2; dàn ý gửi bản chuẩn hoá; soạn thẻ đọc dàn ý (bỏ link, giữ nhãn) trước bản chuẩn hoá.
assert.match(normalizePrompt('skill', 'md'), /viết file "2\. Chuẩn hoá"[\s\S]*<skill name="chuan-hoa">/);
// Tổng quan: skill riêng, chỉ gửi bản chuẩn hoá đã bỏ mục Ôn luyện.
const overview = outlinePrompt('---\nname: x\n---\nSKILL', '# BÀI\n\n## I. A\n- a\n\n## Ôn luyện\nCâu 1. Hỏi?\n- Đáp án: x');
assert.match(overview, /<skill name="tong-quan">\nSKILL\n<\/skill>[\s\S]*## I\. A\n- a$/);
assert.doesNotMatch(overview, /Ôn luyện|Câu 1/);
const prompt = cardsPrompt('NỘI DUNG', '- **[[Kho/Bài/2. Chuẩn hoá md#II. Synap|Synap]]**');
assert.ok(prompt.indexOf('<dan-y>') < prompt.indexOf('NỘI DUNG'));
assert.match(prompt, /- \*\*Synap\*\*/);
assert.doesNotMatch(cardsPrompt('NỘI DUNG'), /dan-y/);
// Câu hỏi rõ ràng: cấm dạng "X là gì?", câu hỏi nêu khung ý cần nhớ.
assert.match(cardsPrompt('NỘI DUNG'), /KHÔNG dùng dạng chung chung "X là gì\?"/);
// Có skill soan-the-anki trong kho thì dùng skill (bỏ frontmatter), không thì dùng quy tắc sẵn.
assert.equal(CARDS_SKILL, '_Skill/soan-the-anki/SKILL.md');
const withSkill = cardsPrompt('NỘI DUNG', '', '---\nname: soan-the-anki\n---\nLUẬT SKILL');
assert.match(withSkill, /<skill name="soan-the-anki">\nLUẬT SKILL\n<\/skill>[\s\S]*## Mặt trước thẻ thứ nhất[\s\S]*NỘI DUNG$/);
assert.doesNotMatch(withSkill, /NU-BT-TK-CN/);
console.log('lesson-builder-outline ok');

// Tiêu đề #### có cha là ###; bài dùng "#" cho mục chính thì vẫn nhận đúng.
const deep = documentHeadings('# Bài\n## I. A\n### 1. B\n#### a. C');
assert.equal(deep[2].parent.text, '1. B');
assert.equal(documentHeadings('# I. A\n## 1. B\n# II. C')[1].parent.text, 'I. A');
console.log('lesson-builder-outline deep ok');
