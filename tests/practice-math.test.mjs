import assert from 'node:assert/strict';
import { DIV_TITLES, LEVELS, MAX_LEVEL, MUL_LEVELS, SECONDS_PER_QUESTION, mulCarryCount, secondsFor, SUB_TITLES, carryCount, isCorrect, levelTitle, makeQuestion, nextProgress, questionKey, questionText } from '../src/modules/practice-math.js';

assert.equal(LEVELS.length, 13);
assert.equal(carryCount([2, 3]), 0);
assert.equal(carryCount([5, 7]), 1);
assert.equal(carryCount([68, 57]), 2);
assert.equal(carryCount([47, 58, 36]), 2);

// Ví dụ anh đã chốt cho từng cấp đều phải hợp luật của cấp đó.
const examples = [
  [[2, 3], [4, 1], [6, 3]], [[5, 7], [8, 3], [9, 6]], [[14, 2], [3, 25], [41, 7]], [[8, 12], [27, 6], [5, 49]],
  [[12, 25], [34, 42], [51, 36]], [[27, 35], [48, 26], [39, 45]], [[68, 57], [79, 86], [95, 38]],
  [[257, 5], [342, 18], [826, 37]], [[247, 38], [486, 57], [375, 68]], [[345, 238], [218, 465], [127, 356]],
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
// Lv 7, Lv 9 nhớ đúng 1 lần (anh duyệt 2026-12-04).
for (let i = 0; i < 300; i += 1) [7, 9].forEach(level => assert.equal(carryCount(makeQuestion(level).numbers), 1));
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

// Phép trừ: cùng số chữ số với phép cộng cùng cấp (anh sửa 0.6.22), mỗi câu 8 giây.
assert.equal(SECONDS_PER_QUESTION, 8);
assert.equal(SUB_TITLES.length, 13);
assert.equal(levelTitle('sub', 0), '1 chữ số − 1 chữ số, không mượn');
assert.equal(levelTitle('add', 0), LEVELS[0].title);
assert.equal(questionText({ op: 'sub', numbers: [97, 21, 55] }), '97 − 21 − 55');
assert.equal(questionText({ op: 'add', numbers: [2, 3] }), '2 + 3');
const len = n => String(n).length;
const subShape = { 0: [1, 1], 1: [2, 1], 2: [2, 1], 3: [2, 1], 4: [2, 2], 5: [2, 2], 6: [3, 2], 8: [3, 2], 9: [3, 3], 10: [3, 3], 11: [2, 2, 2], 12: [3, 3, 3] };
const subBorrows = { 0: [0], 1: [1], 2: [0], 3: [1], 4: [0], 5: [1], 6: [2], 7: [1], 8: [1, 2], 9: [1], 10: [2] };
for (let level = 0; level <= MAX_LEVEL; level += 1) {
  let previous = null;
  for (let i = 0; i < 400; i += 1) {
    const q = makeQuestion(level, previous, { op: 'sub' });
    const [top, ...rest] = q.numbers;
    assert.equal(q.op, 'sub');
    assert.equal(q.answer, top - rest.reduce((a, b) => a + b, 0));
    assert.ok(q.answer > 0);
    q.numbers.forEach(n => assert.doesNotMatch(String(n), /0/, `Lv ${level} trừ: có số 0 trong ${q.numbers}`));
    if (subShape[level]) assert.deepEqual(q.numbers.map(len), subShape[level], `Lv ${level}: ${questionText(q)}`);
    if (level === 7) assert.ok(len(top) === 3 && len(rest[0]) <= 2);
    if (subBorrows[level]) assert.ok(subBorrows[level].includes(carryCount([q.answer, ...rest])), `Lv ${level} mượn: ${questionText(q)}`);
    if (level === 1) assert.ok(top <= 18);
    if (level === 6) assert.ok(top < 200);
    if (previous) assert.notEqual(q.key, previous.key);
    previous = q;
  }
}

// Ra lẫn cộng trừ chung một cấp: có cả hai phép, không lặp bộ số vừa ra kể cả đổi phép.
for (let level = 0; level <= MAX_LEVEL; level += 1) {
  const seen = new Set();
  let previous = null;
  for (let i = 0; i < 200; i += 1) {
    const q = makeQuestion(level, previous, { op: 'mix' });
    seen.add(q.op);
    if (previous) assert.notEqual(q.key, previous.key);
    previous = q;
  }
  assert.deepEqual([...seen].sort(), ['add', 'sub'], `Lv ${level}: phải có cả cộng và trừ`);
}
assert.equal(levelTitle('mix', 1), `${LEVELS[1].title}\n${SUB_TITLES[1]}`);

// Phép nhân (0.6.22): 13 cấp anh chốt, Lv 12 được 15 giây.
assert.equal(MUL_LEVELS.length, 13);
assert.equal(mulCarryCount(213, 3), 0);
assert.equal(mulCarryCount(16, 4), 1);
assert.equal(mulCarryCount(274, 6), 3);
assert.deepEqual([0, 11, 12].map(level => secondsFor('mul', level)), [8, 8, 15]);
assert.deepEqual([0, 10, 11, 12].map(level => secondsFor('mix', level)), [8, 8, 15, 15]);
assert.equal(questionText({ op: 'mul', numbers: [7, 8] }), '7 × 8');
const tables = { 0: [2, 3, 5], 1: [2, 3, 4, 5], 2: [6, 7, 8, 9], 3: [1, 2, 3, 4, 5], 4: [6, 7], 5: [8, 9] };
for (let level = 0; level <= MAX_LEVEL; level += 1) {
  let previous = null;
  for (let i = 0; i < 300; i += 1) {
    const q = makeQuestion(level, previous, { op: 'mul' });
    const [a, b] = [...q.numbers].sort((x, y) => x - y);
    assert.equal(q.op, 'mul');
    assert.equal(q.answer, a * b);
    q.numbers.forEach(n => assert.doesNotMatch(String(n), /0/));
    if (previous) assert.notEqual(q.key, previous.key);
    if (tables[level]) assert.ok(tables[level].includes(a) || tables[level].includes(b), `Lv ${level}: ${a}×${b}`);
    if (tables[level]) assert.ok(a <= 9 && b <= 9);
    if (level === 6 || level === 7) assert.ok(len(b) === 2 && a >= 2 && q.answer < 100 && mulCarryCount(b, a) >= 1, `Lv ${level}: ${a}×${b}`);
    if (level === 8 || level === 9) assert.ok(len(b) === 2 && q.answer > 100);
    if (level === 10) assert.ok(len(b) === 3 && len(a) === 1 && mulCarryCount(b, a) === 1);
    if (level === 11) assert.ok(len(b) === 3 && len(a) === 1 && mulCarryCount(b, a) >= 2);
    if (level === 12) assert.ok(a >= 11 && a <= 19 && len(b) === 2);
    previous = q;
  }
}

// Phép chia (0.6.22): đối xứng phép nhân cùng cấp, luôn chia hết; ra lẫn với phép nhân trong mục Nhân chia.
assert.equal(DIV_TITLES.length, 13);
assert.equal(questionText({ op: 'div', numbers: [56, 7] }), '56 ÷ 7');
assert.deepEqual([11, 12].map(level => secondsFor('muldiv', level)), [8, 15]);
assert.equal(levelTitle('muldiv', 4), `${MUL_LEVELS[4].title}\n${DIV_TITLES[4]}`);
for (let level = 0; level <= MAX_LEVEL; level += 1) {
  let previous = null;
  const seen = new Set();
  for (let i = 0; i < 300; i += 1) {
    const d = makeQuestion(level, null, { op: 'div' });
    const [dividend, divisor] = d.numbers;
    assert.equal(d.answer * divisor, dividend);
    assert.doesNotMatch(String(divisor), /0/);
    assert.doesNotMatch(String(d.answer), /0/);
    if (tables[level]) assert.ok(tables[level].includes(divisor) && d.answer <= 9, `Lv ${level}: ${questionText(d)}`);
    if (level >= 6 && level <= 11) assert.ok(divisor >= 2 && divisor <= 9);
    if (level >= 6 && level <= 9) assert.equal(len(d.answer), 2);
    if (level === 10 || level === 11) assert.equal(len(d.answer), 3);
    if (level === 12) assert.ok(divisor >= 11 && divisor <= 19 && len(d.answer) === 2);
    const q = makeQuestion(level, previous, { op: 'muldiv' });
    seen.add(q.op);
    if (previous) assert.notEqual(q.key, previous.key);
    previous = q;
  }
  assert.deepEqual([...seen].sort(), ['div', 'mul']);
}

// Tổng hợp: ra đủ 4 phép, mỗi câu đúng luật phép đó.
for (let level = 0; level <= MAX_LEVEL; level += 1) {
  const seen = new Set();
  let previous = null;
  for (let i = 0; i < 300; i += 1) {
    const q = makeQuestion(level, previous, { op: 'all' });
    seen.add(q.op);
    if (previous) assert.notEqual(q.key, previous.key);
    previous = q;
  }
  assert.deepEqual([...seen].sort(), ['add', 'div', 'mul', 'sub']);
}
assert.equal(levelTitle('all', 3), 'Cộng, trừ, nhân, chia ra lẫn nhau');

console.log('practice-math ok');
