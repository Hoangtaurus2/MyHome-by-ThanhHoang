import assert from 'node:assert/strict';
import { normalizeCard } from '../src/modules/anki-cards.js';
import { CARDS_NOTICE, cardToMarkdown, deckFilePaths, deckToMarkdown, fillLessonNote, safeName, semesterFolder, sessionNotePath } from '../src/modules/obsidian-vault.js';

// Tên thư mục/file an toàn.
assert.equal(safeName('Khớp vai: cơ/gân [phần #1]?'), 'Khớp vai cơ gân phần 1');
assert.equal(safeName('  ..ẩn..  '), 'ẩn');
assert.equal(safeName('../..'), 'Chưa đặt tên');
assert.equal(safeName(''), 'Chưa đặt tên');
assert.equal(safeName('', 'Khác'), 'Khác');
assert.equal(safeName('dòng 1\ndòng 2'), 'dòng 1 dòng 2');
assert.equal(safeName('a'.repeat(200)).length, 80);
assert.equal(safeName('Cơ'.normalize('NFD')), 'Cơ'.normalize('NFC'));

// Giống thư mục Drive của anh: "Học kì IV", giảng viên giữ học hàm.
assert.equal(semesterFolder({ name: 'Học kỳ 4', startDate: '03/09/2026' }), 'Học kì IV');
assert.equal(semesterFolder({ name: 'Học kỳ 11' }), 'Học kì XI');
assert.equal(semesterFolder({ name: '' }), 'Học kì khác');

const session = { semester: { name: 'Học kỳ 4', startDate: '03/09/2026' }, course: { name: 'Giải phẫu chức năng' }, lecturerName: 'ThS. Giảng Viên Nhật', label: 'Buổi 3', date: '2026-10-15', title: 'Khớp vai\nKhớp khuỷu' };
assert.equal(sessionNotePath(session), 'Trần Thanh Hoàng. Hồng Bàng. K25-KP2/Học kì IV/Giải phẫu chức năng/ThS. Giảng Viên Nhật/Docs/Buổi 3 - 15.10.2026/Ghi chú.md');

// Ghi chú buổi: điền đúng phần đầu file, giữ nguyên phần còn lại của mẫu.
const template = '---\nhoc-phan: \ngiang-vien: \nbuoi: \nngay: \nnguon: \nmyhome: \n---\n\n# {{title}}\n\n## Mục tiêu bài\n';
const note = fillLessonNote(template, session);
assert.match(note, /^hoc-phan: "Giải phẫu chức năng"$/m);
assert.match(note, /^giang-vien: "ThS. Giảng Viên Nhật"$/m);
assert.match(note, /^ngay: "2026-10-15"$/m);
assert.match(note, /^nguon: $/m);
assert.match(note, /^myhome: "https:\/\/thanhhoang\.web\.app\/#library"$/m);
assert.match(note, /^# Buổi 3: Khớp vai · Khớp khuỷu$/m);
assert.match(note, /## Mục tiêu bài/);
assert.match(fillLessonNote(null, { ...session, title: '$& "x"' }), /^# Buổi 3: \$& "x"$/m);

// Thẻ lật: giữ định dạng, thụt lề, ảnh thành [ảnh].
const flip = normalizeCard({ id: 'card1', type: 'flip', front: 'Cơ **nhị đầu**\nchi trên', back: 'Gấp ==khuỷu==\n\tNhánh\n\n\t\tSâu\n# Không phải tiêu đề', backImage: 'img_123456' });
assert.equal(cardToMarkdown(flip), '### Cơ **nhị đầu**\n\nchi trên\n\nGấp ==khuỷu==\n  Nhánh\n\n    Sâu\n\\# Không phải tiêu đề\n\n[ảnh]');
assert.equal(cardToMarkdown(normalizeCard({ id: 'card2', type: 'flip', frontImage: 'img_123456', back: 'Sau' })), '### [ảnh]\n\nSau');

const mcq = normalizeCard({ id: 'card3', type: 'mcq', question: 'Câu?', choices: ['a', 'b', 'c', 'd', 'e'], correct: 1, explanation: 'Vì vậy' });
assert.equal(cardToMarkdown(mcq), '### Câu?\n\n- A. a\n- B. b ✓\n- C. c\n- D. d\n- E. e\n\nVì vậy');

const occlusion = normalizeCard({ id: 'card4', type: 'occlusion', title: 'Xương', image: 'img_123456', masks: [{ id: 'm1', x: 1, y: 1, w: 5, h: 5, label: 'Đòn' }] });
assert.equal(cardToMarkdown(occlusion), '### Xương\n\n[ảnh]\n\n- Đòn');

// Cả bộ: có câu đầu file, bỏ thẻ ẩn, kết quả ổn định để chỉ ghi lại khi đổi.
const markdown = deckToMarkdown([flip, normalizeCard({ ...mcq, hidden: true })]);
assert.ok(markdown.startsWith(`${CARDS_NOTICE}\n\n### Cơ`));
assert.doesNotMatch(markdown, /Câu\?/);
assert.equal(markdown, deckToMarkdown([flip]));

// Trùng tên không ghi đè nhau.
const paths = deckFilePaths([
  { id: 'b', title: 'Khớp Vai', courseName: 'GPCN' },
  { id: 'a', title: 'khớp vai\nDòng 2', courseName: 'GPCN' },
  { id: 'c', title: '', number: 2, courseName: '' }
]);
assert.equal(paths.get('a'), 'Thẻ lật/GPCN - khớp vai.md');
assert.equal(paths.get('b'), 'Thẻ lật/GPCN - Khớp Vai (2).md');
assert.equal(paths.get('c'), 'Thẻ lật/Học phần khác - Buổi 2.md');

console.log('PASS obsidian vault names and card markdown');
