import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hidesChoices, levelButtons, orderQueue, pickLevel, reachedLevel, saveLevel, savedLevel, shufflesChoices, shufflesQuestions } from '../src/modules/study-level.js';

// Mỗi lần học xong bộ thẻ lên 1 lv, tối đa Lv 3.
assert.deepEqual([undefined, 0, 1, 2, 3, 4, 20, -1].map(reachedLevel), [0, 0, 1, 2, 3, 3, 3, 0]);

// Lv 0 không đảo gì; Lv 1 đảo ý chọn; Lv 2 đảo cả câu hỏi; Lv 3 thêm ẩn ý chọn.
assert.deepEqual([0, 1, 2, 3].map(shufflesChoices), [false, true, true, true]);
assert.deepEqual([0, 1, 2, 3].map(shufflesQuestions), [false, false, true, true]);
assert.deepEqual([0, 1, 2, 3].map(hidesChoices), [false, false, false, true]);

// Chọn tay được lv đã đạt; chưa chọn hoặc chọn quá lv đạt thì dùng lv cao nhất.
assert.equal(pickLevel(undefined, 2), 2);
assert.equal(pickLevel(0, 2), 0);
assert.equal(pickLevel(3, 2), 2);
assert.equal(pickLevel('x', 1), 1);

// Hàng câu hỏi: dưới Lv 2 giữ thứ tự 1234 (câu bấm Lại ở cuối); Lv 2+ xáo ngẫu nhiên.
const queue = [1, 2, 3, 4].map(seq => ({ itemId: `q${seq}`, seq }));
const ids = list => list.map(entry => entry.itemId);
assert.deepEqual(ids(orderQueue([queue[2], { itemId: 'again' }, queue[0], queue[3], queue[1]], 1)), ['q1', 'q2', 'q3', 'q4', 'again']);
const mixed = orderQueue(queue, 2, () => 0);
assert.deepEqual(ids(mixed).sort(), ['q1', 'q2', 'q3', 'q4']);
assert.notDeepEqual(ids(mixed), ['q1', 'q2', 'q3', 'q4']);
assert.deepEqual(ids(orderQueue(mixed, 0)), ['q1', 'q2', 'q3', 'q4']);

// Lv đã chọn lưu trên máy theo tài khoản + mục; null = bỏ chọn.
const memory = new Map();
const storage = { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) };
saveLevel('u1', 'deck-a', 1, storage);
saveLevel('u2', 'deck-a', 3, storage);
assert.equal(savedLevel('u1', 'deck-a', storage), 1);
assert.equal(savedLevel('u2', 'deck-a', storage), 3);
saveLevel('u1', 'deck-a', null, storage);
assert.equal(savedLevel('u1', 'deck-a', storage), undefined);

// Nút: lv chưa đạt bị khoá, lv đang dùng được tô.
const html = levelButtons(1, 2);
assert.match(html, /data-study-level="1" aria-pressed="true"/);
assert.match(html, /data-study-level="3" aria-pressed="false" disabled/);
assert.doesNotMatch(html, /data-study-level="2"[^>]*disabled/);

// Phòng học dùng lv: Lv 3 ẩn ý chọn bằng lớp is-veiled; rê chuột (máy có chuột) thì hiện lại.
const room = readFileSync(new URL('../src/modules/study-room.js', import.meta.url), 'utf8');
assert.match(room, /is-veiled/);
assert.match(room, /choiceOrder\(resolved\.card, Math\.random, seen && shufflesChoices\(session\.level\)\)/);
const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
assert.match(css, /@media \(hover: hover\) \{ \.study-choices\.is-veiled:hover \.study-choice \{ opacity: 1; \} \}/);

console.log('study-level ok');
