import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TRIAL_LIMITS, isTrialRole, loadTrialUsage, recordTrialUsage, trialAllows, trialLimit, trialLimitMessage, trialRemaining } from '../src/modules/trial-usage.js';

// User: 10 link, 100 thẻ; Member/Mod/Admin không giới hạn; Guest không dùng thử (bị chặn hẳn ở Thư viện, Phòng học).
assert.deepEqual(TRIAL_LIMITS, { user: { links: 10, cards: 100 } });
for (const role of ['member', 'mod', 'admin']) {
  assert.equal(isTrialRole(role), false, role);
  assert.equal(trialLimit(role, 'links'), Infinity);
  assert.equal(trialLimit(role, 'cards'), Infinity);
}
assert.equal(isTrialRole('guest'), false);
assert.equal(isTrialRole('user'), true);

// Mở lại link cũ không tốn lượt; hết lượt thì chỉ còn mở lại được link cũ.
assert.equal(trialAllows([], 'a', 2), true);
assert.equal(trialAllows(['a'], 'b', 2), true);
assert.equal(trialAllows(['a', 'b'], 'c', 2), false);
assert.equal(trialAllows(['a', 'b'], 'a', 2), true);
assert.equal(trialRemaining(['a'], 2), 1);
assert.equal(trialRemaining(['a', 'b', 'c'], 2), 0);
assert.match(trialLimitMessage('user', 'links'), /User chỉ mở thử được 10 link/);
assert.match(trialLimitMessage('user', 'cards'), /User chỉ học thử được 100 thẻ/);

// Không có tài khoản: lưu trong trình duyệt, không trùng.
const memory = new Map();
globalThis.localStorage = { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, String(value)) };
await recordTrialUsage('', 'links', 'k1');
await recordTrialUsage('', 'links', 'k1');
await recordTrialUsage('', 'cards', ['d:1', 'd:2']);
assert.deepEqual(await loadTrialUsage(''), { links: ['k1'], cards: ['d:1', 'd:2'] });

// Link tính tổng cộng; thẻ học thử tính theo ngày, sang ngày mới về 0.
const tomorrow = new Date(Date.now() + 24 * 3600 * 1000);
assert.deepEqual(await loadTrialUsage('', tomorrow), { links: ['k1'], cards: [] });
await recordTrialUsage('', 'cards', 'd:3', tomorrow);
assert.deepEqual(await loadTrialUsage('', tomorrow), { links: ['k1'], cards: ['d:3'] });
assert.match(trialLimitMessage('user', 'cards'), /100 thẻ mỗi ngày/);
const trialSource = readFileSync(new URL('../src/modules/trial-usage.js', import.meta.url), 'utf8');
assert.match(trialSource, /kind === 'cards' \? `cards-\$\{trialDay\(now\)\}` : 'main'/);

// Phòng học lọc thẻ mới theo số lượt còn lại và ghi lại thẻ đã học thử; Member không bị giới hạn.
const study = readFileSync(new URL('../src/modules/study-room.js', import.meta.url), 'utf8');
assert.match(study, /if \(isTrialRole\(role\)\) \{/);
assert.match(study, /recordTrialUsage\(anki\.trialUid, 'cards', trialKey\)/);
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
assert.match(rules, /match \/shared\/ankiIndex \{\s*allow read: if isActive\(\);/);
assert.match(rules, /allow get: if canEditAnki\(\) \|\| \(isActive\(\) && resource\.data\.status == 'published'\);/);
console.log('PASS trial usage limits');
