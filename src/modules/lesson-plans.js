// Danh sách buổi học do Admin soạn cho từng giảng viên của học phần.
//   shared/lessonPlansAdmin — bản làm việc của Admin (tên bài giảng, trạng thái), chỉ Admin đọc/ghi.
//   shared/lessonPlans      — bản đã Đăng công khai, ai cũng đọc được (kể cả Guest), chỉ Admin ghi.
//   lessonTagProposals/{planKey__sessionKey} — Mod đề xuất đổi tag buổi học, chờ Admin duyệt.
//     Mỗi đề xuất một bản ghi: Mod chỉ thêm/sửa đề xuất của mình, không xoá; Admin duyệt hoặc từ chối (xoá).
// Ngày các buổi lấy từ lịch HIU của tài khoản thử nghiệm Member thuộc Admin.
import { collection, deleteField, doc, getDocs, query, serverTimestamp, setDoc, where, writeBatch } from './firestore-metered.js';
import { listenDoc, listenQuery } from './live-listeners.js';
import { db } from '../firebase.js';
import { cleanLessonTitle, isSessionTag } from './library-link.js';

const publicPlansRef = () => doc(db, 'shared', 'lessonPlans');
const adminPlansRef = () => doc(db, 'shared', 'lessonPlansAdmin');
export const tagProposalId = (key, sessionKey) => `${key}__${sessionKey}`;
const tagProposalRef = (key, sessionKey) => doc(db, 'lessonTagProposals', tagProposalId(key, sessionKey));
export const planKey = (courseId, lecturerId) => `${courseId}:${lecturerId}`;
const cleanTitle = cleanLessonTitle;

export function subscribePublicPlans(onChange, onError) {
  return listenDoc(publicPlansRef(), snapshot => onChange({ ...(snapshot.data()?.plans || {}) }), onError);
}

export function subscribeAdminPlans(onChange, onError) {
  return listenDoc(adminPlansRef(), snapshot => onChange({ ...(snapshot.data()?.plans || {}) }), onError);
}

export async function saveAdminPlanTitle(key, sessionKey, title) {
  const value = cleanTitle(title);
  await setDoc(adminPlansRef(), { plans: { [key]: { titles: { [sessionKey]: value || deleteField() } } }, updatedAt: serverTimestamp() }, { merge: true });
  return value;
}

// Đổi tên bài của nhiều buổi trong một lần ghi (kéo bài sang buổi khác).
export async function saveAdminPlanTitles(key, titles) {
  const values = Object.fromEntries(Object.entries(titles || {}).map(([sessionKey, title]) => [sessionKey, cleanTitle(title) || deleteField()]));
  await setDoc(adminPlansRef(), { plans: { [key]: { titles: values } }, updatedAt: serverTimestamp() }, { merge: true });
}

// Số mục của thẻ "Tài liệu:" (mục 1., 2., … do Admin tự thêm).
export async function saveAdminPlanSections(key, count) {
  const value = Math.max(1, Math.min(200, Number(count) || 1));
  await setDoc(adminPlansRef(), { plans: { [key]: { sections: value } }, updatedAt: serverTimestamp() }, { merge: true });
  return value;
}

// Tag Admin sửa cho một buổi (null = trả về tag tự động theo lịch HIU).
export async function saveAdminPlanTag(key, sessionKey, tag) {
  const value = isSessionTag(tag) ? tag : '';
  await setDoc(adminPlansRef(), { plans: { [key]: { tags: { [sessionKey]: value || deleteField() } } }, updatedAt: serverTimestamp() }, { merge: true });
  return value;
}

// Đề xuất đổi tag của Mod: chưa đổi gì cho tới khi Admin duyệt.
// Gom các bản ghi thành { planKey: { sessionKey: { tag, byUid, byName, at } } } như cũ.
export function groupTagProposals(rows = []) {
  const plans = {};
  for (const row of rows) {
    if (!row?.planKey || !row.sessionKey || !isSessionTag(row.tag)) continue;
    plans[row.planKey] = { ...(plans[row.planKey] || {}), [row.sessionKey]: { tag: row.tag, byUid: row.byUid || '', byName: row.byName || '', at: row.at || '' } };
  }
  return plans;
}

export function subscribeTagProposals(onChange, onError) {
  return listenQuery('lessonTagProposals', collection(db, 'lessonTagProposals'), snapshot => onChange(groupTagProposals(snapshot.docs.map(item => item.data()))), onError);
}

export async function proposeSessionTag(key, sessionKey, tag, { uid = '', name = '' } = {}) {
  if (!isSessionTag(tag)) throw new Error('Tag không hợp lệ.');
  await setDoc(tagProposalRef(key, sessionKey), { planKey: key, sessionKey, tag, byUid: uid, byName: String(name || '').slice(0, 80), at: new Date().toISOString() });
}

// Admin duyệt (áp tag vào bản làm việc) hoặc từ chối; cả hai đều xoá đề xuất.
export async function resolveTagProposal(key, sessionKey, approve, tag = '') {
  const batch = writeBatch(db);
  if (approve && isSessionTag(tag)) batch.set(adminPlansRef(), { plans: { [key]: { tags: { [sessionKey]: tag } } }, updatedAt: serverTimestamp() }, { merge: true });
  batch.delete(tagProposalRef(key, sessionKey));
  await batch.commit();
}

// Đăng: chép danh sách hiện tại (ngày + tag + tên bài giảng) sang bản công khai.
export async function publishPlan(key, { courseId, lecturerId, lecturerName, sessions }) {
  const published = (sessions || []).map(item => ({ key: item.key, number: item.number ?? null, date: item.date, start: item.start || '', end: item.end || '', periods: Number(item.periods) || 0, tag: item.doc ? '' : isSessionTag(item.tag) ? item.tag : 'theory', title: cleanTitle(item.title), ...(item.doc ? { slug: item.slug, label: item.label, doc: true } : {}) }));
  const batch = writeBatch(db);
  batch.set(publicPlansRef(), { plans: { [key]: deleteField() } }, { merge: true });
  batch.set(publicPlansRef(), { plans: { [key]: { courseId, lecturerId, lecturerName, sessions: published, publishedAt: new Date().toISOString() } }, updatedAt: serverTimestamp() }, { merge: true });
  batch.set(adminPlansRef(), { plans: { [key]: { status: 'published' } }, updatedAt: serverTimestamp() }, { merge: true });
  await batch.commit();
}

// Ẩn: gỡ khỏi bản công khai, giữ nguyên bản làm việc của Admin.
export async function hidePlan(key) {
  const batch = writeBatch(db);
  batch.set(publicPlansRef(), { plans: { [key]: deleteField() }, updatedAt: serverTimestamp() }, { merge: true });
  batch.set(adminPlansRef(), { plans: { [key]: { status: 'hidden' } }, updatedAt: serverTimestamp() }, { merge: true });
  await batch.commit();
}

// Tài khoản Member thử nghiệm của Admin (nơi lưu lịch HIU). Không tự tạo mới.
export async function findAdminMemberUid(rootUid, preferredName = '') {
  const snapshot = await getDocs(query(collection(db, 'managedAccounts'), where('parentUid', '==', rootUid), where('role', '==', 'member')));
  const members = snapshot.docs.map(item => ({ uid: item.id, ...item.data() })).filter(item => item.status === 'active');
  return (members.find(item => item.displayName === preferredName) || members[0])?.uid || '';
}
