import assert from 'node:assert/strict';
import { eventsOn, lessonsOn, monthGrid, parseHiuTimetable, scanAgoText, toIsoDate, upcomingExams, vnHolidays } from '../src/modules/calendar-data.js';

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
const store = readFileSync(new URL('../src/modules/calendar-store.js', import.meta.url), 'utf8');
assert.match(living, /hasPersonalTimetable = account => PERSONAL_TIMETABLE_ROLES\.includes\(account\?\.role\)/);
assert.match(living, /subscribeCommonEvents/);
assert.match(living, /member \? subscribePersonalTimetable/);
assert.match(living, /data-calendar-grid/);
assert.match(living, /<h3>Ghi chú<\/h3><\/header>\s*<div class="note-list" data-note-list>/, 'Ghi chú gọn: chỉ tiêu đề Ghi chú');
assert.doesNotMatch(living, /Ghi nhanh|Note hôm nay|Đã lưu/);
assert.match(living, /Chưa có lịch thi/);
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
assert.match(rules, /match \/shared\/calendarEvents \{\s*allow read: if true;\s*allow write: if isAdmin\(\);/s);
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
assert.match(main, /route\.mount\(pageRoot, viewingAccount\)/);
console.log('PASS living room calendar wiring');
assert.doesNotMatch(living, /schedule-panel|Lịch trong ngày|Timeline/, 'đã bỏ khung Timeline');
console.log('PASS timeline removed');
assert.doesNotMatch(living, /Lịch học'|Dữ liệu HIU cập nhật lúc/);
assert.match(living, /data-month-label><\/h3>\s*<div class="calendar-toolbar"><div class="calendar-nav">[^\n]*data-month-today>Hôm nay<[^\n]*<div class="calendar-scan-row">/, 'Cập nhật nằm ngang hàng với Hôm nay');
assert.match(living, /calendar-scan-row">[^\n]*data-hiu-update>Cập nhật<\/button>[^\n]*data-last-scan/, 'Cập nhật và giờ quét cùng một dòng');
assert.match(living, /`vào lúc \${scanText}`/);
assert.match(living, /Sự kiện cập nhật lúc/, 'tab Sự kiện ghi giờ tải sheet sự kiện ĐRL');
assert.match(living, /fitCourseNames\(grid\)/, 'tên học phần co chữ cho vừa 1 dòng sau mỗi lần vẽ lịch');
assert.match(living, /data-short=/, 'ô hẹp dùng tên viết tắt');
// Deadline: buổi thi + buổi có sao, sửa/xoá được; nội dung tự thêm qua nhấp đôi.
{
  const lessons = [
    { date: '2026-10-18', start: '07:30', subject: 'Đã qua', type: 'exam' },
    { date: '2026-10-21', start: '13:00', subject: 'Giải phẫu', type: 'theory', room: '16.1' },
    { date: '2026-10-30', start: '07:30', subject: 'Giải phẫu', type: 'exam', room: '16.1' },
    { date: '2026-10-31', start: '07:30', subject: 'Sinh lý', type: 'exam', cancelled: true },
    { date: '2026-11-02', start: '07:30', subject: 'Hoá sinh', type: 'exam' }
  ];
  const starKey = '2026-10-21|13:00|giải phẫu'; // khoá đánh dấu sao (lessonTitleKey)
  assert.equal(deadlineKey(lessons[1]), `star|${starKey}`);
  // Hai phòng thi cùng giờ vẫn là 2 deadline; buổi có sao trùng giờ thi thì chỉ hiện buổi thi.
  const sameSlot = [{ date: '2026-10-30', start: '07:30', subject: 'GP', type: 'practical' }, { date: '2026-10-30', start: '07:30', subject: 'GP', type: 'exam', room: '16.1' }, { date: '2026-10-30', start: '07:30', subject: 'GP', type: 'exam', room: '16.3' }];
  assert.deepEqual(upcomingDeadlines(sameSlot, '2026-10-19', { starred: { '2026-10-30|07:30|gp': true } }).map(item => item.room), ['16.1', '16.3']);
  const list = upcomingDeadlines(lessons, '2026-10-19', { starred: { [starKey]: true }, edits: { [deadlineKey(lessons[4])]: { hidden: true }, [deadlineKey(lessons[2])]: { title: 'Thi GPCN', note: 'Mang thẻ SV' } } });
  assert.deepEqual(list.map(item => [item.date, item.title, item.starred, item.note]), [['2026-10-21', 'Giải phẫu', true, ''], ['2026-10-30', 'Thi GPCN', false, 'Mang thẻ SV']]);
  assert.equal(lessonKind({ type: 'extra' }), 'custom');
  assert.equal(lessonKind({ type: 'exam' }), 'exam');
}
assert.match(living, /icon\('wrench', 17\)/, 'Deadline dùng nút cờ lê');
assert.doesNotMatch(living, /icon\('chevron', 18\)/, 'bỏ mũi tên không có tác dụng');
assert.match(living, /if \(double && showPersonal\) \{ openCustomDialog/);
assert.match(store, /users', uid, 'timetable', 'custom'/);
assert.match(living, /if \(admin\) findAdminMemberUid[\s\S]*subscribePersonalTimetable\(uid/, 'Admin thấy giờ quét của Member thử nghiệm');
assert.match(living, /data-calendar-mode="common">Sự kiện</);
assert.match(living, /data-calendar-mode="personal">Lịch học</);
assert.doesNotMatch(living, /\$\{member \? `<div class="overview-heading calendar-mode-bar">/, 'mọi tài khoản đều thấy hai tab');
assert.match(living, /const NO_TIMETABLE = 'Lịch học chỉ hỗ trợ tài khoản Member';/);
assert.match(living, /if \(!member\) \{ if \(showPersonal\) showStatus\(NO_TIMETABLE, false\)/, 'User/Guest vào được tab Lịch học (trống) kèm dòng nhắc');
assert.match(living, /if \(member\) try \{ localStorage\.setItem\(MODE_KEY/, 'không nhớ tab Lịch học cho User/Guest');
assert.match(living, /cancelled: 'Tạm ngưng', custom: 'Học thêm' \}/, 'Học thêm nằm sau Tạm ngưng');
assert.match(living, /agendaBox\?\.addEventListener\('contextmenu'/, 'chuột phải vào chi tiết buổi học là sửa (thay cờ lê, 0.6.97)');
assert.match(living, /data-lr="\$\{field\}"/, 'từng chi tiết buổi học bấm được');
assert.match(living, /const events = showPersonal \? \[\] : \[\.\.\.vnHolidays\(view\.year - 1\)[^\n]*view\.customEvents/, 'Sự kiện = ngày lễ lớn + sự kiện Admin thêm; Lịch học không có sự kiện');
assert.match(living, /const shownLessons = showPersonal \? myLessons : \[\];/, 'Event không hiện lịch học');
// Sửa buổi HIU: giữ bản sửa khi TKB như cũ; HIU đổi/bỏ buổi thì báo để chọn.
{
  const hiu = { date: '2026-11-05', start: '07:30', end: '', subject: 'Giải phẫu chức năng', type: 'exam', room: '16.3 (Cơ Sở 1)', teacher: '', session: 'morning' };
  const key = lessonEditKey(hiu);
  const mine = { base: pickLesson(hiu), value: { ...pickLesson(hiu), end: '09:00', room: '16.1 (Cơ Sở 1)' } };
  let out = applyLessonEdits([hiu], { [key]: mine });
  assert.equal(out.conflicts.length, 0);
  assert.deepEqual([out.lessons[0].end, out.lessons[0].room, out.lessons[0].edited, out.lessons[0].titleKey], ['09:00', '16.1 (Cơ Sở 1)', true, '2026-11-05|07:30|giải phẫu chức năng'], 'TKB như cũ → dùng bản anh sửa');
  out = applyLessonEdits([{ ...hiu, room: '16.2 (Cơ Sở 1)' }], { [key]: mine });
  assert.equal(out.conflicts[0].kind, 'changed', 'HIU đổi phòng → báo');
  assert.deepEqual(out.conflicts[0].changes.map(change => [change.field, change.from, change.to]), [['room', '16.3 (Cơ Sở 1)', '16.2 (Cơ Sở 1)']]);
  assert.equal(out.lessons[0].conflict, true, 'chưa chọn thì hiện lịch HIU mới kèm cảnh báo');
  out = applyLessonEdits([], { [key]: mine });
  assert.deepEqual([out.conflicts[0].kind, out.lessons.length], ['missing', 0], 'HIU bỏ buổi → báo');
  out = applyLessonEdits([], { [key]: { ...mine, detached: true } });
  assert.deepEqual([out.conflicts.length, out.lessons[0].room], [0, '16.1 (Cơ Sở 1)'], 'anh chọn giữ → buổi riêng');
  out = applyLessonEdits([hiu], { [key]: { ...mine, hidden: true } });
  assert.equal(out.lessons[0].hidden, true, 'buổi ẩn vẫn trả về để hiện lại được');
  assert.deepEqual(upcomingDeadlines(out.lessons.filter(item => !item.hidden), '2026-10-19'), []);
}
assert.match(living, /data-lr-edit=/, 'buổi học sửa được bằng chuột phải');
assert.match(living, /data-conflict-keep=[\s\S]*data-conflict-drop=/, 'báo khi HIU thay đổi để chọn');
assert.equal(scanAgoText('2026-10-17T03:00:00', new Date('2026-10-19T11:00:00')), '17.10.2026 (2 ngày trước)');
assert.equal(scanAgoText('2026-10-15T12:01:00', new Date('2026-10-19T11:40:00')), '15.10.2026 (4 ngày trước)', 'đếm theo ngày lịch');
assert.equal(scanAgoText('2026-10-19T06:10:00', new Date('2026-10-19T11:00:00')), '19.10.2026 (4 giờ trước)');
assert.equal(scanAgoText('2026-10-19T10:35:00', new Date('2026-10-19T11:00:00')), '19.10.2026 (25 phút trước)');
assert.equal(scanAgoText(new Date('2026-10-19T10:59:40'), new Date('2026-10-19T11:00:00')), '19.10.2026 (vừa xong)');
assert.equal(scanAgoText('', new Date()), '');
console.log('PASS calendar header');
// Gộp lịch: giữ tuần cũ, thay từ tuần vừa đọc
import { applyLessonEdits, deadlineKey, hiuScanEnd, hiuScanStart, lessonEditKey, lessonKind, mergeTimetable, pickLesson, upcomingDeadlines } from '../src/modules/calendar-data.js';
const oldLessons = [{ date: '2026-09-01', start: '07:30', subject: 'Cũ' }, { date: '2026-10-13', start: '07:30', subject: 'Sẽ bị thay' }];
const newLessons = [{ date: '2026-10-15', start: '07:30', subject: 'Mới' }];
assert.deepEqual(mergeTimetable(oldLessons, newLessons, '2026-10-12').map(item => item.subject), ['Cũ', 'Mới']);
assert.equal(hiuScanStart({ weeks: [{ weekStart: '19/10/2026', lessons: [] }, { weekStart: '12/10/2026', lessons: [] }] }), '2026-10-12');
assert.equal(hiuScanEnd({ weeks: [{ weekStart: '12/10/2026', weekEnd: '18/10/2026', lessons: [] }, { weekStart: '19/10/2026', weekEnd: '25/10/2026', lessons: [] }] }), '2026-10-25');
assert.equal(hiuScanEnd({ weeks: [{ weekStart: '12/10/2026', lessons: [] }] }), '', 'file cũ không có weekEnd');
// Quét dừng trước Tết: giữ các buổi sau Tết đã lưu từ lần quét trước.
const saved = [{ date: '2026-10-05', start: '07:30', subject: 'Trước' }, { date: '2026-10-20', start: '07:30', subject: 'Trong cũ' }, { date: '2027-03-01', start: '07:30', subject: 'Sau Tết' }];
assert.deepEqual(mergeTimetable(saved, [{ date: '2026-10-21', start: '07:30', subject: 'Trong mới' }], '2026-10-12', '2027-01-31').map(item => item.subject), ['Trước', 'Trong mới', 'Sau Tết']);
assert.deepEqual(mergeTimetable(saved, [], '2026-10-12').map(item => item.subject), ['Trước'], 'không có ngày cuối thì thay hết như cũ');
console.log('PASS merge timetable');
assert.match(living, /await timetableLoaded;\s*const merged = mergeTimetable\(view\.lessons/);
console.log('PASS wait for saved timetable before merge');
// Số thứ tự buổi (x) theo học phần và (y) theo giảng viên; bỏ qua tạm ngưng, buổi thi vẫn đếm (khớp Thư viện)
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
assert.deepEqual(ord.get(sample2[4]), { course: 4, teacher: 0 }, 'Buổi thi được đếm; không có giảng viên thì không có số (y)');
assert.deepEqual(lessonOrdinals([{ ...sample2[1], date: '2026-10-01', type: 'exam' }, sample2[3]]).get(sample2[3]), { course: 2, teacher: 2 }, 'Buổi thi có giảng viên làm số buổi sau tăng lên, giống Thư viện');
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

// Tên học phần rút gọn trong ô lịch
{
  const { shortCourseName, dayCourseNames, cleanCourseName } = await import('../src/modules/calendar-data.js');
  assert.equal(shortCourseName('Sinh lý'), 'Sinh lý');
  assert.equal(shortCourseName('Anh văn II'), 'Anh văn II');
  assert.equal(shortCourseName('Vận động trị liệu'), 'VĐTL');
  assert.equal(shortCourseName('Chẩn đoán hình ảnh'), 'CĐHA');
  assert.equal(shortCourseName('Thực tập lâm sàng 1'), 'TTLS1');
  assert.equal(shortCourseName('Bệnh lý và Vật lý trị liệu hệ cơ – xương 1'), 'BLVLTLHCX1');
  assert.equal(shortCourseName('Giáo dục thể chất *'), 'GDTC');
  assert.equal(shortCourseName('LT-Giáo dục quốc phòng-An ninh *'), 'GDQPAN');
  const day = [
    { date: '2026-12-14', start: '13:00', subject: 'Lượng giá chức năng' },
    { date: '2026-12-14', start: '07:00', subject: 'Vận động trị liệu' },
    { date: '2026-12-14', start: '09:00', subject: 'Vận động trị liệu' },
    { date: '2026-12-14', start: '15:00', subject: 'Sinh lý', cancelled: true },
    { date: '2026-12-15', start: '07:00', subject: 'Hóa sinh' }
  ];
  assert.deepEqual(dayCourseNames(day, '2026-12-14').map(item => item.short), ['VĐTL', 'LGCN'], 'theo giờ, không lặp, bỏ buổi tạm ngưng');
  assert.deepEqual(dayCourseNames(day, '2026-12-16'), []);
  // Ngày 21/01/2027: 2 buổi (sáng + chiều) cùng Vận động trị liệu → 1 dòng; 2 môn khác nhau → 2 dòng.
  assert.equal(dayCourseNames([{ date: '2027-01-21', start: '07:30', subject: 'Vận động trị liệu' }, { date: '2027-01-21', start: '13:00', subject: 'Vận động trị liệu' }], '2027-01-21').length, 1);
  assert.equal(dayCourseNames([{ date: '2027-01-21', start: '07:30', subject: 'Vận động trị liệu' }, { date: '2027-01-21', start: '13:00', subject: 'Lượng giá chức năng' }], '2027-01-21').length, 2);
  assert.deepEqual(dayCourseNames(day, '2026-12-14').map(item => item.name), ['Vận động trị liệu', 'Lượng giá chức năng'], 'ô lịch hiện tên đầy đủ');
  assert.equal(cleanCourseName('LT-Giáo dục quốc phòng-An ninh *'), 'Giáo dục quốc phòng-An ninh');
}
