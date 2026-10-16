import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildResourceSubmission,
  buildSubmissionReview,
  canOpenSubmissionPanel
} from '../src/modules/resource-submission-policy.js';

const scope = { semesterId: 'hk4', courseId: 'rh3002', lecturerId: 'gv-1' };
const member = { uid: 'member-1', role: 'member', status: 'active' };
const user = { uid: 'user-1', role: 'user', status: 'active' };
const mod = { uid: 'mod-1', role: 'mod', status: 'active' };
const grant = { uid: 'user-1', permission: 'contribute_resources', scopeType: 'course', scopeId: 'rh3002', status: 'active', expiresAt: null };

assert.equal(canOpenSubmissionPanel(member, [], scope), true);
assert.equal(canOpenSubmissionPanel(user, [], scope), false);
assert.equal(canOpenSubmissionPanel(user, [grant], scope), true);
const submission = buildResourceSubmission(member, { ...scope, resourceType: 'docs', url: 'https://drive.google.com/drive/folders/abc', description: 'Bài giảng đã biên tập' }, () => 'SERVER_TIME');
assert.deepEqual(submission, {
  ownerUid: 'member-1', resourceType: 'docs', semesterId: 'hk4', courseId: 'rh3002', lecturerId: 'gv-1',
  url: 'https://drive.google.com/drive/folders/abc', description: 'Bài giảng đã biên tập', status: 'pending',
  createdAt: 'SERVER_TIME', updatedAt: 'SERVER_TIME', reviewedBy: null, reviewedAt: null, reviewNote: ''
});
assert.throws(() => buildResourceSubmission(member, { ...scope, resourceType: 'docs', url: 'https://example.com/no', description: '' }), /Google Drive/);
assert.deepEqual(buildSubmissionReview(mod, 'approved', 'Đã kiểm tra', () => 'SERVER_TIME'), {
  status: 'approved', reviewedBy: 'mod-1', reviewedAt: 'SERVER_TIME', reviewNote: 'Đã kiểm tra', updatedAt: 'SERVER_TIME'
});
assert.throws(() => buildSubmissionReview(mod, 'pending', ''), /trạng thái/i);
const uiSource = readFileSync(new URL('../src/modules/resource-submissions.js', import.meta.url), 'utf8');
assert.match(uiSource, /export function renderResourceSubmissions/);
assert.match(uiSource, /collection\(db, 'resourceSubmissions'\)/);
assert.match(uiSource, /collection\(db, 'accessGrants'\)/);
assert.match(uiSource, /data-submission-form/);
assert.match(uiSource, /data-review-status/);
console.log('PASS resource submission workflow model');
