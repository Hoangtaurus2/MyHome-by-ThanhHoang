// Lớp học: phần bấm của Thư viện và Học ngay của Phòng học chỉ mở cho User/Member thuộc lớp; Guest luôn bị chặn; Admin, Mod không bị chặn.
import assert from 'node:assert/strict';
import { classBlocked, classLockedPageHtml, libraryLocked, classNameOf, DEFAULT_CLASS_NAME } from '../src/modules/class-roster.js';

assert.equal(DEFAULT_CLASS_NAME, 'K25-KP2');
assert.equal(classNameOf(null), 'K25-KP2');
assert.equal(classNameOf({ name: '  ' }), 'K25-KP2');
assert.equal(classNameOf({ name: ' K26-KP1 ' }), 'K26-KP1');
assert.equal(classBlocked('study-room', 'guest', false), false, 'Phòng học ai cũng vào xem (0.7.65)');
{
  const studyRoom = (await import('node:fs')).readFileSync(new URL('../src/modules/study-room.js', import.meta.url), 'utf8');
  assert.match(studyRoom, /const startSession = async \(cram = false\) => \{\s*\/\/[^\n]*\n\s*if \(classLock\.locked\) \{ anki\.message = classLockedMessage/, 'ngoài lớp không bấm Học ngay được');
}
assert.equal(classBlocked('library', 'guest', false), false, 'Thư viện ai cũng vào xem');
assert.equal(libraryLocked('guest', true), true);
assert.equal(libraryLocked('user', false), true);
assert.equal(libraryLocked('member', null), true);
assert.equal(libraryLocked('member', true), false);
assert.equal(libraryLocked('admin', false), false);
assert.equal(libraryLocked('mod', false), false);
assert.equal(classBlocked('living-room', 'user', false), false);
assert.equal(classBlocked('practice', 'user', false), false);
assert.match(classLockedPageHtml('K25-KP2'), /Khu vực nội bộ của lớp K25-KP2, vui lòng liên hệ Admin nếu bạn có nhu cầu truy cập/);
assert.equal(classBlocked('living-room', 'guest', false), false);
assert.match(classLockedPageHtml('<x>'), /&lt;x&gt;/);
console.log('PASS class roster');
