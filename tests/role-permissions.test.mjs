// Phân quyền theo docs/PHAN-QUYEN.md (0.5.61).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeCard, questionOnlyCard, searchCards } from '../src/modules/anki-cards.js';

// Bản xem trước của Guest: phần ngoài 10 câu chỉ có câu hỏi, tìm theo đáp án không ra.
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
assert.match(rules, /ankiPreviews: học 20 câu đầu/);

// Đề xuất tag: Mod thêm/sửa của mình, chỉ Admin xoá.
assert.match(rules, /match \/lessonTagProposals\/\{proposalId\} \{[^}]*allow delete: if isAdmin\(\);/s);
assert.match(rules, /match \/shared\/lessonTagProposals \{\s*allow read: if isAdmin\(\) \|\| isMod\(\);\s*allow write: if isAdmin\(\);/);
const plans = readFileSync(new URL('../src/modules/lesson-plans.js', import.meta.url), 'utf8');
assert.match(plans, /batch\.delete\(tagProposalRef\(key, sessionKey\)\)/);

console.log('role-permissions: ok');
