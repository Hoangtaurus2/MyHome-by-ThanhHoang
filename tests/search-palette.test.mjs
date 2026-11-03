import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeCard } from '../src/modules/anki-cards.js';
import { highlightHtml, searchDecks, searchableEntries, splitMatch } from '../src/modules/card-search.js';
import { cardPreviewHtml, cardResultsHtml, deckSearchLabel, resultsSummary, vaultPreviewHtml, vaultResultsHtml } from '../src/modules/search-palette.js';

// Kết quả trong kho: đúng file, đúng trang, không biến chữ tài liệu thành HTML.
const vaultHtml = vaultResultsHtml([
  { file: 'Thẻ lật/GPCN - Khuỷu.md', count: 1, hits: [{ line: 3, page: null, before: '<b>', matched: 'cơ nhị đầu', after: ' & "x"' }] },
  { file: 'Sách/Giải phẫu/Netter.pdf', count: 9, hits: [{ line: 80, page: 12, before: '', matched: 'Cơ', after: '' }] }
]);
assert.match(vaultHtml, /<strong>GPCN - Khuỷu\.md<\/strong><small class="search-source">Kho Obsidian<\/small>/);
assert.match(vaultHtml, /<small>Dòng 3<\/small>/);
assert.match(vaultHtml, /<small>Trang 12<\/small>/);
assert.match(vaultHtml, /<small>9 chỗ khớp<\/small>/);
assert.match(vaultHtml, /data-file="Sách\/Giải phẫu\/Netter\.pdf" data-line="80" data-page="12"/);
assert.match(vaultHtml, /&lt;b&gt;<mark>cơ nhị đầu<\/mark> &amp; &quot;x&quot;/);

// Tô đúng chỗ khớp, bỏ dấu định dạng.
assert.deepEqual(splitMatch('Gấp bởi **Cơ nhị đầu** cánh tay', 'co nhi dau'), { before: 'Gấp bởi ', matched: 'Cơ nhị đầu', after: ' cánh tay' });
assert.deepEqual(splitMatch('Đường  trắng giữa', 'DUONG TRANG'), { before: '', matched: 'Đường  trắng', after: ' giữa' });
assert.deepEqual(splitMatch('cơ nhị đầu cánh tay'.normalize('NFD'), 'co nhi dau').matched.normalize('NFC'), 'cơ nhị đầu');
assert.equal(splitMatch(`${'á'.repeat(200)} cơ ${'à'.repeat(200)}`, 'co').before.length, 71);

// Tìm trên mọi bộ: gộp theo bộ, bộ khớp nhiều lên trên, thẻ ẩn không hiện, đủ ba dạng thẻ.
const decks = [
  { id: 'a', label: 'Bộ A', cards: [
    normalizeCard({ id: 'flip1', type: 'flip', front: 'Mặt trước', back: 'Gấp bởi cơ nhị đầu' }),
    normalizeCard({ id: 'hide1', type: 'flip', front: 'Cơ nhị đầu ẩn', back: 'x', hidden: true })
  ] },
  { id: 'b', label: 'Bộ B', cards: [
    normalizeCard({ id: 'mcq01', type: 'mcq', question: 'Câu?', choices: ['Cơ nhị đầu', 'b', 'c', 'd', 'e'], correct: 0 }),
    normalizeCard({ id: 'occ01', type: 'occlusion', title: 'Hình', image: 'img_123456', masks: [{ id: 'm1', x: 1, y: 1, w: 5, h: 5, label: 'cơ nhị đầu' }] }),
    ...['f1aa', 'f2aa', 'f3aa'].map(id => normalizeCard({ id, type: 'flip', front: 'cơ nhị đầu', back: 'y' }))
  ] }
];
const found = searchDecks(decks, 'co nhi dau');
assert.deepEqual(found.decks.map(deck => [deck.deckId, deck.count, deck.hits.length]), [['b', 5, 3], ['a', 1, 1]]);
assert.equal(found.totalDecks, 2);
assert.deepEqual(found.decks[1].hits[0], { cardId: 'flip1', number: 1, before: 'Gấp bởi ', matched: 'cơ nhị đầu', after: '' });
assert.equal(searchDecks(decks, 'không có').totalDecks, 0);

const cardsHtml = cardResultsHtml([{ deckId: 'a"b', label: '<Bộ>', count: 5, hits: [{ cardId: 'c1', number: 2, before: '<i>', matched: 'x', after: '' }] }]);
assert.match(cardsHtml, /data-deck="a&quot;b" data-card="c1"/);
assert.match(cardsHtml, /<strong>&lt;Bộ&gt;<\/strong><small class="search-source">Thẻ MyHome<\/small>/);
assert.match(cardsHtml, /<small>5 thẻ khớp<\/small>/);
assert.match(cardsHtml, /<small>Thẻ 2<\/small><span>&lt;i&gt;<mark>x<\/mark>/);

// Phân quyền: chỉ Admin có bản nháp; bộ không có thẻ thì bỏ.
const index = { pub: { cards: 3, status: 'published' }, draft: { cards: 3, status: 'draft' }, empty: { cards: 0, status: 'published' } };
for (const role of ['guest', 'user', 'member', 'mod']) assert.deepEqual(searchableEntries(index, role).map(([id]) => id), ['pub'], role);
assert.deepEqual(searchableEntries(index, 'admin').map(([id]) => id), ['pub', 'draft']);

assert.match(resultsSummary({ totalDecks: 2 }, null), /^Có kết quả trong 2 bộ thẻ\.$/);
assert.equal(resultsSummary({ totalDecks: 0 }, null), 'Không thấy kết quả.');
assert.match(resultsSummary({ totalDecks: 2 }, { total_files: 3, pdfs_read: 5 }), /2 bộ thẻ, 3 file trong kho\. .*5 file PDF/);
assert.equal(deckSearchLabel({ title: '', number: 2, courseId: 'khong-co' }), 'Buổi 2');

// Guest chỉ dùng bản xem trước; gõ phím không đọc Firebase; lần gõ cũ không đè kết quả mới.
const palette = readFileSync(new URL('../src/modules/search-palette.js', import.meta.url), 'utf8');
const store = readFileSync(new URL('../src/modules/anki-store.js', import.meta.url), 'utf8');
assert.doesNotMatch(palette, /@tauri-apps/);
assert.match(palette, /current !== ticket/);
assert.match(store, /isPreviewRole\(role\) \? loadPreviewForSearch : loadDeckForSearch/);
assert.match(palette, /const decksReady = import\('\.\/anki-store\.js'\)/);
const study = readFileSync(new URL('../src/modules/study-room.js', import.meta.url), 'utf8');
assert.match(study, /pendingCard && canViewDeckOverview\(role\)/);

// Xem trước ngay trong ô Tra cứu: thẻ đủ mặt trước/sau có định dạng, đoạn văn trong kho có tô chỗ khớp.
assert.equal(highlightHtml('<b>Cơ nhị đầu</b> và cơ nhị đầu', 'co nhi dau'), '&lt;b&gt;<mark>Cơ nhị đầu</mark>&lt;/b&gt; và <mark>cơ nhị đầu</mark>');
assert.equal(highlightHtml('không khớp', 'xyz'), 'không khớp');
const card = normalizeCard({ id: 'flip9', type: 'flip', front: 'Cơ **nhị đầu**?', back: 'Gấp khuỷu', backImage: 'img_123456' });
const cardPreview = cardPreviewHtml({ label: 'Bộ <A>' }, card, 5);
assert.match(cardPreview, /<strong>Bộ &lt;A&gt;<\/strong><small>Thẻ 5<\/small>/);
assert.match(cardPreview, /Mặt trước[\s\S]*<strong>nhị đầu<\/strong>[\s\S]*Mặt sau[\s\S]*Gấp khuỷu/);
assert.match(cardPreview, /data-anki-image="img_123456"/);
assert.match(cardPreview, /data-open-deck>Mở bộ thẻ</);
assert.match(cardPreview, /data-preview-back/);
const vaultPreview = vaultPreviewHtml('Sách/Netter.pdf', { first_line: 9, lines: ['# Page 3^page=3', 'Cơ nhị đầu <gấp>', ''] }, 10, 'co nhi dau');
assert.match(vaultPreview, /<em>Trang 3<\/em>/);
assert.match(vaultPreview, /class="vault-context-line is-hit"><mark>Cơ nhị đầu<\/mark> &lt;gấp&gt;/);
assert.match(vaultPreview, /data-open-vault>Mở trong Obsidian</);

// Lớp nổi thuần: bắt phím từ window để phím tắt học thẻ và Esc của trang dưới không chạy;
// bấm kết quả chỉ xem trước, không đổi trang; Esc lùi từ xem trước về danh sách rồi mới đóng.
assert.match(palette, /window\.addEventListener\('keydown', onKey, true\)/);
assert.match(palette, /event\.stopPropagation\(\)/);
assert.match(palette, /if \(shown\) backToList\(\); else close\(\)/);
assert.match(palette, /if \(hit\) showPreview\(hit\)/);
assert.match(palette, /window\.removeEventListener\('keydown', onKey, true\)/);

console.log('PASS search palette results and card search');
