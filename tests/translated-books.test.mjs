import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canReadChapter, changedMinRoles, chapterMinRole, userChapterCount, guestChapterCount, lockedMessage, chapterPath, formatBookSize, newBookId, normalizeCatalog, spreadStart, suggestChapterTitle, chapterFileOrder, isPhoneDevice, spreadFits, withNoScriptPolicy, NO_SCRIPT_POLICY, waitText, splitChapterImages, imageSize, allowBlobImages, chapterImagePath, chapterOriginalPath, unsplitCount } from '../src/modules/translated-books-data.js';

// Quyền đọc theo chương (anh chốt 2027-01-01): Guest 2 chương đầu, User 50% làm tròn lên + 1 (không quá cả cuốn), Member/Mod/Admin hết.
assert.deepEqual([10, 7, 11, 3, 2, 1].map(userChapterCount), [6, 5, 7, 3, 2, 1]);
assert.deepEqual([10, 2, 1].map(guestChapterCount), [2, 2, 1]);
assert.deepEqual([0, 1, 2, 5, 6, 9].map(index => chapterMinRole(index, 10)), ['guest', 'guest', 'user', 'user', 'member', 'member']);
assert.deepEqual([0, 1, 2, 4, 5].map(index => chapterMinRole(index, 7)), ['guest', 'guest', 'user', 'user', 'member']);
assert.deepEqual([0, 1, 2].map(index => chapterMinRole(index, 3)), ['guest', 'guest', 'user'], 'sách 3 chương: User đọc hết');
assert.deepEqual([0, 1, 2].map(index => canReadChapter('guest', index, 10)), [true, true, false]);
assert.deepEqual([0, 5, 6].map(index => canReadChapter('user', index, 10)), [true, true, false]);
for (const role of ['member', 'mod', 'admin']) assert.equal(canReadChapter(role, 30, 31), true);
assert.match(lockedMessage('guest', 10), /2 chương đầu/);
assert.match(lockedMessage('user', 10), /6 chương đầu/);

// Đổi thứ tự / xoá chương: chỉ những chương đổi bậc quyền mới cần sửa metadata (sách 10 chương: guest a b, user c–f, member g–j).
const ids = 'abcdefghij'.split('');
const before = { chapters: ids.map(id => ({ id })) };
assert.deepEqual(changedMinRoles(before, { chapters: ['h', ...ids.filter(id => id !== 'h')].map(id => ({ id })) }), [{ id: 'h', minRole: 'guest' }, { id: 'b', minRole: 'user' }, { id: 'f', minRole: 'member' }]);
// Xoá chương a (còn 9: User đọc 6) → b vẫn guest, c lên guest, g lên user.
assert.deepEqual(changedMinRoles(before, { chapters: ids.slice(1).map(id => ({ id })) }), [{ id: 'c', minRole: 'guest' }, { id: 'g', minRole: 'user' }]);
assert.deepEqual(changedMinRoles(before, before), []);

// Mã chương khớp storage.rules (ch_ + chữ thường/số).
const id = newBookId('ch');
assert.match(id, /^ch_[a-z0-9]{12}$/);
assert.equal(chapterPath(id), `books/${id}.html`);
const storageRules = readFileSync(new URL('../storage.rules', import.meta.url), 'utf8');
assert.match(storageRules, /match \/books\/\{fileId\}/);
assert.match(storageRules, /minRole/);
assert.match(readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), /match \/translatedBooks\/catalog/);

// Tên chương gợi ý: tiêu đề lớn trong trang trước, rồi <title>, rồi tên file.
assert.equal(suggestChapterTitle('<title>x</title><div class="banner-main-title">Đầu và Cổ</div>'), 'Đầu và Cổ');
assert.equal(suggestChapterTitle('<title>Sinh lý tim</title>'), 'Sinh lý tim');
assert.equal(suggestChapterTitle('', '2_than_minh.html'), 'than minh');
// Gray's: h1 là tên thẻ đầu, tên chương lấy từ tên file có dấu.
assert.equal(suggestChapterTitle('<h1>KHUNG XƯƠNG</h1>', '8. Đầu và cổ.html'), 'Đầu và cổ');
assert.equal(suggestChapterTitle('<h1>KHUNG XƯƠNG</h1>', 'chapter_2.html'), 'KHUNG XƯƠNG');
assert.deepEqual(['10. A.html', '2. B.html', '1. C.html'].sort((a, b) => chapterFileOrder(a) - chapterFileOrder(b)), ['1. C.html', '2. B.html', '10. A.html']);

assert.equal(formatBookSize(17755764), '16,9 MB');
assert.equal(formatBookSize(2048), '2 KB');
assert.equal(spreadStart(5, 2), 4);
assert.equal(spreadStart(5, 1), 5);

const catalog = normalizeCatalog({ shelves: [{ id: 's', name: 'Giải phẫu', books: [{ id: 'b', title: 'Netter', chapters: [{ id: 'c', title: 'Đầu và Cổ', size: '10' }, { title: 'mất mã' }] }] }, { name: 'không mã' }] });
assert.equal(catalog.shelves.length, 1);
assert.deepEqual(catalog.shelves[0].books[0].chapters, [{ id: 'c', title: 'Đầu và Cổ', size: 10, version: 0 }]);
assert.deepEqual(normalizeCatalog(null), { shelves: [] });
// 0.7.62: dấu đã tách hình giữ qua normalizeCatalog; đếm chương chưa tách cho nút Tách hình.
const splitBook = normalizeCatalog({ shelves: [{ id: 's', name: 'x', books: [{ id: 'b', title: 'y', chapters: [{ id: 'a', split: true }, { id: 'c' }, { id: 'd', split: 0 }] }] }] }).shelves[0].books[0];
assert.deepEqual(splitBook.chapters.map(c => c.split), [true, undefined, undefined]);
assert.equal(unsplitCount(splitBook), 2);
assert.equal(unsplitCount({ chapters: [{ split: true }] }), 0);

// File sách luôn bị chèn luật cấm script ngay đầu <head>.
assert.equal(withNoScriptPolicy('<!DOCTYPE html><html><head lang="vi"><title>a</title></head></html>'), `<!DOCTYPE html><html><head lang="vi">${NO_SCRIPT_POLICY}<title>a</title></head></html>`);
assert.ok(withNoScriptPolicy('<!doctype html><p>x</p>').startsWith(`<!DOCTYPE html><head>${NO_SCRIPT_POLICY}</head><p>`));

// Nhận biết điện thoại: iPhone/Android điện thoại là điện thoại; iPad, laptop thì không.
assert.equal(isPhoneDevice({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' }), true);
assert.equal(isPhoneDevice({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile Safari' }), true);
assert.equal(isPhoneDevice({ userAgent: 'Mozilla/5.0 (iPad; CPU OS 18_0)', coarse: true, screenWidth: 820, screenHeight: 1180 }), false);
assert.equal(isPhoneDevice({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', coarse: false, screenWidth: 1512, screenHeight: 982 }), false);
assert.equal(spreadFits(812, 375), true);
assert.equal(spreadFits(700, 900), false);
assert.equal(spreadFits(1280, 1400), true);

// Chế độ Điện thoại: vị trí số chú thích trên hình.
{
  const { pinsFromOcr, answerCount, readPins, fixPins } = await import('../src/modules/translated-books-pins.js');
  assert.equal(answerCount('<ol class="answer-list cols-2"><li>A</li><li>B</li></ol>'), 2);
  assert.equal(answerCount('<ol class="legend-list"><li><span class="leg-num">1.</span><span>A</span></li></ol>'), 1);
  assert.equal(answerCount('<p>không có</p>'), 0);
  assert.equal(answerCount('<ol class="key-list key-list-2col"><li value="1">A</li><li value="2">B</li></ol><ol class="key-list"><li value="3">C</li></ol>'), 3);
  const pins = pinsFromOcr([
    { text: '- 4', x: 0.8, y: 0.3, w: 0.09, h: 0.02 },
    { text: '1', x: 0.9, y: 0.1, w: 0.03, h: 0.02 },
    { text: '99', x: 0.1, y: 0.1, w: 0.05, h: 0.02 },
    { text: 'Superior view 2', x: 0.3, y: 0.5, w: 0.3, h: 0.02 },
    { text: '1', x: 0.5, y: 0.5, w: 0.03, h: 0.02 }
  ], 5);
  // Số 1 ở hai chỗ khác nhau (hình đôi) được giữ cả hai; bản đọc trùng chỗ thì bỏ.
  assert.deepEqual(pins.map(pin => pin[0]), [1, 1, 4]);
  assert.equal(pinsFromOcr([{ text: '2', x: 0.5, y: 0.5, w: 0.02, h: 0.02 }, { text: '2', x: 0.505, y: 0.502, w: 0.02, h: 0.02 }], 3).length, 1);
  assert.equal(pins[0][1], 0.9);
  assert.ok(pins[2][1] > 0.84 && pins[2][1] < 0.87);
  assert.deepEqual(readPins('[[1,0.5,0.5,0.1,0.1],["x"]]'), [[1, 0.5, 0.5, 0.1, 0.1]]);
  // "12" đọc thêm thành mảnh "1", "2" bên trong → chỉ còn 12; "3" + "6" sát nhau → 36.
  const frag = pinsFromOcr([
    { text: '12', x: 0.89, y: 0.38, w: 0.06, h: 0.017 },
    { text: '1', x: 0.912, y: 0.38, w: 0.017, h: 0.015 },
    { text: '2', x: 0.93, y: 0.379, w: 0.025, h: 0.017 },
    { text: '3', x: 0.011, y: 0.316, w: 0.027, h: 0.017 },
    { text: '6', x: 0.035, y: 0.316, w: 0.032, h: 0.017 }
  ], 48);
  assert.deepEqual(frag.map(pin => pin[0]), [12, 36]);
  // Ô khung đọc riêng chỉ lấp chỗ trống: "9" trùng chỗ số 6 đã có → bỏ; "3" chưa có → thêm.
  const boxed = pinsFromOcr([
    { text: '6', x: 0.77, y: 0.09, w: 0.026, h: 0.016 },
    { text: '9', x: 0.775, y: 0.093, w: 0.02, h: 0.012, box: true },
    { text: '3', x: 0.1, y: 0.7, w: 0.02, h: 0.02, box: true }
  ], 6);
  assert.deepEqual(boxed.map(pin => pin[0]), [3, 6]);
  assert.deepEqual(readPins('hỏng'), []);
  // 0.7.69: 6/9 xét lại theo vòng kín; số bé bất thường bị bỏ; 6 và 9 chồng cùng chỗ thì bỏ bản có ở chỗ khác.
  const ink = new Map([['0.5', [2, 30]], ['0.2', [40, 1]], ['0.8', [10, 12]]]);
  const fixed = fixPins([
    [1, 0.1, 0.1, 0.02, 0.025], [2, 0.3, 0.1, 0.02, 0.025], [3, 0.4, 0.1, 0.02, 0.025],
    [7, 0.6, 0.2, 0.006, 0.008],  // vệt nét vẽ bị đọc thành 7
    [9, 0.5, 0.5, 0.02, 0.025],   // vòng ở dưới → 6
    [6, 0.2, 0.7, 0.02, 0.025],   // vòng ở trên → 9
    [6, 0.8, 0.9, 0.02, 0.025]    // không rõ → giữ
  ], 9, pin => ink.get(String(pin[1])));
  assert.deepEqual(fixed.map(pin => pin[0]), [1, 2, 3, 6, 6, 9]);
  // Cùng chỗ có cả 6 và 9 (chưa rõ nét), 9 đã có ở chỗ khác → bỏ bản 9 ở chỗ này.
  const clash = fixPins([[1, 0.1, 0.1, 0.02, 0.025], [6, 0.5, 0.5, 0.02, 0.025], [9, 0.502, 0.5, 0.02, 0.025], [9, 0.2, 0.2, 0.02, 0.025]], 9);
  assert.deepEqual(clash.map(pin => [pin[0], pin[1]]), [[1, 0.1], [6, 0.5], [9, 0.2]]);
}

// Kệ sách chữ (Phục hồi chức năng): trang vừa khung đọc, kéo đủ xa hoặc đủ nhanh mới sang trang.
{
  const { isTextShelf, columnLayout, dragTurn } = await import('../src/modules/translated-books-data.js');
  assert.equal(isTextShelf({ name: ' Phục hồi chức năng ' }), true);
  assert.equal(isTextShelf({ name: 'Phục hồi chức năng'.normalize('NFD') }), true);
  assert.equal(isTextShelf({ name: 'Giải phẫu' }), true);
  assert.equal(isTextShelf({ name: 'Flash Cards' }), false);
  assert.equal(isTextShelf({ name: ' flashcard ' }), false);
  assert.equal(isTextShelf(undefined), false);
  const { isAtlasShelf } = await import('../src/modules/translated-books-data.js');
  assert.equal(isAtlasShelf({ name: ' Giải phẫu ' }), true);
  assert.equal(isAtlasShelf({ name: 'Phục hồi chức năng' }), false);
  for (const width of [375, 768, 1440]) { const size = columnLayout(width); assert.equal(size.column + size.gap, width); }
  assert.equal(columnLayout(1440).column, 800);
  assert.equal(columnLayout(1440, true).column, 1408);
  assert.equal(columnLayout(375, true).column, 359);
  const { inkBox, unionBox, fitCrop } = await import('../src/modules/translated-books-data.js');
  // Ảnh 4×4 trắng, có nét ở ô (1,2) và (2,2) → vùng x 1/4–3/4, y 2/4–3/4.
  const pixels = new Uint8ClampedArray(4 * 4 * 4).fill(255);
  for (const [x, y] of [[1, 2], [2, 2]]) pixels.set([0, 0, 0, 255], (y * 4 + x) * 4);
  assert.deepEqual(inkBox(pixels, 4, 4), { x0: 0.25, y0: 0.5, x1: 0.75, y1: 0.75 });
  assert.equal(inkBox(new Uint8ClampedArray(16).fill(255), 2, 2), null);
  assert.deepEqual(unionBox([{ x0: 0.2, y0: 0.3, x1: 0.5, y1: 0.6 }, { x0: 0.4, y0: 0.1, x1: 0.9, y1: 0.5 }], 0), { x0: 0.2, y0: 0.1, x1: 0.9, y1: 0.6 });
  assert.deepEqual(unionBox([null]), { x0: 0, y0: 0, x1: 1, y1: 1 });
  // Khung vuông, vùng nội dung nửa giữa: ô 400×400 → khung phóng 800, đẩy 200 sang trái và lên trên.
  assert.deepEqual(fitCrop(1, { x0: 0.25, y0: 0.25, x1: 0.75, y1: 0.75 }, 400, 400), { full: 800, viewWidth: 400, viewHeight: 400, left: 200, top: 200 });
  const { zoomAt, clampPan } = await import('../src/modules/translated-books-data.js');
  // Ô 100×100 không cắt lề: phóng 2 lần tại tâm → dời (-50, -50), tâm vẫn ở tâm.
  const base = { s: 1, x: 0, y: 0, left: 0, top: 0, cw: 100, ch: 100, vw: 100, vh: 100 };
  const zoomed = zoomAt(base, 2, 50, 50);
  assert.deepEqual([zoomed.s, zoomed.x, zoomed.y], [2, -50, -50]);
  // Kéo quá tay không lộ khoảng trống: x nằm trong [-100, 0].
  assert.deepEqual([clampPan({ ...zoomed, x: 80 }).x, clampPan({ ...zoomed, x: -500 }).x], [0, -100]);
  // Không thu nhỏ dưới cỡ thường, không phóng quá 6 lần.
  assert.equal(zoomAt(base, 0.3, 50, 50).s, 1);
  assert.equal(zoomAt(base, 40, 50, 50).s, 6);
  // Ô nhìn nới rộng 300 (cả trang): chưa phóng thì hình 100 nằm giữa (x = 100); phóng 2 lần vẫn hẹp hơn ô → vẫn nằm giữa.
  assert.equal(clampPan({ ...base, vw: 300 }).x, 100);
  assert.equal(zoomAt({ ...base, vw: 300, x: 100 }, 2, 150, 50).x, 50);
  assert.equal(dragTurn(-200, 900, 1440), 1);
  assert.equal(dragTurn(200, 900, 1440), -1);
  assert.equal(dragTurn(-40, 60, 375), 1);
  assert.equal(dragTurn(-40, 900, 375), 0);
}

console.log('translated-books: ok');

// Bìa sách (0.7.56): giữ mã bìa hợp lệ, bỏ mã lạ; luật Storage có covers/.
{
  const { isCoverId, coverPath } = await import('../src/modules/translated-books-data.js');
  const withCover = normalizeCatalog({ shelves: [{ id: 's', name: 'Flash Cards', books: [{ id: 'b', title: 'Netter', cover: 'cov_abc123', chapters: [] }, { id: 'c', title: 'Gray', cover: '../x', chapters: [] }] }] });
  assert.equal(withCover.shelves[0].books[0].cover, 'cov_abc123');
  assert.equal('cover' in withCover.shelves[0].books[1], false);
  assert.equal(isCoverId(newBookId('cov')), true);
  assert.equal(coverPath('cov_a1'), 'covers/cov_a1');
  assert.match(readFileSync(new URL('../storage.rules', import.meta.url), 'utf8'), /match \/covers\/\{coverId\}/);
}

// Đồng hồ chờ mở chương: ghi giây, quá 1 phút thì ghi phút + giây.
assert.equal(waitText(0), '0 giây');
assert.equal(waitText(8900), '8 giây');
assert.equal(waitText(65000), '1 phút 05 giây');
assert.equal(waitText(-5), '0 giây');

// Tách hình khỏi file chương (0.7.58): hình lớn ra file riêng, giữ nguyên byte, HTML giữ chỗ bằng width/height.
{
  // JPEG giả 20 KB: SOI + khung SOF0 cao 300 rộng 200 + phần đệm.
  const jpeg = new Uint8Array(20 * 1024);
  jpeg.set([0xFF, 0xD8, 0xFF, 0xC0, 0x00, 0x11, 0x08, 0x01, 0x2C, 0x00, 0xC8]);
  assert.deepEqual(imageSize(jpeg), { width: 200, height: 300 });
  const png = new Uint8Array(32);
  png.set([0x89, 0x50, 0x4E, 0x47]); png.set([0, 0, 0, 10], 16); png.set([0, 0, 0, 20], 20);
  assert.deepEqual(imageSize(png), { width: 10, height: 20 });
  const big = Buffer.from(jpeg).toString('base64');
  const tiny = Buffer.from('icon').toString('base64');
  const html = `<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:;"></head><body>
<img data-bk-pins="[[1,0.1,0.1,0.02,0.02]]" src="data:image/jpeg;base64,${big}" alt="Hình">
<img src="data:image/png;base64,${tiny}" alt="icon"></body>`;
  const { html: out, images } = splitChapterImages(html);
  assert.equal(images.length, 1);
  assert.equal(images[0].name, '001.jpg');
  assert.equal(images[0].type, 'image/jpeg');
  assert.deepEqual([...images[0].bytes.slice(0, 11)], [...jpeg.slice(0, 11)]);
  assert.equal(images[0].bytes.length, jpeg.length);
  assert.match(out, /<img data-bk-pins="\[\[1,0.1,0.1,0.02,0.02\]\]" data-bk-img="001.jpg" src="data:image\/svg\+xml,%3Csvg xmlns='http:\/\/www.w3.org\/2000\/svg' width='200' height='300'\/%3E" alt="Hình">/);
  assert.ok(out.includes(`data:image/png;base64,${tiny}`), 'hình nhỏ (biểu tượng) giữ nguyên trong file');
  assert.match(out, /img-src blob: data:/, 'file tự chặn hình ngoài thì cho thêm blob:');
  assert.equal(splitChapterImages('<p>chữ</p>').html, '<p>chữ</p>');
  // Biểu tượng nhỏ lặp lại: tách chung một file.
  const icon = Buffer.from(png).toString('base64');
  const repeated = splitChapterImages(`<img src="data:image/png;base64,${icon}"><img src="data:image/png;base64,${icon}">`);
  assert.equal(repeated.images.length, 1);
  assert.equal((repeated.html.match(/data-bk-img="001.png" src="data:image\/svg\+xml,[^"]*width='10' height='20'/g) || []).length, 2);
  assert.match(allowBlobImages(`<meta http-equiv="Content-Security-Policy" content="default-src 'none'">`), /default-src 'none'; img-src data: blob:/);
  assert.equal(chapterImagePath('ch_abc', '001.jpg'), 'books/ch_abc/001.jpg');
  assert.equal(chapterOriginalPath('ch_abc'), 'books/ch_abc/goc.html');
  assert.match(storageRules, /match \/books\/\{chapterId\}\/goc\.html/);
  assert.match(storageRules, /match \/books\/\{chapterId\}\/\{imageId\}/);
}
