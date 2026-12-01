import assert from 'node:assert/strict';
import { DEFAULT_QUESTION_RULES, fillQuestionPrompt, parseFill, MANUAL_PASSAGE, blankQuestion, onlyMcq, plainCard, AUTO_STAGES, STAGES, addQuestionsSection, deckFile, flashcardFile, lineKey, oldFlashcardFile, parseQuestions, questionAid, questionsPrompt, questionsSection, renameStageLinks, savedQuestionCount, shownLine, shuffleChoices, sourceLines, usedKeys } from '../src/modules/lesson-builder.js';
import { cardHash } from '../src/modules/card-guide.js';
import { validateCard } from '../src/modules/anki-cards.js';

// Bước 4 đổi tên; nút Soạn bài chỉ chạy tới Dàn ý.
assert.equal(STAGES[3].label, 'Bộ câu hỏi');
assert.deepEqual(AUTO_STAGES.map(stage => stage.id), ['extract', 'normalize', 'outline']);
// File Flashcard cũ vẫn là file đồng bộ của khung sửa bộ thẻ.
assert.equal(flashcardFile('K/Bài'), 'K/Bài/4. Flashcard.md');
assert.equal(oldFlashcardFile('K/Bài'), 'K/Bài/3. Md → Anki.md');
const store = new Map([['myhome-deck-obsidian:d1', 'K/Bài/3. Md → Anki.md']]);
assert.equal(deckFile('d1', { getItem: key => store.get(key) }), 'K/Bài/4. Flashcard.md');
assert.equal(renameStageLinks('[[K/3. Md → Anki|x]]'), '[[K/4. Flashcard|x]]');

// Nguồn: từng dòng, bỏ dòng trống, ghi chú ẩn, thời gian soạn, link Obsidian, (Slide …) và mục Cần lưu tâm.
const md = `# Bài\n- Thời gian soạn: 10:00 28.11.2026\n<!-- ẩn -->\n## I. Đại cương <span class="s">(Slide 2)</span>\n- **[[K/2. Chuẩn hoá#I. A|Neuron]]**: tế bào\n  - Sợi trục\n\n## Cần lưu tâm\n- [ ] Hỏi thầy\n## II. Synapse\n- Khe`;
const lines = sourceLines(md);
assert.deepEqual(lines.map(line => line.text), ['# Bài', '## I. Đại cương', '- **Neuron**: tế bào', '- Sợi trục', '## II. Synapse', '- Khe']);
assert.deepEqual(lines.map(line => line.level), [1, 2, 0, 0, 2, 0]);
assert.equal(lines[3].indent, 1);
assert.equal(shownLine(lines[1]), 'I. Đại cương');
assert.equal(shownLine(lines[2]), '- Neuron: tế bào');
// Mã dòng không phụ thuộc dấu md và khoảng trắng.
assert.equal(lineKey('- **Neuron**: tế bào'), lineKey('Neuron:  tế bào'));
assert.notEqual(lineKey('Neuron'), lineKey('Synapse'));
assert.match(lineKey('x'), /^k[0-9a-f]{8}$/);

// Lời nhắc: đoạn, ý chính, số câu tự cân đối (mỗi ý một thẻ lật + trắc nghiệm), quy tắc câu hỏi rõ ràng, kèm hướng dẫn.
const prompt = questionsPrompt({ info: { course: 'KHTK', lesson: 'B1' }, passage: '- Sợi trục: dẫn xung', focus: 'dẫn xung' });
assert.match(prompt, /- Học phần: KHTK\n- Bài: B1/);
assert.match(prompt, /<doan>\n- Sợi trục: dẫn xung\n<\/doan>/);
assert.match(prompt, /<y-chinh>\ndẫn xung\n<\/y-chinh>/);
assert.match(prompt, /Số câu KHÔNG cố định/);
assert.doesNotMatch(prompt, /tối đa 8|Đúng 4 câu|đúng 2 câu/);
assert.match(prompt, /KHÔNG được sót ý/);
assert.match(prompt, /KHÔNG dùng từ tuyệt đối/);
assert.match(prompt, /KHÔNG dùng dạng chung chung "X là gì\?"/);
assert.match(prompt, /tổng quát đến chi tiết/);
assert.match(prompt, /mỗi câu hỏi ĐÚNG MỘT ý/);
assert.match(prompt, /CHỈ tạo câu trắc nghiệm 4 lựa chọn, KHÔNG tạo thẻ lật/);
assert.doesNotMatch(prompt, /"type":"flip"/);
assert.match(prompt, /KHÔNG nhắc tới nguồn \("theo bài"/);
assert.match(prompt, /DẠNG TỔ HỢP/);
assert.match(prompt, /guide/);
assert.match(prompt, /HỌC LÝ THUYẾT/);
// Không bôi đen: Claude tự chọn ý lý thuyết quan trọng của cả đoạn.
const whole = questionsPrompt({ passage: '- Sợi trục: dẫn xung' });
assert.doesNotMatch(whole, /<y-chinh>/);
assert.match(whole, /Anh không bôi đen ý nào: tự đọc kỹ cả đoạn/);

// Đọc kết quả Claude (có bọc ``` vẫn đọc), bỏ thẻ không hợp lệ.
const raw = '```json\n' + JSON.stringify({ cards: [
  { type: 'flip', front: 'Sợi trục: chức năng?', back: '- Dẫn xung **đi**', guide: '**1. Đề hỏi gì?** a' },
  { type: 'flip', front: '', back: 'x', guide: 'g' },
  { type: 'mcq', question: 'Phần nào dẫn xung đi?', choices: ['Sợi trục', 'Sợi nhánh', 'Thể Nissl', 'Thân'], correct: 0, explanation: 'Vì…', hints: ['h0', 'h1', 'h2', 'h3'], guide: 'g2' }
] }) + '\n```';
const items = parseQuestions(raw);
assert.equal(items.length, 2);
assert.equal(items[0].card.type, 'flip');
assert.equal(items[0].aid.guide, '**1. Đề hỏi gì?** a'); // hướng dẫn giữ định dạng
assert.equal(items[0].card.back, '- Dẫn xung đi'); // câu hỏi bỏ chữ đậm
assert.match(prompt, /không in đậm/);
assert.equal(items[1].card.type, 'mcq');
assert.deepEqual(items[1].card.choices, ['Sợi trục', 'Sợi nhánh', 'Thể Nissl', 'Thân', '']);
assert.throws(() => parseQuestions('không có json'), /Không đọc được/);
assert.throws(() => parseQuestions('{"cards":[]}'), /không trả về câu hỏi hợp lệ/);

// Xáo lựa chọn: đáp án và gợi ý đi theo lựa chọn.
const reversed = shuffleChoices(items[1], () => 0); // Fisher–Yates với random 0 → [1,2,3,0]
assert.equal(reversed.card.choices[reversed.card.correct], 'Sợi trục');
assert.equal(reversed.aid.hints[reversed.card.choices.indexOf('Thể Nissl')], 'h2');
assert.equal(validateCard(reversed.card), '');
assert.equal(shuffleChoices(items[0]).card, items[0].card);

// Bản làm sẵn: mã nội dung theo thẻ lúc lưu, gợi ý theo lựa chọn có chữ.
const aid = questionAid({ deckId: 'c__l__s', card: reversed.card, aid: reversed.aid, uid: 'u1', model: 'claude-sonnet-5-5' });
assert.equal(aid.id, `c__l__s__${reversed.card.id}`);
assert.equal(aid.data.hash, cardHash(reversed.card));
assert.equal(aid.data.hints.length, 4);
assert.deepEqual(aid.data.translations, []);
assert.equal(aid.data.lang, 'vi');
assert.equal(questionAid({ deckId: 'd', card: items[0].card, aid: { guide: '' }, uid: 'u' }), null);
assert.equal(questionAid({ deckId: 'd', card: { ...items[0].card, front: 'Axon function?', back: 'Carries signals' }, aid: { guide: 'x' }, uid: 'u' }), null);

// File "4. Bộ câu hỏi": ghi mã dòng đã dùng ở đầu, mỗi lần Lưu thêm một mục; đếm số câu.
const section = questionsSection({ passage: '- Sợi trục: dẫn xung', focus: 'dẫn xung', cards: [items[0].card, reversed.card] });
assert.match(section, /^## dẫn xung\n\n> - Sợi trục: dẫn xung\n\nÝ chính: dẫn xung\n\n### Thẻ lật: Sợi trục: chức năng\?\n- Dẫn xung đi\n\n### Trắc nghiệm: Phần nào dẫn xung đi\?/);
assert.match(section, /- Sợi trục ✓/);
let file = addQuestionsSection('', ['k00000001'], section);
file = addQuestionsSection(file, ['k00000002', 'k00000001'], section);
assert.deepEqual([...usedKeys(file)], ['k00000001', 'k00000002']);
assert.equal(savedQuestionCount(file), 4);
assert.equal((file.match(/myhome-used/g) || []).length, 1);
assert.equal(usedKeys('').size, 0);
assert.equal(plainCard({ type: 'flip', front: 'A', back: 'Một **mô sinh học**' }).back, 'Một mô sinh học');
assert.deepEqual(plainCard({ type: 'mcq', question: '**Q**', choices: ['**a**', 'b', '', ''], explanation: 'x' }).choices, ['a', 'b', '', '']);
console.log('lesson-builder-questions ok');

// 0.6.8: Claude chỉ tạo trắc nghiệm (lỡ trả thẻ lật thì bỏ); anh tự thêm thẻ trống.
assert.deepEqual(onlyMcq(items).map(item => item.card.type), ['mcq']);
const blankFlip = blankQuestion('flip'), blankMcq = blankQuestion('mcq');
assert.equal(blankFlip.card.type, 'flip');
assert.equal(blankMcq.card.type, 'mcq');
assert.equal(blankMcq.card.choices.length, 5);
assert.notEqual(validateCard(blankMcq.card), ''); // trống thì chưa Lưu được
assert.equal(MANUAL_PASSAGE, 'manual');
const own = questionsSection({ passage: '', focus: '', cards: [{ ...blankFlip.card, front: 'Mặt A', back: 'Mặt B' }] });
assert.equal(own, '## Tự soạn\n\n### Thẻ lật: Mặt A\nMặt B\n');
assert.equal(questionAid({ deckId: 'd', card: { ...blankFlip.card, front: 'Mặt A', back: 'Mặt B' }, aid: blankFlip.aid, uid: 'u' }), null);

// Nút "Tạo": anh ghi câu hỏi, Claude soạn lựa chọn dựa vào Dàn ý + Chuẩn hoá; giữ câu hỏi và lựa chọn anh đã ghi.
{
  const blank = blankQuestion('mcq').card;
  const asked = { ...blank, question: 'Phức hợp vai gồm những xương nào?' };
  const prompt = fillQuestionPrompt({ info: { lesson: 'Vai' }, card: asked, context: { outline: '- Xương: đòn, bả vai <!-- x -->', normalize: 'Chuẩn hoá' } });
  assert.match(prompt, /<cau-hoi>\nPhức hợp vai gồm những xương nào\?\n<\/cau-hoi>/);
  assert.match(prompt, /<dan-y>\n- Xương: đòn, bả vai\n<\/dan-y>/);
  assert.match(prompt, /<chuan-hoa>\nChuẩn hoá\n<\/chuan-hoa>/);
  assert.match(prompt, /dạng liệt kê/);
  assert.match(prompt, /"choices":\[/);
  assert.ok(fillQuestionPrompt({ card: asked, context: { outline: 'x'.repeat(50000), normalize: 'y' } }).length < 40000);
  const reply = JSON.stringify({ choices: ['A **đúng**', 'B', 'C', 'D'], correct: 0, explanation: 'Vì A.', hints: ['h1', 'h2', 'h3', 'h4'], guide: '**1. Đề hỏi gì?**' });
  const out = parseFill(reply, asked);
  assert.equal(out.card.question, asked.question);
  assert.deepEqual(out.card.choices.slice(0, 4), ['A đúng', 'B', 'C', 'D']);
  assert.equal(out.card.correct, 0);
  assert.equal(out.card.explanation, 'Vì A.');
  assert.deepEqual(out.aid.hints, ['h1', 'h2', 'h3', 'h4']);
  assert.equal(out.shuffle, true);
  assert.equal(validateCard(out.card), '');
  // Anh đã ghi 2 lựa chọn và chấm lựa chọn thứ 2 là đúng: giữ nguyên, chỉ thêm cho đủ 4, không xáo.
  const mine = { ...asked, choices: ['X', 'Y', '', '', ''], correct: 1 };
  assert.match(fillQuestionPrompt({ card: mine }), /lựa chọn "Y" là ĐÁP ÁN ĐÚNG/);
  const kept = parseFill(JSON.stringify({ choices: ['X', 'Y', 'Z', 'W'], correct: 0, hints: ['a', 'b', 'c', 'd'] }), mine);
  assert.deepEqual(kept.card.choices.slice(0, 4), ['X', 'Y', 'Z', 'W']);
  assert.equal(kept.card.correct, 1);
  assert.equal(kept.shuffle, false);
  assert.throws(() => parseFill('{"choices":["a","b"]}', asked), /đủ 4/);
  assert.throws(() => parseFill('không có', asked), /Không đọc được/);
  // Thẻ lật: giữ mặt trước, Claude soạn mặt sau.
  const flip = { ...blankQuestion('flip').card, front: 'Khớp thật duy nhất nối đai vai với thân?' };
  assert.match(fillQuestionPrompt({ card: flip }), /<mat-truoc>\nKhớp thật duy nhất nối đai vai với thân\?\n<\/mat-truoc>/);
  const back = parseFill('{"back":"Khớp ức – đòn","guide":"g"}', flip);
  assert.equal(back.card.front, flip.front);
  assert.equal(back.card.back, 'Khớp ức – đòn');
  assert.throws(() => parseFill('{"back":""}', flip), /mặt sau/);
}

// Prompt tự chỉnh (0.6.10): chỉ thay phần "Yêu cầu", vẫn giữ thông tin bài, đoạn, ý chính và dạng JSON.
{
  const base = questionsPrompt({ passage: 'Đoạn', focus: 'Ý' });
  assert.equal(questionsPrompt({ passage: 'Đoạn', focus: 'Ý', rules: '  ' }), base);
  assert.ok(base.includes(`Yêu cầu:\n${DEFAULT_QUESTION_RULES}\n\nChỉ trả về MỘT JSON`));
  const own = questionsPrompt({ passage: 'Đoạn', focus: 'Ý', rules: '- Hỏi thật ngắn' });
  assert.match(own, /Yêu cầu:\n- Hỏi thật ngắn\n\nChỉ trả về MỘT JSON/);
  assert.doesNotMatch(own, /KHÔNG được sót ý/);
  assert.match(own, /<doan>\nĐoạn\n<\/doan>/);
  assert.match(own, /<y-chinh>\nÝ\n<\/y-chinh>/);
  assert.match(own, /\{"cards":\[\{"type":"mcq"/);
}
