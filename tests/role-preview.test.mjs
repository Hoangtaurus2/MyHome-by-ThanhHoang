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
// 0.7.9: chưa đăng nhập là Guest ngay (không còn cờ "Ghé thăm"), chờ Firebase báo phiên xong mới vẽ để không nháy giao diện Guest.
assert.doesNotMatch(main, /GUEST_VISIT_STORAGE_KEY|renderLogin/);
assert.match(main, /if \(!authChecked\) return;\n\s*const guestVisit = !account;/);
assert.match(main, /account = nextAccount;\n\s*authChecked = true;/);
assert.match(main, /data-guest-login aria-label="Guest: đăng kí hoặc đăng nhập" aria-haspopup="dialog">\$\{icon\('user', 19\)\}<span>\$\{ACCOUNT_TYPE_LABELS\.guest\}<\/span>/);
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
