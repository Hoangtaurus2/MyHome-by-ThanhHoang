import assert from 'node:assert/strict';
import { formatSessionDate, lecturerSessions, lessonTitleKey } from '../src/modules/library-link.js';

const semesters = [{ id: 'hk4', status: 'current', courses: [{ id: 'gpcn', name: 'Giải phẫu chức năng' }, { id: 'sl', name: 'Sinh lý' }] }];
const lesson = (date, start, subject, teacher, extra = {}) => ({ date, start, end: '11:00', subject, room: 'A1', teacher, type: 'theory', ...extra });
const lessons = [
  lesson('2026-09-25', '07:00', 'Giải phẫu chức năng', 'Giảng Viên Nhật'),
  lesson('2026-09-18', '07:00', 'Giải phẫu chức năng', 'Giảng Viên Nhật'),
  lesson('2026-09-20', '07:00', 'Giải phẫu chức năng', 'Giảng Viên Nhật', { cancelled: true }),
  lesson('2026-10-02', '07:00', 'Giải phẫu chức năng', 'Giảng Viên Nhật', { type: 'exam' }),
  lesson('2026-09-19', '13:00', 'Giải phẫu chức năng', 'Trần Văn B'),
  lesson('2026-09-21', '07:00', 'Sinh lý', 'Giảng Viên Nhật')
];

const sessions = lecturerSessions(lessons, semesters, 'gpcn', 'ThS. Giảng Viên Nhật');
assert.deepEqual(sessions.map(item => [item.number, item.date]), [[1, '2026-09-18'], [2, '2026-09-25']], 'Đánh số theo thời gian, bỏ tạm ngưng/thi, đúng học phần và giảng viên');
assert.equal(sessions[0].key, lessonTitleKey(lessons[1]));
assert.equal(lessonTitleKey(lessons[1]), '2026-09-18|07:00|giải phẫu chức năng');
assert.equal(formatSessionDate('2026-09-18'), '18.09.2026');
assert.equal(formatSessionDate(''), '');
assert.deepEqual(lecturerSessions(null, semesters, 'gpcn', 'Nhật'), []);
console.log('PASS lecturer sessions list');

const { planStatus, withTitles, PLAN_STATUS_LABELS } = await import('../src/modules/library-link.js');
const titled = withTitles(sessions, { [sessions[0].key]: 'Bài 01' });
assert.deepEqual(titled.map(item => item.title), ['Bài 01', '']);
assert.equal(planStatus(undefined, undefined, titled), 'draft');
assert.equal(planStatus({ status: 'hidden' }, undefined, titled), 'hidden');
assert.equal(planStatus({}, { sessions: titled }, titled), 'published');
assert.equal(planStatus({}, { sessions: titled }, withTitles(sessions, {})), 'changed');
assert.equal(PLAN_STATUS_LABELS.changed, 'Có thay đổi chưa đăng');
console.log('PASS lesson plan status');

const { cleanLessonTitle } = await import('../src/modules/library-link.js');
assert.equal(cleanLessonTitle('  Bài 1.  Đạo đức \r\n\n   Bài 2. Chọn mẫu  \nBài 3.\tSai số '), 'Bài 1. Đạo đức\nBài 2. Chọn mẫu\nBài 3. Sai số');
assert.equal(cleanLessonTitle('   '), '');
console.log('PASS multi-line lesson titles');

{
  const { memberTitleUpdates } = await import('../src/modules/library-link.js');
  const list = [{ key: 'a' }, { key: 'b' }, { key: 'c' }, { key: 'd' }];
  assert.deepEqual(memberTitleUpdates(list, { a: 'Bụng', b: 'Cũ' }, { a: 'Bụng', b: 'Mới', c: 'Gối', d: '  ', x: 'Khác buổi' }), { b: 'Mới', c: 'Gối' });
  console.log('PASS member titles to admin plan');
}
