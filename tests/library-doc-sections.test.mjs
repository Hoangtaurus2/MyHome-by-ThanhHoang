import assert from 'node:assert/strict';
import { docSectionCount, docSections, isDocumentLecturer, planStatus, sessionLabel } from '../src/modules/library-link.js';
import { lessonSlug, sessionResourceKey } from '../src/modules/library-resource-access.js';

// Thẻ "Tài liệu:" nhận ra theo tên, không phân biệt hoa thường.
assert.ok(isDocumentLecturer('Tài liệu: chuẩn đoán hình ảnh 2026'));
assert.ok(isDocumentLecturer('  tài liệu : Giải phẫu'));
assert.ok(!isDocumentLecturer('TS. Giảng Viên Hùng'));
assert.ok(!isDocumentLecturer('Tài liệu tham khảo'));

// Mặc định có sẵn mục 1.; số mục lấy từ bản làm việc, rồi tới bản đã đăng.
assert.equal(docSectionCount(undefined, undefined), 1);
assert.equal(docSectionCount({ sections: 3 }, undefined), 3);
assert.equal(docSectionCount({}, { sessions: [{}, {}] }), 2);

const items = docSections(2, { 'muc-2': 'Chương 2. X quang ngực' });
assert.deepEqual(items.map(item => [item.key, item.number, item.title]), [['muc-1', 1, ''], ['muc-2', 2, 'Chương 2. X quang ngực']]);
assert.equal(sessionLabel(items[0]), 'Buổi 1');
assert.equal(sessionLabel({ number: 3 }), 'Buổi 3');

// Khoá link tài nguyên và bộ thẻ riêng cho từng mục (không trùng nhau dù không có ngày giờ).
assert.equal(sessionResourceKey('c1', 'l1', items[0], 'slide'), 'course:c1:lecturer:l1:session:muc-1:resource:slide');
assert.equal(lessonSlug(items[1]), 'muc-2');
assert.equal(lessonSlug(items[1], 1), 'muc-2-b2');
// Buổi theo lịch HIU giữ nguyên khoá cũ.
assert.equal(lessonSlug({ date: '2026-12-23', start: '13:50' }), '20261223-1350');

// Đăng xong (tag rỗng, số mục như nhau) thì trạng thái là Đã đăng.
const published = { sessions: items.map(item => ({ key: item.key, number: item.number, tag: '', title: item.title })) };
assert.equal(planStatus({}, published, items), 'published');

console.log('library-doc-sections ok');
