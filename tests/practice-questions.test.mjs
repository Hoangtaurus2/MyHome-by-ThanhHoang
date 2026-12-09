import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cardImage, choiceOrder, fileKind, parsePracticeQuestions, practicePrompt, topicFullLabel, topicKeys, withImage } from '../src/modules/practice-questions.js';

// Mục cha gồm câu của mục con; mục con chỉ có câu của nó.
assert.deepEqual(topicKeys('anatomy'), ['anatomy', 'bone', 'joint', 'muscle', 'nerve']);
assert.deepEqual(topicKeys('bone'), ['bone']);
assert.deepEqual(topicKeys('all'), []);
assert.equal(topicFullLabel('bone'), 'Giải phẫu – Xương');
assert.equal(topicFullLabel('physiology'), 'Sinh lý');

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
const textPrompt = practicePrompt({ topic: 'phys-blood', question: 'Hồng cầu sống bao lâu?', answer: '120 ngày', hasImage: false });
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

// Admin mới thấy nút cài đặt; mục Giải phẫu… không còn chữ "Đang phát triển".
const room = readFileSync(new URL('../src/modules/practice-room.js', import.meta.url), 'utf8');
assert.ok(room.includes("currentEffectiveRole() === 'admin'") && room.includes('data-practice-settings'));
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
assert.deepEqual(quizItems([mcqImg, mcqText, flip], 'phys-blood'), [mcqImg, mcqText]);
assert.deepEqual(quizItems([{ ...mcqImg, hidden: true }, mcqText], 'phys-blood'), [mcqText]); // bộ đã ẩn không ra khi làm bài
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
