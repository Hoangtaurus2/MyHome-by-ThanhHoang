// Phòng tập: tính nhẩm phép cộng và phép trừ, mỗi phép 13 cấp (Lv 0–12). Đề sinh ngẫu nhiên và chấm bằng code, không gọi AI.
// Luật (anh chốt 2026-12-03): mọi chữ số trong đề là 1–9 (không số 0), đổi ngẫu nhiên thứ tự các số,
// không lặp phép vừa ra. Mỗi câu 8 giây (0.6.21); đúng 3 câu liên tục lên 1 cấp; sai/hết giờ 3 câu liên tục xuống 1 cấp.
// Phép trừ (0.6.21) đối xứng phép cộng: lấy một phép cộng hợp luật cấp đó, đề là tổng trừ đi các số còn lại
// (a + b = s → s − a = b), nên "nhớ" ở phép cộng thành "mượn" đúng ở các cột đó.
// Phòng tập ra lẫn cộng và trừ chung một cấp (op 'mix', anh dặn 2026-12-04): mỗi câu chọn ngẫu nhiên một phép.

export const MAX_LEVEL = 12;
export const SECONDS_PER_QUESTION = 8;
export const OPERATIONS = { add: { label: 'Phép cộng', sign: '+' }, sub: { label: 'Phép trừ', sign: '−' } };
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
  { title: '3 chữ số + 1–2 chữ số, nhớ tối đa 1 lần', digits: [3, [1, 2]], check: n => carryCount(n) <= 1 },
  { title: '3 chữ số + 2 chữ số, nhớ 1–2 lần', digits: [3, 2], check: n => carryCount(n) >= 1 && carryCount(n) <= 2 },
  { title: '3 chữ số + 3 chữ số, nhớ tối đa 1 lần', digits: [3, 3], check: n => carryCount(n) <= 1 },
  { title: '3 chữ số + 3 chữ số, nhớ nhiều lần', digits: [3, 3], check: n => carryCount(n) >= 2 },
  { title: 'Cộng 3 số có 2 chữ số', digits: [2, 2, 2], check: () => true },
  { title: 'Cộng 3 số có 3 chữ số', digits: [3, 3, 3], check: () => true }
];

// Tên cấp của phép trừ (cùng luật sinh với LEVELS, xem đầu file).
export const SUB_TITLES = [
  'Trừ trong phạm vi 10, không mượn',
  'Số 11–18 trừ 1 chữ số, có mượn',
  '2 chữ số − 1 chữ số, không mượn',
  '2 chữ số − 1 chữ số, có mượn',
  '2 chữ số − 2 chữ số, không mượn',
  '2 chữ số − 2 chữ số, mượn 1 lần',
  '3 chữ số − 2 chữ số, mượn 2 lần',
  '3 chữ số − 1–2 chữ số, mượn tối đa 1 lần',
  '3 chữ số − 2 chữ số, mượn 1–2 lần',
  'Số 3–4 chữ số − 3 chữ số, mượn tối đa 1 lần',
  'Số 3–4 chữ số − 3 chữ số, mượn nhiều lần',
  'Trừ liên tiếp 2 số có 2 chữ số',
  'Trừ liên tiếp 2 số có 3 chữ số'
];
export const levelTitle = (op, level) => op === 'sub' ? SUB_TITLES[level] : op === 'mix' ? `${LEVELS[level].title}\n${SUB_TITLES[level]}` : LEVELS[level].title;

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

// Phép trừ từ một phép cộng: số ngắn hơn bị trừ (2 chữ số − 1 chữ số…); dài bằng nhau thì chọn ngẫu nhiên.
function asSubtraction(numbers, random) {
  const total = sum(numbers);
  if (/0/.test(String(total))) return null; // số bị trừ cũng không có chữ số 0
  const lengths = numbers.map(n => String(n).length);
  const index = numbers.length === 2 && lengths[0] !== lengths[1]
    ? lengths.indexOf(Math.max(...lengths))
    : Math.floor(random() * numbers.length);
  const subtracted = shuffle(numbers.filter((_, i) => i !== index), random);
  return { numbers: [total, ...subtracted], answer: numbers[index] };
}

export function makeQuestion(level, previous = null, { op: wanted = 'add', random = Math.random } = {}) {
  const op = wanted === 'mix' ? (random() < 0.5 ? 'add' : 'sub') : wanted;
  const rule = LEVELS[Math.min(Math.max(level, 0), MAX_LEVEL)];
  const avoid = previous ? previous.key : '';
  for (let tries = 0; tries < 5000; tries += 1) {
    const numbers = rule.digits.map(d => randomNumber(pick(d, random), random));
    const key = questionKey(numbers); // cùng bộ số thì coi là lặp, kể cả đổi cộng ↔ trừ
    if (!rule.check(numbers) || key === avoid) continue;
    if (op === 'sub') {
      const question = asSubtraction(numbers, random);
      if (question) return { level, op, key, ...question };
      continue;
    }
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
