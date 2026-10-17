import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mergeAnkiDecks, mergeEvents, mergeLessons, mergeLinks, mergePlans, mergeProfiles, mergeTitles, summarizeBackup, validateBackup, BACKUP_KIND } from '../src/modules/backup-merge.js';

// Gộp link: giữ link đang có, thêm link mới, link trùng khoá lấy theo file, bỏ giá trị không phải https.
assert.deepEqual(mergeLinks({ a: 'https://x/1', b: 'https://x/2' }, { b: 'https://y/2', c: 'https://y/3', d: 'javascript:alert(1)', e: '' }), { a: 'https://x/1', b: 'https://y/2', c: 'https://y/3' });
assert.deepEqual(mergeProfiles({ c1: { g1: { name: 'A', phone: '1' } } }, { c1: { g1: { phone: '2' }, g2: { name: 'B' } } }), { c1: { g1: { name: 'A', phone: '2' }, g2: { name: 'B' } } });
assert.deepEqual(mergeEvents([{ id: '1', date: '2026-10-20', title: 'A' }], [{ id: '2', date: '2026-10-01', title: 'B' }, { id: 'x', date: 'bad', title: 'C' }]).map(item => item.id), ['2', '1']);
assert.deepEqual(mergePlans({ p: { status: 'published', titles: { k1: 'Bụng', k2: 'Gối' } } }, { p: { titles: { k2: 'Gối mới', k3: 'Bàn chân' } }, q: { status: 'draft' } }), {
  p: { status: 'published', titles: { k1: 'Bụng', k2: 'Gối mới', k3: 'Bàn chân' } }, q: { status: 'draft' }
});
const lesson = (date, start, subject) => ({ date, start, subject, room: 'A', teacher: 'T' });
assert.deepEqual(mergeLessons([lesson('2026-10-01', '07:00', 'X')], [lesson('2026-09-01', '07:00', 'Y'), lesson('2026-10-01', '07:00', 'X')]).map(item => item.date), ['2026-09-01', '2026-10-01']);
assert.deepEqual(mergeTitles({ a: 'Cũ' }, { a: 'Mới', b: ' ', c: 'Thêm' }), { a: 'Mới', c: 'Thêm' });

assert.throws(() => validateBackup({ kind: 'other', data: {} }), /không phải file sao lưu/);
const backup = validateBackup({ kind: BACKUP_KIND, format: 1, data: {
  library: { driveLinks: { a: 'https://x', b: '' }, lecturerProfiles: { c: { g: {} } } },
  lessonPlansAdmin: { p: { titles: { k: 'Bụng', k2: '' } } }, lessonPlans: { p: {} },
  member: { lessons: [lesson('2026-10-01', '07:00', 'X')], titles: { a: 'x' } }, calendarEvents: [{}]
} });
assert.deepEqual(summarizeBackup(backup), { links: 1, lecturerProfiles: 1, semesters: 0, events: 1, plans: 1, published: 1, planTitles: 1, lessons: 1, memberTitles: 1, ankiDecks: 0, ankiCards: 0 });

// Bộ thẻ Anki: chỉ ghi bộ chưa có hoặc mới hơn; bỏ bộ thiếu thông tin.
const deck = version => ({ courseId: 'c', lecturerId: 'g', slug: 's', version, cards: [{ id: 'card1', type: 'flip', front: 'A', back: 'B' }] });
assert.deepEqual(Object.keys(mergeAnkiDecks({ a: deck(2), b: deck(1) }, { a: deck(1), b: deck(3), c: deck(1), 'bad/id': deck(9), d: { version: 5 } })), ['b', 'c']);

const store = readFileSync(new URL('../src/modules/data-backup.js', import.meta.url), 'utf8');
assert.ok(!/deleteDoc|deleteField/.test(store), 'Khôi phục không bao giờ xoá dữ liệu');
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
assert.match(main, /role === 'admin' && canSwitchTypes \? '<button type="button" class="admin-entry" data-backup-area>Sao lưu dữ liệu/, 'Chỉ Admin gốc thấy Sao lưu dữ liệu');
console.log('PASS data backup merge');
