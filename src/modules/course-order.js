// Thứ tự học phần trong từng học kỳ (anh chốt 2026-11-26).
//   Nhấp giữ thẻ học phần ở Chương trình đào tạo rồi kéo tới chỗ muốn đặt; chỉ đổi trong cùng học kỳ.
//   Admin/Mod: thứ tự chung cho mọi người (shared/courseOrder).
//   Member: thứ tự riêng của mình (users/{uid}/settings/courseOrder), đè lên thứ tự chung.
//   Cây Bộ thẻ ở Phòng học xếp học phần theo cùng thứ tự.
// Dạng lưu: { semesters: { [semesterId]: [courseId, ...] } }.

export const SORT_ROLES = ['admin', 'mod', 'member'];
export const canSortCourses = role => SORT_ROLES.includes(role);
export const sortsShared = role => role === 'admin' || role === 'mod';

const cleanOrder = value => {
  const result = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return result;
  for (const [semesterId, ids] of Object.entries(value)) {
    if (Array.isArray(ids)) result[semesterId] = ids.filter(id => typeof id === 'string');
  }
  return result;
};

const orders = { shared: {}, personal: {}, usePersonal: false };
export const setSharedOrder = value => { orders.shared = cleanOrder(value); };
export const setPersonalOrder = value => { orders.personal = cleanOrder(value); };
export const usePersonalOrder = on => { orders.usePersonal = Boolean(on); };
export const sharedOrder = () => orders.shared;
export const personalOrder = () => orders.personal;
export const hasPersonalOrder = semesterId => orders.usePersonal && Boolean(orders.personal[semesterId]?.length);

// Thứ tự đang dùng của một học kỳ: riêng (nếu là Member và đã kéo) → chung → thứ tự gốc.
export const orderFor = semesterId => (hasPersonalOrder(semesterId) ? orders.personal[semesterId] : orders.shared[semesterId]) || [];

// Xếp học phần theo danh sách id; học phần chưa có trong danh sách (mới thêm) giữ thứ tự gốc, nằm cuối.
export function orderCourses(courses, ids = []) {
  if (!ids.length) return courses;
  const rank = new Map(ids.map((id, index) => [id, index]));
  return courses
    .map((course, index) => ({ course, index }))
    .sort((a, b) => (rank.has(a.course.id) ? rank.get(a.course.id) : ids.length + a.index) - (rank.has(b.course.id) ? rank.get(b.course.id) : ids.length + b.index))
    .map(entry => entry.course);
}

// Xếp lại tại chỗ học phần của mọi học kỳ; trả về true nếu có thay đổi.
export function applyCourseOrder(semesters) {
  let changed = false;
  for (const semester of semesters) {
    if (!Array.isArray(semester?.courses)) continue;
    // Xếp từ thứ tự gốc (originalIndex) để bỏ thứ tự riêng thì về đúng thứ tự chung / gốc.
    const base = [...semester.courses].sort((a, b) => (a.originalIndex ?? 0) - (b.originalIndex ?? 0));
    const next = orderCourses(base, orderFor(semester.id));
    if (next.some((course, index) => course !== semester.courses[index])) { semester.courses.splice(0, semester.courses.length, ...next); changed = true; }
  }
  return changed;
}

// Ghi số thứ tự gốc cho từng học phần (gọi khi nạp chương trình đào tạo).
export function markOriginalIndex(semesters) {
  for (const semester of semesters) semester?.courses?.forEach((course, index) => { course.originalIndex = index; });
  return semesters;
}

// Đưa phần tử ở vị trí `from` tới vị trí `to`.
export function moveItem(list, from, to) {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}
