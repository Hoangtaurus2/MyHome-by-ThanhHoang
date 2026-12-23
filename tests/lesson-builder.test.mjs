import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateCard } from '../src/modules/anki-cards.js';
import { stampTime, NORMALIZE_SKILL, NOTICE_HEADING, STAGES, cardsFromMarkdown, cardsToMarkdown, stripFence, sessionTimeLabel, bareLessonTitle, lessonHeading, periodCount, cardsPrompt, extractMarkdown, lessonFolder, oldLessonFolder, midLessonFolder, oldOverviewFile, overviewMoves, lessonFiles, plainLinks, lessonDocTitle, docEditUrl, stageDocName, normalizePrompt, practiceCards, practiceTitle, practiceSlug, splitPractice, tidyOutline, parseCards, stageFile } from '../src/modules/lesson-builder.js';

// 0.6.77: ba bước Nội dung → Chuẩn hoá → Bộ câu hỏi (bỏ hẳn bước Tổng quan).
assert.deepEqual(STAGES.map(stage => stage.id), ['extract', 'normalize', 'cards']);

// Bản md nằm cạnh ghi chú buổi; tên thư mục không phụ thuộc tên bài (đổi tên bài vẫn mở lại được).
const session = { semester: { name: 'Học kỳ 4', startDate: '03/09/2026' }, course: { name: 'Giải phẫu chức năng' }, lecturerName: 'ThS. Giảng Viên Nhật', label: 'Buổi 3', date: '2026-09-22' };
const folder = lessonFolder(session, 0);
assert.equal(folder, 'Trần Thanh Hoàng. Hồng Bàng. K25-KP2/Học kì IV/Giải phẫu chức năng/ThS. Giảng Viên Nhật/Docs/Buổi 3 - 22.09.2026/Soạn bài');
assert.equal(lessonFolder(session, 1), `${folder} - Bài 2`);
// 0.6.62: bài có tên nằm ngay dưới thư mục giảng viên (không qua Docs/Buổi N); chỗ cũ vẫn tính được để chuyển file.
// 0.6.64: các bước nằm trong thư mục ẩn .soan-bai; Dàn ý là file mang tên bài, thấy được ngay dưới thư mục giảng viên.
const named = lessonFolder(session, 0, 'B1 – LT1 (5 tiết): Cảm giác');
assert.equal(named, '.soan-bai/Trần Thanh Hoàng. Hồng Bàng. K25-KP2/Học kì IV/Giải phẫu chức năng/ThS. Giảng Viên Nhật/B1 – LT1 (5 tiết) Cảm giác');
// 0.6.77: file thấy được mang tên bài là bài Chuẩn hoá; Nội dung, Bộ câu hỏi vẫn trong thư mục ẩn.
const shown = 'Trần Thanh Hoàng. Hồng Bàng. K25-KP2/Học kì IV/Giải phẫu chức năng/ThS. Giảng Viên Nhật/B1 – LT1 (5 tiết) Cảm giác.md';
assert.equal(stageFile(named, 'normalize'), shown);
assert.equal(stageFile(named, 'extract'), `${named}/1. Nội dung.md`);
assert.equal(stageFile(named, 'cards'), `${named}/4. Bộ câu hỏi.md`);
// Bài cũ: Tổng quan "<bài>.md" → "<bài> (Tổng quan cũ).md", rồi Chuẩn hoá trong thư mục ẩn ra thay chỗ (không xoá gì).
assert.equal(oldOverviewFile(named), shown.replace(/\.md$/, ' (Tổng quan cũ).md'));
assert.deepEqual(overviewMoves(named), [[shown, oldOverviewFile(named)], [`${named}/2. Chuẩn hoá.md`, shown]]);
assert.deepEqual(overviewMoves('K/Bài'), []);
assert.ok(lessonFiles().includes('3. Dàn ý.md'));
assert.equal(midLessonFolder(session, 'B1 – LT1 (5 tiết): Cảm giác'), named.replace('.soan-bai/', ''));
assert.equal(plainLinks('- [[a/b/2. Chuẩn hoá#I. Mục|Mục lớn]] và [[x/y#z]]'), '- Mục lớn và z');
assert.equal(oldLessonFolder(session, 0, 'B1 – LT1 (5 tiết): Cảm giác'), folder.replace(/Soạn bài$/, 'B1 – LT1 (5 tiết) Cảm giác'));
// 0.6.99: tên Docs "[Học kì]. [Học phần]. [tên bài]", tên bài bỏ "B1 – LT1 (n tiết)"; bài chưa có tên thì giữ chuỗi đó.
assert.equal(lessonDocTitle(session, 'B1 – LT1 (5 tiết): Cảm giác'), 'HK IV. Giải phẫu chức năng. Cảm giác');
assert.equal(lessonDocTitle(session, 'B1 – LT1 (4 tiết) X quang cột sống'), 'HK IV. Giải phẫu chức năng. X quang cột sống');
assert.equal(lessonDocTitle(session, 'B2 – LT2 (4 tiết)'), 'HK IV. Giải phẫu chức năng. B2 – LT2 (4 tiết)');
assert.equal(docEditUrl('https://docs.google.com/document/d/1ab-C_d/edit?usp=drivesdk'), 'https://docs.google.com/document/d/1ab-C_d/edit');
assert.equal(docEditUrl('https://drive.google.com/file/d/xyz/view'), 'https://drive.google.com/file/d/xyz/view');
assert.equal(stageDocName(lessonDocTitle(session, 'B1 – LT1 (5 tiết): Cảm giác'), 'normalize'), 'HK IV. Giải phẫu chức năng. Cảm giác - 2. Chuẩn hoá');
assert.deepEqual(STAGES.map(stage => stageFile(folder, stage.id).split('/').pop()), ['1. Nội dung.md', '2. Chuẩn hoá.md', '4. Bộ câu hỏi.md']);
assert.deepEqual(STAGES.map(stage => stage.label), ['Nội dung', 'Chuẩn hoá', 'Câu hỏi']);

// Thẻ chặng 3 lưu ra md rồi đọc lại được.
const back = cardsFromMarkdown(cardsToMarkdown([{ front: 'Cơ thẳng bụng, NU-BT-TK-CN?', back: '- NU: Xương mu\n- BT: Sụn sườn 5-7' }, { front: 'Thành bụng gồm những cơ nào?', back: '- Thẳng bụng' }]));
assert.deepEqual(back.map(card => [card.type, card.front, card.back]), [['flip', 'Cơ thẳng bụng, NU-BT-TK-CN?', '- NU: Xương mu\n- BT: Sụn sườn 5-7'], ['flip', 'Thành bụng gồm những cơ nào?', '- Thẳng bụng']]);
assert.deepEqual(cardsFromMarkdown(''), []);

// Lời nhắc giữ đúng yêu cầu của anh.
// Tiêu đề theo cách anh ghi bài, không có mã học phần.
const heading = lessonHeading({ courseName: 'Giải phẫu chức năng', lecturerName: 'ThS. Giảng Viên Nhật', number: 3, tag: 'practical', tagNumber: 1, start: '07:30', end: '12:00', title: 'Thực hành. B1. Bụng' });
assert.deepEqual(heading, { course: 'Giải phẫu chức năng', lecturer: 'ThS. Giảng Viên Nhật', lesson: 'B3 – TH1 (5 tiết): Bụng' });
assert.equal(lessonHeading({ number: 1, tag: 'theory', tagNumber: 1, start: '07:30', end: '09:20', title: 'Cẳng chân' }).lesson, 'B1 – LT1 (2 tiết): Cẳng chân');
assert.equal(lessonHeading({ number: 2, tag: 'theory', tagNumber: 2, start: '', end: '', title: '' }).lesson, 'B2 – LT2');
assert.equal(bareLessonTitle('Lý thuyết: B2. Chậu hông đùi'), 'Chậu hông đùi');
assert.equal(bareLessonTitle('Cơ thân mình'), 'Cơ thân mình');
assert.equal(periodCount('07:30', '12:00'), 5);
assert.equal(periodCount('13:00', '16:40', 4), 4);
assert.equal(periodCount('', ''), 0);
const extract = extractMarkdown('# Slide gốc\n', heading);
assert.equal(extract, 'Giải phẫu chức năng\nThS. Giảng Viên Nhật\nB3 – TH1 (5 tiết): Bụng\n\n# Slide gốc\n');
assert.doesNotMatch(extract, /RH3002/);
const normalize = normalizePrompt('---\nname: chuan-hoa\n---\n# Skill\nLuật A', '# Bài');
assert.match(normalize, /<skill name="chuan-hoa">\n# Skill\nLuật A\n<\/skill>[\s\S]*# Bài$/);
assert.doesNotMatch(normalize, /name: chuan-hoa/);
assert.match(cardsPrompt('# Bài'), /cơ bản rồi tăng dần[\s\S]*NU-BT-TK-CN[\s\S]*## Mặt trước thẻ thứ nhất/);

// Kết quả của Claude → thẻ lật hợp lệ, bỏ thẻ thiếu mặt.
const cards = parseCards('Đây là thẻ:\n```json\n[{"front":"Cơ thẳng bụng, NU-BT-TK-CN?","back":"- NU: Xương mu"},{"front":"","back":"x"}]\n```');
assert.equal(cards.length, 1);
assert.equal(cards[0].type, 'flip');
assert.equal(cards[0].front, 'Cơ thẳng bụng, NU-BT-TK-CN?');
assert.match(cards[0].id, /^[A-Za-z0-9]{10}$/);
assert.equal(parseCards('[{"front":"a","back":"b"}]').length, 1);
assert.throws(() => parseCards('không có thẻ'), /Không thấy danh sách thẻ/);
assert.throws(() => parseCards('[{"front":"a"'), /Không thấy|không đúng dạng/);
assert.throws(() => parseCards('[]'), /Không có thẻ hợp lệ/);

// Nút chỉ Admin thấy, bên trái Slide; bản web chỉ báo "chỉ sử dụng được ở app" và không tải hộp thoại.
const library = readFileSync(new URL('../src/modules/library.js', import.meta.url), 'utf8');
assert.match(library, /session-resource-strip">\$\{admin \? lessonBuilderButton\(/);
assert.match(library, /if \(!isTauriApp\(\)\) \{ sessionToast\(button, 'Soạn bài chỉ sử dụng được ở app\.'\); return; \}/);
assert.match(library, /await import\('\.\/lesson-builder-dialog\.js'\)/);
assert.doesNotMatch(library, /^import .*lesson-builder-dialog/m);

// Thứ tự trong cùng loại buổi (LT1, TH1, LT2…), buổi tạm ngưng không đếm.
const { numberSessions } = await import('../src/modules/library-link.js');
assert.deepEqual(numberSessions([{ tag: 'theory' }, { tag: 'practical' }, { tag: 'suspended' }, { tag: 'theory' }]).map(item => [item.number, item.tagNumber]), [[1, 1], [2, 1], [null, null], [3, 2]]);

// Giờ bắt đầu + số tiết cạnh ngày buổi học.
assert.equal(sessionTimeLabel('07:30', '12:00'), '7:30-12:00 (5t)');
assert.equal(sessionTimeLabel('13:50', '17:30', 4), '13:50-17:30 (4t)');
assert.equal(sessionTimeLabel('08:00', ''), '8:00');
assert.equal(sessionTimeLabel('07:00', '08:50'), '7:00-8:50 (2t)');
assert.equal(sessionTimeLabel('', ''), '');

// Lấy số tiết thật từ HIU ("Tiết: 1 - 5").
const { parseHiuTimetable } = await import('../src/modules/calendar-data.js');
const parsed = parseHiuTimetable({ weeks: [{ lessons: [{ date: '01/10/2026', timeStart: '07:30', timeEnd: '12:00', tietStart: '1', tietEnd: '5', subject: 'Khoa học vận động', lessonType: 'practical' }, { date: '01/10/2026', timeStart: '13:00', timeEnd: '16:40', subject: 'PPNC' }] }] });
assert.deepEqual(parsed.map(item => item.periods), [5, 0]);

// Admin sửa tên bài / đổi tag bằng bánh răng thì đăng luôn.
assert.match(library, /saveAdminPlanTitle\(plan, key, value\);[\s\S]{0,250}await publishNow\(plan\);/);
assert.match(library, /saveAdminPlanTag\(plan, key, button\.dataset\.tagSet\);[\s\S]{0,350}await publishNow\(plan\);/);

// Không còn bánh răng: bấm đôi vào tag để đổi tag, bấm đôi vào tên bài (Admin) để sửa; Member theo tên Admin đã đăng.
assert.doesNotMatch(library, /class="session-gear/);
assert.match(library, /addEventListener\('dblclick'[\s\S]{0,200}\[data-session-menu\][\s\S]{0,200}\[data-title-edit\]/);
assert.match(library, /withTitles\(derived, \{ \.\.\.view\.titles, \.\.\.adminTitles \}\)/);

// Nút Obsidian nằm trong dãy biểu tượng, ngay bên trái Doc (chỉ Admin trong app).
assert.match(library, /if \(resource === 'docs'\) return `\$\{obsidianSessionButton\(item, \{ courseId, lecturer, ready: [^`]+\}\)\}\$\{resourceButton\(resource\)\}`/);
assert.match(library, /class="session-resource is-obsidian \$\{ready \? 'is-active' : 'is-empty'\}" data-obsidian-session/);

// Bỏ lớp ```md bọc ngoài; md bình thường giữ nguyên.
assert.equal(stripFence('```md\n# Bài\n\n- Ý một\n```'), '# Bài\n\n- Ý một');
assert.equal(stripFence('# Bài\n```js\nx\n```'), '# Bài\n```js\nx\n```');
const rust = readFileSync(new URL('../src-tauri/src/lesson.rs', import.meta.url), 'utf8');
assert.match(rust, /"--tools", "", "--strict-mcp-config", "--setting-sources", "", "--no-session-persistence", "--system-prompt"/);

assert.equal(NORMALIZE_SKILL, '_Skill/chuan-hoa/SKILL.md');
assert.equal(stampTime('# Bài\n- Học phần: A\n- Giảng viên: B\n\n## I', new Date(2026, 10, 6, 15, 7)), '# Bài\n- Học phần: A\n- Giảng viên: B\n- Thời gian soạn: 15:07 06.11.2026\n\n## I');
assert.equal(stampTime('# Bài\n- Thời gian soạn: cũ\nx', new Date(2026, 0, 2, 3, 4)), '# Bài\n- Thời gian soạn: 03:04 02.01.2026\nx');

// 0.6.75: md từ Gemini anh đã đọc, sửa: chặng 1 giữ nguyên chú thích/thuật ngữ tiếng Anh, không đổi dấu trang thành [Slide N].
{
  const raw = '- Lượng giá (Assessment)\n\nThis diagram illustrates the care cycle.\n\n{0}------------------------------------------------';
  assert.equal(extractMarkdown(raw, { course: 'Lượng giá chức năng' }), `Lượng giá chức năng\n\n${raw}\n`);
}

// Mục Ôn luyện cuối bài chuẩn hoá → bộ thẻ "<tên bài>. Ôn luyện"; ".." = đáp án em tự chọn.
{
  const md = `# Bài\n- Học phần: A\n\n## I. Lượng giá\n- a\n\n\n\n\n## Ôn luyện\n### Trắc nghiệm\nCâu 1. Bước đầu tiên của vòng tròn chăm sóc?\n- A. Lượng giá\n- B. Quản lý\n- C. Chức năng\n- D. Giáo dục\n- Đáp án: A\n\n**Câu 2.** Thang đo có điểm 0 tuyệt đối?\n- A. Danh định\n- B. Thứ bậc\n- C. Khoảng\n- D. Tỷ lệ\n- **Đáp án:** D..\n\n### Đúng sai\nCâu 3. Lượng giá chỉ là đo lường.\n- A. Đúng\n- B. Sai\n- Đáp án: B\n\n### Câu hỏi ôn tập\nCâu 4. Ba đặc tính của thang đo?\n- Đáp án:\n    - Độ tin cậy\n    - Độ giá trị\n    - Độ nhạy..\n\nCâu 5. Câu thiếu đáp án`;
  const { body, practice } = splitPractice(md);
  assert.doesNotMatch(body, /Ôn luyện|Câu 1/);
  assert.match(body, /## I\. Lượng giá\n- a$/);
  assert.match(practice, /^### Trắc nghiệm/);
  const cards = practiceCards(md);
  assert.equal(cards.length, 4);
  assert.deepEqual([cards[0].type, cards[0].correct, cards[0].choices.slice(0, 4)], ['mcq', 0, ['Lượng giá', 'Quản lý', 'Chức năng', 'Giáo dục']]);
  assert.equal(cards[1].choices[3], 'Tỷ lệ..');
  assert.equal(cards[1].question, 'Thang đo có điểm 0 tuyệt đối?');
  assert.deepEqual([cards[2].choices.filter(Boolean), cards[2].correct, cards[2].keepOrder], [['Đúng', 'Sai'], 1, true]);
  assert.equal(validateCard(cards[2]), '');
  assert.deepEqual([cards[3].type, cards[3].front, cards[3].back], ['flip', 'Ba đặc tính của thang đo?', '- Độ tin cậy\n- Độ giá trị\n- Độ nhạy..']);
  assert.equal(cards[0].id, practiceCards(md)[0].id); // mã thẻ cố định theo câu hỏi
  assert.deepEqual(practiceCards('# Bài\n## I. A'), []);
  assert.equal(splitPractice('# B\n## XII. Ôn luyện\nCâu 1. x\n- Đáp án: y').practice, 'Câu 1. x\n- Đáp án: y');
  assert.equal(practiceTitle('1. Nguyên tắc của vận động trị liệu\nDòng 2'), '1. Nguyên tắc của vận động trị liệu. Ôn luyện');
  assert.equal(practiceSlug('20261115-0800-b2'), '20261115-0800-b2-on-luyen');
}

// File Tổng quan: phần Tổng quan giữ nguyên, chỉ phần Dàn ý được gọn (bỏ A/B/C, tối đa 2 tầng).
assert.equal(tidyOutline('# Bài – Tổng quan\n### I. Mục\n- a\n        - b\n\n# Dàn ý\n## I. Mục\n### A. Định nghĩa\n- x\n        - y'), '# Bài – Tổng quan\n### I. Mục\n- a\n        - b\n\n# Dàn ý\n## I. Mục\n### Định nghĩa\n- x\n    - y');

// Phân trang DataLab "{N}-----" (đếm từ 0) thành "[Slide N]" để chặng 2 ghi nguồn slide.
{
  const { markSlides } = await import('../src/modules/lesson-builder.js');
  const page = n => `{${n}}${'-'.repeat(48)}`;
  assert.equal(markSlides(`${page(0)}\n\n# A\n\n${page(4)}\n\n- b`), '[Slide 1]\n\n# A\n\n[Slide 5]\n\n- b');
  assert.equal(markSlides('- {1} không phải dấu trang'), '- {1} không phải dấu trang');
}

// 0.6.90 Chuẩn hoá chỉ còn "# " + dòng trống thì coi là chưa có; Nội dung sửa sau lần Chuẩn hoá thì cần chạy lại.
{
  const { hasContent, contentMark, normalizeStale } = await import('../src/modules/lesson-builder.js');
  assert.equal(hasContent(`# ${'\n'.repeat(52)}`), false);
  assert.equal(hasContent('  \n## \n\n'), false);
  assert.equal(hasContent(''), false);
  assert.equal(hasContent('# Bài 1\n'), true);
  assert.equal(hasContent('\n- ý\n'), true);
  const extract = '# Bài\n- Vận động trị liệu là…\n';
  const mark = contentMark(extract);
  assert.equal(contentMark('# Bài  \n\n- Vận động trị liệu là…'), mark); // khác khoảng trắng / dòng trống: vẫn như cũ
  assert.notEqual(contentMark('# Bài\n- Vận động trị liệu là các bài tập'), mark);
  assert.equal(normalizeStale(extract, '# Chuẩn hoá\n- ý', mark), false);
  assert.equal(normalizeStale(`${extract}- thêm ý\n`, '# Chuẩn hoá\n- ý', mark), true);
  assert.equal(normalizeStale(`${extract}- thêm ý\n`, '# \n\n', mark), false); // Chuẩn hoá rỗng: là "chưa có", không phải "cần chạy lại"
  assert.equal(normalizeStale(`${extract}- thêm ý\n`, '# Chuẩn hoá\n- ý', ''), false); // bài cũ chưa có dấu
  console.log('normalizeStale ok');
}

// 0.6.90 Xoá toàn bộ nội dung bài học: chỉ file Soạn bài của đúng bài đó.
{
  const { lessonCleanup, lessonHeading } = await import('../src/modules/lesson-builder.js');
  const session = { semester: { name: 'Học kì V' }, course: { id: 'c', name: 'Vận động trị liệu' }, lecturerName: 'ThS. Giảng Viên Thảo', label: 'B1', date: '2026-02-12' };
  const lesson = lessonHeading({ courseName: 'Vận động trị liệu', lecturerName: 'ThS. Giảng Viên Thảo', number: 1, tag: 'LT', tagNumber: 1, periods: 4, title: 'Vận động trị liệu' }).lesson;
  const { files, folders, docKeys, key } = lessonCleanup(session, 0, lesson);
  const lecturerDir = folders[0].replace(/^\.soan-bai\//, '').replace(/\/[^/]+$/, '');
  const name = folders[0].split('/').pop(); // tên bài đã bỏ ký tự cấm (":" …)
  assert.ok(folders[0].startsWith('.soan-bai/') && name.includes('Vận động trị liệu'), folders[0]);
  assert.ok(files.includes(`${folders[0]}/1. Nội dung.md`));
  assert.ok(files.includes(`${folders[0]}/4. Bộ câu hỏi.md`));
  assert.ok(files.includes(`${lecturerDir}/${name}.md`)); // file Chuẩn hoá thấy trong Obsidian
  assert.ok(files.includes(`${lecturerDir}/${name} (Tổng quan cũ).md`));
  // Mọi file đều .md, nằm trong thư mục riêng của bài hoặc mang đúng tên bài — không đụng bài khác cùng giảng viên.
  for (const file of files) {
    assert.ok(file.endsWith('.md'), file);
    assert.ok(folders.some(dir => file.startsWith(`${dir}/`)) || file.startsWith(`${lecturerDir}/${name}`), file);
    assert.ok(file.includes(name), file);
  }
  for (const dir of folders) assert.ok(dir.endsWith(name), dir);
  assert.ok(docKeys.length >= 2 && docKeys.every(Boolean));
  assert.ok(key.endsWith(name));
  console.log('lessonCleanup ok');
}

// 0.6.93: đổi tên bài (kể cả từ chưa có tên) → chuyển file Soạn bài từ chỗ tên cũ sang chỗ tên mới.
{
  const { renameMoves, bareLessonName, lessonFolder, stageFile } = await import('../src/modules/lesson-builder.js');
  const session = { semester: { name: 'Học kì V' }, course: { name: 'Chẩn đoán hình ảnh' }, lecturerName: 'TS. Giảng Viên Đoàn', label: 'Buổi 1', date: '2026-12-19' };
  assert.equal(bareLessonName('B1 – LT1 (4 tiết): Đại cương về Chẩn đoán hình ảnh'), 'B1 – LT1 (4 tiết)');
  assert.equal(bareLessonName('B1 – LT1 (4 tiết)'), 'B1 – LT1 (4 tiết)');
  const plan = renameMoves(session, 0, 'B1 – LT1 (4 tiết)', 'B1 – LT1 (4 tiết): Đại cương về Chẩn đoán hình ảnh');
  assert.equal(plan.from, lessonFolder(session, 0, 'B1 – LT1 (4 tiết)'));
  assert.equal(plan.to, lessonFolder(session, 0, 'B1 – LT1 (4 tiết): Đại cương về Chẩn đoán hình ảnh'));
  assert.match(plan.to, /B1 – LT1 \(4 tiết\) Đại cương về Chẩn đoán hình ảnh$/);
  const pairs = new Map(plan.moves);
  assert.equal(pairs.get(`${plan.from}/1. Nội dung.md`), `${plan.to}/1. Nội dung.md`);
  assert.equal(pairs.get(stageFile(plan.from, 'normalize')), stageFile(plan.to, 'normalize')); // file "<bài>.md" thấy trong Obsidian
  assert.match(stageFile(plan.to, 'normalize'), /TS\. Giảng Viên Đoàn\/B1 – LT1 \(4 tiết\) Đại cương về Chẩn đoán hình ảnh\.md$/);
  assert.notEqual(plan.oldKey, plan.newKey);
  assert.equal(renameMoves(session, 0, 'X', 'X').moves.length, 0);
  console.log('renameMoves ok');
}

// 0.6.93 (anh chốt): đổi tên bài không tự đổi file; hiện nút "Có thay đổi", anh bấm Cập nhật mới đổi; chưa cập nhật thì mở bài theo tên cũ.
{
  const { readFileSync } = await import('node:fs');
  const library = readFileSync(new URL('../src/modules/library.js', import.meta.url), 'utf8');
  const dialog = readFileSync(new URL('../src/modules/lesson-builder-dialog.js', import.meta.url), 'utf8');
  assert.match(dialog, /export async function lessonRenameCheck\(/);
  assert.match(dialog, /export async function showLessonChange\(/);
  assert.match(dialog, /ok: 'Cập nhật', cancel: 'Để sau'/);
  assert.match(dialog, /const place = change \? change\.oldName : heading\.lesson;/);
  assert.doesNotMatch(library, /renameLessonBuilds/);
  assert.match(library, /data-lesson-change/);
  assert.match(library, /markLessonChanges\(\);/);
  assert.match(library, /bấm để đẩy thay đổi lên Obsidian và Google Docs">Cập nhật<\/button>/); // 0.6.95: nút tên "Cập nhật"
  console.log('change pill ok');
}

// 0.6.94: ghi chú "(Cần kiểm tra: …)" không vào câu hỏi / giải thích; Bỏ/Lưu một câu không vẽ lại cả bộ, ô tự cao gom đọc/ghi.
{
  const { NOTE_PLAIN, sourceLines } = await import('../src/modules/lesson-builder.js');
  assert.ok(NOTE_PLAIN.test('  - (Cần kiểm tra: cộng theo các đoạn được 32–34 đốt.)'));
  assert.ok(NOTE_PLAIN.test('(Bổ sung: x)'));
  assert.ok(!NOTE_PLAIN.test('- Số lượng: 33 đốt (7 cổ)'));
  const lines = sourceLines('# Bài\n## I. A\n- Số lượng: 33 đốt\n  - (Cần kiểm tra: cộng được 32–34 đốt.)\n- Độ cong sinh lý');
  assert.ok(!lines.some(line => /Cần kiểm tra/.test(line.text)));
  assert.ok(lines.some(line => /Độ cong/.test(line.text)));
  const { readFileSync } = await import('node:fs');
  const dialog = readFileSync(new URL('../src/modules/lesson-builder-dialog.js', import.meta.url), 'utf8');
  assert.match(dialog, /keepQa\(\); dropCard\(target\.dataset\.qaRemoveCard/);
  assert.match(dialog, /keepQa\(\); dropCard\(id, index\);/);
  assert.match(dialog, /const heights = boxes\.map\(box => box\.scrollHeight\);/);
  console.log('fast drop ok');
}

// 0.6.96 (anh chốt): bài đang mở trong app là bản đúng; Cập nhật đè lên file cũ ở tên mới (vào Thùng rác Drive), không hỏi, không cất bản phụ.
{
  const { readFileSync } = await import('node:fs');
  const dialog = readFileSync(new URL('../src/modules/lesson-builder-dialog.js', import.meta.url), 'utf8');
  assert.match(dialog, /await removeFiles\(vault, item\.moves\.map\(\(\[, to\]\) => to\)\);/);
  assert.doesNotMatch(dialog, /_Bản cũ|askChoice|ok: 'Đã hiểu'|status: 'conflict'/);
  console.log('app copy wins ok');
}

// 0.7.14: đề trắc nghiệm: dòng Lời giải → Giải thích, "A.." = đáp án em chọn, dòng ghi chú đỏ không vào thẻ mà báo câu cần kiểm tay.
{
  const { practiceItems, quizPassages, isQuizLesson, looksLikeQuiz, QUIZ_NOTE } = await import('../src/modules/lesson-builder.js');
  const md = `# Ôn tập\n- Học phần: Chẩn đoán hình ảnh\n- Giảng viên: TS. Đoàn\n\n## Ôn luyện\n### Trắc nghiệm\nCâu 1. Tác dụng của tia X:\n- A. Hủy hoại tế bào\n- B. Gây đột biến gen\n- C. Rối loạn chuyển hoá\n- D. Cả 3 ý đều đúng\n- Đáp án: D\n- Lời giải: Tia X gây cả ba tác dụng sinh học.\n\nCâu 2. Ảnh X-quang ngực thế PA thì:\n- A. Xương bả vai nằm trong phế trường\n- B. Bên phải người đọc là bên trái bệnh nhân\n- C. Bên phải người đọc là bên phải bệnh nhân\n- D. Cả 3 ý đều sai\n- Đáp án: B..\n- Lời giải: Phim đọc như đối diện bệnh nhân.\n\nCâu 3. Hình mờ trên phim thể hiện:\n- A. Đậm độ khí\n- B. Đậm độ mỡ\n- C. Đậm độ mô mềm\n- D. Đậm độ kim loại\n- Đáp án: A\n- Lời giải: Vùng cản tia ít thì đen.\n- <font color="#c0392b">(Cần kiểm tra: nguồn ghi A nhưng hình mờ là vùng cản tia, nên C hoặc D mới đúng.)</font>\n`;
  const items = practiceItems(md);
  assert.equal(items.length, 3);
  assert.deepEqual(items.map(item => item.number), [1, 2, 3]);
  assert.equal(items[0].card.correct, 3);
  assert.equal(items[0].card.explanation, 'Tia X gây cả ba tác dụng sinh học.');
  assert.equal(items[1].card.choices[1], 'Bên phải người đọc là bên trái bệnh nhân..');
  assert.deepEqual(items[0].check, []);
  assert.equal(items[2].check.length, 1);
  assert.match(items[2].check[0], /^Cần kiểm tra: nguồn ghi A/);
  assert.doesNotMatch(items[2].card.explanation, /Cần kiểm tra/);
  assert.equal(isQuizLesson(md), true);
  assert.equal(isQuizLesson(`# Bài\n\n## I. Lượng giá\n- a\n\n${md.slice(md.indexOf('## Ôn luyện'))}`), false);
  assert.equal(isQuizLesson('# Bài\n- Học phần: A'), false);
  const passages = quizPassages(md);
  assert.equal(passages.length, 3);
  assert.match(passages[1].lines[0], /^Câu 2\./);
  assert.equal(passages[1].lines.length, 7); // câu + 4 lựa chọn + đáp án + lời giải
  assert.equal(passages[2].lines.length, 7); // dòng ghi chú đỏ không tính
  assert.ok(passages.every(passage => passage.keys.length === passage.lines.length && Number.isInteger(passage.rowStart)));
  // Thẻ lật: Lời giải nối vào mặt sau; bài cũ không có Lời giải vẫn đọc như trước.
  const flip = practiceItems('# B\n## Ôn luyện\nCâu 1. Ba đặc tính?\n- Đáp án: Tin cậy, giá trị, nhạy..\n- Lời giải: Theo mục II.')[0].card;
  assert.equal(flip.back, 'Tin cậy, giá trị, nhạy..\n\nLời giải: Theo mục II.');
  // Nội dung trông như đề trắc nghiệm → prompt Chuẩn hoá có lời nhắc; bài giảng thường thì không.
  const quiz = 'Câu 1. A?\nA. x\nB. y\nCâu 2. B?\nA. x\nB. y\nCâu 3. C?\nA. x\nB. y';
  assert.equal(looksLikeQuiz(quiz), true);
  assert.equal(looksLikeQuiz('# Bài\n- ý một\nCâu 1. hỏi gì'), false);
  assert.ok(normalizePrompt('skill', quiz).includes(QUIZ_NOTE));
  assert.ok(!normalizePrompt('skill', '# Bài\n- ý').includes(QUIZ_NOTE));
}
