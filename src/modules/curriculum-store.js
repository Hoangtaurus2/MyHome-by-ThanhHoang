// Chương trình đào tạo (học kỳ, học phần, tín chỉ, giảng viên) lưu ở Firestore: shared/curriculum.
//   - Ai cũng đọc được; chỉ Admin ghi (Firestore Rules).
//   - libraryData là mảng dùng chung cho Thư viện/Phòng học; được cập nhật tại chỗ khi database thay đổi.
//   - Lần đầu Admin mở web ở một môi trường chưa có dữ liệu, web tự chép dữ liệu khởi tạo trong code lên database.
import { doc, onSnapshot, runTransaction, serverTimestamp } from './firestore-metered.js';
import { libraryData as bundledCurriculum } from '../data/mock-data.js';
import { withDatedStatus } from './semester-calendar.js';

export const CURRICULUM_EVENT = 'myhome-curriculum-changed';
export const CURRICULUM_VERSION = 1;
const clone = value => JSON.parse(JSON.stringify(value));
const todayIso = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`; };
// Trạng thái học kỳ (Đã xong / Đang học / Sắp tới) tính theo ngày bắt đầu học kỳ, không cần sửa tay.
const dated = semesters => withDatedStatus(clone(semesters), todayIso());
export const libraryData = dated(bundledCurriculum);
export const curriculumSource = { current: 'bundled' };

export function isValidCurriculum(semesters) {
  return Array.isArray(semesters) && semesters.length > 0 && semesters.every(semester =>
    semester && typeof semester.id === 'string' && typeof semester.name === 'string' && Array.isArray(semester.courses)
    && semester.courses.every(course => course && typeof course.id === 'string' && typeof course.name === 'string' && Array.isArray(course.lecturers)));
}

// Thay nội dung libraryData tại chỗ; trả về true nếu có thay đổi.
export function applyCurriculum(semesters) {
  if (!isValidCurriculum(semesters)) return false;
  const next = dated(semesters);
  if (JSON.stringify(next) === JSON.stringify(libraryData)) return false;
  libraryData.splice(0, libraryData.length, ...next);
  return true;
}

const curriculumRef = db => doc(db, 'shared', 'curriculum');

export function startCurriculumSync(db) {
  return onSnapshot(curriculumRef(db), snapshot => {
    const semesters = snapshot.data()?.semesters;
    if (!isValidCurriculum(semesters)) return;
    curriculumSource.current = 'database';
    if (applyCurriculum(semesters) && typeof window !== 'undefined') window.dispatchEvent(new Event(CURRICULUM_EVENT));
  }, () => {});
}

// Chỉ Admin: nếu database chưa có chương trình đào tạo thì chép dữ liệu khởi tạo lên (không ghi đè dữ liệu đã có).
export async function ensureCurriculumSeeded(db, actorUid) {
  return runTransaction(db, async transaction => {
    const snapshot = await transaction.get(curriculumRef(db));
    if (snapshot.exists() && isValidCurriculum(snapshot.data()?.semesters)) return false;
    transaction.set(curriculumRef(db), { semesters: clone(bundledCurriculum), version: CURRICULUM_VERSION, seededBy: actorUid || '', updatedAt: serverTimestamp() });
    return true;
  });
}
