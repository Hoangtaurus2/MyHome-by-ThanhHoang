import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STUDY_SHORTCUTS, cardIdOf, dropCardFromQueue, hiddenCount, withoutHidden } from '../src/modules/card-hiding.js';

// Ẩn / Xoá thẻ của riêng từng người (0.6.71).
assert.equal(cardIdOf('c1:r'), 'c1');
assert.equal(cardIdOf('c2'), 'c2');
// Thẻ đã Ẩn hoặc Xoá: bỏ mọi câu hỏi của thẻ (cả chiều ngược, cả các ô che ảnh).
assert.deepEqual(withoutHidden(['c1', 'c1:r', 'c2', 'c3:m1', 'c3:m2'], { c1: 'hidden', c3: 'deleted' }), ['c2']);
assert.deepEqual(withoutHidden(['c1'], undefined), ['c1']);
// Cài đặt bộ thẻ chỉ đếm thẻ Ẩn (thẻ đã Xoá không hiện lại).
assert.equal(hiddenCount({ a: { c1: 'hidden', c2: 'deleted' }, b: { c3: 'hidden' }, z: { c4: 'hidden' } }, ['a', 'b']), 2);
assert.equal(hiddenCount(null, ['a']), 0);
// Ẩn khi đang học: bỏ thẻ khỏi cả hai hàng đợi, chỉ trong đúng bộ thẻ.
assert.deepEqual(dropCardFromQueue({ main: [{ deckId: 'a', itemId: 'c1' }, { deckId: 'b', itemId: 'c1' }], learning: [{ deckId: 'a', itemId: 'c1:r' }] }, 'a', 'c1'),
  { main: [{ deckId: 'b', itemId: 'c1' }], learning: [] });
assert.ok(STUDY_SHORTCUTS.some(([keys]) => keys.includes('←')));

// Member Xoá: ẩn khỏi bộ thẻ của mình + yêu cầu; Admin/Mod đồng ý thì ẩn khỏi bộ thẻ chung, từ chối thì giữ.
const store = readFileSync(new URL('../src/modules/anki-store.js', import.meta.url), 'utf8');
assert.match(store, /await setHiddenCard\(uid, deckId, original\.id, 'deleted'\)/);
assert.match(store, /kind: 'delete'/);
assert.match(store, /proposal\.kind === 'delete'[\s\S]{0,200}\{ hide: true \}/);
assert.match(store, /for \(const ref of \[cardEditsRef, hiddenRef\]\)/, 'chuyển bộ thẻ thì thẻ ẩn đi theo');
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
assert.match(rules, /proposalId == data\.uid \+ '__' \+ data\.deckId \+ '__' \+ data\.cardId \+ '__delete'/);
const study = readFileSync(new URL('../src/modules/study-room.js', import.meta.url), 'utf8');
assert.match(study, /await ensureHidden\(\);/, 'học thì chờ tải thẻ ẩn');
assert.match(study, /data-deck-unhide/);
// Xoá không mở hộp hỏi; nút ẩn nào cũng bấm 2 lần (lần 1 đánh dấu is-armed); bóng đèn nằm cạnh đồng hồ ở góc dưới phải.
assert.doesNotMatch(study.match(/const deleteCurrentCard[\s\S]*?\n  \};/)[0], /askConfirm/);
assert.match(study, /if \(anki\.view === 'study' && armFirst\(event, target\)\) return;/);
assert.match(study, /<div class="study-footer-row"><span class="study-clock"[^`]*\$\{bulbButton\}<\/div>/);
console.log('PASS card hiding');
