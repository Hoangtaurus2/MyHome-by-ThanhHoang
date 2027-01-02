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
  assert.match(studyRoom, /const startSession = async \(cram = false\) => \{\s*\/\/[^\n]*\n\s*if \(classLock\.locked\) \{\s*anki\.message = classLockedMessage\(\); rerender\(\);[\s\S]{0,400}classList\.add\('is-pop'\)/, 'Guest không bấm Học ngay được');
  assert.match(studyRoom, /const classLock = \{ locked: isGuestRole\(role\) \};/, 'User/Member ngoài lớp học như thường (0.7.68)');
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
assert.match(classLockedPageHtml('K25-KP2'), /Khu vực nội bộ\. Cám ơn bạn đã ghé thăm\./);
assert.equal(classBlocked('living-room', 'guest', false), false);
assert.match(classLockedPageHtml('<x>'), /&lt;x&gt;/);
console.log('PASS class roster');

// 0.7.65: bản xem trước có bảng mức câu hỏi để người ngoài lớp thấy hàng Nhận biết / Thông hiểu / Vận dụng.
{
  const { deckLevelMap } = await import('../src/modules/anki-view.js');
  const { cardItems } = await import('../src/modules/anki-cards.js');
  const cards = [
    { id: 'a', type: 'mcq', question: 'Q1', explanation: 'Nhãn: Nhận biết' },
    { id: 'b', type: 'mcq', question: 'Q2', explanation: 'Nhãn: Vận dụng', hidden: true },
    { id: 'c', type: 'mcq', question: 'Q3', explanation: '' }
  ];
  const levels = deckLevelMap(cards, cardItems);
  assert.deepEqual(Object.keys(levels), ['a']);
  const fs = await import('node:fs');
  assert.match(fs.readFileSync(new URL('../src/modules/anki-store.js', import.meta.url), 'utf8'), /levels: deckLevelMap\(cards, cardItems\)/);
  assert.match(fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), /'itemIds', 'cards', 'levels'\]/);
  console.log('PASS preview levels');
}
