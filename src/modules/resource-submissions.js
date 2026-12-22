// Giao diện Đóng góp tài nguyên: gửi link, theo dõi và duyệt (resourceSubmissions).
import { addDoc, collection, doc, onSnapshot, query, serverTimestamp, updateDoc, where } from './firestore-metered.js';
import { db } from '../firebase.js';
import { canContributeResources, escapeHtml, grantApplies, hasActivePermission } from './access-policy.js';
import { getSession } from './auth.js';
import { currentEffectiveRole } from './role-preview.js';
import { buildResourceSubmission, buildSubmissionReview } from './resource-submission-policy.js';
export { buildResourceSubmission, buildSubmissionReview, canOpenSubmissionPanel } from './resource-submission-policy.js';

export function renderResourceSubmissions() {
  return `<section class="page resource-submissions"><div class="page-heading"><span class="eyebrow">Học liệu</span><h1>Đóng góp tài liệu</h1><p>Gửi link Google Drive để chờ duyệt. Tài liệu được duyệt chưa tự xuất bản vào Thư viện.</p></div><section data-submission-compose></section><section class="submission-list" data-submission-list aria-live="polite">Đang tải đóng góp…</section></section>`;
}

export function mountResourceSubmissions(root) {
  let active = true;
  let grants = [];
  let submissions = [];
  const account = getSession();
  const role = currentEffectiveRole();
  const policyProfile = { ...account, role };
  const compose = root.querySelector('[data-submission-compose]');
  const list = root.querySelector('[data-submission-list]');

  const render = () => {
    if (!active) return;
    const canSubmit = role !== 'guest' && (['admin', 'mod', 'member'].includes(role)
      || hasActivePermission(policyProfile, grants, 'contribute_resources'));
    compose.innerHTML = canSubmit ? submissionFormMarkup() : '<aside class="admin-backend-notice">Tài khoản User cần grant <code>contribute_resources</code> đúng phạm vi để gửi tài liệu.</aside>';
    list.innerHTML = submissions.length ? submissions.map(item => submissionMarkup(item, role)).join('') : '<p class="admin-empty">Chưa có đóng góp.</p>';
  };

  const grantQuery = query(collection(db, 'accessGrants'), where('uid', '==', account.uid));
  let submissionUnsubs = [];
  const watchSubmissions = () => {
    submissionUnsubs.forEach(unsubscribe => unsubscribe());
    submissionUnsubs = [];
    if (role === 'mod') {
      const reviewGrants = grants.filter(grant => grant.permission === 'review_submissions' && grant.status === 'active');
      if (!reviewGrants.length) { submissions = []; list.textContent = 'Mod chưa có grant review còn hiệu lực.'; return; }
      const global = reviewGrants.find(grant => grant.scopeType === 'global');
      const targets = global ? [global] : reviewGrants;
      const snapshots = new Map();
      targets.forEach((grant, index) => {
        const field = { semester: 'semesterId', course: 'courseId', lecturer: 'lecturerId' }[grant.scopeType];
        const ref = global ? collection(db, 'resourceSubmissions') : query(collection(db, 'resourceSubmissions'), where(field, '==', grant.scopeId));
        submissionUnsubs.push(onSnapshot(ref, snapshot => {
          snapshots.set(index, snapshot.docs.map(item => ({ id: item.id, ...item.data() })));
          submissions = [...new Map([...snapshots.values()].flat().map(item => [item.id, item])).values()];
          render();
        }, () => { list.textContent = 'Không thể tải submission trong một phạm vi được giao.'; }));
      });
      return;
    }
    const ref = role === 'admin' ? collection(db, 'resourceSubmissions') : query(collection(db, 'resourceSubmissions'), where('ownerUid', '==', account.uid));
    submissionUnsubs.push(onSnapshot(ref, snapshot => { submissions = snapshot.docs.map(item => ({ id: item.id, ...item.data() })); render(); }, () => { submissions = []; list.textContent = 'Không thể tải đóng góp.'; }));
  };
  const unsubGrants = onSnapshot(grantQuery, snapshot => { grants = snapshot.docs.map(item => item.data()); watchSubmissions(); render(); }, () => { grants = []; watchSubmissions(); render(); });

  root.addEventListener('submit', async event => {
    event.preventDefault();
    if (!event.target.matches('[data-submission-form]')) return;
    const values = Object.fromEntries(new FormData(event.target));
    const scope = { semesterId: values.semesterId, courseId: values.courseId, lecturerId: values.lecturerId };
    if (!canContributeResources(policyProfile, grants, scope)) { event.target.querySelector('[data-submission-error]').textContent = 'Grant không áp dụng cho phạm vi này.'; return; }
    try {
      await addDoc(collection(db, 'resourceSubmissions'), buildResourceSubmission(account, values, serverTimestamp));
      event.target.reset();
    } catch (error) { event.target.querySelector('[data-submission-error]').textContent = error.message || 'Không thể gửi tài liệu.'; }
  });

  root.addEventListener('click', async event => {
    const review = event.target.closest('[data-review-submission]');
    if (!review || !['admin', 'mod'].includes(role)) return;
    const item = submissions.find(entry => entry.id === review.dataset.reviewSubmission);
    if (!item || (role === 'mod' && !grants.some(grant => grantApplies(grant, account.uid, 'review_submissions', item)))) return;
    const status = review.closest('[data-submission-item]').querySelector('[data-review-status]').value;
    const note = review.closest('[data-submission-item]').querySelector('[data-review-note]').value;
    await updateDoc(doc(db, 'resourceSubmissions', item.id), buildSubmissionReview(account, status, note, serverTimestamp));
  });

  return () => { active = false; unsubGrants(); submissionUnsubs.forEach(unsubscribe => unsubscribe()); };
}

function submissionFormMarkup() {
  return `<form class="submission-form" data-submission-form><div><label>Học kỳ ID<input name="semesterId" required placeholder="hk4"></label><label>Môn ID<input name="courseId" required placeholder="rh3002"></label><label>Giảng viên ID<input name="lecturerId" required></label><label>Loại<select name="resourceType"><option value="sources">Sources</option><option value="audio">Audio</option><option value="docs">Docs</option><option value="anki">Anki</option></select></label></div><label>Link Google Drive<input name="url" type="url" required></label><label>Mô tả<textarea name="description" maxlength="500"></textarea></label><p data-submission-error></p><button class="primary-btn" type="submit">Gửi chờ duyệt</button></form>`;
}

function submissionMarkup(item, role) {
  const review = ['admin', 'mod'].includes(role) ? `<div class="submission-review"><select data-review-status><option value="approved">Duyệt</option><option value="needs_changes">Yêu cầu sửa</option><option value="rejected">Từ chối</option></select><input data-review-note placeholder="Ghi chú duyệt"><button type="button" data-review-submission="${escapeHtml(item.id)}">Lưu duyệt</button></div>` : '';
  return `<article class="submission-item" data-submission-item><header><strong>${escapeHtml(item.resourceType)}</strong><span>${escapeHtml(item.status)}</span></header><p>${escapeHtml(item.semesterId)} / ${escapeHtml(item.courseId)} / ${escapeHtml(item.lecturerId)}</p><a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">Mở Google Drive</a><p>${escapeHtml(item.description)}</p>${review}</article>`;
}
