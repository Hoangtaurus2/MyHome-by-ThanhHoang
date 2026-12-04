// Phòng tập: tính nhẩm phép cộng và phép trừ, mỗi phép 13 cấp (Lv 0–12). Đề sinh ngẫu nhiên và chấm bằng code, không gọi AI.
// Luật (anh chốt 2026-12-03): mọi chữ số trong đề là 1–9 (không số 0), đổi ngẫu nhiên thứ tự các số,
// không lặp phép vừa ra. Mỗi câu 8 giây (0.6.21); đúng 3 câu liên tục lên 1 cấp; sai/hết giờ 3 câu liên tục xuống 1 cấp.
// Phòng tập ra lẫn cộng và trừ chung một cấp (op 'mix', anh dặn 2026-12-04): mỗi câu chọn ngẫu nhiên một phép.

export const MAX_LEVEL = 12;
export const SECONDS_PER_QUESTION = 8;
export const OPERATIONS = { add: { label: 'Phép cộng', sign: '+' }, sub: { label: 'Phép trừ', sign: '−' }, mul: { label: 'Phép nhân', sign: '×' }, div: { label: 'Phép chia', sign: '÷' } };
export const STREAK_TO_MOVE = 3;

// Số lần nhớ khi cộng theo cột (tính cả nhớ từ cột trước).
export function carryCount(numbers) {
  let carry = 0;
  let count = 0;
  const width = Math.max(...numbers.map(n => String(n).length));
  for (let place = 0; place < width; place += 1) {
    const column = numbers.reduce((sum, n) => sum + Math.floor(n / 10 ** place) % 10, carry);
    carry = Math.floor(column / 10);
    if (carry) count += 1;
  }
  return count;
}

const sum = numbers => numbers.reduce((a, b) => a + b, 0);

// digits: số chữ số của từng số; check: điều kiện của cấp.
export const LEVELS = [
  { title: '1 chữ số + 1 chữ số, tổng ≤ 10, không nhớ', digits: [1, 1], check: n => sum(n) <= 10 },
  { title: '1 chữ số + 1 chữ số, tổng 11–18, có nhớ', digits: [1, 1], check: n => sum(n) >= 11 },
  { title: '1 chữ số + 2 chữ số, không nhớ', digits: [1, 2], check: n => carryCount(n) === 0 },
  { title: '1 chữ số + 2 chữ số, có nhớ', digits: [1, 2], check: n => n[0] + n[1] % 10 >= 10 },
  { title: '2 chữ số + 2 chữ số, không nhớ', digits: [2, 2], check: n => carryCount(n) === 0 },
  { title: '2 chữ số + 2 chữ số, nhớ hàng đơn vị, tổng < 100', digits: [2, 2], check: n => carryCount(n) === 1 && sum(n) < 100 },
  { title: '2 chữ số + 2 chữ số, nhớ 2 lần, tổng > 100', digits: [2, 2], check: n => carryCount(n) === 2 && sum(n) > 100 },
  { title: '3 chữ số + 1–2 chữ số, nhớ đúng 1 lần', digits: [3, [1, 2]], check: n => carryCount(n) === 1 },
  { title: '3 chữ số + 2 chữ số, nhớ 1–2 lần', digits: [3, 2], check: n => carryCount(n) >= 1 && carryCount(n) <= 2 },
  { title: '3 chữ số + 3 chữ số, nhớ đúng 1 lần', digits: [3, 3], check: n => carryCount(n) === 1 },
  { title: '3 chữ số + 3 chữ số, nhớ nhiều lần', digits: [3, 3], check: n => carryCount(n) >= 2 },
  { title: 'Cộng 3 số có 2 chữ số', digits: [2, 2, 2], check: () => true },
  { title: 'Cộng 3 số có 3 chữ số', digits: [3, 3, 3], check: () => true }
];

// Phép trừ (sửa 0.6.22 theo anh: cùng số chữ số với phép cộng cùng cấp). digits: [số bị trừ, các số trừ];
// "mượn" đếm như "nhớ" của phép cộng ngược lại (a − b = c ↔ c + b = a). Riêng Lv 1 và Lv 6 số bị trừ dài hơn
// vì 1 − 1 chữ số không thể mượn và 2 − 2 chữ số chỉ mượn được 1 lần.
const borrows = (top, subs, answer) => carryCount([answer, ...subs]);
export const SUB_LEVELS = [
  { title: '1 chữ số − 1 chữ số, không mượn', digits: [1, 1], check: () => true },
  { title: 'Số 11–18 trừ 1 chữ số, có mượn', digits: [2, 1], check: (top, subs, c) => top <= 18 && borrows(top, subs, c) === 1 },
  { title: '2 chữ số − 1 chữ số, không mượn', digits: [2, 1], check: (top, subs, c) => borrows(top, subs, c) === 0 },
  { title: '2 chữ số − 1 chữ số, có mượn', digits: [2, 1], check: (top, subs, c) => borrows(top, subs, c) === 1 },
  { title: '2 chữ số − 2 chữ số, không mượn', digits: [2, 2], check: (top, subs, c) => borrows(top, subs, c) === 0 },
  { title: '2 chữ số − 2 chữ số, có mượn', digits: [2, 2], check: (top, subs, c) => borrows(top, subs, c) === 1 },
  { title: '3 chữ số (dưới 200) − 2 chữ số, mượn 2 lần', digits: [3, 2], check: (top, subs, c) => top < 200 && borrows(top, subs, c) === 2 },
  { title: '3 chữ số − 1–2 chữ số, mượn đúng 1 lần', digits: [3, [1, 2]], check: (top, subs, c) => borrows(top, subs, c) === 1 },
  { title: '3 chữ số − 2 chữ số, mượn 1–2 lần', digits: [3, 2], check: (top, subs, c) => borrows(top, subs, c) >= 1 },
  { title: '3 chữ số − 3 chữ số, mượn đúng 1 lần', digits: [3, 3], check: (top, subs, c) => borrows(top, subs, c) === 1 },
  { title: '3 chữ số − 3 chữ số, mượn 2 lần', digits: [3, 3], check: (top, subs, c) => borrows(top, subs, c) >= 2 },
  { title: 'Trừ 3 số có 2 chữ số', digits: [2, 2, 2], check: () => true },
  { title: 'Trừ 3 số có 3 chữ số', digits: [3, 3, 3], check: () => true }
];
export const SUB_TITLES = SUB_LEVELS.map(rule => rule.title);
export const levelTitle = (op, level) => op === 'all' ? 'Cộng, trừ, nhân, chia ra lẫn nhau' : op === 'muldiv' ? `${MUL_LEVELS[level].title}\n${DIV_TITLES[level]}` : op === 'div' ? DIV_TITLES[level] : op === 'mul' ? MUL_LEVELS[level].title : op === 'sub' ? SUB_TITLES[level] : op === 'mix' ? `${LEVELS[level].title}\n${SUB_TITLES[level]}` : LEVELS[level].title;

const pick = (options, random) => Array.isArray(options) ? options[Math.floor(random() * options.length)] : options;
// Số có `length` chữ số, mỗi chữ số 1–9.
function randomNumber(length, random) {
  let value = 0;
  for (let i = 0; i < length; i += 1) value = value * 10 + 1 + Math.floor(random() * 9);
  return value;
}
function shuffle(list, random) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
// Cùng các số (bất kể thứ tự) thì coi là cùng một phép.
export const questionKey = numbers => [...numbers].sort((a, b) => a - b).join('+');

function makeDifference(level, avoid, random) {
  const rule = SUB_LEVELS[Math.min(Math.max(level, 0), MAX_LEVEL)];
  for (let tries = 0; tries < 5000; tries += 1) {
    const [top, ...subs] = rule.digits.map(d => randomNumber(pick(d, random), random));
    const answer = top - sum(subs);
    const key = questionKey([top, ...subs]);
    if (answer < 1 || key === avoid || !rule.check(top, subs, answer)) continue;
    return { level, op: 'sub', key, numbers: [top, ...subs], answer };
  }
  throw new Error(`Không sinh được phép trừ cho Lv ${level}`);
}

// Phép nhân (0.6.22, anh chốt 2026-12-04): mục riêng, 13 cấp. Lv 0–5 là bảng cửu chương, sau đó nhân với số 1 chữ số,
// cuối cùng 2 chữ số × 2 chữ số (Lv 12, được 15 giây).
const digit = (from, to, random) => from + Math.floor(random() * (to - from + 1));
// Số lần nhớ khi nhân số nhiều chữ số với số 1 chữ số.
export function mulCarryCount(number, factor) {
  let carry = 0;
  let count = 0;
  for (const d of String(number).split('').reverse()) {
    carry = Math.floor((Number(d) * factor + carry) / 10);
    if (carry) count += 1;
  }
  return count;
}
const table = factors => random => [pick(factors, random), digit(1, 9, random)];
// divisor: vị trí thừa số làm số chia khi đổi sang phép chia (bảng chia 7 → chia cho 7; chia cho số 1 chữ số; chia cho số 11–19).
const timesOne = (length, check) => ({ make: random => [randomNumber(length, random), digit(2, 9, random)], check, divisor: 1 });
export const MUL_LEVELS = [
  { title: 'Bảng nhân 2, 3, 5', make: table([2, 3, 5]) },
  { title: 'Bảng nhân 2 đến 5', make: table([2, 3, 4, 5]) },
  { title: 'Bảng nhân 6 đến 9', make: table([6, 7, 8, 9]) },
  { title: 'Bảng cửu chương 1 đến 5', make: table([1, 2, 3, 4, 5]) },
  { title: 'Bảng cửu chương 6, 7', make: table([6, 7]) },
  { title: 'Bảng cửu chương 8, 9', make: table([8, 9]) },
  { title: '2 chữ số × 1 chữ số, có nhớ, tích < 100', ...timesOne(2, ([a, b]) => mulCarryCount(a, b) >= 1 && a * b < 100) },
  { title: '2 chữ số × 1 chữ số, có nhớ, tích < 100', ...timesOne(2, ([a, b]) => mulCarryCount(a, b) >= 1 && a * b < 100) },
  { title: '2 chữ số × 1 chữ số, tích > 100', ...timesOne(2, ([a, b]) => a * b > 100) },
  { title: '2 chữ số × 1 chữ số, tích > 100', ...timesOne(2, ([a, b]) => a * b > 100) },
  { title: '3 chữ số × 1 chữ số, nhớ đúng 1 lần', ...timesOne(3, ([a, b]) => mulCarryCount(a, b) === 1) },
  { title: '3 chữ số × 1 chữ số, nhớ nhiều lần', ...timesOne(3, ([a, b]) => mulCarryCount(a, b) >= 2) },
  { title: '2 chữ số × 2 chữ số, một số từ 11 đến 19', make: random => [digit(11, 19, random), randomNumber(2, random)] }
];
// Phép chia (0.6.22): đối xứng phép nhân cùng cấp, a × b = c → c ÷ a = b (luôn chia hết). Số bị chia là tích
// nên có thể có chữ số 0 (vd 20 ÷ 4), như kết quả phép cộng.
export const DIV_TITLES = [
  'Bảng chia 2, 3, 5',
  'Bảng chia 2 đến 5',
  'Bảng chia 6 đến 9',
  'Bảng chia 1 đến 5',
  'Bảng chia 6, 7',
  'Bảng chia 8, 9',
  'Số dưới 100 chia 1 chữ số, thương 2 chữ số',
  'Số dưới 100 chia 1 chữ số, thương 2 chữ số',
  'Số 3 chữ số chia 1 chữ số, thương 2 chữ số',
  'Số 3 chữ số chia 1 chữ số, thương 2 chữ số',
  'Chia 1 chữ số, thương 3 chữ số (ứng với nhân nhớ 1 lần)',
  'Chia 1 chữ số, thương 3 chữ số (ứng với nhân nhớ nhiều lần)',
  'Chia cho số từ 11 đến 19, thương 2 chữ số'
];
// 15 giây cho câu khó (anh duyệt 2026-12-04): nhân chia Lv 12, cộng trừ Lv 11–12 (3 số).
const isMulDiv = op => op === 'mul' || op === 'div' || op === 'muldiv';
export const secondsFor = (op, level) => ((isMulDiv(op) ? level >= 12 : level >= 11) ? 15 : SECONDS_PER_QUESTION);

// Cùng cặp thừa số thì coi là lặp, kể cả đổi nhân ↔ chia (7 × 8 rồi 56 ÷ 7).
function makeProduct(level, avoid, random, op = 'mul') {
  const rule = MUL_LEVELS[Math.min(Math.max(level, 0), MAX_LEVEL)];
  for (let tries = 0; tries < 5000; tries += 1) {
    const numbers = rule.make(random);
    const key = `mul:${questionKey(numbers)}`;
    if ((rule.check && !rule.check(numbers)) || key === avoid) continue;
    const product = numbers[0] * numbers[1];
    if (op === 'div') {
      const divisor = numbers[rule.divisor ?? 0];
      return { level, op, key, numbers: [product, divisor], answer: product / divisor };
    }
    const shuffled = shuffle(numbers, random);
    return { level, op, key, numbers: shuffled, answer: product };
  }
  throw new Error(`Không sinh được phép nhân cho Lv ${level}`);
}

// Tổng hợp (op 'all', 0.6.22): mỗi câu chọn ngẫu nhiên 1 trong 4 phép, theo luật của phép đó ở cùng cấp.
export function makeQuestion(level, previous = null, { op: wanted = 'add', random = Math.random } = {}) {
  if (wanted === 'all') return makeQuestion(level, previous, { op: pick(['add', 'sub', 'mul', 'div'], random), random });
  if (isMulDiv(wanted)) {
    const pickOp = wanted === 'muldiv' ? (random() < 0.5 ? 'mul' : 'div') : wanted;
    return makeProduct(level, previous?.key || '', random, pickOp);
  }
  const op = wanted === 'mix' ? (random() < 0.5 ? 'add' : 'sub') : wanted;
  if (op === 'sub') return makeDifference(level, previous?.key || '', random);
  const rule = LEVELS[Math.min(Math.max(level, 0), MAX_LEVEL)];
  const avoid = previous ? previous.key : '';
  for (let tries = 0; tries < 5000; tries += 1) {
    const numbers = rule.digits.map(d => randomNumber(pick(d, random), random));
    const key = questionKey(numbers); // cùng bộ số thì coi là lặp, kể cả đổi cộng ↔ trừ
    if (!rule.check(numbers) || key === avoid) continue;
    const shuffled = shuffle(numbers, random);
    return { level, op, key, numbers: shuffled, answer: sum(shuffled) };
  }
  throw new Error(`Không sinh được đề cho Lv ${level}`);
}

export const questionText = question => question.numbers.join(` ${OPERATIONS[question.op].sign} `);

export const isCorrect = (question, typed) => String(typed ?? '').trim() !== '' && Number(String(typed).trim()) === question.answer;

// Cập nhật cấp sau mỗi câu. ok = trả lời đúng (sai hoặc hết giờ đều là false).
export function nextProgress(progress, ok) {
  let { level, right, wrong } = { level: 0, right: 0, wrong: 0, ...progress };
  if (ok) { right += 1; wrong = 0; } else { wrong += 1; right = 0; }
  let moved = 0;
  if (right >= STREAK_TO_MOVE) { right = 0; if (level < MAX_LEVEL) { level += 1; moved = 1; } }
  if (wrong >= STREAK_TO_MOVE) { wrong = 0; if (level > 0) { level -= 1; moved = -1; } }
  return { level, right, wrong, moved };
}
