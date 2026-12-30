import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { movedDeckVersion, swapEntries } from '../src/modules/anki-cards.js';

// Chuyển bộ thẻ sang bài trống: tiến độ ở slug cũ sang slug mới, slug cũ bị xoá.
assert.deepEqual(swapEntries({ a: { x: 1 } }, 'a', 'b'), { b: { x: 1 }, a: undefined });
// Đổi chỗ hai bộ: hai tiến độ đổi chỗ cho nhau.
assert.deepEqual(swapEntries({ a: { x: 1 }, b: { y: 2 }, c: { z: 3 } }, 'a', 'b'), { b: { x: 1 }, a: { y: 2 } });
// Người chưa học bộ nào trong hai bộ: không cần ghi gì.
assert.equal(swapEntries({ c: {} }, 'a', 'b'), null);
assert.equal(swapEntries(undefined, 'a', 'b'), null);
// Chỉ học bộ ở bài đích (bài nguồn chưa từng học): tiến độ quay về bài nguồn.
assert.deepEqual(swapEntries({ b: { y: 2 } }, 'a', 'b'), { b: undefined, a: { y: 2 } });

// Phiên bản mới lớn hơn mọi bản cũ ở cả hai chỗ (máy còn nhớ bộ cũ phải tải lại).
assert.equal(movedDeckVersion(3, 7), 8);
assert.equal(movedDeckVersion(5), 6);
assert.equal(movedDeckVersion(undefined, '2'), 3);

// 0.7.53: "Chuyển sang bài khác" nằm trong menu Bộ thẻ của Soạn bài › Câu hỏi (Admin, app Mac); Thư viện truyền các bài cùng buổi.
const dialog = readFileSync(new URL('../src/modules/lesson-builder-dialog.js', import.meta.url), 'utf8');
assert.match(dialog, /moveTargets\.map\(\(spot, index\) =>/);
assert.match(dialog, /await moveDeck\(/);
const library = readFileSync(new URL('../src/modules/library.js', import.meta.url), 'utf8');
assert.match(library, /moveTargets: \[\.\.\.\(button\.closest\('\.lecturer-session-lessons'\)/);
// Còn đề xuất chưa duyệt thì không chuyển (mã đề xuất chứa mã bộ thẻ, không đổi được).
const store = readFileSync(new URL('../src/modules/anki-store.js', import.meta.url), 'utf8');
assert.match(store, /Còn đề xuất sửa thẻ chưa duyệt/);
// 0.7.53: mỗi bộ thẻ giữ 10 bản lịch sử gần nhất, dọn sau mỗi lần lưu.
assert.match(store, /export const HISTORY_KEEP = 10;/);
assert.match(store, /trimDeckHistory\(deckId\)\.catch/);
assert.match(store, /where\('deckId', '==', deckId\)\)\);\n  const old = snapshot\.docs\.sort/);
assert.match(store, /new FieldPath\('decks', slug\)/);
console.log('PASS anki move deck');
// Kéo bài sang buổi khác: gộp mọi bước dời bộ thẻ vào một lượt moveDecks (đọc người dùng một lần, xử lý song song).
assert.match(store, /export async function moveDecks\(steps/);
assert.match(store, /mapLimit\(users\.docs, 8,/);
assert.match(library, /await moveDecks\(steps,/);
assert.match(library, /saveAdminPlanTitles\(plan,/);
console.log('PASS move decks batched');
// Kéo bài chỉ là bản nháp trên màn hình; bấm Lưu mới ghi.
assert.match(library, /onDrop: placeLessonDraft/);
assert.match(library, /data-lesson-draft="save"/);
assert.match(store, /chỗ nguồn trống mà chỗ đích có bộ thẻ thì đảo hai bên/);
console.log('PASS lesson draft');
