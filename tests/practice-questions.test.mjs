import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cardImage, choiceOrder, fileKind, parsePracticeQuestions, practicePrompt, topicFullLabel, topicKeys, withImage } from '../src/modules/practice-questions.js';

// Mục cha gồm câu của mục con; mục con chỉ có câu của nó.
assert.deepEqual(topicKeys('anatomy'), ['anatomy', 'bone', 'joint', 'muscle', 'nerve']);
assert.deepEqual(topicKeys('bone'), ['bone']);
assert.deepEqual(topicKeys('all'), []);
assert.equal(topicFullLabel('bone'), 'Giải phẫu – Xương');
assert.equal(topicFullLabel('anatomy'), 'Giải phẫu');
assert.equal(topicFullLabel('physiology'), ''); // bỏ khỏi Phòng tập 0.7.8

// File thả vào: JPG/PNG/GIF/SVG trình duyệt đọc; HEIC/RAW/PDF nhờ máy Mac đổi; file khác thì không nhận.
assert.equal(fileKind('a.JPG'), 'browser');
assert.equal(fileKind('x.svg'), 'browser');
assert.equal(fileKind('IMG_1.HEIC'), 'convert');
assert.equal(fileKind('scan.pdf'), 'convert');
assert.equal(fileKind('raw.CR3'), 'convert');
assert.equal(fileKind('', 'image/png'), 'browser');
assert.equal(fileKind('a.docx'), '');

// Lời nhắc: có ảnh thì dặn hỏi "đây là gì" và đánh dấu image; chữ thì bám câu hỏi anh đưa.
const imagePrompt = practicePrompt({ topic: 'bone', question: '', answer: 'Xương đòn', hasImage: true });
assert.ok(imagePrompt.includes('Chỉ tạo câu trắc nghiệm') && !imagePrompt.includes('"flip"'));
assert.ok(imagePrompt.includes('ảnh đính kèm') && imagePrompt.includes('"image": true') && imagePrompt.includes('Xương đòn') && imagePrompt.includes('Giải phẫu – Xương'));
const textPrompt = practicePrompt({ topic: 'nerve', question: 'Hồng cầu sống bao lâu?', answer: '120 ngày', hasImage: false });
assert.ok(textPrompt.includes('<cau-hoi>\nHồng cầu sống bao lâu?\n</cau-hoi>') && !textPrompt.includes('ảnh đính kèm'));

// Đọc kết quả: chỉ giữ trắc nghiệm hợp lệ (bỏ thẻ lật, bỏ câu thiếu lựa chọn), bỏ chữ đậm.
const parsed = parsePracticeQuestions('```json\n{"cards":[{"type":"flip","front":"Bỏ","back":"x"},{"type":"mcq","question":"Cấu trúc trong hình là gì?","choices":["**Xương đòn**","Xương vai","Xương cánh tay","Xương ức"],"correct":0,"image":true},{"type":"mcq","question":"Xương đòn thuộc phần nào?","choices":["Chi trên","Chi dưới","Thân mình","Đầu mặt"],"correct":0,"explanation":"Đai vai thuộc chi trên.","image":false},{"type":"mcq","question":"Thiếu","choices":["a","b"],"correct":0}]}\n```');
assert.equal(parsed.length, 2);
assert.equal(parsed[0].withImage, true);
assert.equal(parsed[0].card.choices[0], 'Xương đòn');
assert.equal(parsed[0].card.type, 'mcq');
assert.equal(parsed[1].card.type, 'mcq');
assert.equal(parsed[1].withImage, false);
assert.throws(() => parsePracticeQuestions('không có JSON'), /Không đọc được/);
assert.throws(() => parsePracticeQuestions('{"cards":[]}'), /không trả về câu hỏi/);
assert.throws(() => parsePracticeQuestions('{"cards":[{"type":"flip","front":"a","back":"b"}]}'), /không trả về câu hỏi/);

// Gắn ảnh: trắc nghiệm vào câu hỏi, thẻ lật vào mặt trước.
assert.equal(cardImage(withImage(parsed[0].card, 'img_abc123')), 'img_abc123');
assert.equal(withImage(parsed[1].card, 'img_abc123').image, 'img_abc123');

// Xáo lựa chọn: chỉ các ô có chữ, đủ cả.
assert.deepEqual([...choiceOrder(parsed[1].card)].sort(), [0, 1, 2, 3]);

// Chỉ Admin thấy nút cài đặt (0.7.4), nút ẩn tới khi rê chuột; mục Giải phẫu… không còn chữ "Đang phát triển".
const room = readFileSync(new URL('../src/modules/practice-room.js', import.meta.url), 'utf8');
assert.ok(room.includes("currentEffectiveRole() === 'admin' ? `<button type=\"button\" class=\"icon-btn practice-settings-btn\""));
assert.ok(!room.includes('Đang phát triển.'));
console.log('PASS practice questions');

// Dán từ Finder: lấy file PDF/ảnh; chỉ có tên file thì trả tên để báo kéo thả.
import { pastedFile } from '../src/modules/practice-questions.js';
const pdf = { name: 'Netter-5.pdf', type: 'application/pdf' };
assert.equal(pastedFile({ files: [pdf], items: [], getData: () => 'Netter-5.pdf' }).file, pdf);
assert.equal(pastedFile({ files: [], items: [{ kind: 'file', getAsFile: () => pdf }], getData: () => '' }).file, pdf);
assert.deepEqual(pastedFile({ files: [], items: [], getData: () => 'Netter Anatomy-5.pdf' }), { name: 'Netter Anatomy-5.pdf' });
assert.equal(pastedFile({ files: [], items: [], getData: () => 'Le Fort I: gãy ngang' }), null);
console.log('PASS practice paste');

// Giải phẫu: chỉ trắc nghiệm kèm ảnh; mục khác chỉ cần là trắc nghiệm.
import { quizItems } from '../src/modules/practice-questions.js';
const mcqImg = { card: { type: 'mcq', image: 'img_abcdef1' } }, mcqText = { card: { type: 'mcq', image: '' } }, flip = { card: { type: 'flip', frontImage: 'img_abcdef1' } };
assert.deepEqual(quizItems([mcqImg, mcqText, flip], 'bone'), [mcqImg]);
assert.deepEqual(quizItems([mcqImg, mcqText, flip], 'anatomy'), [mcqImg]);
assert.deepEqual(quizItems([mcqImg, mcqText, flip], 'khac'), [mcqImg, mcqText]);
assert.deepEqual(quizItems([{ ...mcqImg, hidden: true }, mcqText], 'khac'), [mcqText]); // bộ đã ẩn không ra khi làm bài
console.log('PASS practice quiz filter');

// Ảnh Phòng tập nét hơn (0.6.46): cạnh dài 2000px, nhưng chuỗi ảnh vẫn dưới giới hạn 1.000.000 ký tự của luật ankiImages.
import { SHARP_IMAGE, fitSize } from '../src/modules/anki-image.js';
assert.deepEqual(fitSize(4000, 3000, SHARP_IMAGE.maxSide), { width: 2000, height: 1500 });
assert.deepEqual(fitSize(800, 600, SHARP_IMAGE.maxSide), { width: 800, height: 600 });
assert.ok(Math.ceil(SHARP_IMAGE.max * 4 / 3) + 30 < 1000000);
console.log('PASS practice sharp image');

// Prompt anh tự sửa (0.6.47): điền {mon} {cau_hoi} {dap_an}; lỡ xoá chỗ đáp án thì vẫn gửi kèm; luôn có định dạng JSON; không xin giải thích.
import { DEFAULT_PROMPT, PRACTICE_FORMAT } from '../src/modules/practice-questions.js';
assert.ok(!PRACTICE_FORMAT.includes('explanation') && DEFAULT_PROMPT.includes('Không viết giải thích'));
const custom = practicePrompt({ topic: 'bone', question: 'Hỏi gì?', answer: 'Xương đòn', template: 'Môn {mon}. {cau_hoi}' });
assert.ok(custom.startsWith('Môn Giải phẫu – Xương. Phần "Câu hỏi"') && custom.includes('<dap-an>\nXương đòn\n</dap-an>') && custom.endsWith(PRACTICE_FORMAT));
assert.equal(practicePrompt({ topic: 'bone', answer: 'x', template: '  ' }), practicePrompt({ topic: 'bone', answer: 'x' }));
assert.equal(parsePracticeQuestions('{"cards":[{"type":"mcq","question":"Q?","choices":["a","b","c","d"],"correct":1,"explanation":"bỏ"}]}')[0].card.explanation, '');
console.log('PASS practice custom prompt');

// Lựa chọn song ngữ (câu Netter 2026-12-09): tách nhóm ngoặc cuối.
{
  const { splitBilingual } = await import('../src/modules/practice-questions.js');
  assert.deepEqual(splitBilingual('Xương mũi (Nasal bone)'), { vi: 'Xương mũi', en: 'Nasal bone' });
  assert.deepEqual(splitBilingual('Thần kinh ròng rọc (IV) (Trochlear nerve (IV))'), { vi: 'Thần kinh ròng rọc (IV)', en: 'Trochlear nerve (IV)' });
  assert.equal(splitBilingual('Xương mũi'), null);
  assert.equal(splitBilingual('(Nasal bone)'), null);
  assert.equal(splitBilingual(''), null);
}

// Bộ thẻ → Chương: đọc từ mã câu, đếm theo chương, lọc theo chương đã tick.
import { deckChapters, pickQuestions, questionSource, chapterName } from '../src/modules/practice-questions.js';
{
  assert.deepEqual(questionSource('pq_netter2x5n3'), { deck: 'netter', chapter: 2 });
  assert.deepEqual(questionSource('pq_netter12x1n1'), { deck: 'netter', chapter: 12 });
  assert.deepEqual(questionSource('pq_grays3x1n4'), { deck: 'grays', chapter: 3 });
  assert.equal(questionSource('pq_3J7WMUq5ZPh9PT'), null);
  assert.equal(questionSource('pq_abc1x2'), null);
  assert.equal(chapterName('netter', 4), 'Bụng');
  assert.equal(chapterName('grays', 2), 'Lưng');
  assert.equal(chapterName('grays', 12), 'Chương 12');
  const list = ['pq_netter1x1n1', 'pq_netter1x1n2', 'pq_netter2x1n1', 'pq_netter4x3n1', 'pq_grays1x1n1', 'pq_XyZ12345'].map(id => ({ id }));
  assert.deepEqual(deckChapters(list), { netter: { 1: 2, 2: 1, 4: 1 }, grays: { 1: 1 }, other: { 0: 1 } });
  assert.deepEqual(Object.keys(deckChapters([{ id: 'pq_x1' }, { id: 'pq_grays1x1n1' }, { id: 'pq_netter1x1n1' }])), ['netter', 'grays', 'other']);
  assert.deepEqual(pickQuestions(list, 'netter', [2, 4]).map(item => item.id), ['pq_netter2x1n1', 'pq_netter4x3n1']);
  assert.deepEqual(pickQuestions(list, 'netter', []), []);
  assert.deepEqual(pickQuestions(list, 'other', [0]).map(item => item.id), ['pq_XyZ12345']);
}
