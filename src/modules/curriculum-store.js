// Chương trình đào tạo (học kỳ, học phần, tín chỉ, giảng viên) lưu ở Firestore: shared/curriculum.
//   - Ai cũng đọc được; chỉ Admin ghi (Firestore Rules).
//   - libraryData là mảng dùng chung cho Thư viện/Phòng học; được cập nhật tại chỗ khi database thay đổi.
//   - Lần đầu Admin mở web ở một môi trường chưa có dữ liệu, web tự chép dữ liệu khởi tạo trong code lên database.
import { deleteField, doc, onSnapshot, runTransaction, serverTimestamp, setDoc } from './firestore-metered.js';
import { applyCourseOrder, markOriginalIndex, personalOrder as personalOrderLocal, setPersonalOrder, setSharedOrder, sharedOrder as sharedOrderLocal, usePersonalOrder } from './course-order.js';
import { libraryData as bundledCurriculum } from '../data/mock-data.js';
import { withDatedStatus } from './semester-calendar.js';
import { TITLE_PREFIX, findLibraryCourse, isSameLecturer } from './library-link.js';

export const CURRICULUM_EVENT = 'myhome-curriculum-changed';
export const CURRICULUM_VERSION = 1;
const clone = value => JSON.parse(JSON.stringify(value));
const todayIso = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`; };
// Trạng thái học kỳ (Đã xong / Đang học / Sắp tới) tính theo ngày bắt đầu học kỳ, không cần sửa tay.
// Học phần xếp theo thứ tự đã kéo (course-order.js).
const dated = semesters => { const next = markOriginalIndex(withDatedStatus(clone(semesters), todayIso())); applyCourseOrder(next); return next; };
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

// Bổ sung từ dữ liệu trong code vào database (không xoá, không sửa thứ đã có):
//   học kỳ / học phần mới (theo id), giảng viên mới hoặc thiếu học vị, ngày bắt đầu–kết thúc còn trống. Trả về bản mới, hoặc null nếu không đổi.
export function withBundledAdditions(semesters, bundled = bundledCurriculum) {
  if (!isValidCurriculum(semesters)) return null;
  const next = clone(semesters);
  let changed = false;
  const fillDates = (target, source) => ['startDate', 'endDate'].forEach(key => {
    if (!target[key] && source[key]) { target[key] = source[key]; changed = true; }
  });
  // Giảng viên: chưa có thì thêm (id mới, không trùng); đã có nhưng thiếu học vị / SĐT / email thì bổ sung.
  const addLecturer = (course, source) => {
    const existing = course.lecturers.find(item => isSameLecturer(item.name, source.name));
    if (!existing) {
      const used = course.lecturers.map(item => Number(String(item.id).match(/-gv-(\d+)$/)?.[1]) || 0);
      course.lecturers.push({ ...clone(source), id: `${course.id}-gv-${Math.max(0, ...used) + 1}` });
      changed = true;
      return;
    }
    if (existing.name !== source.name && !TITLE_PREFIX.test(existing.name) && TITLE_PREFIX.test(source.name)) { existing.name = source.name; changed = true; }
    ['phone', 'email'].forEach(key => { if (!existing[key] && source[key]) { existing[key] = source[key]; changed = true; } });
  };
  bundled.forEach(source => {
    const semester = next.find(item => item.id === source.id);
    if (!semester) { next.push(clone(source)); changed = true; return; }
    fillDates(semester, source);
    source.courses.forEach(course => {
      const existing = semester.courses.find(item => item.id === course.id);
      if (existing) { fillDates(existing, course); course.lecturers.forEach(lecturer => addLecturer(existing, lecturer)); return; }
      semester.courses.push(clone(course));
      Object.assign(semester, { requiredCredits: source.requiredCredits, electiveCredits: source.electiveCredits, period: source.period });
      changed = true;
    });
  });
  return changed ? next : null;
}

// Chỉ Admin: nếu database chưa có chương trình đào tạo thì chép dữ liệu khởi tạo lên (không ghi đè dữ liệu đã có);
// đã có thì chỉ bổ sung học phần / ngày mới thêm trong code (withBundledAdditions).
export async function ensureCurriculumSeeded(db, actorUid) {
  return runTransaction(db, async transaction => {
    const snapshot = await transaction.get(curriculumRef(db));
    if (snapshot.exists() && isValidCurriculum(snapshot.data()?.semesters)) {
      const next = withBundledAdditions(snapshot.data().semesters);
      if (!next) return false;
      transaction.set(curriculumRef(db), { semesters: next, updatedAt: serverTimestamp(), updatedBy: actorUid || '' }, { merge: true });
      return true;
    }
    transaction.set(curriculumRef(db), { semesters: clone(bundledCurriculum), version: CURRICULUM_VERSION, seededBy: actorUid || '', updatedAt: serverTimestamp() });
    return true;
  });
}

// Thêm giảng viên có trong lịch HIU (TKB) mà Thư viện chưa có, để học kỳ mới tự có giảng viên.
//   Bỏ qua học kỳ Đã xong. Tên lấy theo học vị đã biết ở học phần khác (vd "ThS. Giảng Viên Diệp"), kèm SĐT/email.
//   Trả về bản chương trình mới, hoặc null nếu không có gì để thêm.
export function withTimetableLecturers(semesters, lessons, today = todayIso()) {
  if (!isValidCurriculum(semesters)) return null;
  const next = clone(semesters);
  const dated = withDatedStatus(next, today);
  const known = next.flatMap(semester => semester.courses.flatMap(course => course.lecturers));
  let changed = false;
  [...(lessons || [])].filter(item => item?.teacher && item.subject && !item.cancelled)
    .sort((a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`))
    .forEach(item => {
      const found = findLibraryCourse(dated, item.subject);
      if (!found || found.semester.status === 'done') return;
      const course = next.find(semester => semester.id === found.semester.id).courses.find(entry => entry.id === found.course.id);
      if (course.lecturers.some(lecturer => isSameLecturer(lecturer.name, item.teacher))) return;
      const same = known.find(lecturer => isSameLecturer(lecturer.name, item.teacher));
      const used = course.lecturers.map(lecturer => Number(String(lecturer.id).match(/-gv-(\d+)$/)?.[1]) || 0);
      const lecturer = { id: `${course.id}-gv-${Math.max(0, ...used) + 1}`, name: same?.name || String(item.teacher).trim(), phone: same?.phone || '', email: same?.email || '', documents: [] };
      course.lecturers.push(lecturer);
      known.push(lecturer);
      changed = true;
    });
  return changed ? next : null;
}

// Chỉ Admin: ghi giảng viên mới từ lịch HIU lên database (đọc bản mới nhất rồi mới thêm, không ghi đè).
export async function saveTimetableLecturers(db, lessons, actorUid) {
  return runTransaction(db, async transaction => {
    const snapshot = await transaction.get(curriculumRef(db));
    const next = withTimetableLecturers(snapshot.data()?.semesters, lessons);
    if (!next) return false;
    transaction.set(curriculumRef(db), { semesters: next, updatedAt: serverTimestamp(), updatedBy: actorUid || '' }, { merge: true });
    return true;
  });
}

// Thứ tự học phần (course-order.js): xếp lại libraryData tại chỗ rồi báo Thư viện/Phòng học vẽ lại.
const reorder = () => { if (applyCourseOrder(libraryData) && typeof window !== 'undefined') window.dispatchEvent(new Event(CURRICULUM_EVENT)); };
const sharedOrderRef = db => doc(db, 'shared', 'courseOrder');
const personalOrderRef = (db, uid) => doc(db, 'users', uid, 'settings', 'courseOrder');

export function startCourseOrderSync(db) {
  return onSnapshot(sharedOrderRef(db), snapshot => { setSharedOrder(snapshot.data()?.semesters); reorder(); }, () => {});
}

// Thứ tự riêng: chỉ nghe khi tài khoản là Member (uid rỗng = tắt).
let stopPersonal = null;
let personalUid = '';
export function watchPersonalCourseOrder(db, uid) {
  if (uid === personalUid) return;
  stopPersonal?.(); stopPersonal = null; personalUid = uid || '';
  setPersonalOrder({});
  usePersonalOrder(Boolean(uid));
  reorder();
  if (!uid) return;
  stopPersonal = onSnapshot(personalOrderRef(db, uid), snapshot => { setPersonalOrder(snapshot.data()?.semesters); reorder(); }, () => {});
}

// Lưu thứ tự một học kỳ. shared = true: Admin/Mod (mọi người theo); false: riêng Member.
export async function saveCourseOrder(db, { uid, semesterId, ids, shared }) {
  const ref = shared ? sharedOrderRef(db) : personalOrderRef(db, uid);
  await setDoc(ref, { semesters: { [semesterId]: ids }, updatedAt: serverTimestamp(), updatedBy: uid || '' }, { merge: true });
}

// Member bỏ thứ tự riêng của một học kỳ (về thứ tự chung).
export async function clearPersonalCourseOrder(db, uid, semesterId) {
  const rest = { ...personalOrderLocal() };
  delete rest[semesterId];
  setPersonalOrder(rest);
  // Luôn vẽ lại (để ẩn nút "Về thứ tự chung") kể cả khi thứ tự không đổi.
  applyCourseOrder(libraryData);
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CURRICULUM_EVENT));
  await setDoc(personalOrderRef(db, uid), { semesters: { [semesterId]: deleteField() }, updatedAt: serverTimestamp() }, { merge: true });
}

// Áp ngay trên máy (không chờ database) cho cảm giác kéo thả mượt.
// silent: không báo vẽ lại cả trang (Thư viện đã tự đặt thẻ vào chỗ mới, tránh nháy).
export function applyCourseOrderLocally({ semesterId, ids, shared, silent = false }) {
  if (shared) setSharedOrder({ ...sharedOrderLocal(), [semesterId]: ids });
  else { usePersonalOrder(true); setPersonalOrder({ ...personalOrderLocal(), [semesterId]: ids }); }
  if (silent) applyCourseOrder(libraryData); else reorder();
}
