// Nối lịch học với Thư viện: tìm học phần / giảng viên theo tên (tên trong lịch HIU không có học vị).
const TITLE_PREFIX = /^(?:(?:ths|ts|pgs|gs|bs|cn|ncs|ck1|ck2|cki|ckii|ddcki|ddckii|bsck1|bsck2)\.?\s+)+/i;
export const normalizeName = value => String(value || '').normalize('NFC').toLocaleLowerCase('vi').replace(/\s+/g, ' ').trim();
export const normalizePerson = value => normalizeName(value).replace(TITLE_PREFIX, '').trim();

// Ưu tiên học kỳ đang học, sau đó tới các học kỳ khác.
export function findLibraryCourse(semesters, subject) {
  const target = normalizeName(subject);
  if (!target) return null;
  const ordered = [...(semesters || [])].sort((a, b) => Number(b.status === 'current') - Number(a.status === 'current'));
  for (const semester of ordered) {
    const course = (semester.courses || []).find(item => normalizeName(item.name) === target);
    if (course) return { semester, course };
  }
  return null;
}

export const isSameLecturer = (libraryName, teacher) => Boolean(teacher) && normalizePerson(libraryName) === normalizePerson(teacher);

// Khoá ổn định của một buổi học để gắn tên bài giảng (không đổi khi cập nhật lại lịch HIU).
export const lessonTitleKey = item => `${item.date}|${item.start}|${normalizeName(item.subject)}`;
// Tên bài giảng được xuống dòng (nhiều bài trong một buổi): giữ dòng, gọn khoảng trắng, bỏ dòng trống.
export const MAX_LESSON_TITLE = 600;
export const cleanLessonTitle = value => String(value || '').replace(/\r\n?/g, '\n').split('\n')
  .map(line => line.replace(/[^\S\n]+/g, ' ').trim()).filter(Boolean).join('\n').slice(0, MAX_LESSON_TITLE);
export const formatSessionDate = iso => { const [y, m, d] = String(iso || '').split('-'); return d && m && y ? `${d}.${m}.${y}` : ''; };

// Danh sách buổi học của một giảng viên trong một học phần (lấy từ lịch HIU riêng),
// đánh số theo thứ tự thời gian, bỏ buổi tạm ngưng và buổi thi — giống số (y) ở Phòng khách.
export function lecturerSessions(lessons, semesters, courseId, lecturerName) {
  const courseOf = new Map();
  const matchesCourse = subject => {
    if (!courseOf.has(subject)) courseOf.set(subject, findLibraryCourse(semesters, subject)?.course.id || '');
    return courseOf.get(subject) === courseId;
  };
  return (lessons || [])
    .filter(item => item && !item.cancelled && item.type !== 'exam' && isSameLecturer(lecturerName, item.teacher) && matchesCourse(item.subject))
    .sort((a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`))
    .map((item, index) => ({ ...item, number: index + 1, key: lessonTitleKey(item) }));
}

// Ghép tên bài giảng vào danh sách buổi.
export const withTitles = (sessions, titles = {}) => (sessions || []).map(item => ({ ...item, title: titles[item.key] || '' }));

// Trạng thái hiển thị cho Admin: nháp / đã đăng / đã đăng nhưng có thay đổi / đã ẩn.
export function planStatus(adminPlan, publicPlan, sessions) {
  if (!publicPlan) return adminPlan?.status === 'hidden' ? 'hidden' : 'draft';
  const shape = list => JSON.stringify((list || []).map(item => [item.key, item.title || '']));
  return shape(publicPlan.sessions) === shape(sessions) ? 'published' : 'changed';
}
// Tên bài Member đã gõ mà bản Admin chưa có (hoặc khác) — để Admin lấy về một lần.
export function memberTitleUpdates(sessions, adminTitles = {}, memberTitles = {}) {
  return Object.fromEntries((sessions || [])
    .map(item => [item.key, String(memberTitles[item.key] || '').trim()])
    .filter(([key, title]) => title && title !== String(adminTitles[key] || '').trim()));
}
export const PLAN_STATUS_LABELS = { draft: 'Bản nháp', published: 'Đã đăng', changed: 'Có thay đổi chưa đăng', hidden: 'Đã ẩn' };

// Yêu cầu mở học phần, được Phòng khách đặt trước khi chuyển sang Thư viện.
let pendingRequest = null;
export function requestLibraryCourse(request) { pendingRequest = request && request.subject ? { subject: request.subject, teacher: request.teacher || '' } : null; }
export function takeLibraryCourseRequest() { const request = pendingRequest; pendingRequest = null; return request; }
