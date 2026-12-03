import assert from 'node:assert/strict';
import { LEVELS, MAX_LEVEL, carryCount, isCorrect, makeQuestion, nextProgress, questionKey } from '../src/modules/practice-math.js';

assert.equal(LEVELS.length, 13);
assert.equal(carryCount([2, 3]), 0);
assert.equal(carryCount([5, 7]), 1);
assert.equal(carryCount([68, 57]), 2);
assert.equal(carryCount([47, 58, 36]), 2);

// Ví dụ anh đã chốt cho từng cấp đều phải hợp luật của cấp đó.
const examples = [
  [[2, 3], [4, 1], [6, 3]], [[5, 7], [8, 3], [9, 6]], [[14, 2], [3, 25], [41, 7]], [[8, 12], [27, 6], [5, 49]],
  [[12, 25], [34, 42], [51, 36]], [[27, 35], [48, 26], [39, 45]], [[68, 57], [79, 86], [95, 38]],
  [[125, 4], [342, 18], [513, 26]], [[247, 38], [486, 57], [375, 68]], [[123, 456], [345, 231], [218, 465]],
  [[678, 459], [857, 768], [594, 378]], [[47, 58, 36], [25, 39, 18], [64, 27, 53]], [[128, 376, 245], [215, 348, 197], [463, 182, 259]]
];
// Luật kiểm theo thứ tự "số ngắn trước" như trong LEVELS.digits; ví dụ có thể viết đảo.
const asRule = (level, numbers) => {
  const digits = LEVELS[level].digits.map(d => Array.isArray(d) ? d : [d]);
  const rest = [...numbers];
  return digits.map(options => rest.splice(rest.findIndex(n => options.includes(String(n).length)), 1)[0]);
};
examples.forEach((list, level) => list.forEach(numbers => {
  const ordered = asRule(level, numbers);
  if (level === 2 || level === 3) ordered.sort((a, b) => a - b); // 1 chữ số trước
  assert.ok(LEVELS[level].check(ordered), `Lv ${level}: ${numbers.join('+')}`);
}));

// Sinh nhiều đề mỗi cấp: đúng số chữ số, không chữ số 0, đúng đáp án, không lặp phép vừa ra, có đổi thứ tự.
for (let level = 0; level <= MAX_LEVEL; level += 1) {
  let previous = null;
  let swapped = false;
  for (let i = 0; i < 400; i += 1) {
    const q = makeQuestion(level, previous);
    assert.equal(q.answer, q.numbers.reduce((a, b) => a + b, 0));
    q.numbers.forEach(n => assert.doesNotMatch(String(n), /0/, `Lv ${level}: có số 0 trong ${q.numbers}`));
    assert.equal(q.numbers.length, LEVELS[level].digits.length);
    const ordered = [...q.numbers].sort((a, b) => a - b);
    assert.ok(LEVELS[level].check(level === 7 || level === 8 || level === 2 || level === 3 ? ordered : asRule(level, q.numbers)), `Lv ${level}: ${q.numbers}`);
    if (previous) assert.notEqual(questionKey(q.numbers), questionKey(previous.numbers));
    if (q.numbers[0] < q.numbers[q.numbers.length - 1]) swapped = true;
    previous = q;
  }
  if (level >= 2) assert.ok(swapped, `Lv ${level}: chưa thấy đổi thứ tự`);
}
// Lv 1 luôn có nhớ, tổng 11–18; Lv 6 luôn > 100; Lv 10 nhớ ≥ 2 lần.
for (let i = 0; i < 300; i += 1) {
  const a = makeQuestion(1); assert.ok(a.answer >= 11 && a.answer <= 18);
  assert.ok(makeQuestion(6).answer > 100);
  assert.ok(carryCount(makeQuestion(10).numbers) >= 2);
  const b = makeQuestion(5); assert.ok(b.answer < 100 && carryCount(b.numbers) === 1);
}

assert.equal(isCorrect({ answer: 12 }, '12'), true);
assert.equal(isCorrect({ answer: 12 }, ' 12 '), true);
assert.equal(isCorrect({ answer: 12 }, '13'), false);
assert.equal(isCorrect({ answer: 0 }, ''), false);

// Đúng 3 câu liên tục lên cấp; sai/hết giờ 3 câu liên tục xuống cấp; không dưới 0, không quá 12.
let p = { level: 0, right: 0, wrong: 0 };
p = nextProgress(p, true); p = nextProgress(p, true); assert.equal(p.level, 0);
p = nextProgress(p, true); assert.deepEqual(p, { level: 1, right: 0, wrong: 0, moved: 1 });
p = nextProgress(p, true); p = nextProgress(p, true); p = nextProgress(p, false); p = nextProgress(p, true);
assert.equal(p.level, 1, 'sai xen giữa làm mất chuỗi đúng');
p = nextProgress(p, false); p = nextProgress(p, false); p = nextProgress(p, false);
assert.equal(p.level, 0); assert.equal(p.moved, -1);
p = nextProgress(p, false); p = nextProgress(p, false); p = nextProgress(p, false);
assert.equal(p.level, 0); assert.equal(p.moved, 0);
p = { level: 12, right: 2, wrong: 0 }; assert.equal(nextProgress(p, true).level, 12);

console.log('practice-math ok');
