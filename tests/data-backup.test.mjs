import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mergeAnkiActivity, mergeAnkiDecks, mergeAnkiProgress, mergeCustomItems, mergeDeadlineEdits, mergeFlags, mergeLessonEdits, mergeEvents, mergeLessons, mergeLinks, mergePlans, mergeProfiles, mergeTitles, summarizeBackup, validateBackup, BACKUP_KIND } from '../src/modules/backup-merge.js';

// Gộp link: giữ link đang có, thêm link mới, link trùng khoá lấy theo file, bỏ giá trị không phải https.
assert.deepEqual(mergeLinks({ a: 'https://x/1', b: 'https://x/2' }, { b: 'https://y/2', c: 'https://y/3', d: 'javascript:alert(1)', e: '' }), { a: 'https://x/1', b: 'https://y/2', c: 'https://y/3' });
assert.deepEqual(mergeProfiles({ c1: { g1: { name: 'A', phone: '1' } } }, { c1: { g1: { phone: '2' }, g2: { name: 'B' } } }), { c1: { g1: { name: 'A', phone: '2' }, g2: { name: 'B' } } });
assert.deepEqual(mergeEvents([{ id: '1', date: '2026-10-20', title: 'A' }], [{ id: '2', date: '2026-10-01', title: 'B' }, { id: 'x', date: 'bad', title: 'C' }]).map(item => item.id), ['2', '1']);
assert.deepEqual(mergePlans({ p: { status: 'published', titles: { k1: 'Bụng', k2: 'Gối' } } }, { p: { titles: { k2: 'Gối mới', k3: 'Bàn chân' } }, q: { status: 'draft' } }), {
  p: { status: 'published', titles: { k1: 'Bụng', k2: 'Gối mới', k3: 'Bàn chân' } }, q: { status: 'draft' }
});
assert.deepEqual(mergePlans({ p: { tags: { k1: 'practical' } } }, { p: { tags: { k2: 'test' } } }).p.tags, { k1: 'practical', k2: 'test' }, 'Gộp tag buổi học, không xoá tag đã có');
const lesson = (date, start, subject) => ({ date, start, subject, room: 'A', teacher: 'T' });
assert.deepEqual(mergeLessons([lesson('2026-10-01', '07:00', 'X')], [lesson('2026-09-01', '07:00', 'Y'), lesson('2026-10-01', '07:00', 'X')]).map(item => item.date), ['2026-09-01', '2026-10-01']);
assert.deepEqual(mergeTitles({ a: 'Cũ' }, { a: 'Mới', b: ' ', c: 'Thêm' }), { a: 'Mới', c: 'Thêm' });

assert.throws(() => validateBackup({ kind: 'other', data: {} }), /không phải file sao lưu/);
const backup = validateBackup({ kind: BACKUP_KIND, format: 1, data: {
  library: { driveLinks: { a: 'https://x', b: '' }, lecturerProfiles: { c: { g: {} } } },
  lessonPlansAdmin: { p: { titles: { k: 'Bụng', k2: '' } } }, lessonPlans: { p: {} },
  member: { lessons: [lesson('2026-10-01', '07:00', 'X')], titles: { a: 'x' } }, calendarEvents: [{}]
} });
assert.deepEqual(summarizeBackup(backup), { links: 1, lecturerProfiles: 1, semesters: 0, events: 1, plans: 1, published: 1, planTitles: 1, lessons: 1, memberTitles: 1, ankiDecks: 0, ankiCards: 0, practiceQuestions: 0, starred: 0, customItems: 0, deadlineEdits: 0, lessonEdits: 0, notes: 0, ankiProgress: 0 });

// Sao lưu hết dữ liệu của Member: sao, nội dung tự thêm, deadline đã sửa, tiến độ và lịch học Anki — chỉ gộp, không xoá.
assert.deepEqual(mergeFlags({ a: true }, { b: true, c: false }), { a: true, b: true });
assert.deepEqual(mergeCustomItems([{ id: '1', date: '2026-10-21', subject: 'Cũ' }, { id: '2', date: '2026-10-20', subject: 'Giữ' }], [{ id: '1', date: '2026-10-21', subject: 'Mới' }, { id: 'x', date: 'sai', subject: 'Bỏ' }]).map(item => item.subject), ['Giữ', 'Mới']);
assert.deepEqual(mergeDeadlineEdits({ a: { title: 'A', note: '', hidden: false } }, { b: { hidden: true } }), { a: { title: 'A', note: '', hidden: false }, b: { title: '', note: '', hidden: true } });
assert.deepEqual(mergeAnkiProgress({ g: { deck: { q1: { n: 5 }, q2: { n: 1 } } } }, { g: { deck: { q1: { n: 3 }, q2: { n: 4 }, q3: { n: 1 } } } }), { g: { deck: { q2: { n: 4 }, q3: { n: 1 } } } }, 'chỉ ghi câu đã học nhiều hơn');
assert.deepEqual(mergeAnkiActivity({ 2026: { '2026-10-18': { cards: 30, seconds: 600 } } }, { 2026: { '2026-10-18': { cards: 20, seconds: 900 }, '2026-10-19': { cards: 5, seconds: 60 } } }), { 2026: { '2026-10-18': { cards: 30, seconds: 900 }, '2026-10-19': { cards: 5, seconds: 60 } } }, 'khôi phục nhiều lần không cộng dồn');
const fullSummary = summarizeBackup({ data: { member: { starred: { a: true }, customItems: [{}], deadlineEdits: { k: {} }, ankiProgress: { g: { deck: { q1: {}, q2: {} } } } } } });
assert.deepEqual([fullSummary.starred, fullSummary.customItems, fullSummary.deadlineEdits, fullSummary.ankiProgress], [1, 1, 1, 2]);
const backupSource = readFileSync(new URL('../src/modules/data-backup.js', import.meta.url), 'utf8');
assert.deepEqual(mergeLessonEdits({ a: { base: {}, value: {} } }, { b: { base: {}, value: {} }, bad: { value: {} } }), { a: { base: {}, value: {} }, b: { base: {}, value: {} } });
assert.ok(backupSource.includes("read('users', rootAccount.uid, 'notes', 'list')") && backupSource.includes("read('users', memberUid, 'notes', 'list')"), 'sao lưu ghi chú');
for (const name of ["'starred'", "'custom'", "'deadlines'", "'lessonEdits'", "docsOf('ankiProgress')", "docsOf('ankiActivity')"]) assert.ok(backupSource.includes(name), `sao lưu có ${name}`);

// Bộ thẻ Anki: chỉ ghi bộ chưa có hoặc mới hơn; bỏ bộ thiếu thông tin.
const deck = version => ({ courseId: 'c', lecturerId: 'g', slug: 's', version, cards: [{ id: 'card1', type: 'flip', front: 'A', back: 'B' }] });
assert.deepEqual(Object.keys(mergeAnkiDecks({ a: deck(2), b: deck(1) }, { a: deck(1), b: deck(3), c: deck(1), 'bad/id': deck(9), d: { version: 5 } })), ['b', 'c']);

const store = readFileSync(new URL('../src/modules/data-backup.js', import.meta.url), 'utf8');
assert.ok(!/deleteDoc|deleteField/.test(store), 'Khôi phục không bao giờ xoá dữ liệu');
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
assert.match(main, /role === 'admin' && canSwitchTypes \? '<button type="button" class="admin-entry" data-backup-area>Sao lưu dữ liệu/, 'Chỉ Admin gốc thấy Sao lưu dữ liệu');
console.log('PASS data backup merge');
