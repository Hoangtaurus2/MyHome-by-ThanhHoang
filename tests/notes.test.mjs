import assert from 'node:assert/strict';
import { cleanNotes, mergeNotes, upsertNote } from '../src/modules/notes-data.js';

// Mỗi ghi chú một thẻ: thêm mới, sửa (giữ id, đưa lên đầu), bỏ ghi chú trống.
let notes = upsertNote([], { text: '  Mua sách Giải phẫu  ' }, '2026-10-19T06:00:00Z');
assert.deepEqual(notes.map(item => item.text), ['Mua sách Giải phẫu']);
notes = upsertNote(notes, { text: 'Ôn thi 30/10' }, '2026-10-19T06:05:00Z');
assert.deepEqual(notes.map(item => item.text), ['Ôn thi 30/10', 'Mua sách Giải phẫu']);
const firstId = notes[1].id;
notes = upsertNote(notes, { id: firstId, text: 'Mua sách Giải phẫu tập 2' }, '2026-10-19T06:10:00Z');
assert.deepEqual([notes[0].id, notes[0].text, notes[0].createdAt, notes.length], [firstId, 'Mua sách Giải phẫu tập 2', '2026-10-19T06:00:00Z', 2]);
assert.throws(() => upsertNote(notes, { text: '   ' }), /trống/);
assert.deepEqual(cleanNotes([{ id: 'a', text: '' }, { text: 'không id' }, null]), []);

// Sao lưu: gộp theo id, giữ bản sửa sau cùng.
const merged = mergeNotes([{ id: 'a', text: 'mới', updatedAt: '2026-10-19T07:00:00Z' }], [{ id: 'a', text: 'cũ', updatedAt: '2026-10-18T07:00:00Z' }, { id: 'b', text: 'thêm', updatedAt: '2026-10-17T07:00:00Z' }]);
assert.deepEqual(merged.map(item => item.text), ['mới', 'thêm']);
console.log('PASS notes as separate cards');
