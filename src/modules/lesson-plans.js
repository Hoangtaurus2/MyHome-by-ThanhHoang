// Danh sách buổi học do Admin soạn cho từng giảng viên của học phần.
//   shared/lessonPlansAdmin — bản làm việc của Admin (tên bài giảng, trạng thái), chỉ Admin đọc/ghi.
//   shared/lessonPlans      — bản đã Đăng công khai, ai cũng đọc được (kể cả Guest), chỉ Admin ghi.
//   shared/lessonTagProposals — Mod đề xuất đổi tag buổi học, chờ Admin duyệt (Admin/Mod đọc/ghi).
// Ngày các buổi lấy từ lịch HIU của tài khoản thử nghiệm Member thuộc Admin.
import { collection, deleteField, doc, getDocs, query, serverTimestamp, setDoc, where, writeBatch } from './firestore-metered.js';
import { listenDoc } from './live-listeners.js';
import { db } from '../firebase.js';
import { cleanLessonTitle, isSessionTag } from './library-link.js';

const publicPlansRef = () => doc(db, 'shared', 'lessonPlans');
const adminPlansRef = () => doc(db, 'shared', 'lessonPlansAdmin');
const tagProposalsRef = () => doc(db, 'shared', 'lessonTagProposals');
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

// Tag Admin sửa cho một buổi (null = trả về tag tự động theo lịch HIU).
export async function saveAdminPlanTag(key, sessionKey, tag) {
  const value = isSessionTag(tag) ? tag : '';
  await setDoc(adminPlansRef(), { plans: { [key]: { tags: { [sessionKey]: value || deleteField() } } }, updatedAt: serverTimestamp() }, { merge: true });
  return value;
}

// Đề xuất đổi tag của Mod: chưa đổi gì cho tới khi Admin duyệt.
export function subscribeTagProposals(onChange, onError) {
  return listenDoc(tagProposalsRef(), snapshot => onChange({ ...(snapshot.data()?.plans || {}) }), onError);
}

export async function proposeSessionTag(key, sessionKey, tag, { uid = '', name = '' } = {}) {
  if (!isSessionTag(tag)) throw new Error('Tag không hợp lệ.');
  await setDoc(tagProposalsRef(), { plans: { [key]: { [sessionKey]: { tag, byUid: uid, byName: String(name || '').slice(0, 80), at: new Date().toISOString() } } }, updatedAt: serverTimestamp() }, { merge: true });
}

// Admin duyệt (áp tag vào bản làm việc) hoặc từ chối; cả hai đều xoá đề xuất.
export async function resolveTagProposal(key, sessionKey, approve, tag = '') {
  const batch = writeBatch(db);
  if (approve && isSessionTag(tag)) batch.set(adminPlansRef(), { plans: { [key]: { tags: { [sessionKey]: tag } } }, updatedAt: serverTimestamp() }, { merge: true });
  batch.set(tagProposalsRef(), { plans: { [key]: { [sessionKey]: deleteField() } }, updatedAt: serverTimestamp() }, { merge: true });
  await batch.commit();
}

// Đăng: chép danh sách hiện tại (ngày + tag + tên bài giảng) sang bản công khai.
export async function publishPlan(key, { courseId, lecturerId, lecturerName, sessions }) {
  const published = (sessions || []).map(item => ({ key: item.key, number: item.number ?? null, date: item.date, start: item.start || '', tag: isSessionTag(item.tag) ? item.tag : 'theory', title: cleanTitle(item.title) }));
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
