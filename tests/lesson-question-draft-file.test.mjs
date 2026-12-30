// 0.7.50: câu hỏi đang soạn là file riêng "4. Câu hỏi đang soạn.md" trong thư mục bài (dữ liệu JSON trong khối ```json).
import assert from 'node:assert/strict';
import { QUESTION_DRAFT_FILE, draftFileText, draftFileData, lessonFiles } from '../src/modules/lesson-builder.js';

assert.ok(QUESTION_DRAFT_FILE.endsWith('.md')); // app chỉ ghi được file .md trong kho
assert.ok(lessonFiles().includes(QUESTION_DRAFT_FILE)); // đổi tên / xoá bài thì file đi theo
const data = { format: 'myhome-cau-hoi-dang-soan-v1', passages: [{ id: 'p1', items: [{ card: { id: 'c1', type: 'mcq', question: 'Câu có ``` và\nxuống dòng?', choices: ['a', 'b', 'c', 'd'], correct: 2 } }] }] };
assert.deepEqual(draftFileData(draftFileText(data)), data);
assert.equal(draftFileData('# trống'), null);
console.log('PASS lesson question draft file');
