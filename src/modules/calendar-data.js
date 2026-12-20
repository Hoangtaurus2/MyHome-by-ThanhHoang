// Dữ liệu lịch cho Phòng khách (thuần JS, không phụ thuộc Firebase để test được).
//   Lịch chung: lưới tháng bắt đầu Thứ 2 + ngày lễ Việt Nam + sự kiện Admin thêm.
//   Lịch riêng (chỉ Member): buổi học/thi lấy từ file thời khóa biểu HIU (timetable.json).

import { lessonTitleKey } from './library-link.js';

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

// HIU ghi "Tiết: 1 - 5" → 5 tiết. Thiếu thì 0 (sẽ ước theo giờ).
const hiuPeriods = (first, last) => { const a = Number(first), b = Number(last || first); return Number.isInteger(a) && Number.isInteger(b) && a > 0 && b >= a ? b - a + 1 : 0; };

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
        periods: hiuPeriods(lesson.tietStart, lesson.tietEnd),
        periodStart: Number(lesson.tietStart) > 0 ? Number(lesson.tietStart) : 0,
        classCode: String(lesson.classCode || '').trim(),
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

// Ngày cuối của phần lịch vừa đọc (Chủ nhật của tuần cuối cùng trong file HIU); file cũ không có thì trả ''.
export function hiuScanEnd(data) {
  const weeks = Array.isArray(data?.weeks) ? data.weeks : [];
  const ends = weeks.map(week => isoFromVn(week?.weekEnd)).filter(Boolean).sort();
  return ends.length ? ends.at(-1) : '';
}

// Chỉ thay các buổi trong khoảng vừa đọc [startIso, endIso]; giữ nguyên các buổi trước và sau khoảng đó.
// Không có endIso (file cũ) thì thay toàn bộ từ startIso trở đi như trước.
export function mergeTimetable(existing, incoming, startIso, endIso = '') {
  const kept = startIso ? (existing || []).filter(item => item.date < startIso || (endIso && item.date > endIso)) : [];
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
// Nội dung tự thêm (học thêm, tăng tiết, sự kiện) dùng chung một màu "custom".
export const CUSTOM_TYPES = ['extra', 'makeup', 'event'];
export const lessonKind = item => (item?.cancelled ? 'cancelled' : CUSTOM_TYPES.includes(item?.type) ? 'custom' : item?.type || 'theory');
const KIND_PRIORITY = ['exam', 'practical', 'online', 'custom', 'theory', 'cancelled'];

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

// Tên học phần rút gọn cho ô lịch: tên ngắn giữ nguyên ("Sinh lý", "Anh văn II"),
// tên dài lấy chữ đầu mỗi từ, bỏ dấu thanh ("Vận động trị liệu" → "VĐTL", "Chẩn đoán hình ảnh" → "CĐHA", "Thực tập lâm sàng 1" → "TTLS1").
const SHORT_NAME_MAX = 10;
const SKIP_WORDS = new Set(['và', 'của', 'cho', 'trong']);
// Tên học phần gọn: bỏ tiền tố LT-/TH- và dấu * cuối.
export const cleanCourseName = subject => String(subject || '').replace(/\s*\*+\s*$/, '').replace(/^(LT|TH)\s*-\s*/i, '').trim();
export function shortCourseName(subject) {
  const name = cleanCourseName(subject);
  if (name.length <= SHORT_NAME_MAX) return name;
  return name.split(/[\s\-–—/,.()]+/).filter(word => word && !SKIP_WORDS.has(word.toLowerCase()))
    .map(word => /^(\d+|[IVX]+)$/.test(word) ? word : word[0].normalize('NFD')[0].toUpperCase()).join('');
}

// Tên rút gọn các học phần trong một ngày (theo giờ học, không lặp, bỏ buổi tạm ngưng).
export function dayCourseNames(lessons, iso) {
  const names = [];
  const day = (lessons || []).filter(item => item.date === iso && !item.cancelled && item.subject)
    .sort((a, b) => String(a.start).localeCompare(String(b.start)));
  for (const item of day) if (!names.some(entry => entry.full === item.subject)) names.push({ full: item.subject, name: cleanCourseName(item.subject), short: shortCourseName(item.subject) });
  return names;
}

export const LESSON_TYPE_LABELS = { theory: 'Lý thuyết', practical: 'Thực hành', online: 'Trực tuyến', exam: 'Thi', extra: 'Học thêm', makeup: 'Tăng tiết', event: 'Sự kiện' };

// Deadline: buổi thi + buổi học đã đánh dấu sao, từ hôm nay trở đi; edits[key] = { title, note, hidden } do tài khoản tự sửa.
// Buổi có sao trùng giờ với một buổi thi cùng học phần thì chỉ hiện buổi thi.
// Buổi anh đã sửa giữ khoá gốc (titleKey) để sao, tên bài và deadline không bị mất.
export const slotKey = item => item.titleKey || lessonTitleKey(item);
export const deadlineKey = item => item.type === 'exam' ? `exam|${slotKey(item)}|${item.room || ''}` : `star|${slotKey(item)}`;
export function upcomingDeadlines(lessons, todayIso, { starred = {}, edits = {}, limit = 8 } = {}) {
  const upcoming = (lessons || []).filter(item => !item.cancelled && item.date >= todayIso);
  const examSlots = new Set(upcoming.filter(item => item.type === 'exam').map(slotKey));
  const seen = new Set();
  return upcoming
    .filter(item => item.type === 'exam' || (starred[slotKey(item)] && !examSlots.has(slotKey(item))))
    .map(item => ({ ...item, key: deadlineKey(item), starred: item.type !== 'exam' }))
    .filter(item => { if (seen.has(item.key) || edits[item.key]?.hidden) return false; seen.add(item.key); return true; })
    .sort((a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`))
    .slice(0, limit)
    .map(item => ({ ...item, title: edits[item.key]?.title || item.subject, note: edits[item.key]?.note || '' }));
}

const lessonKey = item => `${item.date}|${item.start}|${item.subject}|${item.room}|${item.teacher}`;
const normalizeName = value => String(value || '').trim().toLocaleLowerCase('vi');

// Số thứ tự buổi học: course = buổi thứ mấy của học phần, teacher = buổi thứ mấy của giảng viên đó trong học phần.
// Không tính buổi tạm ngưng; buổi thi vẫn đếm (khớp với "Buổi N" trong Thư viện).
export function lessonOrdinals(lessons) {
  const ordinals = new Map();
  const courseCount = new Map();
  const teacherCount = new Map();
  const ordered = [...(lessons || [])].sort((a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`));
  for (const item of ordered) {
    if (item.cancelled) continue;
    const course = normalizeName(item.subject);
    const teacher = `${course}|${normalizeName(item.teacher)}`;
    courseCount.set(course, (courseCount.get(course) || 0) + 1);
    teacherCount.set(teacher, (teacherCount.get(teacher) || 0) + 1);
    ordinals.set(lessonKey(item), { course: courseCount.get(course), teacher: item.teacher ? teacherCount.get(teacher) : 0 });
  }
  return { get: item => ordinals.get(lessonKey(item)) || null };
}

// Lần quét TKB gần nhất: "17.10.2026 (2 ngày trước)"; chưa đủ 24 giờ thì "(5 giờ trước)", từ 24 giờ trở lên đếm theo ngày lịch.
export function scanAgoText(scannedAt, now = new Date()) {
  const date = scannedAt instanceof Date ? scannedAt : new Date(scannedAt || NaN);
  if (Number.isNaN(date.getTime())) return '';
  const minutes = Math.max(0, Math.floor((now - date) / 60_000));
  const ago = minutes < 60 ? (minutes < 1 ? 'vừa xong' : `${minutes} phút trước`)
    : minutes < 1440 ? `${Math.floor(minutes / 60)} giờ trước`
    : `${Math.round((fromIsoDate(toIsoDate(now)) - fromIsoDate(toIsoDate(date))) / 86_400_000)} ngày trước`;
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()} (${ago})`;
}

// Buổi học anh tự sửa: edits[key] = { base, value, hidden, detached }.
//   base  = buổi HIU lúc anh sửa; value = bản anh sửa; hidden = ẩn buổi; detached = HIU đã bỏ buổi này nhưng anh giữ bản sửa.
// Mỗi lần hiện lịch: buổi HIU vẫn như base → dùng bản anh sửa; HIU đã đổi hoặc bỏ buổi → báo để anh chọn (conflicts).
// Buổi bị ẩn vẫn trả về với hidden: true (để còn bấm cờ lê hiện lại); nơi khác tự lọc bỏ.
export const LESSON_FIELDS = ['date', 'start', 'end', 'subject', 'type', 'room', 'teacher', 'cancelled'];
export const pickLesson = item => Object.fromEntries(LESSON_FIELDS.map(field => [field, field === 'cancelled' ? Boolean(item?.[field]) : String(item?.[field] || '').trim()]));
const sameLesson = (a, b) => { const x = pickLesson(a); const y = pickLesson(b); return LESSON_FIELDS.every(field => x[field] === y[field]); };
export const lessonEditKey = item => `${lessonTitleKey(item)}|${item?.type || ''}|${String(item?.room || '').trim()}`;
const FIELD_LABELS = { date: 'ngày', start: 'giờ bắt đầu', end: 'giờ kết thúc', subject: 'học phần', type: 'loại', room: 'phòng', teacher: 'giảng viên', cancelled: 'tạm ngưng' };
export function lessonChanges(from, to) {
  const a = pickLesson(from); const b = pickLesson(to);
  return LESSON_FIELDS.filter(field => a[field] !== b[field]).map(field => ({ field, label: FIELD_LABELS[field], from: a[field], to: b[field] }));
}

export function applyLessonEdits(lessons, edits = {}) {
  const list = Array.isArray(lessons) ? lessons : [];
  const byKey = new Map(list.map(item => [lessonEditKey(item), item]));
  const claimed = new Map();
  const conflicts = [];
  const result = [];
  for (const [key, edit] of Object.entries(edits || {})) {
    if (!edit?.base || !edit.value) continue;
    if (edit.detached) {
      result.push({ ...pickLesson(edit.value), edited: true, hidden: Boolean(edit.hidden), editKey: key, titleKey: lessonTitleKey(edit.base) });
      continue;
    }
    let current = byKey.get(key);
    if (!current) {
      // HIU đổi phòng: tìm buổi cùng ngày, giờ, học phần và loại (chỉ khi có đúng một buổi như vậy).
      const candidates = list.filter(item => lessonTitleKey(item) === lessonTitleKey(edit.base) && (item.type || '') === (edit.base.type || '') && !claimed.has(item));
      if (candidates.length === 1) current = candidates[0];
    }
    if (!current || claimed.has(current)) { conflicts.push({ key, kind: 'missing', edit }); continue; }
    const changed = !sameLesson(current, edit.base);
    if (changed) conflicts.push({ key, kind: 'changed', edit, current, changes: lessonChanges(edit.base, current) });
    claimed.set(current, { key, edit, changed });
  }
  for (const item of list) {
    const match = claimed.get(item);
    if (!match) result.push(item);
    else if (match.changed) result.push({ ...item, conflict: true, editKey: match.key });
    else {
      // Anh sửa giờ thì tiết HIU cũ không còn đúng: bỏ để web tính lại theo giờ mới.
      const sameTime = match.edit.value.start === item.start && match.edit.value.end === item.end;
      const timing = sameTime ? {} : { periods: 0, periodStart: 0 };
      result.push({ ...item, ...timing, ...pickLesson(match.edit.value), session: match.edit.value.start === item.start ? item.session : undefined, edited: true, hidden: Boolean(match.edit.hidden), editKey: match.key, titleKey: lessonTitleKey(item) });
    }
  }
  result.sort((a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`));
  return { lessons: result, conflicts };
}
