// Lớp học: Thư viện, Phòng học chỉ mở cho User/Member thuộc lớp; Admin, Mod, Guest không bị chặn ở đây.
import assert from 'node:assert/strict';
import { classBlocked, classLockedPageHtml, classNameOf, DEFAULT_CLASS_NAME } from '../src/modules/class-roster.js';

assert.equal(DEFAULT_CLASS_NAME, 'K25-KP2');
assert.equal(classNameOf(null), 'K25-KP2');
assert.equal(classNameOf({ name: '  ' }), 'K25-KP2');
assert.equal(classNameOf({ name: ' K26-KP1 ' }), 'K26-KP1');
for (const route of ['library', 'study-room']) {
  assert.equal(classBlocked(route, 'user', false), true);
  assert.equal(classBlocked(route, 'member', null), true);
  assert.equal(classBlocked(route, 'member', true), false);
  assert.equal(classBlocked(route, 'admin', false), false);
  assert.equal(classBlocked(route, 'mod', false), false);
  assert.equal(classBlocked(route, 'guest', false), false);
}
assert.equal(classBlocked('living-room', 'user', false), false);
assert.equal(classBlocked('practice', 'user', false), false);
assert.match(classLockedPageHtml('K25-KP2'), /lớp <b>K25-KP2<\/b>/);
assert.match(classLockedPageHtml('<x>'), /&lt;x&gt;/);
console.log('PASS class roster');
