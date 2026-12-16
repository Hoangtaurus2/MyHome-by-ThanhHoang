import assert from 'node:assert/strict';
import { QUESTION_SOURCES, sourceLines, splitChapters, wholeLessonLines } from '../src/modules/lesson-builder.js';

// 0.6.77: Bộ câu hỏi chỉ còn nguồn Chuẩn hoá.
assert.deepEqual(QUESTION_SOURCES.map(item => item.id), ['normalize']);

// Nút "Tạo câu hỏi" cả bài: bỏ phần giới thiệu đầu bài, mục Ôn luyện, nguồn / tài liệu tham khảo.
const md = [
  '# 1. Tổng quan về lượng giá chức năng', '- Học phần: VLTL', '- Giảng viên: A', '- Thời gian soạn: 01/12/2026',
  '## I. Đại cương', '- a', '### 1. Định nghĩa', '- b',
  '## II. Các thành phần', '- c',
  '## Ôn luyện', '- Câu 1..',
  '## Tài liệu tham khảo', '- Sách X',
  '## III. Lượng giá', '- d',
  '## Nguồn', '- Slide',
  '## References', '- Y',
].join('\n');
const all = sourceLines(md);
const lines = wholeLessonLines(all);
assert.deepEqual(lines.map(line => line.text), ['## I. Đại cương', '- a', '### 1. Định nghĩa', '- b', '## II. Các thành phần', '- c', '## III. Lượng giá', '- d']);
assert.deepEqual(splitChapters(lines, all).map(item => item.title), ['I. Đại cương', 'II. Các thành phần', 'III. Lượng giá']);
// Mục có chữ "Nguồn gốc" không bị bỏ nhầm.
assert.equal(wholeLessonLines(sourceLines('# T\n## I. Nguồn gốc cơ\n- a\n## II. B\n- b')).length, 4);
// Bài không có mục "##": bỏ tiêu đề "#", giữ phần còn lại.
assert.deepEqual(wholeLessonLines(sourceLines('# T\n- a\n- b')).map(line => line.text), ['- a', '- b']);
assert.deepEqual(wholeLessonLines([]), []);
console.log('lesson-builder-whole-lesson ok');
