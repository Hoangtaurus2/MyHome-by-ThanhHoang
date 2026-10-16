import assert from 'node:assert/strict';
import { eventsOn, lessonsOn, monthGrid, parseHiuTimetable, toIsoDate, upcomingExams, vnHolidays } from '../src/modules/calendar-data.js';

// Lưới tháng bắt đầu Thứ 2
const oct = monthGrid(2026, 9); // tháng 10/2026, 1/10 là Thứ 5
assert.equal(oct[0][0].iso, '2026-09-28');
assert.equal(oct[0][3].iso, '2026-10-01');
assert.equal(oct[0][0].inMonth, false);
assert.ok(oct.every(week => week.length === 7));
assert.ok(oct.every(week => new Date(week[0].iso + 'T00:00').getDay() === 1), 'mỗi tuần bắt đầu Thứ 2');
assert.equal(oct.at(-1).at(-1).iso, '2026-11-01');
const feb = monthGrid(2027, 1); // 1/2/2027 là Thứ 2
assert.equal(feb[0][0].iso, '2027-02-01');
assert.equal(toIsoDate(new Date(2026, 0, 5)), '2026-01-05');

// Ngày lễ Việt Nam
const h2026 = vnHolidays(2026);
const has = (date, title) => h2026.some(item => item.date === date && item.title === title);
assert.ok(has('2026-04-30', 'Ngày Giải phóng miền Nam'));
assert.ok(has('2026-09-02', 'Quốc khánh'));
assert.ok(has('2026-02-17', 'Mùng 1 Tết Nguyên đán'));
assert.ok(has('2026-02-16', 'Giao thừa'));
assert.ok(has('2026-04-26', 'Giỗ Tổ Hùng Vương'));
assert.ok(has('2026-10-20', 'Ngày Phụ nữ Việt Nam'));
assert.equal(eventsOn(h2026, '2026-10-20').length, 1);

// Đọc file HIU
const sample = { weeks: [
  { lessons: [
    { subject: 'Khoa học vận động', classCode: 'KP2 - 26121RH300302', timeStart: '07:30', timeEnd: '12:00', room: '15.6 (Cơ Sở 1)', teacher: 'Giảng Viên Phát', date: '01/10/2026', lessonType: 'practical' },
    { subject: 'Tạm ngưng', classCode: 'Giải phẫu chức năng', timeStart: '13:00', timeEnd: '16:40', room: '16.1', teacher: 'Giảng Viên Như', date: '01/10/2026', lessonType: 'theory' },
    { subject: 'Anh văn II', classCode: 'x', timeStart: '08g00', timeEnd: '', room: '18.8', teacher: '', date: '20/10/2026', lessonType: 'exam' },
    { subject: 'Sinh lý', classCode: 'y', timeStart: '14g40', timeEnd: '', room: '17.7', teacher: '', date: '13/07/2026', lessonType: 'exam' }
  ] },
  { lessons: [{ subject: 'Khoa học vận động', classCode: 'KP2 - 26121RH300302', timeStart: '07:30', timeEnd: '12:00', room: '15.6 (Cơ Sở 1)', teacher: 'Giảng Viên Phát', date: '01/10/2026', lessonType: 'practical' }] }
] };
const lessons = parseHiuTimetable(sample);
assert.equal(lessons.length, 4, 'bỏ buổi trùng');
assert.deepEqual(lessons.map(item => item.date), ['2026-07-13', '2026-10-01', '2026-10-01', '2026-10-20']);
assert.equal(lessons[1].start, '07:30');
assert.equal(lessons[2].cancelled, true);
assert.equal(lessons[2].subject, 'Giải phẫu chức năng');
assert.equal(lessons[3].start, '08:00');
assert.equal(lessonsOn(lessons, '2026-10-01').length, 2);
assert.deepEqual(upcomingExams(lessons, '2026-10-15').map(item => item.subject), ['Anh văn II']);
assert.deepEqual(parseHiuTimetable(null), []);

console.log('PASS calendar data');

// Phòng khách: lịch riêng chỉ cho Member, lịch chung cho mọi người
import { readFileSync } from 'node:fs';
const living = readFileSync(new URL('../src/modules/living-room.js', import.meta.url), 'utf8');
assert.match(living, /const hasPersonalTimetable = account => account\?\.role === 'member'/);
assert.match(living, /subscribeCommonEvents/);
assert.match(living, /member \? subscribePersonalTimetable/);
assert.match(living, /data-calendar-grid/);
assert.match(living, /id="daily-note"/, 'giữ phần ghi chú');
assert.match(living, /Lịch thi hiển thị ở tài khoản Member/);
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
assert.match(rules, /match \/shared\/calendarEvents \{\s*allow read: if true;\s*allow write: if isAdmin\(\);/s);
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
assert.match(main, /route\.mount\(pageRoot, viewingAccount\)/);
console.log('PASS living room calendar wiring');
assert.doesNotMatch(living, /schedule-panel|Lịch trong ngày|Timeline/, 'đã bỏ khung Timeline');
console.log('PASS timeline removed');
assert.doesNotMatch(living, /Lịch học'|Dữ liệu HIU cập nhật lúc/);
assert.match(living, /calendar-controls[\s\S]*data-month-today[\s\S]*data-hiu-update>Cập nhật</);
console.log('PASS calendar header');
// Gộp lịch: giữ tuần cũ, thay từ tuần vừa đọc
import { hiuScanStart, mergeTimetable } from '../src/modules/calendar-data.js';
const oldLessons = [{ date: '2026-09-01', start: '07:30', subject: 'Cũ' }, { date: '2026-10-13', start: '07:30', subject: 'Sẽ bị thay' }];
const newLessons = [{ date: '2026-10-15', start: '07:30', subject: 'Mới' }];
assert.deepEqual(mergeTimetable(oldLessons, newLessons, '2026-10-12').map(item => item.subject), ['Cũ', 'Mới']);
assert.equal(hiuScanStart({ weeks: [{ weekStart: '19/10/2026', lessons: [] }, { weekStart: '12/10/2026', lessons: [] }] }), '2026-10-12');
console.log('PASS merge timetable');
assert.match(living, /await timetableLoaded;\s*const merged = mergeTimetable\(view\.lessons/);
console.log('PASS wait for saved timetable before merge');
// Số thứ tự buổi (x) theo học phần và (y) theo giảng viên; bỏ qua tạm ngưng và thi
import { LESSON_TYPE_LABELS, lessonOrdinals } from '../src/modules/calendar-data.js';
assert.equal(LESSON_TYPE_LABELS.online, 'Trực tuyến');
const sample2 = [
  { date: '2026-10-01', start: '13:00', subject: 'PPNC', room: 'A', teacher: 'Giảng Viên Hậu', type: 'theory' },
  { date: '2026-10-08', start: '13:00', subject: 'PPNC', room: 'A', teacher: 'Giảng Viên Chung', type: 'online' },
  { date: '2026-10-10', start: '13:00', subject: 'PPNC', room: 'A', teacher: 'Giảng Viên Chung', type: 'theory', cancelled: true },
  { date: '2026-10-15', start: '13:00', subject: 'PPNC', room: '12.2B', teacher: 'Giảng Viên Chung', type: 'online' },
  { date: '2026-10-20', start: '08:00', subject: 'PPNC', room: '17.7', teacher: '', type: 'exam' }
];
const ord = lessonOrdinals(sample2);
assert.deepEqual(ord.get(sample2[3]), { course: 3, teacher: 2 });
assert.deepEqual(ord.get(sample2[0]), { course: 1, teacher: 1 });
assert.equal(ord.get(sample2[2]), null);
assert.equal(ord.get(sample2[4]), null);
assert.doesNotMatch(living, /\.join\(' · '\)/, 'bỏ dấu chấm ngăn cách');
console.log('PASS lesson ordinals');
// Chấm theo ca + màu theo loại
import { daySessionMarks, sessionOf } from '../src/modules/calendar-data.js';
assert.equal(sessionOf({ start: '07:30' }), 'morning');
assert.equal(sessionOf({ start: '13:00' }), 'afternoon');
assert.equal(sessionOf({ start: '18:00' }), 'evening');
assert.equal(sessionOf({ start: '18:00', session: 'afternoon' }), 'afternoon');
const marks = daySessionMarks([
  { date: '2026-10-20', start: '07:30', type: 'practical' },
  { date: '2026-10-20', start: '08:00', type: 'exam' },
  { date: '2026-10-20', start: '13:00', type: 'online' },
  { date: '2026-10-20', start: '18:00', type: 'theory', cancelled: true },
  { date: '2026-10-21', start: '07:30', type: 'theory' }
], '2026-10-20');
assert.deepEqual(marks, { morning: 'exam', afternoon: 'online', evening: 'cancelled' });
assert.equal(parseHiuTimetable({ weeks: [{ lessons: [{ subject: 'A', date: '01/10/2026', timeStart: '13:00', session: 'afternoon', lessonType: 'theory' }] }] })[0].session, 'afternoon');
assert.match(living, /session-dots/);
assert.match(living, /calendar-legend/);
const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
assert.doesNotMatch(css, /\.calendar-day\.is-selected \{[^}]*background: var\(--ink\)/, 'ô chọn không còn nền đen');
for (const kind of ['theory', 'practical', 'online', 'exam', 'cancelled']) assert.match(css, new RegExp(`\\.session-dot\\.${kind} \\{`));
console.log('PASS calendar session dots');
