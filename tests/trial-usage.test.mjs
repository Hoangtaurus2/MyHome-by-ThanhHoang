import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TRIAL_LIMITS, isTrialRole, loadTrialUsage, recordTrialUsage, trialAllows, trialLimit, trialLimitMessage, trialRemaining, trialStartMessage, useTrial } from '../src/modules/trial-usage.js';

// User: thẻ theo lửa (gốc 200, xem study-fire), 50 lượt tra cứu (0.6.53), 10 lần hỏi AI mỗi ngày; Member/Mod/Admin không giới hạn; Guest bị chặn riêng.
assert.deepEqual(TRIAL_LIMITS, { user: { cards: 200, search: 50, ai: 10 } });
// Chưa tải lửa thì User học tạm 200 thẻ.
assert.equal(trialLimit('user', 'cards'), 200);
for (const role of ['member', 'mod', 'admin']) {
  assert.equal(isTrialRole(role), false, role);
  for (const kind of ['cards', 'search', 'ai']) assert.equal(trialLimit(role, kind), Infinity);
}
assert.equal(isTrialRole('guest'), false);
assert.equal(isTrialRole('user'), true);

// Dùng lại thứ đã dùng không tốn lượt; hết lượt thì chỉ còn dùng lại được thứ cũ.
assert.equal(trialAllows([], 'a', 2), true);
assert.equal(trialAllows(['a'], 'b', 2), true);
assert.equal(trialAllows(['a', 'b'], 'c', 2), false);
assert.equal(trialAllows(['a', 'b'], 'a', 2), true);
assert.equal(trialRemaining(['a'], 2), 1);
assert.equal(trialRemaining(['a', 'b', 'c'], 2), 0);
assert.match(trialLimitMessage('user', 'cards'), /Hôm nay User học được 200 thẻ, đã hết\. Giữ lửa/);
assert.match(trialLimitMessage('user', 'search'), /50 kết quả tra cứu mỗi ngày/);
assert.match(trialLimitMessage('user', 'ai'), /hỏi AI được 10 lần mỗi ngày/);
assert.equal(trialStartMessage('user', 'cards', ['x']), 'Hôm nay User học được 200 thẻ (giữ lửa để tăng). Còn 199/200.');

// Không có tài khoản: lưu trong trình duyệt, không trùng, sang ngày mới về 0.
const memory = new Map();
globalThis.localStorage = { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, String(value)) };
await recordTrialUsage('', 'cards', ['d:1', 'd:2']);
await recordTrialUsage('', 'cards', 'd:1');
await recordTrialUsage('', 'search', 'd:c1');
assert.deepEqual(await loadTrialUsage(''), { cards: ['d:1', 'd:2'], search: ['d:c1'], ai: [] });
const tomorrow = new Date(Date.now() + 24 * 3600 * 1000);
assert.deepEqual(await loadTrialUsage('', tomorrow), { cards: [], search: [], ai: [] });

// useTrial: 50 lượt tra cứu, xem lại kết quả cũ không tính.
for (let index = 2; index <= 50; index += 1) assert.equal(await useTrial('', 'user', 'search', `d:c${index}`), '');
assert.match(await useTrial('', 'user', 'search', 'd:c51'), /hôm nay đã hết/);
assert.equal(await useTrial('', 'user', 'search', 'd:c1'), '');
assert.equal(await useTrial('', 'member', 'search', 'd:c99'), '');

const trialSource = readFileSync(new URL('../src/modules/trial-usage.js', import.meta.url), 'utf8');
assert.match(trialSource, /const docIdFor = \(kind, now\) => `\$\{kind\}-\$\{trialDay\(now\)\}`/);

// Phòng học lọc thẻ mới theo số lượt còn lại, báo hạn mức khi bắt đầu; nút AI có hạn mức.
const study = readFileSync(new URL('../src/modules/study-room.js', import.meta.url), 'utf8');
assert.match(study, /if \(isTrialRole\(role\)\) \{/);
assert.match(study, /recordTrialUsage\(anki\.trialUid, 'cards', trialKey\)/);
assert.match(study, /anki\.session\.notice = startNotice/);
assert.match(study, /useTrial\(anki\.trialUid, session\.role, 'ai'/);
assert.match(study, /if \(isPreviewRole\(session\.role\)\) \{ session\.notice = GUEST_AI_MESSAGE/);
// Tra cứu: Guest không mở được kết quả, User trừ lượt.
const palette = readFileSync(new URL('../src/modules/search-palette.js', import.meta.url), 'utf8');
assert.match(palette, /role === 'guest'\) \{ preview\.innerHTML = lockedPreviewHtml/);
assert.match(palette, /useTrial\(uid, role, 'search', key\)/);
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
assert.match(rules, /match \/shared\/ankiIndex \{\s*allow read: if true;/);
assert.match(rules, /allow get: if canEditAnki\(\) \|\| \(isActive\(\) && resource\.data\.status == 'published'\);/, 'User/Member ngoài lớp học được (0.7.68)');
console.log('PASS trial usage limits');
