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
assert.deepEqual(sessions.map(item => [item.number, item.date, item.tag]), [[1, '2026-09-18', 'theory'], [null, '2026-09-20', 'suspended'], [2, '2026-09-25', 'theory'], [3, '2026-10-02', 'exam']], 'Có cả buổi Thi và Tạm ngưng; Tạm ngưng không đánh số; đúng học phần và giảng viên');
assert.equal(sessions[0].key, lessonTitleKey(lessons[1]));
assert.equal(lessonTitleKey(lessons[1]), '2026-09-18|07:00|giải phẫu chức năng');
assert.equal(formatSessionDate('2026-09-18'), '18.09.2026');
assert.equal(formatSessionDate(''), '');
assert.deepEqual(lecturerSessions(null, semesters, 'gpcn', 'Nhật'), []);
console.log('PASS lecturer sessions list');

const { planStatus, withTitles, PLAN_STATUS_LABELS } = await import('../src/modules/library-link.js');
const titled = withTitles(sessions, { [sessions[0].key]: 'Bài 01' });
assert.deepEqual(titled.map(item => item.title), ['Bài 01', '', '', '']);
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

const { withTags, lessonLines, sessionLabel, SESSION_TAGS, autoSessionTag } = await import('../src/modules/library-link.js');
assert.deepEqual(Object.values(SESSION_TAGS), ['Lý thuyết', 'Thực hành', 'Trực tuyến', 'Kiểm tra', 'Thi', 'Tạm ngưng']);
assert.equal(autoSessionTag({ type: 'practical' }), 'practical');
assert.equal(autoSessionTag({ type: 'online' }), 'online');
assert.equal(autoSessionTag({ type: 'exam' }), 'exam', 'Lịch HIU chỉ có Thi');
assert.equal(autoSessionTag({ type: 'theory', cancelled: true }), 'suspended');
// Admin sửa tag: ưu tiên hơn tag tự động, đánh số lại (Tạm ngưng không có số).
const tagged = withTags(sessions, { [sessions[0].key]: 'suspended', [sessions[1].key]: 'practical', [sessions[3].key]: 'test' });
assert.deepEqual(tagged.map(item => [item.number, item.tag]), [[null, 'suspended'], [1, 'practical'], [2, 'theory'], [3, 'test']]);
assert.deepEqual(withTags(sessions, { [sessions[2].key]: 'khong-hop-le' }).map(item => item.tag), ['theory', 'suspended', 'theory', 'exam'], 'Tag lạ bị bỏ qua');
assert.deepEqual(withTags([{ key: 'a', number: 9 }, { key: 'b', tag: 'exam' }]).map(item => [item.number, item.tag]), [[1, 'theory'], [2, 'exam']], 'Bản đã đăng cũ (chưa có tag) vẫn hiện như trước');
assert.equal(sessionLabel({ number: 3 }), 'Buổi 3');
assert.equal(sessionLabel({ number: null }), 'Buổi tạm ngưng');
// Mỗi dòng tên bài là một bài; chưa có tên vẫn có một hàng.
assert.deepEqual(lessonLines('B1. Đầu\n\n  B2.  Cổ '), ['B1. Đầu', 'B2. Cổ']);
assert.deepEqual(lessonLines(''), ['']);
// Đổi tag cũng làm danh sách thành "Có thay đổi chưa đăng".
assert.equal(planStatus({}, { sessions: titled }, withTags(titled, { [titled[0].key]: 'practical' })), 'changed');
console.log('PASS session tags and lessons per line');
