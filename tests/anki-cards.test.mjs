import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { cardItems, choiceOrder, deckIdFor, deckItemIds, emptyCard, normalizeCard, resolveItem, validateCard } from '../src/modules/anki-cards.js';

// Trắc nghiệm: đúng 5 lựa chọn, có đáp án đúng, không trùng.
const mcq = { ...emptyCard('mcq'), question: 'Cơ nào dạng cánh tay?', choices: ['Delta', 'Trên gai', 'Dưới gai', 'Tròn bé', 'Dưới vai'], correct: 0 };
assert.equal(validateCard(mcq), '');
assert.match(validateCard({ ...mcq, choices: ['A', 'B', '', 'D', 'E'] }), /thiếu C/);
assert.match(validateCard({ ...mcq, choices: ['A', 'B', 'a', 'D', 'E'] }), /trùng/);
assert.match(validateCard({ ...mcq, question: '' }), /câu hỏi/);
// Đề 4 lựa chọn: E để trống được, khi học không hiện ô trống.
const four = { ...mcq, choices: ['A', 'B', 'C', 'D', ''], correct: 1 };
assert.equal(validateCard(four), '');
assert.deepEqual([...choiceOrder(four)].sort(), [0, 1, 2, 3]);
assert.deepEqual(choiceOrder({ ...four, keepOrder: true }), [0, 1, 2, 3]);
assert.match(validateCard({ ...four, correct: 4 }), /trống/);
assert.match(validateCard({ ...mcq, choices: ['A', 'B', 'C', '', 'E'] }), /thiếu D/);
assert.equal(normalizeCard({ ...mcq, correct: 9 }).correct, 4);
assert.equal(normalizeCard({ ...mcq, choices: ['A'] }).choices.length, 5);

// Thẻ lật: chiều ngược thành câu hỏi thứ hai.
const flip = { ...emptyCard('flip'), front: 'Mỏm cùng vai', back: 'Acromion', reverse: true };
assert.equal(validateCard(flip), '');
assert.match(validateCard({ ...flip, back: '' }), /mặt sau/);
assert.deepEqual(cardItems(flip).map(item => item.itemId), [flip.id, `${flip.id}:r`]);
assert.equal(resolveItem([flip], `${flip.id}:r`).reverse, true);
assert.equal(resolveItem([{ ...flip, reverse: false }], `${flip.id}:r`), null);

// Che ảnh: mỗi ô che là một câu hỏi; toạ độ theo % và bị giới hạn 0–100.
const occlusion = normalizeCard({ id: 'occ123', type: 'occlusion', image: 'img_abcdef', masks: [{ id: 'm1', x: -5, y: 10, w: 20, h: 130, label: 'Mỏm quạ' }, { id: 'm2', x: 50, y: 50, w: 0, h: 10, label: 'rỗng' }] });
assert.equal(occlusion.masks.length, 1, 'Bỏ ô che không có diện tích');
assert.deepEqual(occlusion.masks[0], { id: 'm1', x: 0, y: 10, w: 20, h: 100, label: 'Mỏm quạ' });
assert.equal(validateCard(occlusion), '');
assert.match(validateCard({ ...occlusion, masks: [{ ...occlusion.masks[0], label: '' }] }), /ô 1/);
assert.match(validateCard({ ...occlusion, image: '' }), /ảnh/);
assert.equal(resolveItem([occlusion], 'occ123:m1').mask.label, 'Mỏm quạ');

assert.deepEqual(deckItemIds([mcq, flip, occlusion]), [mcq.id, flip.id, `${flip.id}:r`, 'occ123:m1']);
assert.equal(deckIdFor('rh3002', 'rh3002-gv-1', '20260926-0730'), 'rh3002__rh3002-gv-1__20260926-0730');

// Xáo lựa chọn nhưng luôn đủ 5; "giữ thứ tự" thì không xáo.
assert.deepEqual([...choiceOrder(mcq, () => 0.3)].sort(), [0, 1, 2, 3, 4]);
assert.deepEqual(choiceOrder({ ...mcq, keepOrder: true }), [0, 1, 2, 3, 4]);
// Lần đầu gặp: giữ thứ tự gốc. Gặp lại: xáo, luôn khác thứ tự gốc (kể cả khi xáo ngẫu nhiên ra đúng thứ tự cũ).
assert.deepEqual(choiceOrder(mcq, () => 0.3, false), [0, 1, 2, 3, 4]);
for (let run = 0; run < 50; run += 1) assert.notDeepEqual(choiceOrder(four), [0, 1, 2, 3]);
assert.notDeepEqual(choiceOrder(four, () => 0.99), [0, 1, 2, 3]);
assert.deepEqual([...choiceOrder(four, () => 0.99)].sort(), [0, 1, 2, 3]);
// Không nhận mã ảnh lạ (tránh chèn đường dẫn).
assert.equal(normalizeCard({ ...flip, frontImage: '../x' }).frontImage, '');

console.log('PASS anki cards');

// Member sửa thẻ khi học: bản riêng chỉ dùng khi thẻ gốc chưa đổi; Admin xem phần khác nhau.
{
  const { applyCardEdits, applyCardFields, cardChanges, cardEditFields, normalizeCard: clean } = await import('../src/modules/anki-cards.js');
  const flip = clean({ id: 'card1', type: 'flip', front: 'Sờ nắn cơ thẳng bụng?', back: 'Nằm ngửa', reverse: true });
  const mine = applyCardFields(flip, { back: 'Nằm ngửa, chêm gối' });
  assert.deepEqual([mine.id, mine.reverse, mine.back], ['card1', true, 'Nằm ngửa, chêm gối'], 'giữ id và chiều ngược');
  assert.equal(applyCardEdits([flip], { card1: { base: flip, card: mine } })[0].back, 'Nằm ngửa, chêm gối', 'Member thấy bản của mình');
  assert.equal(applyCardEdits([{ ...flip, back: 'Admin sửa' }], { card1: { base: flip, card: mine } })[0].back, 'Admin sửa', 'thẻ gốc đổi thì dùng thẻ gốc');
  assert.deepEqual(cardChanges(flip, mine), [{ label: 'Mặt sau', from: 'Nằm ngửa', to: 'Nằm ngửa, chêm gối' }]);
  const mcq = clean({ id: 'card2', type: 'mcq', question: 'Q', choices: ['a', 'b', 'c', 'd', 'e'], correct: 0 });
  assert.deepEqual(cardChanges(mcq, applyCardFields(mcq, { correct: '2' })), [{ label: 'Đáp án đúng', from: 'A', to: 'C' }]);
  assert.deepEqual(cardEditFields(clean({ id: 'card3', type: 'occlusion', image: 'img_abcdef', masks: [{ id: 'm1', x: 1, y: 1, w: 5, h: 5, label: 'Gan' }] })).map(field => field.name), ['title', 'mask0']);
  const study = readFileSync(new URL('../src/modules/study-room.js', import.meta.url), 'utf8');
  const css0 = () => readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(study, /'Lưu và báo admin'/);
  assert.match(study, /class="study-card-counts">[\s\S]{0,1200}data-card-edit>Sửa thẻ/);
  // 0.6.71: Bộ thẻ · Ẩn · bộ đếm · Xoá · Sửa thẻ; các nút này và dãy hỗ trợ mặc định ẩn (study-peek), bóng đèn hiện hết.
  assert.match(study, /data-study-deck>← Bộ thẻ<\/button>'\)\}\$\{hideButton\}<\/span><span class="study-card-counts">/);
  assert.match(study, /<span class="study-bar-side is-right">\$\{deleteButton\}/);
  assert.match(study, /study-edit-btn study-peek" data-card-edit/);
  assert.match(css0(), /\.study-card-screen\.is-lit \.study-peek/);
  assert.match(study, /countsLine\(sessionCounts\(session\), stateKind\(state\)\)/, 'gạch chân số ứng với loại thẻ đang hiện');
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.study-count\.is-active \{ text-decoration: underline 2px currentColor;/);
  assert.match(css, /\.study-count:hover::after \{ opacity: 1; \}/, 'rê chuột hiện nhãn');
  const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  assert.match(rules, /match \/ankiCardProposals\/\{proposalId\}/);
  console.log('PASS member card edits and proposals');
}

// Guest: bản xem trước học được 20 câu đầu (10 trước 0.6.53) (đủ đáp án); các thẻ sau chỉ có câu hỏi, tổng tối đa 300 thẻ.
{
  const { deckPreview, isPreviewRole, canStudyAnki } = await import('../src/modules/anki-cards.js');
  const cards = Array.from({ length: 304 }, (_, index) => normalizeCard({ id: `c${index}`, type: 'flip', front: `F${index}`, back: 'B', reverse: index === 0 }));
  const preview = deckPreview(cards);
  assert.deepEqual(preview.itemIds, deckItemIds(cards).slice(0, 20));
  assert.equal(preview.itemIds.length, 20);
  assert.equal(preview.cards.length, 300);
  assert.deepEqual(preview.cards.slice(0, 19).map(card => card.back), Array(19).fill('B'), 'thẻ lật chiều ngược tính 2 câu');
  assert.ok(preview.cards.slice(19).every(card => card.back === ''), 'thẻ ngoài 20 câu không có đáp án');
  const studySource = readFileSync(new URL('../src/modules/study-room.js', import.meta.url), 'utf8');
  assert.match(studySource, /Vui lòng đăng kí làm thành viên để mở rộng giới hạn sử dụng tài nguyên hệ thống\./);
  assert.equal(isPreviewRole('guest'), true);
  assert.equal(isPreviewRole('user'), false);
  assert.equal(canStudyAnki('guest'), true);
  const store = readFileSync(new URL('../src/modules/anki-store.js', import.meta.url), 'utf8');
  assert.equal((store.match(/transaction\.set\(previewRef\(deckId\), previewDoc\(/g) || []).length, 2, 'mọi lần ghi bộ thẻ đều ghi bản xem trước');
  const study = readFileSync(new URL('../src/modules/study-room.js', import.meta.url), 'utf8');
  assert.match(study, /isPreviewRole\(role\) \? loadPreview\(id\)\.catch/);
  const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  assert.match(rules, /match \/ankiPreviews\/\{deckId\} \{\s*allow get: if resource\.data\.status == 'published' \|\| canEditAnki\(\);/);
  console.log('PASS guest preview decks');
}

// Trình soạn: kéo thả đổi thứ tự, tìm kiếm không dấu.
{
  const { moveCard, searchCards, searchKey } = await import('../src/modules/anki-cards.js');
  const ids = list => list.map(card => card.id);
  const cards = [{ id: 'a', type: 'flip', front: 'Các vùng thành bụng?', back: '9 vùng' }, { id: 'b', type: 'flip', front: 'Sờ nắn cơ thẳng bụng?', back: 'Nằm ngửa\nĐường trắng giữa' }, { id: 'c', type: 'mcq', question: 'Cơ chéo bụng ngoài?', choices: ['a', 'b', 'c', 'd', 'e'], correct: 0, explanation: '' }];
  assert.deepEqual(ids(moveCard(cards, 0, 2)), ['b', 'c', 'a']);
  assert.deepEqual(ids(moveCard(cards, 2, 0)), ['c', 'a', 'b']);
  assert.equal(searchKey('Đường TRẮNG'), 'duong trang');
  assert.deepEqual(searchCards(cards, 'duong trang').map(item => [item.card.id, item.index, item.match]), [['b', 1, 'Đường trắng giữa']]);
  assert.deepEqual(searchCards(cards, 'bụng').map(item => item.card.id), ['a', 'b', 'c'], 'giữ thứ tự từ trên xuống');
  assert.deepEqual(searchCards(cards, '  '), []);
  const editor = readFileSync(new URL('../src/modules/anki-editor.js', import.meta.url), 'utf8');
  assert.match(editor, /data-anki-search-open/);
  assert.match(editor, /data-anki-search-close aria-label="Xoá và đóng tìm kiếm"/);
  assert.match(editor, /persist\(moveCard\(state\.cards, from, to\), state\.status\)/, 'thả ra là lưu thứ tự mới');
  console.log('PASS anki editor reorder and search');
}

// Trình soạn: giữ vị trí cuộn danh sách khi bấm thẻ; đang soạn dở mà bấm thẻ khác thì mở cửa sổ xem thẻ đó.
{
  const editor = readFileSync(new URL('../src/modules/anki-editor.js', import.meta.url), 'utf8');
  assert.match(editor, /const draw = \(\) => \{\s*const top = listScroll\(\);/);
  assert.match(editor, /restoreListScroll\(top\);\s*bindStage\(\);/);
  assert.match(editor, /if \(state\.dirty && card && card\.id !== state\.draft\?\.id\) \{ readForm\(\); return openPeek\(card\); \}/);
  console.log('PASS editor keeps list scroll and peeks other cards');
}

// Trình soạn: thông tin bộ thẻ một hàng, ô nhập giãn hết chỗ.
{
  const editor = readFileSync(new URL('../src/modules/anki-editor.js', import.meta.url), 'utf8');
  assert.match(editor, /class="anki-editor-title"><span class="eyebrow ink">Bộ thẻ<\/span>/);
  assert.equal((editor.match(/anki-field is-grow/g) || []).length, 3);
  console.log('PASS editor full-size layout');
}

// Phím tắt trình soạn: Cmd/Ctrl + Enter lưu, Cmd/Ctrl + Delete xoá.
{
  const editor = readFileSync(new URL('../src/modules/anki-editor.js', import.meta.url), 'utf8');
  assert.match(editor, /event\.key === 'Enter'\) \{ event\.preventDefault\(\); panel\.querySelector\('\[data-anki-form\]'\)\?\.requestSubmit\(\)/);
  assert.match(editor, /event\.key === 'Backspace' \|\| event\.key === 'Delete'\) \{ event\.preventDefault\(\); panel\.querySelector\('\[data-anki-delete\]'\)\?\.click\(\)/);
  // Bỏ nút "Ẩn thẻ" (2026-11-25): chỉ còn "Hiện lại thẻ" cho thẻ đã ẩn từ trước.
  assert.doesNotMatch(editor, /'Ẩn thẻ'/);
  assert.match(editor, /saved && card\.hidden \? '<button type="button" class="outline-btn" data-anki-hide>Hiện lại thẻ<\/button>'/);
  console.log('PASS editor shortcuts');
}

// Trình soạn không được rộng hơn trang.
{
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.anki-editor \{[^}]*overflow-x: hidden; grid-template-columns: minmax\(0, 1fr\);/);
  assert.match(css, /\.anki-editor-panel \{ min-width: 0; max-width: 100%; \}/);
  console.log('PASS editor never wider than the page');
}

// Mẫu thẻ: mẫu có sẵn, điền nhanh (giữ id, ảnh), lưu thẻ đang soạn làm mẫu.
{
  const { DEFAULT_TEMPLATES, applyTemplate, cleanTemplates, templateFromCard, emptyCard } = await import('../src/modules/anki-cards.js');
  const muscle = cleanTemplates(DEFAULT_TEMPLATES).find(item => item.name === 'Cơ: NU-BT-TK-CN');
  assert.deepEqual(muscle.fields, { front: 'Cơ …, NU-BT-TK-CN?', back: '- NU: \n- BT: \n- TK: \n- CN: ' });
  const draft = { ...emptyCard('flip'), frontImage: 'img_abcdef' };
  const filled = applyTemplate(draft, muscle);
  assert.deepEqual([filled.id, filled.frontImage, filled.front, filled.back], [draft.id, 'img_abcdef', 'Cơ …, NU-BT-TK-CN?', '- NU: \n- BT: \n- TK: \n- CN: ']);
  assert.equal(applyTemplate(emptyCard('mcq'), muscle).question, '', 'mẫu thẻ lật không áp vào trắc nghiệm');
  const own = templateFromCard({ ...emptyCard('mcq'), question: 'Q?', choices: ['a', 'b', 'c', 'd', 'e'] }, 'Trắc nghiệm của anh');
  assert.deepEqual([own.type, own.name, own.fields.question, own.fields.choices.length], ['mcq', 'Trắc nghiệm của anh', 'Q?', 5]);
  const editor = readFileSync(new URL('../src/modules/anki-editor.js', import.meta.url), 'utf8');
  assert.match(editor, /data-template-open aria-haspopup="menu"[^>]*>Mẫu<\/button>/);
  const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  assert.match(rules, /match \/shared\/ankiTemplates \{\s*allow read: if canEditAnki\(\);/);
  const names = cleanTemplates(DEFAULT_TEMPLATES).map(item => item.name);
  for (const name of ['Cơ: nguyên ủy', 'Cơ: bám tận', 'Cơ: thần kinh', 'Hỏi ngược', 'So sánh']) assert.ok(names.includes(name), `có mẫu ${name}`);
  assert.equal(cleanTemplates(DEFAULT_TEMPLATES).find(item => item.name === 'Sờ nắn cơ').fields.back, 'Tư thế bắt đầu: \nYêu cầu bệnh nhân: ');
  console.log('PASS card templates');
}

// Ẩn thẻ (Mod không xoá): thẻ ẩn giữ nguyên trong bộ thẻ nhưng không sinh câu hỏi, không hiện khi học.
{
  const { canDeleteAnki, canReviewAnki } = await import('../src/modules/anki-cards.js');
  const shown = normalizeCard({ ...emptyCard('flip'), front: 'Trước', back: 'Sau', reverse: true });
  const hidden = normalizeCard({ ...shown, id: 'hidden1', hidden: true });
  assert.equal(hidden.hidden, true);
  assert.equal('hidden' in shown, false, 'Thẻ thường không có thêm trường hidden');
  assert.equal('hidden' in normalizeCard({ ...shown, hidden: 'yes' }), false);
  assert.deepEqual(cardItems(hidden), []);
  assert.deepEqual(deckItemIds([shown, hidden]), [shown.id, `${shown.id}:r`]);
  assert.equal(resolveItem([shown, hidden], 'hidden1'), null);
  assert.ok(resolveItem([shown, hidden], shown.id));
  assert.equal(canDeleteAnki('admin'), true);
  assert.equal(canDeleteAnki('mod'), false);
  assert.equal(canReviewAnki('mod'), true);
  assert.equal(canReviewAnki('member'), false);
  console.log('PASS hidden cards');
}
