import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseHiuTimetable } from '../src/modules/calendar-data.js';

const source = readFileSync(new URL('../src/hiu/collector.js', import.meta.url), 'utf8');
globalThis.__HIU_COLLECTOR_TEST__ = true;
const collector = new Function('MYHOME_ORIGIN', source)('https://thanhhoang.web.app');

// Bảng mô phỏng trang Lịch theo tuần của HIU (dòng đầu: Thứ + ngày; cột đầu: Ca).
const header = [{ text: 'Ca học' }, ...['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'].map((thu, i) => ({ text: `${thu}\n${12 + i}/10/2026` }))];
const empty = () => ({ text: '', cls: '', bg: '', blocks: [] });
const block = (text, cls = '', bg = '') => ({ text, cls, bg });
const morning = [{ text: 'Sáng' }, empty(), empty(), empty(),
  { text: '', cls: '', bg: '', blocks: [block('Khoa học vận động\nKP25QĐV-KP2 - 26121RH300302\nTiết: 1 - 5\nGiờ: 07:30 - 12:00\nPhòng: 15.6 (Cơ Sở 1)\nGV: GIẢNG VIÊN PHÁT', 'content color-lichhocthuchanh')] },
  empty(), empty(), empty()];
const afternoon = [{ text: 'Chiều' }, { text: '', blocks: [block('Anh văn II\nKP2 - GE1018\nTiết: 6 - 9\nGiờ: 13:00 - 16:40\nPhòng: 12.7\nGV: GIẢNG VIÊN THANH')] }, empty(),
  { text: '', blocks: [block('Giải phẫu chức năng\nKP2\nTiết: 6 - 9\nGiờ thi: 14g40\nPhòng: 17.7', 'content')] },
  empty(), { text: '', blocks: [block('Khoa học thần kinh\nKP2\nTiết: 6 - 9\nGiờ: 13:00 - 16:40\nPhòng: 19.8\nGV: GIẢNG VIÊN ĐOÀN', 'content color-lichhoctamngung')] }, empty(), empty()];
const evening = [{ text: 'Tối' }, empty(), empty(), empty(), empty(), empty(), empty(), { text: '', blocks: [block('Học online\nKP2\nGiờ: 18:00 - 20:00\nPhòng: Online', 'content', 'rgb(146, 214, 255)')] }];

const week = collector.parseTable([header, morning, afternoon, evening]);
assert.equal(week.weekStart, '12/10/2026');
assert.equal(week.weekEnd, '18/10/2026');
assert.equal(week.thuDates['Thứ 5'], '15/10/2026');
assert.equal(week.lessons.length, 5);
const byName = name => week.lessons.find(item => item.subject === name);
assert.equal(byName('Khoa học vận động').lessonType, 'practical');
assert.equal(byName('Khoa học vận động').teacher, 'Giảng Viên Phát');
assert.equal(byName('Khoa học vận động').date, '15/10/2026');
assert.equal(byName('Khoa học vận động').session, 'morning');
assert.equal(byName('Anh văn II').lessonType, 'theory');
assert.equal(byName('Anh văn II').timeEnd, '16:40');
assert.equal(byName('Giải phẫu chức năng').lessonType, 'exam');
assert.equal(byName('Giải phẫu chức năng').timeStart, '14g40');
assert.equal(byName('Khoa học thần kinh').lessonType, 'suspended');
assert.equal(byName('Học online').lessonType, 'online');
assert.equal(byName('Học online').session, 'evening');
assert.equal(collector.hasSuspiciousGap({ thuDates: { a: '1', b: '2', c: '3' }, lessons: [{ date: '1' }, { date: '3' }] }), true);

// Dữ liệu đọc được dùng thẳng cho lịch My Home
const lessons = parseHiuTimetable({ weeks: [week] });
assert.equal(lessons.length, 5);
assert.equal(lessons.find(item => item.subject === 'Giải phẫu chức năng').type, 'exam');
assert.equal(lessons.find(item => item.subject === 'Giải phẫu chức năng').start, '14:40');
assert.equal(lessons.find(item => item.subject === 'Khoa học thần kinh').cancelled, true);

// My Home chỉ nhận lịch từ student.hiu.vn
const importer = readFileSync(new URL('../src/modules/hiu-import.js', import.meta.url), 'utf8');
assert.match(importer, /export const HIU_ORIGIN = 'https:\/\/student\.hiu\.vn'/);
assert.match(importer, /origin === HIU_ORIGIN \|\| \(isLocalEmulator && origin === location\.origin\)/);
assert.match(importer, /sessionStorage/);

console.log('PASS HIU collector');

// Lịch HIU chỉ lấy bằng tiện ích (2026-12-25): web không còn nút dấu trang / chọn file, tiện ích luôn gửi về web chính thức.
{
  const { PRODUCTION_ORIGIN, extensionCollector } = await import('../scripts/build-extension.mjs');
  assert.equal(PRODUCTION_ORIGIN, 'https://thanhhoang.web.app');
  assert.match(extensionCollector(), /\}\)\("https:\/\/thanhhoang\.web\.app"\);\n$/);
  const living = readFileSync(new URL('../src/modules/living-room.js', import.meta.url), 'utf8');
  assert.doesNotMatch(living, /bookmarklet|data-timetable-file|collector\.js\?raw/);
  assert.doesNotMatch(source, /download|alert\(|data-mock-hiu/);
  console.log('PASS HIU timetable only via the extension');
}
