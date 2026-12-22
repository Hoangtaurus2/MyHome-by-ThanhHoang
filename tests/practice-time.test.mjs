import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PRACTICE_LIMITS, practiceLimit, practiceLimitMessage, readPractice, usedToday, withLocalPractice, createPracticeClock } from '../src/modules/practice-time.js';
import { dayOf } from '../src/modules/study-time.js';

// Giới hạn Phòng tập mỗi ngày (0.6.53): Guest 10 phút, User 30 phút, Member trở lên không giới hạn.
assert.deepEqual(PRACTICE_LIMITS, { guest: 600, user: 1800 });
for (const role of ['member', 'mod', 'admin']) assert.equal(practiceLimit(role), Infinity);
assert.match(practiceLimitMessage('guest'), /Khách dùng Phòng tập được 10 phút, đã hết\. Đăng nhập tài khoản User để được 30 phút/);
assert.match(practiceLimitMessage('user'), /User dùng Phòng tập được 30 phút, đã hết\. Mai dùng tiếp, hoặc lên Member/);

const memory = new Map();
const storage = { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, String(value)) };
const now = Date.now(); const today = dayOf(now);
// Máy này đã dùng 300 giây; máy khác đã lưu 200 giây hôm nay → đã dùng 500.
storage.setItem('myhome-practice-time-u1', JSON.stringify({ dev: 'pA', days: { [today]: 300 }, saved: {} }));
const state = readPractice('u1', storage);
assert.equal(usedToday(state, { practice: { pA: 100, pB: 200 } }, now), 500);
// Lịch học + số trên máy (lấy số lớn hơn của máy này).
const days = withLocalPractice('u1', { [today]: { cards: 5, practice: { pA: 100, pB: 200 } } }, now, storage);
assert.deepEqual(days[today], { cards: 5, practice: { pA: 300, pB: 200 } });
assert.deepEqual(withLocalPractice('', { x: 1 }, now, storage), { x: 1 });

// Hết giờ thì không bắt đầu được.
storage.setItem('myhome-practice-time-guest', JSON.stringify({ dev: 'pG', days: { [today]: 600 }, saved: {} }));
const guest = createPracticeClock({ role: 'guest', storage });
assert.equal(guest.left(), 0);
assert.equal(guest.start(() => {}), false);
const member = createPracticeClock({ uid: 'u1', role: 'member', storage });
assert.equal(member.limited, false);
// Lưu định kỳ (flush) không ép gửi studyProof; dừng/rời Phòng tập (stop) thì ép gửi ngay (final = true).
{
  const calls = [];
  const clock = createPracticeClock({ uid: 'u1', role: 'member', storage, save: (dev, days, final) => { calls.push(final); } });
  clock.flush();
  clock.start(() => {});
  storage.setItem('myhome-practice-time-u1', JSON.stringify({ dev: 'pA', days: { [today]: 400 }, saved: {} }));
  clock.stop();
  assert.deepEqual(calls, [false, true]);
}

// Gắn vào Phòng tập: Tính nhẩm và câu hỏi chủ đề đếm giờ; Thi đấu không tính.
const room = readFileSync(new URL('../src/modules/practice-room.js', import.meta.url), 'utf8');
assert.match(room, /createPracticeClock\(\{ uid, role, save: uid \? \(dev, days, final\) => savePracticeTime\(uid, dev, days, final\)/);
assert.match(room, /if \(!clock\.start\(onLimit\)\) \{ showLimit\(clock\.message\(\)\); return; \}/);
const quiz = readFileSync(new URL('../src/modules/practice-quiz.js', import.meta.url), 'utf8');
assert.match(quiz, /if \(clock && !clock\.start\(limitHit\)\)/);
assert.ok(quiz.indexOf("if (currentMode() === 'battle')") < quiz.lastIndexOf('clock.start(limitHit)'), 'Thi đấu không bật đồng hồ luyện tập');
console.log('PASS practice time');
