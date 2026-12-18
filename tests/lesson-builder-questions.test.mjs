import assert from 'node:assert/strict';
import { splitChapters, flipQuestionsPrompt, DEFAULT_FLIP_RULES, FLIP_FORMAT, QUESTION_FORMAT, DEFAULT_QUESTION_RULES, fillQuestionPrompt, parseFill, MANUAL_PASSAGE, blankQuestion, onlyMcq, plainCard, AUTO_STAGES, STAGES, addQuestionsSection, deckFile, flashcardFile, lineKey, oldFlashcardFile, parseQuestions, questionAid, questionsPrompt, questionsSection, renameStageLinks, savedQuestionCount, shownLine, shuffleChoices, sourceLines, usedKeys } from '../src/modules/lesson-builder.js';
import { cardHash } from '../src/modules/card-guide.js';
import { validateCard } from '../src/modules/anki-cards.js';

// Bước 4 đổi tên; nút Soạn bài chỉ chạy tới Dàn ý.
assert.equal(STAGES[2].label, 'Bộ câu hỏi');
assert.deepEqual(AUTO_STAGES.map(stage => stage.id), ['extract', 'normalize']);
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
// 0.6.11: prompt viết kiểu chỉ dẫn (anh chốt), chỉ câu hỏi, không hints/guide.
// 0.6.78: prompt v2.1 (anh chốt): nguyên tắc nền, phân rã ý, ma trận 3 bậc có câu chuỗi trình tự.
assert.match(prompt, /bao quát toàn bộ ý chính/);
assert.match(prompt, /từ tổng quát đến chi tiết/);
assert.match(prompt, /đọc riêng vẫn đủ chủ ngữ, vị ngữ/);
assert.match(prompt, /sai chính tả hoặc thuật ngữ chưa chuẩn thì sửa cho đúng/);
assert.match(prompt, /Liệt kê tổ hợp: dùng khi nội dung có từ 3 đặc điểm trở lên/);
assert.match(prompt, /Chỉ dùng kiến thức có trong nội dung được cung cấp/);
assert.match(prompt, /tránh "Tất cả các phương án trên"/);
assert.match(prompt, /explanation/);
assert.doesNotMatch(prompt, /"type":"flip"/);
assert.doesNotMatch(prompt, /hints|guide/);
assert.doesNotMatch(DEFAULT_QUESTION_RULES, /KHÔNG/);
// Không có ý chính riêng (vd soạn theo chương): soạn cho toàn bộ đoạn.
const whole = questionsPrompt({ passage: '- Sợi trục: dẫn xung' });
assert.doesNotMatch(whole, /<y-chinh>/);
assert.match(whole, /Soạn cho toàn bộ nội dung của đoạn trên/);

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
const noTags = text => text.replace(/<!-- myhome-card: [^>]*-->\n/g, '');
assert.match(noTags(section), /^## dẫn xung\n\n> - Sợi trục: dẫn xung\n\nÝ chính: dẫn xung\n\n### Thẻ lật: Sợi trục: chức năng\?\n- Dẫn xung đi\n\n### Trắc nghiệm: Phần nào dẫn xung đi\?/);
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
assert.equal(noTags(own), '## Tự soạn\n\n### Thẻ lật: Mặt A\nMặt B\n');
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
  assert.doesNotMatch(prompt, /hints|guide/);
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
  assert.ok(base.includes(`Yêu cầu:\n${DEFAULT_QUESTION_RULES}\n\nexplanation gồm 3 phần`)); // 0.6.91: quy tắc Căn cứ đứng trước JSON
  const own = questionsPrompt({ passage: 'Đoạn', focus: 'Ý', rules: '- Hỏi thật ngắn' });
  assert.match(own, /Yêu cầu:\n- Hỏi thật ngắn\n\nexplanation gồm 3 phần[\s\S]*Chỉ trả về MỘT JSON/);
  assert.doesNotMatch(own, /KHÔNG được sót ý/);
  assert.match(own, /<doan>\nĐoạn\n<\/doan>/);
  assert.match(own, /<y-chinh>\nÝ\n<\/y-chinh>/);
  assert.match(own, /\{"cards":\[\{"type":"mcq"/);
}

// Dòng định dạng (0.6.11): khung Prompt hiện đúng dòng app ghép vào cuối.
assert.ok(questionsPrompt({ rules: '- X' }).endsWith(`\n\n${QUESTION_FORMAT}`));
assert.match(QUESTION_FORMAT, /^explanation gồm 3 phần[\s\S]*\n\nChỉ trả về MỘT JSON/);

// Soạn theo chương (0.6.11): vùng chọn nhiều chương thì chia theo tiêu đề cấp cao nhất xuất hiện từ 2 lần.
{
  const all = sourceLines('# Cơ\n## I. Đại cương\n- a\n### A. Định nghĩa\n- b\n## II. Đơn vị vận động\n- c\n## III. Co cơ\n- d');
  const chapters = splitChapters(all);
  assert.deepEqual(chapters.map(item => item.title), ['I. Đại cương', 'II. Đơn vị vận động', 'III. Co cơ']);
  assert.deepEqual(chapters[0].lines.map(line => line.text), ['# Cơ', '## I. Đại cương', '- a', '### A. Định nghĩa', '- b']);
  assert.deepEqual(chapters[2].lines.map(line => line.text), ['## III. Co cơ', '- d']);
  // Bôi đen một chương (có nhiều mục con) thì soạn một lần, không chia theo mục con.
  const one = all.slice(1, 5);
  assert.equal(splitChapters(one, all).length, 1);
  assert.equal(splitChapters(all.slice(5), all).length, 2);
  const plain = sourceLines('- a\n- b');
  assert.equal(splitChapters(plain).length, 1);
  assert.equal(splitChapters(plain)[0].lines.length, 2);
  // Lời nhắc nêu các chương trong vùng chọn và chương đang soạn.
  const scoped = questionsPrompt({ passage: '- c', chapters: ['I. A', 'II. B'], current: 'II. B' });
  assert.match(scoped, /Anh chọn 2 chương để soạn lần lượt:\n1\. I\. A\n2\. II\. B\nLần này soạn cho chương: II\. B/);
  assert.doesNotMatch(questionsPrompt({ passage: '- c' }), /soạn lần lượt/);
  // Thẻ lật từ vùng bôi đen.
  const flip = flipQuestionsPrompt({ info: { lesson: 'Cơ' }, passage: '- a', focus: 'a' });
  assert.ok(flip.includes(DEFAULT_FLIP_RULES));
  assert.ok(flip.endsWith(FLIP_FORMAT));
  assert.match(flip, /<y-chinh>\na\n<\/y-chinh>/);
  assert.doesNotMatch(DEFAULT_FLIP_RULES, /KHÔNG|không/);
  const flips = parseQuestions('{"cards":[{"type":"flip","front":"Cơ là gì?","back":"Mô co rút"}]}');
  assert.equal(flips[0].card.type, 'flip');
  // Giải thích: khái niệm + từng lựa chọn.
  assert.match(DEFAULT_QUESTION_RULES, /lân cận trong cùng bài/);
  assert.match(DEFAULT_QUESTION_RULES, /mỗi mệnh đề là câu trọn vẹn nhắc lại chủ ngữ/);
  assert.match(DEFAULT_QUESTION_RULES, /chỉ lấy đúng, đủ căn cứ của đáp án đúng/);
}

// Phòng học (0.6.12): nhận xét "(n) ✓/✗ lý do" hiện ngay cạnh mệnh đề khi lật; Giải thích chỉ còn định nghĩa nguyên văn.
{
  const { explanationText, richText, splitVerdicts } = await import('../src/modules/anki-view.js');
  assert.equal(explanationText('Vì A.'), richText('Vì A.'));
  assert.equal(explanationText(''), '');
  const explanation = '(1) ✓\n(2) [✓]\n(3) ✓\n(4) ✗ đây là mô thần kinh\nKhái niệm cơ\nCơ là:\n- Một mô sinh học\n- Một cơ quan';
  const parts = splitVerdicts(explanation);
  assert.equal(parts.statements.size, 4);
  assert.deepEqual(parts.statements.get(4), { ok: false, note: 'đây là mô thần kinh' });
  assert.equal(parts.rest, 'Khái niệm cơ\nCơ là:\n- Một mô sinh học\n- Một cơ quan');
  // Định nghĩa có gạch đầu dòng hiện bình thường (không mờ).
  assert.equal(explanationText(explanation), richText(parts.rest));
  // 0.6.18: không hiện nhận xét cạnh lựa chọn nữa; thẻ cũ vẫn ẩn các dòng nhận xét khỏi khung Giải thích.
  const plain = '"Năng lượng hoá học" ✓\n"Năng lượng nhiệt" ✗ cơ dùng năng lượng hoá học\nKhái niệm cơ';
  assert.equal(explanationText(plain), richText('Khái niệm cơ'));
  // Thẻ kiểu 0.6.11: dòng - "lựa chọn": lý do vẫn hiện mờ.
  assert.match(explanationText('Khái niệm: cơ\n- "X": đúng'), /<span class="explain-detail">- &quot;X&quot;: đúng<\/span>/);
}

// Sửa thẳng bên nguồn (0.6.11): chỉ thay đúng chữ đã sửa, giữ tiền tố, chữ đậm, link, (Slide …), phần ẩn.
{
  const { applySourceEdits, editLine } = await import('../src/modules/lesson-builder.js');
  const md = '# Bài\n- Thời gian soạn: 10:00\n<!-- ẩn\nhai dòng -->\n## I. Đại cương <span class="s">(Slide 2)</span>\n- **[[K/2. Chuẩn hoá#I. A|Neuron]]**: tế bào\n  - Sợi trục\n\n## Cần lưu tâm\n- [ ] Hỏi thầy';
  const shown = sourceLines(md);
  assert.deepEqual(shown.map(line => line.row), [0, 4, 5, 6]);
  const entries = shown.map((line, index) => ({ line: index, text: shownLine(line) }));
  assert.equal(applySourceEdits(md, entries), md);
  entries[1].text = 'I. Đại cương về cơ';
  entries[2].text = '- Neuron: tế bào thần kinh';
  entries.splice(4, 0, { line: null, text: '- Sợi nhánh' });
  const out = applySourceEdits(md, entries);
  assert.match(out, /\n## I\. Đại cương về cơ <span class="s">\(Slide 2\)<\/span>\n/);
  assert.match(out, /\n- \*\*\[\[K\/2\. Chuẩn hoá#I\. A\|Neuron\]\]\*\*: tế bào thần kinh\n {2}- Sợi trục\n {2}- Sợi nhánh\n/);
  assert.match(out, /<!-- ẩn\nhai dòng -->/);
  assert.match(out, /## Cần lưu tâm\n- \[ \] Hỏi thầy$/);
  // Xoá một dòng (hoặc xoá hết chữ của dòng) thì bỏ dòng đó khỏi file.
  assert.doesNotMatch(applySourceEdits(md, entries.filter(entry => entry.line !== 3)), /Sợi trục/);
  assert.doesNotMatch(applySourceEdits(md, entries.map(entry => (entry.line === 3 ? { ...entry, text: ' ' } : entry))), /Sợi trục/);
  // Không dò được chỗ sửa thì ghi lại cả dòng, giữ thụt lề và dấu tiêu đề.
  assert.equal(editLine('  ### A **x** a', 'A x a', 'B y'), '  ### B y');
  assert.equal(editLine('- **Cơ**: co rút', '- Cơ: co rút', '- Cơ: co rút mạnh'), '- **Cơ**: co rút mạnh');
}

// Mức câu hỏi (0.6.13): nhãn ở dòng đầu Giải thích, lọc khi học, mở dần theo lần học.
{
  const { cardLabel, cardLevel, setLabelLevel, defaultLevels, activeLevels, filterByLevel, splitVerdicts, explanationText, richText } = await import('../src/modules/anki-view.js');
  const explanation = 'Nhãn: Thông hiểu · Cơ chế / trình tự\n(1) ✓\n(2) ✗ là X\nKhái niệm';
  assert.deepEqual(cardLabel(explanation), { level: 'th', text: 'Thông hiểu · Cơ chế / trình tự' });
  assert.equal(cardLevel({ type: 'mcq', explanation }), 'th');
  assert.equal(cardLevel({ type: 'mcq', explanation: 'Khái niệm' }), null);
  assert.equal(cardLevel({ type: 'flip', front: 'a', back: 'b' }), null);
  // Dòng Nhãn không hiện trong khung Giải thích.
  assert.equal(splitVerdicts(explanation).rest, 'Khái niệm');
  assert.equal(explanationText(explanation), richText('Khái niệm'));
  // Đổi mức giữ phần cách hỏi; chưa có nhãn thì thêm.
  assert.equal(setLabelLevel(explanation, 'vd').split('\n')[0], 'Nhãn: Vận dụng · Cơ chế / trình tự');
  assert.equal(setLabelLevel('Khái niệm', 'nb'), 'Nhãn: Nhận biết\nKhái niệm');
  // Lần 1 chỉ Nhận biết, lần 2 thêm Thông hiểu, lần 3 trở đi đủ cả 3; tự chọn chỉ có hiệu lực trong lần học đó.
  assert.deepEqual(defaultLevels(1), ['nb']);
  assert.deepEqual(defaultLevels(2), ['nb', 'th']);
  assert.deepEqual(defaultLevels(4), ['nb', 'th', 'vd']);
  assert.deepEqual(activeLevels(undefined), ['nb']);
  assert.deepEqual(activeLevels({ pass: 2, levels: ['vd'], levelsPass: 2 }), ['vd']);
  assert.deepEqual(activeLevels({ pass: 3, levels: ['vd'], levelsPass: 2 }), ['nb', 'th', 'vd']);
  // Thẻ không nhãn luôn được học.
  assert.deepEqual(filterByLevel(['a', 'b', 'c', 'd'], { a: 'nb', b: 'th', c: 'vd' }, ['nb']), ['a', 'd']);
  assert.match(DEFAULT_QUESTION_RULES, /"Nhãn: Nhận biết · Đảo chiều"/);
  for (const form of ['Hỏi thẳng', 'Đảo chiều', 'Liệt kê tổ hợp', 'So sánh / phân biệt bề mặt', 'Điền khuyết', 'Con số / mốc', 'Phân loại / xếp nhóm', 'Sắp xếp trình tự chuỗi', 'Mắt xích liền kề', 'Giải thích nguyên nhân', 'Mũi tên chuyển pha', 'Cơ chế phối hợp', 'Hệ quả trực tiếp', 'So sánh điểm cốt lõi', 'Diễn đạt lại', 'Tìm phát biểu chưa chính xác', 'Tình huống thực tế', 'Tình huống lâm sàng', 'Áp dụng số liệu', 'Đứt gãy chuỗi', 'Kết hợp đa khái niệm']) assert.ok(DEFAULT_QUESTION_RULES.includes(form), form);
}

// Số trên "Bộ câu hỏi (N)" và dòng mờ theo thẻ còn trong bộ thẻ (0.6.14).
{
  const { liveKeys, savedCardKeys } = await import('../src/modules/lesson-builder.js');
  const one = { id: 'cardA1', type: 'flip', front: 'F1', back: 'B1' };
  const two = { id: 'cardB2', type: 'flip', front: 'F2', back: 'B2' };
  let log = addQuestionsSection('', ['k00000001'], questionsSection({ passage: '- a', focus: '', cards: [one], keys: ['k00000001'] }));
  log = addQuestionsSection(log, ['k00000002', 'k00000003'], questionsSection({ passage: '- b\n- c', focus: '', cards: [two], keys: ['k00000002', 'k00000003'] }));
  assert.deepEqual([...savedCardKeys(log)], [['cardA1', ['k00000001']], ['cardB2', ['k00000002', 'k00000003']]]);
  assert.deepEqual([...liveKeys(log, ['cardA1', 'cardB2'])], ['k00000001', 'k00000002', 'k00000003']);
  // Xoá thẻ cardB2 ở Anki: dòng của nó hết mờ.
  assert.deepEqual([...liveKeys(log, ['cardA1'])], ['k00000001']);
  // Mục cũ không có mã thẻ thì không làm mờ dòng nào.
  assert.equal(liveKeys('<!-- myhome-used: k00000009 -->\n\n## x\n\n### Thẻ lật: A\nB', ['cardA1']).size, 0);
}

// 0.6.15: nhận xét xếp đúng thứ tự lựa chọn A B C D; bỏ dấu # trong định nghĩa.
{
  const { orderVerdicts, plainHeadings } = await import('../src/modules/lesson-builder.js');
  const { explanationText, richText } = await import('../src/modules/anki-view.js');
  const explanation = 'Nhãn: Nhận biết · Hỏi thẳng\n"C" ✗ là z\n"A" ✓\n"B" ✗ là y\nĐịnh nghĩa';
  assert.equal(orderVerdicts(explanation, ['A', 'B', 'C', '']), 'Nhãn: Nhận biết · Hỏi thẳng\n"A" ✓\n"B" ✗ là y\n"C" ✗ là z\nĐịnh nghĩa');
  assert.equal(orderVerdicts('(1) ✓\n(2) ✗ là x', ['(1), (2)']), '(1) ✓\n(2) ✗ là x');
  // Xáo lựa chọn thì nhận xét đi theo.
  const item = { card: { id: 'c1', type: 'mcq', question: 'Q', choices: ['A', 'B', 'C', 'D', ''], correct: 0, explanation: '"A" ✓\n"B" ✗ là b\n"C" ✗ là c\n"D" ✗ là d' }, aid: { hints: [] } };
  const mixed = shuffleChoices(item, () => 0);
  const order = mixed.card.choices.slice(0, 4);
  assert.deepEqual(mixed.card.explanation.split('\n').map(line => line.match(/^"([^"]+)"/)[1]), order);
  assert.equal(plainHeadings('### A. Định nghĩa\n- ý'), 'A. Định nghĩa\n- ý');
  assert.equal(explanationText('### A. Định nghĩa\n- ý'), richText('A. Định nghĩa\n- ý'));
  assert.match(DEFAULT_QUESTION_RULES, /Câu dẫn mở đầu ngay bằng đối tượng/);
  assert.match(DEFAULT_QUESTION_RULES, /không kèm dấu #/);
}

// 0.6.16: nhận xét gắn vào từng lựa chọn; nhận cả ngoặc kép cong “ ”.
{
  const { explainParts, composeExplain, explanationText, richText } = await import('../src/modules/anki-view.js');
  const { orderVerdicts } = await import('../src/modules/lesson-builder.js');
  const choices = ['chức năng', 'kích thích', 'loại cơ', 'cơ quan'];
  const raw = 'Nhãn: Nhận biết · Điền khuyết\n“kích thích” ✗ là đối tượng mà cơ phản ứng lại\n“loại cơ” × là nội dung của phân loại cơ\n“chức năng” ✓\n“cơ quan” ✗ là một vai trò khác\n\nKhái niệm cơ\nCơ là:';
  const parts = explainParts(raw, choices);
  assert.equal(parts.label, 'Nhãn: Nhận biết · Điền khuyết');
  assert.deepEqual(parts.notes, ['', 'là đối tượng mà cơ phản ứng lại', 'là nội dung của phân loại cơ', 'là một vai trò khác']);
  assert.equal(parts.rest, 'Khái niệm cơ\nCơ là:');
  const tidy = composeExplain(parts, choices, 0);
  assert.equal(tidy, 'Nhãn: Nhận biết · Điền khuyết\n"chức năng" ✓\n"kích thích" ✗ là đối tượng mà cơ phản ứng lại\n"loại cơ" ✗ là nội dung của phân loại cơ\n"cơ quan" ✗ là một vai trò khác\n\nKhái niệm cơ\nCơ là:');
  // Ngoặc cong vẫn gắn đúng lựa chọn ở Phòng học, khung Giải thích chỉ còn định nghĩa.
  assert.equal(explanationText(raw), richText('Khái niệm cơ\nCơ là:'));
  assert.equal(orderVerdicts(raw, choices).split('\n')[1], '“chức năng” ✓');
  // Sửa chữ một lựa chọn: nhận xét đi theo vị trí; đổi đáp án đúng: ✓ chuyển theo.
  const edited = [...choices]; edited[2] = 'loại sợi cơ';
  assert.match(composeExplain(parts, edited, 0), /"loại sợi cơ" ✗ là nội dung của phân loại cơ/);
  assert.match(composeExplain(parts, choices, 1), /"kích thích" ✓\n/);
  // Thẻ không có nhận xét: giữ nguyên Giải thích.
  assert.equal(composeExplain(explainParts('Nhãn: Vận dụng\n(1) ✓\nĐịnh nghĩa', ['(1), (2)']), ['(1), (2)'], 0), 'Nhãn: Vận dụng\n(1) ✓\nĐịnh nghĩa');
  assert.equal(composeExplain(explainParts('Vì A.', ['A', 'B']), ['A', 'B'], 0), 'Vì A.');
}

// 0.6.16: nhãn giữ nguyên khi tách/ghép nhận xét.
{
  const { explainParts, composeExplain, cardLabel } = await import('../src/modules/anki-view.js');
  const raw = 'Nhãn: Thông hiểu · Cơ chế / trình tự\n"A" ✗ là x\n"B" ✓\nĐịnh nghĩa';
  const parts = explainParts(raw, ['A', 'B']);
  assert.equal(cardLabel(composeExplain(parts, ['A', 'B'], 1)).level, 'th');
  assert.equal(cardLabel(composeExplain(parts, ['A', 'B'], 0)).text, 'Thông hiểu · Cơ chế / trình tự');
}

// 0.6.18: prompt chỉ ghi "Nguồn: <tên mục>", app tự chèn định nghĩa; bỏ nhận xét từng lựa chọn.
{
  const { fillDefinition, sectionText } = await import('../src/modules/lesson-builder.js');
  const md = '# Cơ\n## I. Đại cương về cơ\n### 1. Khái niệm cơ\nCơ là:\n- Một mô sinh học\n- Một cơ quan\n### 2. Phân loại\n- Cơ xương\n## II. Cấu trúc\n### 4. Nhục tiết\nNhục tiết là:\n- Đơn vị chức năng của cơ';
  assert.equal(sectionText(md, '1. Khái niệm cơ'), '1. Khái niệm cơ\nCơ là:\n- Một mô sinh học\n- Một cơ quan');
  assert.equal(sectionText(md, 'Khái niệm cơ'), '1. Khái niệm cơ\nCơ là:\n- Một mô sinh học\n- Một cơ quan');
  assert.match(sectionText(md, 'I. Đại cương về cơ'), /^I\. Đại cương về cơ\n1\. Khái niệm cơ[\s\S]*- Cơ xương$/);
  assert.equal(sectionText(md, 'Không có'), '');
  assert.equal(fillDefinition('Nhãn: Nhận biết · Hỏi thẳng\nNguồn: 1. Khái niệm cơ', [md]), 'Nhãn: Nhận biết · Hỏi thẳng\n1. Khái niệm cơ\nCơ là:\n- Một mô sinh học\n- Một cơ quan');
  assert.equal(fillDefinition('Nhãn: x\nNguồn: Khái niệm cơ; 4. Nhục tiết', [md]), 'Nhãn: x\n1. Khái niệm cơ\nCơ là:\n- Một mô sinh học\n- Một cơ quan\n\n4. Nhục tiết\nNhục tiết là:\n- Đơn vị chức năng của cơ');
  assert.equal(fillDefinition('Nhãn: x\nNguồn: zzz', [md], 'Đoạn bôi đen'), 'Nhãn: x\nĐoạn bôi đen');
  assert.equal(fillDefinition('Định nghĩa cũ', [md]), 'Định nghĩa cũ');
  assert.match(DEFAULT_QUESTION_RULES, /"Nguồn: 1\. Khái niệm cơ"/);
  assert.doesNotMatch(DEFAULT_QUESTION_RULES, /✓|✗/);
  assert.match(DEFAULT_QUESTION_RULES, /"Nguồn: Đoạn văn: <5–8 từ đầu của đoạn>"/);
}

// 0.6.91 Giải thích chỉ lấy đúng, đủ: Claude ghi "Căn cứ:" (câu chứng minh đáp án) → app giữ tên mục + căn cứ, không chép cả mục.
{
  const { fillDefinition, QUESTION_FORMAT, questionsPrompt, fillQuestionPrompt } = await import('../src/modules/lesson-builder.js');
  const md = '## III. Vai trò của các hệ cơ quan\n### A. Hệ cơ\n- Ý 1\n- Ý 2\n### B. Hệ tim mạch\n- Ý 3\n- Ý 4\n- Ý 5';
  assert.equal(fillDefinition('Nhãn: Nhận biết · Hỏi thẳng\nNguồn: B. Hệ tim mạch\nCăn cứ:\n- Ý 4', [md]), 'Nhãn: Nhận biết · Hỏi thẳng\nB. Hệ tim mạch\n- Ý 4');
  assert.equal(fillDefinition('Nhãn: x\nNguồn: A. Hệ cơ; B. Hệ tim mạch\nCăn cứ: - Ý 1\n- Ý 3', [md]), 'Nhãn: x\nA. Hệ cơ; B. Hệ tim mạch\n- Ý 1\n- Ý 3');
  assert.doesNotMatch(fillDefinition('Nhãn: x\nNguồn: III. Vai trò của các hệ cơ quan\nCăn cứ:\n- Ý 2', [md]), /Ý 5/); // không chép cả chương
  // Lời nhắc luôn có quy tắc Căn cứ, kể cả khi anh dùng Yêu cầu riêng.
  assert.match(QUESTION_FORMAT, /Căn cứ:/);
  assert.match(questionsPrompt({ passage: 'x', rules: 'Yêu cầu riêng của anh' }), /Căn cứ:/);
  console.log('explanation proof ok');
}
