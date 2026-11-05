import assert from 'node:assert/strict';
import { closeAllListeners, openListenerCount, shareListener } from '../src/modules/live-listeners.js';

let opened = 0; let stopped = 0; let push;
const open = next => { opened += 1; push = next; return () => { stopped += 1; }; };
const seen = [];
const stopA = shareListener('k', open, value => seen.push(['a', value]));
push('v1');
stopA();
// Rời trang rồi quay lại: không mở listener mới, nhận ngay bản đã có.
shareListener('k', open, value => seen.push(['b', value]));
await Promise.resolve();
assert.equal(opened, 1);
assert.deepEqual(seen, [['a', 'v1'], ['b', 'v1']]);
push('v2');
assert.deepEqual(seen.at(-1), ['b', 'v2']);
assert.equal(seen.filter(([who]) => who === 'a').length, 1);
closeAllListeners();
assert.equal(stopped, 1);
assert.equal(openListenerCount(), 0);

// Lỗi thì bỏ kênh, lần sau mở lại.
let fail;
shareListener('e', (next, onFail) => { fail = onFail; return () => {}; }, () => {}, () => {});
fail(new Error('denied'));
assert.equal(openListenerCount(), 0);
console.log('live-listeners ok');
