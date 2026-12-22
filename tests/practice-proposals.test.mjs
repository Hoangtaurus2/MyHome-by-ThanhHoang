import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyProposal, buildProposal, canProposePractice, proposalFormHtml, proposalItemHtml } from '../src/modules/practice-proposals.js';

// Ai gửi đề xuất: User, Member, Mod. Admin sửa thẳng, Khách không gửi được.
assert.deepEqual(['user', 'member', 'mod', 'admin', 'guest'].map(canProposePractice), [true, true, true, false, false]);

const card = { id: 'card1', type: 'mcq', question: 'Số 1 là?', choices: ['Xương trán', 'Xương đỉnh', 'Xương gò má', 'Xương mũi', ''], correct: 2, image: 'img_grays8x261' };
const order = [3, 2, 0, 1]; // thứ tự đang hiện
const shown = order.map(index => card.choices[index]);

// Hộp đề xuất không làm lộ đáp án đúng.
const form = proposalFormHtml({ card, title: 'Sọ: <b>' }, order);
assert.match(form, /<option value="">Giữ nguyên<\/option>/);
assert.doesNotMatch(form, /selected/);
assert.match(form, /Sọ: &lt;b&gt;/);
assert.ok(form.indexOf('value="Xương mũi"') < form.indexOf('value="Xương gò má"'));

// Sửa chữ ở ô thứ hai (chỗ 2 trong gói), giữ đáp án (−1); seen = lựa chọn như lúc thấy để Admin ghép về ô gốc.
const edited = buildProposal(card, order, { question: 'Số 1 là xương nào?', choices: [shown[0], 'Xương gò má (Zygomatic)', shown[2], shown[3]] });
assert.deepEqual(edited, { proposed: { question: 'Số 1 là xương nào?', choices: ['Xương trán', 'Xương đỉnh', 'Xương gò má (Zygomatic)', 'Xương mũi', ''], correct: -1, seen: card.choices }, note: '', error: '' });
// Đổi đáp án sang ô A đang hiện = chỗ 3 trong gói.
assert.equal(buildProposal(card, order, { question: card.question, choices: shown, answer: '0' }).proposed.correct, 3);
// Chọn đáp án (kể cả trùng ô đầu) là có sửa.
assert.equal(buildProposal(card, order, { question: card.question, choices: shown, answer: '2' }).error, '');
// Chưa sửa gì thì báo; chỉ ghi chú thì gửi được; bỏ trống lựa chọn thì báo.
assert.match(buildProposal(card, order, { question: card.question, choices: shown }).error, /chưa sửa gì/);
assert.equal(buildProposal(card, order, { question: card.question, choices: shown, note: ' Hình mờ ' }).note, 'Hình mờ');
assert.match(buildProposal(card, order, { question: 'x', choices: ['', shown[1], shown[2], shown[3]] }).error, /Nhập đủ/);

// Duyệt: ảnh giữ nguyên, kể cả khi đề xuất gửi kèm trường lạ.
const applied = applyProposal(card, { ...edited.proposed, image: 'img_khac12345', type: 'flip' });
assert.equal(applied.image, card.image);
assert.equal(applied.type, 'mcq');
assert.equal(applied.choices[2], 'Xương gò má (Zygomatic)');
assert.equal(applied.correct, 2, 'giữ đáp án cũ');

// 0.7.4: người gửi thấy gói công khai (lựa chọn đã xếp lại, không có đáp án); Admin ghép về ô gốc theo chữ.
{
  const original = { ...card, correct: 0 }; // dữ liệu thật: đáp án ở ô A
  const packCard = { ...card, choices: ['Xương mũi', 'Xương đỉnh', 'Xương trán', 'Xương gò má', ''], correct: 0 }; // correct trong gói chỉ là số mặc định
  const view = [2, 0, 3, 1];
  const seenNow = view.map(index => packCard.choices[index]);
  const fix = buildProposal(packCard, view, { question: packCard.question, choices: seenNow.map(text => (text === 'Xương mũi' ? 'Xương mũi (Nasal)' : text)), answer: String(seenNow.indexOf('Xương đỉnh')) });
  assert.equal(fix.error, '');
  const result = applyProposal(original, fix.proposed);
  assert.deepEqual(result.choices, ['Xương trán', 'Xương đỉnh', 'Xương gò má', 'Xương mũi (Nasal)', '']);
  assert.equal(result.correct, 1);
  // Giữ đáp án: vẫn là Xương trán (ô gốc 0).
  const keep = buildProposal(packCard, view, { question: 'Câu mới?', choices: seenNow });
  assert.equal(applyProposal(original, keep.proposed).correct, 0);
  // Câu đã bị sửa trước khi duyệt (chữ không còn khớp): không ghép bừa.
  assert.equal(applyProposal({ ...original, choices: ['Khác', 'Xương đỉnh', 'Xương gò má', 'Xương mũi', ''] }, keep.proposed), null);
  assert.match(proposalItemHtml({ id: 'u__pq_1', name: 'An', questionId: 'pq_1', card: { ...original, choices: ['Khác', 'B', 'C', 'D', ''] }, proposed: keep.proposed, note: '' }), /không ghép được/);
}

// Danh sách duyệt: cũ và mới, chữ người dùng gửi được mã hoá.
const item = { id: 'u1__pq_1', name: '<i>An</i>', title: 'Sọ', questionId: 'pq_1', card, proposed: { ...edited.proposed, question: '<img src=x onerror=alert(1)>' }, note: '<script>' };
const html = proposalItemHtml(item);
assert.match(html, /<del>Số 1 là\?<\/del>/);
assert.doesNotMatch(html, /<img src=x|<script>|<i>An/);
assert.match(html, /data-proposal-approve="u1__pq_1"/);
assert.doesNotMatch(proposalItemHtml({ ...item, proposed: { question: card.question, choices: card.choices, correct: -1, seen: card.choices } }), /data-proposal-approve/, 'chỉ có ghi chú thì không có nút Đồng ý sửa');
assert.match(proposalItemHtml({ ...item, card: null }), /không còn trong Phòng tập/);

// Tầng database: câu, gói, mục lục, ảnh chỉ Admin ghi.
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
assert.match(rules, /match \/practicePacks\/\{packId\} \{\s*allow read: if true;\s*allow write: if isAdmin\(\) &&/);
// Bản gốc có đáp án và gói đủ đáp án chỉ Admin đọc (0.7.4).
assert.match(rules, /match \/practiceQuestions\/\{questionId\} \{\s*allow read: if isAdmin\(\);/);
assert.match(rules, /match \/practiceAdminPacks\/\{packId\} \{\s*allow read: if isAdmin\(\);/);
assert.match(rules, /match \/shared\/practiceIndex \{\s*allow read: if true;\s*allow write: if isAdmin\(\);/);
assert.doesNotMatch(readFileSync(new URL('../storage.rules', import.meta.url), 'utf8'), /isEditor/);
console.log('PASS practice proposals');
