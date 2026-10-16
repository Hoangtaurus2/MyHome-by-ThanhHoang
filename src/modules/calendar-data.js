// Dữ liệu lịch cho Phòng khách (thuần JS, không phụ thuộc Firebase để test được).
//   Lịch chung: lưới tháng bắt đầu Thứ 2 + ngày lễ Việt Nam + sự kiện Admin thêm.
//   Lịch riêng (chỉ Member): buổi học/thi lấy từ file thời khóa biểu HIU (timetable.json).

const pad = value => String(value).padStart(2, '0');
export const toIsoDate = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
export const fromIsoDate = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
export const WEEKDAY_HEADERS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

// Lưới tháng: các tuần (mỗi tuần 7 ngày, Thứ 2 → Chủ nhật), gồm cả ngày tràn của tháng trước/sau.
export function monthGrid(year, monthIndex) {
  const first = new Date(year, monthIndex, 1);
  const offset = (first.getDay() + 6) % 7; // Thứ 2 = 0
  const start = new Date(year, monthIndex, 1 - offset);
  const weeks = [];
  for (let cursor = new Date(start); weeks.length < 6; ) {
    const week = [];
    for (let i = 0; i < 7; i += 1) {
      week.push({ iso: toIsoDate(cursor), day: cursor.getDate(), inMonth: cursor.getMonth() === monthIndex });
      cursor.setDate(cursor.getDate() + 1);
    }
    weeks.push(week);
    if (cursor.getMonth() !== monthIndex && cursor > new Date(year, monthIndex + 1, 0)) break;
  }
  return weeks;
}

// Ngày âm lịch quan trọng (Tết Nguyên đán mùng 1, Giỗ Tổ 10/3 âm) theo dương lịch.
const LUNAR_DATES = {
  2025: { tet: '2025-01-29', hungKings: '2025-04-07' },
  2026: { tet: '2026-02-17', hungKings: '2026-04-26' },
  2027: { tet: '2027-02-06', hungKings: '2027-04-16' },
  2028: { tet: '2028-01-26', hungKings: '2028-04-04' }
};
const SOLAR_DAYS = [
  ['01-01', 'Tết Dương lịch', 'holiday'],
  ['02-27', 'Ngày Thầy thuốc Việt Nam', 'observance'],
  ['03-08', 'Quốc tế Phụ nữ', 'observance'],
  ['04-30', 'Ngày Giải phóng miền Nam', 'holiday'],
  ['05-01', 'Quốc tế Lao động', 'holiday'],
  ['06-01', 'Quốc tế Thiếu nhi', 'observance'],
  ['09-02', 'Quốc khánh', 'holiday'],
  ['10-20', 'Ngày Phụ nữ Việt Nam', 'observance'],
  ['11-20', 'Ngày Nhà giáo Việt Nam', 'observance'],
  ['12-24', 'Giáng sinh', 'observance']
];

export function vnHolidays(year) {
  const events = SOLAR_DAYS.map(([monthDay, title, kind]) => ({ date: `${year}-${monthDay}`, title, kind }));
  const lunar = LUNAR_DATES[year];
  if (lunar) {
    const tet = fromIsoDate(lunar.tet);
    for (let offset = -1; offset <= 3; offset += 1) {
      const day = new Date(tet); day.setDate(tet.getDate() + offset);
      const title = offset === -1 ? 'Giao thừa' : `Mùng ${offset + 1} Tết Nguyên đán`;
      events.push({ date: toIsoDate(day), title, kind: 'holiday' });
    }
    events.push({ date: lunar.hungKings, title: 'Giỗ Tổ Hùng Vương', kind: 'holiday' });
  }
  return events.sort((a, b) => a.date.localeCompare(b.date));
}

const normalizeTime = value => {
  const match = String(value || '').match(/(\d{1,2})\s*[:g h]\s*(\d{2})/i);
  return match ? `${pad(match[1])}:${match[2]}` : '';
};
const isoFromVn = value => {
  const match = String(value || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return match ? `${match[3]}-${pad(match[2])}-${pad(match[1])}` : '';
};

// Đọc file timetable.json của script HIU → danh sách buổi gọn, sắp theo ngày giờ.
export function parseHiuTimetable(data) {
  const weeks = Array.isArray(data?.weeks) ? data.weeks : [];
  const lessons = [];
  for (const week of weeks) {
    for (const lesson of Array.isArray(week?.lessons) ? week.lessons : []) {
      const date = isoFromVn(lesson.date);
      if (!date) continue;
      const cancelled = String(lesson.subject || '').trim() === 'Tạm ngưng' || lesson.lessonType === 'suspended';
      lessons.push({
        date,
        start: normalizeTime(lesson.timeStart),
        end: normalizeTime(lesson.timeEnd),
        subject: String(lesson.subject || '').trim() === 'Tạm ngưng' ? String(lesson.classCode || '').trim() : String(lesson.subject || '').trim(),
        room: String(lesson.room || '').trim(),
        teacher: String(lesson.teacher || '').trim(),
        type: ['exam', 'official_exam'].includes(lesson.lessonType) ? 'exam' : ['theory', 'practical', 'online'].includes(lesson.lessonType) ? lesson.lessonType : 'theory',
        cancelled,
        session: ['morning', 'afternoon', 'evening'].includes(lesson.session) ? lesson.session : ''
      });
    }
  }
  const seen = new Set();
  return lessons
    .filter(item => { const key = `${item.date}|${item.start}|${item.subject}|${item.room}|${item.type}`; if (seen.has(key)) return false; seen.add(key); return true; })
    .sort((a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`));
}

// Ngày bắt đầu của phần lịch vừa đọc (Thứ 2 của tuần đầu tiên trong file HIU).
export function hiuScanStart(data) {
  const weeks = Array.isArray(data?.weeks) ? data.weeks : [];
  const starts = weeks.map(week => isoFromVn(week?.weekStart)).filter(Boolean).sort();
  if (starts.length) return starts[0];
  const dates = parseHiuTimetable(data).map(item => item.date);
  return dates.length ? dates[0] : '';
}

// Giữ các buổi trước ngày startIso trong lịch đã lưu, thay toàn bộ từ startIso trở đi bằng lịch mới.
export function mergeTimetable(existing, incoming, startIso) {
  const kept = startIso ? (existing || []).filter(item => item.date < startIso) : [];
  return [...kept, ...(incoming || [])].sort((a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`));
}

export const lessonsOn = (lessons, iso) => (lessons || []).filter(item => item.date === iso);
export const eventsOn = (events, iso) => (events || []).filter(item => item.date === iso);

export function upcomingExams(lessons, todayIso, limit = 4) {
  return (lessons || []).filter(item => item.type === 'exam' && !item.cancelled && item.date >= todayIso).slice(0, limit);
}

// Ca học: lấy từ HIU (Sáng/Chiều/Tối); dữ liệu cũ không có thì suy ra từ giờ bắt đầu.
export function sessionOf(item) {
  if (['morning', 'afternoon', 'evening'].includes(item?.session)) return item.session;
  const [hour, minute] = String(item?.start || '').split(':').map(Number);
  if (!Number.isFinite(hour)) return 'morning';
  const minutes = hour * 60 + (minute || 0);
  if (minutes < 12 * 60) return 'morning';
  if (minutes < 17 * 60 + 30) return 'afternoon';
  return 'evening';
}

// Loại hiển thị của một buổi (quyết định màu chấm): tạm ngưng / thi / lý thuyết / thực hành / trực tuyến.
export const lessonKind = item => (item?.cancelled ? 'cancelled' : item?.type || 'theory');
const KIND_PRIORITY = ['exam', 'practical', 'online', 'theory', 'cancelled'];

// Chấm cho một ngày: mỗi ca (sáng/chiều/tối) một chấm, màu theo buổi quan trọng nhất trong ca đó.
export function daySessionMarks(lessons, iso) {
  const marks = { morning: '', afternoon: '', evening: '' };
  for (const item of (lessons || []).filter(lesson => lesson.date === iso)) {
    const session = sessionOf(item);
    const kind = lessonKind(item);
    if (!marks[session] || KIND_PRIORITY.indexOf(kind) < KIND_PRIORITY.indexOf(marks[session])) marks[session] = kind;
  }
  return marks;
}

export const LESSON_TYPE_LABELS = { theory: 'Lý thuyết', practical: 'Thực hành', online: 'Trực tuyến', exam: 'Thi' };

const lessonKey = item => `${item.date}|${item.start}|${item.subject}|${item.room}|${item.teacher}`;
const normalizeName = value => String(value || '').trim().toLocaleLowerCase('vi');

// Số thứ tự buổi học: course = buổi thứ mấy của học phần, teacher = buổi thứ mấy của giảng viên đó trong học phần.
// Không tính buổi tạm ngưng và buổi thi.
export function lessonOrdinals(lessons) {
  const ordinals = new Map();
  const courseCount = new Map();
  const teacherCount = new Map();
  const ordered = [...(lessons || [])].sort((a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`));
  for (const item of ordered) {
    if (item.cancelled || item.type === 'exam') continue;
    const course = normalizeName(item.subject);
    const teacher = `${course}|${normalizeName(item.teacher)}`;
    courseCount.set(course, (courseCount.get(course) || 0) + 1);
    teacherCount.set(teacher, (teacherCount.get(teacher) || 0) + 1);
    ordinals.set(lessonKey(item), { course: courseCount.get(course), teacher: item.teacher ? teacherCount.get(teacher) : 0 });
  }
  return { get: item => ordinals.get(lessonKey(item)) || null };
}
