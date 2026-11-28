import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stampTime, NORMALIZE_SKILL, NOTICE_HEADING, STAGES, cardsFromMarkdown, cardsToMarkdown, stripFence, sessionTimeLabel, bareLessonTitle, lessonHeading, periodCount, cardsPrompt, extractMarkdown, lessonFolder, noticeItems, normalizePrompt, parseCards, slideDownloadUrl, stageFile } from '../src/modules/lesson-builder.js';

// Bốn bước theo đúng thứ tự anh chốt (2026-11-25): Nội dung → Chuẩn hoá → Dàn ý → Flashcard.
assert.deepEqual(STAGES.map(stage => stage.id), ['extract', 'normalize', 'outline', 'cards']);

// Bản md nằm cạnh ghi chú buổi; tên thư mục không phụ thuộc tên bài (đổi tên bài vẫn mở lại được).
const session = { semester: { name: 'Học kỳ 4', startDate: '03/09/2026' }, course: { name: 'Giải phẫu chức năng' }, lecturerName: 'ThS. Giảng Viên Nhật', label: 'Buổi 3', date: '2026-09-22' };
const folder = lessonFolder(session, 0);
assert.equal(folder, 'Trần Thanh Hoàng. Hồng Bàng. K25-KP2/Học kì IV/Giải phẫu chức năng/ThS. Giảng Viên Nhật/Docs/Buổi 3 - 22.09.2026/Soạn bài');
assert.equal(lessonFolder(session, 1), `${folder} - Bài 2`);
assert.equal(lessonFolder(session, 0, 'B1 – LT1 (5 tiết): Cảm giác'), folder.replace(/Soạn bài$/, 'B1 – LT1 (5 tiết) Cảm giác'));
assert.deepEqual(STAGES.map(stage => stageFile(folder, stage.id).split('/').pop()), ['1. Nội dung.md', '2. Chuẩn hoá.md', '3. Dàn ý.md', '4. Bộ câu hỏi.md']);
assert.deepEqual(STAGES.map(stage => stage.label), ['Nội dung', 'Chuẩn hoá', 'Dàn ý', 'Bộ câu hỏi']);

// Thẻ chặng 3 lưu ra md rồi đọc lại được.
const back = cardsFromMarkdown(cardsToMarkdown([{ front: 'Cơ thẳng bụng, NU-BT-TK-CN?', back: '- NU: Xương mu\n- BT: Sụn sườn 5-7' }, { front: 'Thành bụng gồm những cơ nào?', back: '- Thẳng bụng' }]));
assert.deepEqual(back.map(card => [card.type, card.front, card.back]), [['flip', 'Cơ thẳng bụng, NU-BT-TK-CN?', '- NU: Xương mu\n- BT: Sụn sườn 5-7'], ['flip', 'Thành bụng gồm những cơ nào?', '- Thẳng bụng']]);
assert.deepEqual(cardsFromMarkdown(''), []);

// Link Slide → link tải file.
assert.equal(slideDownloadUrl('https://drive.google.com/file/d/1AbC-x_9/view?usp=sharing'), 'https://drive.google.com/uc?export=download&id=1AbC-x_9');
assert.equal(slideDownloadUrl('https://drive.google.com/open?id=1AbC'), 'https://drive.google.com/uc?export=download&id=1AbC');
assert.equal(slideDownloadUrl('https://docs.google.com/presentation/d/1XyZ/edit#slide=id.p'), 'https://docs.google.com/presentation/d/1XyZ/export/pdf');
assert.equal(slideDownloadUrl('https://drive.google.com/drive/folders/1Folder'), null);
assert.equal(slideDownloadUrl('https://example.com/a.pdf'), null);
assert.equal(slideDownloadUrl('http://drive.google.com/file/d/1A/view'), null);
assert.equal(slideDownloadUrl(''), null);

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
const normalize = normalizePrompt('---\nname: chuan-hoa-md\n---\n# Skill\nLuật A', '# Bài', ['Cơ delta: NU-BT-TK-CN']);
assert.match(normalize, /<skill name="chuan-hoa-md">\n# Skill\nLuật A\n<\/skill>[\s\S]*- Cơ delta: NU-BT-TK-CN[\s\S]*# Bài$/);
assert.doesNotMatch(normalize, /name: chuan-hoa-md/);
assert.doesNotMatch(normalizePrompt('Luật', '# Bài'), /Anh đã chọn bổ sung/);
assert.match(cardsPrompt('# Bài'), /cơ bản rồi tăng dần[\s\S]*NU-BT-TK-CN[\s\S]*## Mặt trước thẻ thứ nhất/);

// Mục "Cần lưu tâm" → danh sách để tick; mục sau đó không bị lẫn vào.
const md = `# Bài\n\n## Tra chéo\n- [ ] không phải\n\n## ${NOTICE_HEADING}\n- [ ] Cơ delta: chưa có NU-BT-TK-CN\n- [x] Thần kinh nách\n- ghi chú thường\n\n## Khác\n- [ ] bỏ qua`;
assert.deepEqual(noticeItems(md), ['Cơ delta: chưa có NU-BT-TK-CN', 'Thần kinh nách']);
assert.deepEqual(noticeItems('# Không có mục'), []);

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

// Ô nhập key DataLab chỉ có trong menu tài khoản của app (cạnh Kho Obsidian), key không quay lại web.
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
assert.match(main, /canSwitchTypes && isTauriApp\(\) \?[^\n]*data-datalab-key>Key DataLab/);
const lesson = readFileSync(new URL('../src-tauri/src/lesson.rs', import.meta.url), 'utf8');
assert.match(lesson, /fn lesson_datalab_key_saved\(\) -> bool/);
assert.match(lesson, /mode\(0o600\)/);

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
assert.match(library, /if \(resource === 'docs'\) return `\$\{obsidianSessionButton\(item, \{ courseId, lecturer \}\)\}\$\{resourceButton\(resource\)\}`/);
assert.match(library, /class="session-resource is-obsidian is-active" data-obsidian-session/);

// Bỏ lớp ```md bọc ngoài; md bình thường giữ nguyên.
assert.equal(stripFence('```md\n# Bài\n\n- Ý một\n```'), '# Bài\n\n- Ý một');
assert.equal(stripFence('# Bài\n```js\nx\n```'), '# Bài\n```js\nx\n```');
const rust = readFileSync(new URL('../src-tauri/src/lesson.rs', import.meta.url), 'utf8');
assert.match(rust, /"--tools", "", "--strict-mcp-config", "--setting-sources", "", "--no-session-persistence", "--system-prompt"/);
assert.match(rust, /\.text\("disable_image_captions", "true"\)/);

// Cấu hình DataLab theo bảng anh chọn.
for (const [field, value] of [['merge_cross_page', 'true'], ['disable_image_captions', 'true'], ['disable_image_extraction', 'true'], ['paginate', 'true'], ['skip_cache', 'true'], ['fence_synthetic_captions', 'true']]) assert.match(rust, new RegExp(`\\.text\\("${field}", "${value}"\\)`));
assert.doesNotMatch(rust, /token_efficient_markdown/);

assert.equal(NORMALIZE_SKILL, '_Skill/chuan-hoa-md/SKILL.md');
assert.equal(stampTime('# Bài\n- Học phần: A\n- Giảng viên: B\n\n## I', new Date(2026, 10, 6, 15, 7)), '# Bài\n- Học phần: A\n- Giảng viên: B\n- Thời gian soạn: 15:07 06.11.2026\n\n## I');
assert.equal(stampTime('# Bài\n- Thời gian soạn: cũ\nx', new Date(2026, 0, 2, 3, 4)), '# Bài\n- Thời gian soạn: 03:04 02.01.2026\nx');

// DataLab có lúc vẫn chèn đoạn tiếng Anh mô tả hình: chặng 1 bỏ đi, giữ nội dung slide (kể cả chú thích sách in trên slide).
{
  const raw = ['- Chứa các sợi thần kinh của não và tủy sống.',
    'This diagram illustrates the human brain and spinal cord from a posterior view. The brain is shown in a sagittal section.',
    '**Brain Lobes and Structures:**',
    '<!-- Image: a neuron with dendrites -->',
    'A circular diagram showing the central nervous system in the center. Arrows indicate the path of each nerve:',
    '- I. Olfactory (smell)\n- II. Optics (vision)',
    'A detailed diagram of a neuron with labels pointing to its key parts:',
    '- Hầu hết soma nằm ở TKTƯ.',
    '**◀ FIGURE 21-35 An electric synapse.** (a) The plasma membranes are linked by gap junctions.',
    'Anesthetic solution injected into spinal fluid'].join('\n\n');
  const clean = extractMarkdown(raw, { course: 'Khoa học thần kinh' });
  assert.ok(!/diagram|Brain Lobes|Olfactory|<!--/.test(clean));
  for (const kept of ['Chứa các sợi thần kinh', 'Hầu hết soma', 'FIGURE 21-35', 'Anesthetic solution']) assert.ok(clean.includes(kept), kept);
}

// Phân trang DataLab "{N}-----" (đếm từ 0) thành "[Slide N]" để chặng 2 ghi nguồn slide.
{
  const { markSlides } = await import('../src/modules/lesson-builder.js');
  const page = n => `{${n}}${'-'.repeat(48)}`;
  assert.equal(markSlides(`${page(0)}\n\n# A\n\n${page(4)}\n\n- b`), '[Slide 1]\n\n# A\n\n[Slide 5]\n\n- b');
  assert.equal(markSlides('- {1} không phải dấu trang'), '- {1} không phải dấu trang');
}
