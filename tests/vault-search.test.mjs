import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resultsHtml, resultsSummary } from '../src/modules/vault-search.js';

const html = resultsHtml([
  { file: 'Thẻ lật/GPCN - Khuỷu.md', count: 1, hits: [{ line: 3, page: null, before: '<b>', matched: 'cơ nhị đầu', after: ' & "x"' }] },
  { file: 'Sách/Giải phẫu/Netter.pdf', count: 9, hits: [{ line: 80, page: 12, before: '', matched: 'Cơ', after: '' }] }
]);
assert.match(html, /<strong>GPCN - Khuỷu\.md<\/strong>/);
assert.match(html, /Thẻ lật<\/small>/);
assert.match(html, /<small>Dòng 3<\/small>/);
assert.match(html, /<small>Trang 12<\/small>/);
assert.match(html, /<small>9 chỗ khớp<\/small>/);
assert.match(html, /data-file="Sách\/Giải phẫu\/Netter\.pdf" data-page="12"/);
assert.match(html, /data-page=""/);
// Chữ trong tài liệu không được thành HTML, chỉ đoạn khớp mới được tô.
assert.match(html, /&lt;b&gt;<mark>cơ nhị đầu<\/mark> &amp; &quot;x&quot;/);
assert.equal(html.match(/<mark>/g).length, 2);
assert.match(resultsHtml([{ file: 'a.md', count: 1, hits: [] }]), /<strong>a\.md<\/strong>/);

assert.match(resultsSummary({ files: [], total_files: 0, pdfs_read: 5 }), /^Không thấy kết quả.*5 file PDF/);
assert.match(resultsSummary({ files: [{}], total_files: 3, pdfs_read: 5 }), /^3 file có kết quả, hiện 1 file đầu/);

// Không import tĩnh thư viện Tauri (bản web không tải), và lần gõ cũ không được đè kết quả mới.
const source = readFileSync(new URL('../src/modules/vault-search.js', import.meta.url), 'utf8');
assert.doesNotMatch(source, /@tauri-apps/);
assert.match(source, /current !== ticket/);

console.log('PASS vault search results view');
