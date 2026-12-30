// cacheSave báo kết quả ghi (0.7.50): không có IndexedDB thì trả false để Soạn bài báo anh, cacheDelete không lỗi.
import assert from 'node:assert/strict';
import { cacheDelete, cacheGet, cacheSave } from '../src/modules/anki-cache.js';

assert.equal(await cacheSave('lesson-questions:x', { passages: [] }), false);
assert.deepEqual(await cacheGet('lesson-questions:x'), { passages: [] }); // vẫn nhớ trong phiên
await cacheDelete('lesson-questions:x');
assert.equal(await cacheGet('lesson-questions:x'), undefined);
console.log('PASS anki cache save');
