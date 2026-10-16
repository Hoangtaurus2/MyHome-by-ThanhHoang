import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { currentEffectiveRole, isReadOnlyRole } from '../src/modules/role-preview.js';
import { recordStudyActivity } from '../src/modules/study-room.js';

const originalDocument = globalThis.document;
const originalLocalStorage = globalThis.localStorage;
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');

assert.doesNotMatch(main, /data-preview-role|PREVIEW_ROLES|writePreviewRole/);
assert.match(main, /data-managed-account/);
assert.match(main, /data-return-parent/);
assert.ok(!main.includes("users: { label: 'Người dùng'"));
assert.match(main, /renderAdminUsers/);
assert.match(main, /GUEST_VISIT_STORAGE_KEY/);
assert.equal(isReadOnlyRole('guest'), true);
assert.equal(isReadOnlyRole('member'), false);

const activityStorage = new Map([['myhome-study-activity', JSON.stringify({ untouched: true })]]);
globalThis.localStorage = {
  getItem: key => activityStorage.get(key) ?? null,
  setItem: (key, value) => activityStorage.set(key, value)
};
globalThis.document = { documentElement: { dataset: { effectiveRole: 'guest' } } };
assert.equal(currentEffectiveRole(), 'guest');
assert.equal(recordStudyActivity(1, 30, new Date(2026, 0, 1)), null);
assert.equal(activityStorage.get('myhome-study-activity'), JSON.stringify({ untouched: true }));
globalThis.document.documentElement.dataset.effectiveRole = 'member';
assert.deepEqual(recordStudyActivity(1, 30, new Date(2026, 0, 1)), { cards: 1, seconds: 30 });

globalThis.document = originalDocument;
globalThis.localStorage = originalLocalStorage;
console.log('PASS managed account runtime role policy');
