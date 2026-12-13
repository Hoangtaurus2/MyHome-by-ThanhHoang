// Nối lịch học với Thư viện: tìm học phần / giảng viên theo tên (tên trong lịch HIU không có học vị).
// Học vị có thể kèm mã số trong ngoặc, vd "CK1 (6554). Giảng Viên Văn".
export const TITLE_PREFIX = /^(?:(?:ths|ts|pgs|gs|bs|cn|ncs|ck1|ck2|cki|ckii|ddcki|ddckii|bsck1|bsck2)\.?(?:\s*\(\d+\)\.?)?\s+)+/i;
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
// Thứ trong tuần của ngày "yyyy-mm-dd": "Thứ 2" … "Thứ 7", Chủ nhật = "Chủ nhật".
export const weekdayLabel = iso => {
  const [y, m, d] = String(iso || '').split('-').map(Number);
  if (!y || !m || !d) return '';
  const day = new Date(y, m - 1, d).getDay();
  return day === 0 ? 'Chủ nhật' : `Thứ ${day + 1}`;
};

// Tag của buổi học (hiện dưới số buổi). Tự động theo lịch HIU; Admin sửa thì bản của Admin luôn được ưu tiên.
//   Lịch HIU chỉ có buổi Thi; "Kiểm tra" (thầy cô tự kiểm tra) do Admin tự gắn.
export const SESSION_TAGS = { theory: 'Lý thuyết', practical: 'Thực hành', online: 'Trực tuyến', test: 'Kiểm tra', exam: 'Thi', suspended: 'Tạm ngưng' };
export const SESSION_TAG_ORDER = ['theory', 'practical', 'online', 'test', 'exam', 'suspended'];
export const isSessionTag = tag => Object.hasOwn(SESSION_TAGS, String(tag || ''));
export const autoSessionTag = item => item?.cancelled ? 'suspended' : item?.type === 'exam' ? 'exam' : ['practical', 'online'].includes(item?.type) ? item.type : 'theory';
// Đánh số buổi theo thứ tự thời gian; buổi Tạm ngưng không có số (để số buổi khớp với lịch học thật).
// number: số buổi (bỏ buổi tạm ngưng); tagNumber: thứ tự trong cùng loại (LT1, LT2, TH1…).
export const numberSessions = sessions => {
  let count = 0;
  const byTag = {};
  return (sessions || []).map(item => item.tag === 'suspended'
    ? { ...item, number: null, tagNumber: null }
    : { ...item, number: ++count, tagNumber: (byTag[item.tag] = (byTag[item.tag] || 0) + 1) });
};
// Áp tag Admin đã sửa (overrides theo khoá buổi) rồi đánh số lại.
export const withTags = (sessions, overrides = {}) => numberSessions((sessions || []).map(item => ({ ...item, tag: isSessionTag(overrides?.[item.key]) ? overrides[item.key] : isSessionTag(item.tag) ? item.tag : autoSessionTag(item) })));
const minutesOf = time => { const [h, m] = String(time || '').split(':').map(Number); return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : NaN; };
// Số tiết lấy từ lịch HIU ("Tiết: 1 - 5"). Lịch cũ chưa có thì ước theo giờ, khoảng 54 phút một tiết (07:30–12:00 = tiết 1–5).
export const periodCount = (start, end, periods = 0) => {
  if (Number(periods) > 0) return Number(periods);
  const span = minutesOf(end) - minutesOf(start);
  return span > 0 ? Math.max(1, Math.round(span / 54)) : 0;
};
export const sessionLabel = item => item?.label || (item?.number ? `Buổi ${item.number}` : 'Buổi tạm ngưng');

// Thẻ "Tài liệu: …" trong Thư viện là tài liệu chung của học phần, không theo lịch HIU:
//   thay cho các buổi theo lịch là Buổi 1, Buổi 2, … do Admin tự thêm và đặt tên chương/bài (anh chốt 2026-12-11).
//   Mỗi mục có khoá cố định "muc-N" (dùng làm khoá link tài nguyên và bộ thẻ), nên đổi tên không mất link.
export const isDocumentLecturer = name => /^\s*tài liệu\s*:/iu.test(String(name || '').normalize('NFC'));
export const docSectionCount = (adminPlan, publicPlan) => Math.max(1, Number(adminPlan?.sections) || publicPlan?.sessions?.length || 1);
export const docSections = (count, titles = {}) => Array.from({ length: Math.max(1, Number(count) || 1) }, (_, index) => {
  const key = `muc-${index + 1}`;
  return { key, slug: key, label: `Buổi ${index + 1}`, doc: true, number: index + 1, date: '', start: '', tag: '', title: titles?.[key] || '' };
});

// Danh sách buổi học của một giảng viên trong một học phần (lấy từ lịch HIU riêng), theo thứ tự thời gian.
// Gồm cả buổi Thi và Tạm ngưng (có tag); buổi Tạm ngưng không đánh số.
export function lecturerSessions(lessons, semesters, courseId, lecturerName) {
  const courseOf = new Map();
  const matchesCourse = subject => {
    if (!courseOf.has(subject)) courseOf.set(subject, findLibraryCourse(semesters, subject)?.course.id || '');
    return courseOf.get(subject) === courseId;
  };
  return numberSessions((lessons || [])
    .filter(item => item && isSameLecturer(lecturerName, item.teacher) && matchesCourse(item.subject))
    .sort((a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`))
    .map(item => ({ ...item, key: lessonTitleKey(item), tag: autoSessionTag(item) })));
}

// Mỗi dòng tên bài giảng là một bài, mỗi bài một hàng tài nguyên riêng. Chưa có tên thì vẫn có một hàng.
export const lessonLines = title => { const lines = cleanLessonTitle(title).split('\n').filter(Boolean); return lines.length ? lines : ['']; };

// Ghép tên bài giảng vào danh sách buổi.
export const withTitles = (sessions, titles = {}) => (sessions || []).map(item => ({ ...item, title: titles[item.key] || '' }));

// Trạng thái hiển thị cho Admin: nháp / đã đăng / đã đăng nhưng có thay đổi / đã ẩn.
export function planStatus(adminPlan, publicPlan, sessions) {
  if (!publicPlan) return adminPlan?.status === 'hidden' ? 'hidden' : 'draft';
  // Số tiết cũng nằm trong bản đăng (từ 0.6.69) để Guest/User thấy dòng "N Buổi - M Tiết": bản đăng cũ thiếu thì báo "Có thay đổi".
  const shape = list => JSON.stringify((list || []).map(item => [item.key, item.title || '', item.tag || '', item.number ?? '', item.doc ? 0 : periodCount(item.start, item.end, item.periods)]));
  return shape(publicPlan.sessions) === shape(sessions) ? 'published' : 'changed';
}
export const PLAN_STATUS_LABELS = { draft: 'Bản nháp', published: 'Đã đăng', changed: 'Có thay đổi chưa đăng', hidden: 'Đã ẩn' };

// Dòng "7 Buổi - 30 Tiết - 1:4 - 2:4 …" dưới email giảng viên (lấy theo lịch HIU).
//   Tính các buổi có số (bỏ Tạm ngưng) trừ buổi Thi; buổi đã qua giờ kết thúc là "done" (hiện mờ).
export function sessionLoad(sessions, now = new Date()) {
  const pad = value => String(value).padStart(2, '0');
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const minutesNow = now.getHours() * 60 + now.getMinutes();
  const items = (sessions || []).filter(item => item && !item.doc && item.number && item.tag !== 'exam' && item.tag !== 'suspended').map(item => {
    const end = minutesOf(item.end);
    const done = Boolean(item.date) && (item.date < today || (item.date === today && Number.isFinite(end) && end <= minutesNow));
    return { number: item.number, date: item.date || '', periods: periodCount(item.start, item.end, item.periods), done };
  });
  return { count: items.length, periods: items.reduce((sum, item) => sum + item.periods, 0), items };
}

// Kéo một bài (tên + dãy nút) từ buổi này sang buổi khác (Admin, bấm giữ 2 giây).
//   insertIndex (0 … số bài buổi đích): chèn đúng chỗ anh thả (vạch xanh lúc kéo).
//   Không có insertIndex: kéo về buổi trước thêm vào CUỐI, sang buổi sau thêm vào ĐẦU (giữ thứ tự bài).
//   Trả tên bài mới của hai buổi + "chain": dãy chỗ (buổi, thứ tự bài) để dời tài nguyên/bộ thẻ:
//   chain[0] là chỗ trống mới, chain.at(-1) là chỗ bị bỏ trống; lần lượt dời chain[k+1] → chain[k].
export function lessonMovePlan({ sourceTitle, lessonIndex, targetTitle, forward, insertIndex }) {
  const source = cleanLessonTitle(sourceTitle).split('\n').filter(Boolean);
  const target = cleanLessonTitle(targetTitle).split('\n').filter(Boolean);
  if (lessonIndex < 0 || lessonIndex >= source.length) return null;
  const count = source.length;
  const [line] = source.splice(lessonIndex, 1);
  const targetIndex = Number.isInteger(insertIndex) ? Math.min(Math.max(insertIndex, 0), target.length) : forward ? 0 : target.length;
  const chain = [
    ...Array.from({ length: target.length + 1 - targetIndex }, (_, k) => ({ session: 'target', index: target.length - k })),
    ...Array.from({ length: count - lessonIndex }, (_, k) => ({ session: 'source', index: lessonIndex + k }))
  ];
  target.splice(targetIndex, 0, line);
  return { line, sourceTitle: source.join('\n'), targetTitle: target.join('\n'), targetIndex, chain };
}

// Yêu cầu mở học phần, được Phòng khách đặt trước khi chuyển sang Thư viện.
let pendingRequest = null;
export function requestLibraryCourse(request) { pendingRequest = request && request.subject ? { subject: request.subject, teacher: request.teacher || '' } : null; }
export function takeLibraryCourseRequest() { const request = pendingRequest; pendingRequest = null; return request; }
