// Phân quyền theo docs/PHAN-QUYEN.md (0.5.61).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeCard, questionOnlyCard, questionOnlyRole, searchCards } from '../src/modules/anki-cards.js';

// Tra cứu: User chỉ thấy câu hỏi, không tìm ra và không thấy đáp án.
assert.equal(questionOnlyRole('user'), true);
for (const role of ['admin', 'mod', 'member', 'guest']) assert.equal(questionOnlyRole(role), false);
const flip = questionOnlyCard(normalizeCard({ id: 'flip1', front: 'Cơ thang, NU?', back: 'Ụ chẩm ngoài', backImage: 'img1' }));
assert.equal(flip.front, 'Cơ thang, NU?');
assert.equal(flip.back, '');
assert.equal(flip.backImage, '');
assert.equal(searchCards([flip], 'u cham').length, 0);
assert.equal(searchCards([flip], 'co thang').length, 1);
const mcq = questionOnlyCard(normalizeCard({ id: 'mcq1', type: 'mcq', question: 'Câu?', choices: ['a', 'b', 'c', 'd', ''], correct: 2, explanation: 'Vì c' }));
assert.equal(mcq.correct, -1);
assert.equal(mcq.explanation, '');
const occ = questionOnlyCard(normalizeCard({ id: 'occ1', type: 'occlusion', title: 'Ảnh', image: 'img2', masks: [{ x: 1, y: 1, w: 5, h: 5, label: 'Cơ delta' }] }));
assert.equal(occ.masks[0].label, '');
assert.equal(searchCards([occ], 'delta').length, 0);

// Chỉ Admin tạo tài khoản con.
const managed = readFileSync(new URL('../src/modules/managed-accounts.js', import.meta.url), 'utf8');
assert.match(managed, /if \(account\.role === 'admin'\) return \['mod', 'member', 'user'\];\n  return \[\];/);

// Lịch học cá nhân: Member và Mod.
const livingRoom = readFileSync(new URL('../src/modules/living-room.js', import.meta.url), 'utf8');
assert.match(livingRoom, /PERSONAL_TIMETABLE_ROLES = \['member', 'mod'\]/);

// Luật: Mod không đưa bộ đã đăng về Nháp.
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
assert.match(rules, /!\(resource\.data\.status == 'published' && request\.resource\.data\.status == 'draft'\)/);
assert.doesNotMatch(rules, /10 câu đầu/);

console.log('role-permissions: ok');
