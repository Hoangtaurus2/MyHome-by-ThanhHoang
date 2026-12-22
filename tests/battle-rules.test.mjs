import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BATTLE_SIZE, allAnswered, answerPoints, battleBoard, battleCode, battleQuestions, cleanName, isBattleCode, playerId, publicQuestions, withAnswers } from '../src/modules/battle-rules.js';

// Điểm = số giây còn lại lúc bấm đúng (ví dụ của anh: bấm lúc đồng hồ chỉ 8 → 8 điểm, chỉ 2 → 2 điểm); sai = 0.
assert.equal(answerPoints(1500, true), 9);
assert.equal(answerPoints(2000, true), 8);
assert.equal(answerPoints(2001, true), 8);
assert.equal(answerPoints(8500, true), 2);
assert.equal(answerPoints(0, true), 10);
assert.equal(answerPoints(10000, true), 0);
assert.equal(answerPoints(12000, true), 0);
assert.equal(answerPoints(1000, false), 0);
assert.equal(answerPoints(-5, true), 0);

assert.ok(isBattleCode(battleCode()));
assert.ok(!/[IO01]/.test(Array.from({ length: 50 }, () => battleCode()).join('')));
assert.ok(!isBattleCode('abc123'));
assert.match(playerId(), /^[A-Za-z0-9]{20}$/);
assert.equal(cleanName('  Hoàng   Trần  '), 'Hoàng Trần');
assert.equal(cleanName('x'.repeat(50)).length, 30);

// Mỗi trận 20 câu; lựa chọn xáo sẵn, đáp án đúng theo thứ tự mới.
const card = n => ({ type: 'mcq', question: `Câu ${n}?`, choices: ['A', 'B', 'C', 'D'], correct: 2, image: `img_${n}xxxx` });
const items = Array.from({ length: 30 }, (_, n) => ({ id: `pq_n${n}`, card: card(n), title: `T${n}` }));
// Gói không có đáp án (0.7.4): đáp án cả ván do chủ phòng hỏi practiceAnswers({ battle }), ghép theo chữ.
const draft = battleQuestions(items);
assert.ok(draft.every(item => !('correct' in item) && item.id.startsWith('pq_n')));
const questions = withAnswers(draft, Object.fromEntries(items.map(item => [item.id, 'C'])));
assert.equal(questions.length, BATTLE_SIZE);
for (const item of questions) {
  assert.equal(item.choices[item.correct], 'C');
  assert.equal(item.choices.length, 4);
}
assert.equal(withAnswers(draft.slice(0, 1), {})[0].correct, -1);
assert.equal(questions[3].image, 'img_3xxxx');

// Phòng ai có mã cũng đọc được nên câu đưa lên phòng không kèm đáp án (0.7.4).
assert.ok(publicQuestions(questions).every(item => !('correct' in item) && item.choices.length === 4));
const battle = readFileSync(new URL('../src/modules/practice-battle.js', import.meta.url), 'utf8');
assert.match(battle, /questions: publicQuestions\(draft\)/);
assert.match(battle, /withAnswers\(draft, await roomAnswers\(code\)\)/);
assert.match(battle, /answer: questions\[at\]\.correct, board/);

// Phòng cũ quá 1 ngày bị xoá cả người chơi bên trong.
{
  const { deleteOldBattles } = await import('../functions/src/battle-cleanup.js');
  const gone = []; let asked;
  const db = { collection: name => ({ where: (field, op, date) => { asked = [name, field, op, date.toISOString()]; return { limit: () => ({ get: async () => ({ docs: [{ ref: 'r1' }, { ref: 'r2' }] }) }) }; } }), recursiveDelete: async ref => gone.push(ref) };
  assert.equal(await deleteOldBattles(db, new Date('2026-12-22T17:05:00Z')), 2);
  assert.deepEqual(asked, ['battles', 'createdAt', '<', '2026-12-21T17:05:00.000Z']);
  assert.deepEqual(gone, ['r1', 'r2']);
}

// Bảng điểm: cộng các câu đúng theo giây sớm, câu sai/không trả lời không có điểm.
const fixed = [{ correct: 0 }, { correct: 1 }, { correct: 2 }];
const start = { 0: 1000, 1: 20000, 2: 40000 };
const players = [
  { id: 'aaaaaaaaaa', name: 'An', answers: { 0: { choice: 0, at: 3000 }, 1: { choice: 1, at: 28000 }, 2: { choice: 0, at: 41000 } } },
  { id: 'bbbbbbbbbb', name: 'Bình', answers: { 0: { choice: 0, at: 1500 }, 2: { choice: 2, at: 45000 } } }
];
const board = battleBoard(players, fixed, start, 2);
assert.deepEqual(board, [{ key: 'bbbbbb', name: 'Bình', score: 15 }, { key: 'aaaaaa', name: 'An', score: 10 }]);
assert.deepEqual(battleBoard(players, fixed, start, 0).map(row => row.score), [10, 8]);
assert.ok(allAnswered(players, 0));
assert.ok(!allAnswered(players, 1));
assert.ok(!allAnswered([], 0));

// Luật Firestore: người chơi không cần đăng nhập, chỉ thêm đúng câu đang hỏi, không sửa câu đã chọn.
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
assert.match(rules, /match \/battles\/\{code\}/);
assert.match(rules, /match \/players\/\{pid\}/);
assert.match(rules, /addedKeys\(\) == \[string\(room\(\)\.current\)\]\.toSet\(\)/);

console.log('PASS battle rules');
