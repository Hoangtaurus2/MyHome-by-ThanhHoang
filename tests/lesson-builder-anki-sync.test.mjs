import assert from 'node:assert/strict';
import { cardsFromMarkdown, cardsToMarkdown, deckFile, flipCardsForVault, googleDocId, mergeFlipCards, rememberDeckFile } from '../src/modules/lesson-builder.js';

// Nhớ file "3. Md → Anki" của từng bộ thẻ.
const memory = new Map();
const storage = { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) };
assert.equal(deckFile('deck-1', storage), '');
rememberDeckFile('deck-1', 'Học kì IV/Bài/4. Flashcard.md', storage);
assert.equal(deckFile('deck-1', storage), 'Học kì IV/Bài/4. Flashcard.md');
// Máy còn nhớ tên file cũ thì tự đổi sang "4. Flashcard".
rememberDeckFile('deck-2', 'Học kì IV/Bài/3. Md → Anki.md', storage);
assert.equal(deckFile('deck-2', storage), 'Học kì IV/Bài/4. Flashcard.md');
assert.equal(deckFile('deck-1', { getItem: () => { throw new Error('blocked'); } }), '');

// Lấy từ Obsidian: thay thẻ lật, giữ thẻ trắc nghiệm / che ảnh.
const mcq = { id: 'm1', type: 'mcq' };
const oldFlip = { id: 'f1', type: 'flip', front: 'Cũ?', back: '- Cũ' };
const fresh = [{ id: 'n1', type: 'flip', front: 'Mới?', back: '- Mới' }];
assert.deepEqual(mergeFlipCards([oldFlip, mcq], fresh).map(card => card.id), ['n1', 'm1']);

// Đẩy sang Obsidian: bỏ thẻ ẩn và thẻ không phải thẻ lật; md đọc lại ra đúng thẻ.
const { cards, skipped } = flipCardsForVault([oldFlip, mcq, { ...oldFlip, id: 'f2', hidden: true }]);
assert.equal(cards.length, 1);
assert.equal(skipped, 2);
const back = cardsFromMarkdown(cardsToMarkdown(cards));
assert.equal(back[0].front, 'Cũ?');
assert.equal(back[0].back, '- Cũ');

// Mã Docs trong link.
assert.equal(googleDocId('https://docs.google.com/document/d/1AbC-d_e/edit?usp=drivesdk'), '1AbC-d_e');
assert.equal(googleDocId('https://drive.google.com/drive/folders/xyz'), '');
console.log('lesson-builder-anki-sync: ok');
