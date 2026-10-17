import assert from 'node:assert/strict';
import { cardItems, choiceOrder, deckIdFor, deckItemIds, emptyCard, normalizeCard, resolveItem, validateCard } from '../src/modules/anki-cards.js';

// Trắc nghiệm: đúng 5 lựa chọn, có đáp án đúng, không trùng.
const mcq = { ...emptyCard('mcq'), question: 'Cơ nào dạng cánh tay?', choices: ['Delta', 'Trên gai', 'Dưới gai', 'Tròn bé', 'Dưới vai'], correct: 0 };
assert.equal(validateCard(mcq), '');
assert.match(validateCard({ ...mcq, choices: ['A', 'B', '', 'D', 'E'] }), /thiếu C/);
assert.match(validateCard({ ...mcq, choices: ['A', 'B', 'a', 'D', 'E'] }), /trùng/);
assert.match(validateCard({ ...mcq, question: '' }), /câu hỏi/);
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
// Không nhận mã ảnh lạ (tránh chèn đường dẫn).
assert.equal(normalizeCard({ ...flip, frontImage: '../x' }).frontImage, '');

console.log('PASS anki cards');
