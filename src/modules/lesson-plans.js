// Danh sách buổi học do Admin soạn cho từng giảng viên của học phần.
//   shared/lessonPlansAdmin — bản làm việc của Admin (tên bài giảng, trạng thái), chỉ Admin đọc/ghi.
//   shared/lessonPlans      — bản đã Đăng công khai, ai cũng đọc được (kể cả Guest), chỉ Admin ghi.
// Ngày các buổi lấy từ lịch HIU của tài khoản thử nghiệm Member thuộc Admin.
import { collection, deleteField, doc, getDocs, onSnapshot, query, serverTimestamp, setDoc, where, writeBatch } from 'firebase/firestore';
import { db } from '../firebase.js';
import { cleanLessonTitle } from './library-link.js';

const publicPlansRef = () => doc(db, 'shared', 'lessonPlans');
const adminPlansRef = () => doc(db, 'shared', 'lessonPlansAdmin');
export const planKey = (courseId, lecturerId) => `${courseId}:${lecturerId}`;
const cleanTitle = cleanLessonTitle;

export function subscribePublicPlans(onChange, onError) {
  return onSnapshot(publicPlansRef(), snapshot => onChange({ ...(snapshot.data()?.plans || {}) }), onError);
}

export function subscribeAdminPlans(onChange, onError) {
  return onSnapshot(adminPlansRef(), snapshot => onChange({ ...(snapshot.data()?.plans || {}) }), onError);
}

export async function saveAdminPlanTitle(key, sessionKey, title) {
  const value = cleanTitle(title);
  await setDoc(adminPlansRef(), { plans: { [key]: { titles: { [sessionKey]: value || deleteField() } } }, updatedAt: serverTimestamp() }, { merge: true });
  return value;
}

// Ghi nhiều tên bài cùng lúc (ví dụ lấy từ tên bài Member đã gõ).
export async function saveAdminPlanTitles(key, titles) {
  const cleaned = Object.fromEntries(Object.entries(titles || {}).map(([sessionKey, title]) => [sessionKey, cleanTitle(title)]).filter(([, title]) => title));
  if (!Object.keys(cleaned).length) return {};
  await setDoc(adminPlansRef(), { plans: { [key]: { titles: cleaned } }, updatedAt: serverTimestamp() }, { merge: true });
  return cleaned;
}

// Đăng: chép danh sách hiện tại (ngày + tên bài giảng) sang bản công khai.
export async function publishPlan(key, { courseId, lecturerId, lecturerName, sessions }) {
  const published = (sessions || []).map(item => ({ key: item.key, number: item.number, date: item.date, start: item.start || '', title: cleanTitle(item.title) }));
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
