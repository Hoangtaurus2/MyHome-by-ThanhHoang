import assert from 'node:assert/strict';
import { pasteImageSlots, pasteImageTarget, applyCardFields, cardImages, emptyCard, normalizeCard, pasteImageField, questionOnlyCard } from '../src/modules/anki-cards.js';
import { clipboardImageFile } from '../src/modules/anki-image.js';
import { cardDetail } from '../src/modules/anki-view.js';

// Dán vào ô nào thì ảnh gắn vào phần đó.
assert.equal(pasteImageField('mcq', 'question'), 'image');
assert.equal(pasteImageField('mcq', 'explanation'), 'explanationImage');
assert.equal(pasteImageField('flip', 'back'), 'backImage');
assert.equal(pasteImageField('mcq', 'choice0'), '');

// Thẻ trắc nghiệm giữ ảnh giải thích; Sửa thẻ (ô ẩn) đổi / bỏ được ảnh.
const mcq = normalizeCard({ ...emptyCard('mcq'), question: 'Hỏi?', choices: ['A', 'B', 'C', 'D', ''], explanationImage: 'img_abcdefgh12' });
assert.equal(mcq.explanationImage, 'img_abcdefgh12');
assert.deepEqual(cardImages(mcq), ['img_abcdefgh12']);
assert.equal(applyCardFields(mcq, { image: 'img_question0001', explanationImage: '' }).image, 'img_question0001');
assert.equal(applyCardFields(mcq, { explanationImage: '' }).explanationImage, '');
assert.equal(applyCardFields(mcq, { question: 'Mới?' }).explanationImage, 'img_abcdefgh12');
assert.equal(normalizeCard({ ...mcq, explanationImage: '<script>' }).explanationImage, '');
assert.equal(questionOnlyCard(mcq).explanationImage, '');
assert.match(cardDetail(mcq), /data-anki-image="img_abcdefgh12"/);
const flip = normalizeCard({ type: 'flip', front: 'a', back: 'b' });
assert.equal(applyCardFields(flip, { backImage: 'img_backimage01' }).backImage, 'img_backimage01');

// Đọc ảnh từ khay dán: files, items (WebKit); chép chữ Word (HTML không có <img>) thì không coi là ảnh.
const png = { type: 'image/png', name: 'a.png' };
assert.equal(clipboardImageFile({ files: [png], types: ['Files'] }), png);
assert.equal(clipboardImageFile({ files: [], items: [{ kind: 'file', type: 'image/png', getAsFile: () => png }], types: ['Files'] }), png);
assert.equal(clipboardImageFile({ files: [png], types: ['text/html', 'Files'], getData: () => '<p>chữ</p>' }), null);
assert.equal(clipboardImageFile({ files: [png], types: ['text/html', 'Files'], getData: () => '<img src="x">' }), png);
assert.equal(clipboardImageFile({ files: [], items: [], types: ['text/plain'] }), null);
// Đề xuất của Member: Admin thấy ảnh đổi.
import('../src/modules/anki-cards.js').then(({ cardChanges }) => {
  const changes = cardChanges(mcq, { ...mcq, explanationImage: 'img_newimage0001' });
  assert.deepEqual(changes, [{ label: 'Ảnh giải thích', from: 'img_abcdefgh12', to: 'img_newimage0001', image: true }]);
  assert.deepEqual(cardChanges(mcq, mcq), []);
});
// Giải thích: tối đa 2 ảnh, dán ảnh thứ 3 thì thay ảnh thứ 2.
const slots = pasteImageSlots('mcq', 'explanation');
assert.deepEqual(slots, ['explanationImage', 'explanationImage2']);
assert.equal(pasteImageTarget(slots, name => ({ explanationImage: 'x' })[name]), 'explanationImage2');
assert.equal(pasteImageTarget(slots, () => ''), 'explanationImage');
assert.equal(pasteImageTarget(slots, () => 'x'), 'explanationImage2');
const two = applyCardFields(mcq, { explanationImage2: 'img_second00001' });
assert.deepEqual(cardImages(two), ['img_abcdefgh12', 'img_second00001']);
console.log('PASS paste image into card fields');
