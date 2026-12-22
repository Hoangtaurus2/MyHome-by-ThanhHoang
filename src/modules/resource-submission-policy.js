// Luật Đóng góp tài nguyên: ai được gửi, dữ liệu gửi lên và kết quả duyệt.
import { canContributeResources } from './access-policy.js';

const DRIVE_URL = /^https:\/\/drive\.google\.com\//;
const REVIEW_STATUSES = ['needs_changes', 'approved', 'rejected'];

export function canOpenSubmissionPanel(profile, grants = [], scope = {}, now = new Date()) {
  return canContributeResources(profile, grants, scope, now);
}

export function buildResourceSubmission(profile, values, timestamp = () => null) {
  if (!DRIVE_URL.test(String(values.url || ''))) throw new Error('URL phải thuộc Google Drive.');
  if (!['sources', 'audio', 'docs', 'anki'].includes(values.resourceType)) throw new Error('Loại tài nguyên không hợp lệ.');
  for (const key of ['semesterId', 'courseId', 'lecturerId']) {
    if (!String(values[key] || '').trim()) throw new Error('Thiếu phạm vi tài nguyên.');
  }
  const now = timestamp();
  return {
    ownerUid: profile.uid,
    resourceType: values.resourceType,
    semesterId: String(values.semesterId).trim(),
    courseId: String(values.courseId).trim(),
    lecturerId: String(values.lecturerId).trim(),
    url: String(values.url).trim(),
    description: String(values.description || '').trim(),
    status: 'pending',
    createdAt: now,
    updatedAt: now,
    reviewedBy: null,
    reviewedAt: null,
    reviewNote: ''
  };
}

export function buildSubmissionReview(profile, status, reviewNote, timestamp = () => null) {
  if (!REVIEW_STATUSES.includes(status)) throw new Error('Trạng thái duyệt không hợp lệ.');
  const now = timestamp();
  return { status, reviewedBy: profile.uid, reviewedAt: now, reviewNote: String(reviewNote || '').trim(), updatedAt: now };
}
