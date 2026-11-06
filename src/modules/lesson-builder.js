// Soạn bài (Admin, app Mac): slide → md → md chuẩn hoá → thẻ lật. Ba chặng, dừng cho anh duyệt sau mỗi chặng.
// Không phụ thuộc Firebase/Tauri để kiểm thử được.
import { newId, normalizeCard, validateCard } from './anki-cards.js';
import { lessonLines, periodCount } from './library-link.js';
import { sessionNotePath } from './obsidian-vault.js';

export const STAGES = [
  { id: 'extract', label: 'File → md', file: '1. File → md.md' },
  { id: 'normalize', label: 'Chuẩn hoá md', file: '2. Chuẩn hoá md.md' },
  { id: 'cards', label: 'Md → Anki', file: '3. Md → Anki.md' }
];
// Model Claude cho chặng 2, 3 (chặng 1 chạy DataLab). App chỉ nhận đúng các id này.
export const MODELS = [
  { id: 'claude-opus-5-5', label: 'Opus 5.5', power: 'Mạnh nhất', speed: 'Chậm nhất, tốn token nhất', hint: 'Bài khó, nhiều thuật ngữ, cần sắp xếp lại kỹ.' },
  { id: 'claude-sonnet-5-5', label: 'Sonnet 5.5', power: 'Mạnh', speed: 'Nhanh vừa, tốn vừa', hint: 'Dùng hằng ngày: chuẩn hoá md và soạn thẻ.' },
  { id: 'claude-haiku-5-5', label: 'Haiku 5.5', power: 'Nhẹ', speed: 'Nhanh nhất, rẻ nhất', hint: 'Bài ngắn, việc đơn giản. Soạn thẻ dễ sót ý.' }
];
export const DEFAULT_MODEL = 'claude-sonnet-5-5';
export const modelFor = id => MODELS.find(model => model.id === id) || MODELS.find(model => model.id === DEFAULT_MODEL);
// Google Docs của bài (chặng 2): thư mục Drive giảng viên lấy từ link Drive; mã bài cố định theo thư mục Soạn bài.
export function driveFolderId(value) {
  let url;
  try { url = new URL(String(value || '').trim()); } catch { return ''; }
  return url.pathname.match(/\/folders\/([\w-]+)/)?.[1] || (url.pathname === '/open' ? url.searchParams.get('id') || '' : '');
}
export function lessonDocKey(folder) {
  let a = 0x811c9dc5, b = 0x01000193;
  for (const char of String(folder)) { const code = char.codePointAt(0); a = Math.imul(a ^ code, 0x01000193) >>> 0; b = Math.imul(b ^ code, 0x811c9dc5) >>> 0; }
  return `l${a.toString(16).padStart(8, '0')}${b.toString(16).padStart(8, '0')}`;
}
// Docs không hiểu thẻ <span> của Obsidian: chỉ giữ chữ "(Slide …)".
export const docMarkdown = markdown => String(markdown || '').replace(/\s*<span[^>]*>([\s\S]*?)<\/span>/g, '   $1');
export const APP_ONLY = 'Chỉ sử dụng được ở app.';
export const NOTICE_HEADING = 'Cần lưu tâm';

// Bản md của từng chặng nằm cạnh ghi chú buổi. Tên thư mục không theo tên bài, để đổi tên bài vẫn mở lại được.
export function lessonFolder(session, lessonIndex = 0) {
  const base = sessionNotePath(session).replace(/\/[^/]+$/, '');
  return `${base}/Soạn bài${lessonIndex > 0 ? ` - Bài ${lessonIndex + 1}` : ''}`;
}

// Chặng 3 lưu thẻ ra md để xem trong Obsidian và mở lại được: mỗi thẻ "## mặt trước" rồi mặt sau.
export const cardsToMarkdown = cards => `${cards.map(card => `## ${card.front.replace(/\n+/g, ' ')}\n\n${card.back}`).join('\n\n')}\n`;
export function cardsFromMarkdown(markdown) {
  const blocks = String(markdown || '').split(/^## /m).slice(1);
  return blocks.map(block => { const [front, ...rest] = block.split('\n'); return { front: front.trim(), back: rest.join('\n').trim() }; })
    .filter(card => card.front && card.back)
    .map(card => normalizeCard({ id: newId(), type: 'flip', ...card }));
}
export const stageFile = (folder, stageId) => `${folder}/${STAGES.find(stage => stage.id === stageId).file}`;

// Link Slide đã gán → link tải file. Google Slides xuất PDF; file Drive tải thẳng; thư mục thì không dùng được.
export function slideDownloadUrl(value) {
  let url;
  try { url = new URL(String(value || '').trim()); } catch { return null; }
  if (url.protocol !== 'https:') return null;
  const path = url.pathname;
  if (url.hostname === 'docs.google.com') {
    const [, kind, id] = path.match(/^\/(presentation|document)\/d\/([\w-]+)/) || [];
    return id ? `https://docs.google.com/${kind}/d/${id}/export/pdf` : null;
  }
  if (url.hostname !== 'drive.google.com' || path.includes('/folders/')) return null;
  const id = path.match(/^\/file\/d\/([\w-]+)/)?.[1] || url.searchParams.get('id');
  return id && /^[\w-]+$/.test(id) ? `https://drive.google.com/uc?export=download&id=${id}` : null;
}

const TAG_SHORT = { theory: 'LT', practical: 'TH', online: 'TT', test: 'KT', exam: 'Thi' };
export { periodCount };
// Giờ học + số tiết cạnh ngày buổi học: "7:30-12:00 (5t)". Thiếu giờ kết thúc thì chỉ ghi giờ bắt đầu.
const clock = time => /^\d{1,2}:\d{2}$/.test(String(time || '')) ? time.replace(/^0(?=\d)/, '') : '';
export function sessionTimeLabel(start, end, periods = 0) {
  if (!clock(start)) return '';
  const count = periodCount(start, end, periods);
  return `${[clock(start), clock(end)].filter(Boolean).join('-')}${count ? ` (${count}t)` : ''}`;
}
// Tên bài thường có sẵn "Thực hành. B1." ở đầu: bỏ đi vì dòng tên bài đã ghi buổi và loại.
export const bareLessonTitle = title => lessonLines(title)[0].replace(/^(?:(?:lý thuyết|thực hành|b\d+|lt\d*|th\d*)\s*[.:\-–]\s*)+/iu, '').trim();

// Tiêu đề form theo cách anh ghi bài: tên học phần / tên giảng viên / "B1 – LT1 (2 tiết): Cẳng chân".
export function lessonHeading({ courseName, lecturerName, number, tag, tagNumber, start, end, periods: given = 0, title }) {
  const kind = TAG_SHORT[tag] ? `${TAG_SHORT[tag]}${tagNumber || ''}` : '';
  const periods = periodCount(start, end, given);
  const head = [number ? `B${number}` : '', kind].filter(Boolean).join(' – ');
  const lesson = `${head}${periods ? ` (${periods} tiết)` : ''}`;
  const name = bareLessonTitle(title);
  return { course: courseName || '', lecturer: lecturerName || '', lesson: name ? `${lesson}${lesson ? ': ' : ''}${name}` : lesson };
}
const headingLines = heading => [heading.course, heading.lecturer, heading.lesson].filter(Boolean);

// Chặng 1: lấy nguyên văn bản md DataLab, chỉ chèn các dòng tiêu đề lên đầu (không qua Claude, không tốn token).
export const extractMarkdown = (source, heading) => `${headingLines(heading).join('\n')}\n\n${String(source || '').trim()}\n`;

// Chặng 2 theo skill chuan-hoa-md (anh duyệt bài mẫu B1 Cảm giác 2026-11-06): viết lại thành bài học theo mục tiêu, không theo slide.
const SPAN = '<span style="margin-left:2em;font-size:0.6em;font-style:italic;font-weight:normal;color:var(--text-faint)">(Slide 5, 6)</span>';
export function normalizePrompt(source, extras = []) {
  const add = extras.length ? `\nAnh đã chọn bổ sung các mục sau, viết thêm vào đúng chỗ trong bài (mỗi ý một dòng "- (Bổ sung: …)" ngay dưới ý liên quan), giữ nguyên phần còn lại:\n${extras.map(item => `- ${item}`).join('\n')}\n` : '';
  return `Đây là bản Markdown nguyên văn slide bài giảng (DataLab đọc), 3 dòng đầu là Học phần / Giảng viên / Bài. Viết lại thành BÀI HỌC Obsidian để nắm bài, đi theo MỤC TIÊU, KHÔNG theo thứ tự slide. Đọc hết bản gốc trước khi viết.

BỐ CỤC
- "# TÊN BÀI IN HOA", ngay dưới đúng 2 dòng: "- Học phần: …" và "- Giảng viên: …". Không ghi Bài/Nguồn/Phạm vi, không có Từ khóa, không có "Cách học".
- "## MỤC TIÊU": danh sách số thường lấy từ slide.
- Rồi các phần nội dung: "## I. TỔNG QUAN …", "## II. …" (số La Mã, IN HOA), mỗi mục tiêu hoặc mỗi loại kiến thức lớn một ##. Trong mỗi ## là "### 1.", "### 2." (reset theo ##). Tối đa ####, không nhảy cấp, chỉ một #.
- Bài Sinh lý: mỗi loại đi receptor → đường dẫn truyền → trung tâm → đặc điểm. Bài Giải phẫu: vùng → nhóm → từng cấu trúc (NU-BT-TK-CN, sờ nắn). Bài khác: định nghĩa → phân loại → chức năng → cơ chế → biểu hiện. Phần dùng chung cho nhiều loại gom vào một ## riêng đặt trước, phần sau trỏ lại ("xem III.2").
- Cuối bài: "## CÂU HỎI LƯỢNG GIÁ" (6–10 câu bám mục tiêu, ưu tiên câu so sánh, câu trình bày đường dẫn truyền/cơ chế) rồi "## TÓM TẮT" (5–8 dòng ý cốt lõi trong khung "> [!summary]", đây là khung duy nhất trong bài).
- Phần ngoài mục tiêu (slide có nhưng mục tiêu không yêu cầu) chỉ nhắc một dòng là không thuộc bài, không viết chi tiết.

HEADING
- Heading tự đủ nghĩa khi đứng một mình ("Receptor đau", không viết "Receptor").
- Mỗi ### ghi nguồn slide ngay sau tên, đúng đoạn này (đổi số slide): ### 1. Phân loại cảm giác ${SPAN}

NỘI DUNG
- Gộp theo ý, không theo slide: slide lặp/xây dần gộp thành một khối; bỏ slide trống, slide cảm ơn, slide giới thiệu giảng viên. Tuyệt đối không còn "## Slide N".
- Bỏ "Chữ trong hình" và mô tả hình; nhãn hình chỉ giữ khi là kiến thức, viết lại thành câu hoặc bảng.
- Mỗi bullet là câu có chủ ngữ + động từ. Bullet đầu dưới heading nhắc lại chủ thể của heading. In đậm chỉ thuật ngữ, con số chính.
- Sửa chính tả/OCR thẳng vào bài, không đánh dấu. Không dùng <u>, không dùng dòng "+ ".
- Bullet con thụt 4 dấu cách, không dòng trống giữa cha và con. Chuỗi bước (đường dẫn truyền, cơ chế) viết bằng danh sách số.
- Không làm mất fact, số liệu, ngoại lệ nào của slide trong phạm vi mục tiêu.

BẢNG SO SÁNH (bắt buộc khi có cặp/nhóm khái niệm song song hay thi: hai hệ dẫn truyền, các loại receptor, đau nhanh/đau chậm…): bảng ở cấp gốc, một dòng trống trước và sau bảng; một số liệu chỉ nằm ở bảng hoặc bullet, không lặp.

GHI CHÚ TRONG NGOẶC (không dùng khung callout): mọi thứ không phải nguyên ý slide là một dòng bullet riêng ngay dưới ý liên quan:
- "- (Bổ sung: …)": kiến thức ngoài slide, ghi nguồn nếu có (vd "theo Guyton"); slide chỉ có tiêu đề thì "- (Bổ sung (slide chỉ có tiêu đề): …)". Bổ sung vừa đủ để làm rõ ý trong mục tiêu, mỗi ý một dòng.
- "- (Cần kiểm tra: …)": số liệu mâu thuẫn giữa các slide hoặc với sách. Slide khác sách thì giữ slide và ghi dòng này.
- "- (Hay thi: …)": điểm phân biệt dễ ra thi.

KHOẢNG TRẮNG: giữa hai ## đúng 4 dòng trống, không dùng "---"; trước ### 1 dòng trống; trong một khối bullet không chèn dòng trống.

Soát trước khi trả: mọi mục tiêu đều có phần trả lời; mỗi ### có (Slide …); không còn "## Slide N", <u>, "+ ", "Chữ trong hình", callout (trừ Tóm tắt).${add}
Chỉ trả về nội dung Markdown của bài, không giải thích.

---
${source}`;
}

export function cardsPrompt(source) {
  return `Từ bài học Markdown đã chuẩn hoá dưới đây, soạn bộ thẻ lật (lý thuyết) cho MyHome.
Thứ tự: đi từ lý thuyết cơ bản rồi tăng dần.
1. Thẻ tổng quan: "Vùng X có những lớp/nhóm cơ nào?".
2. Mỗi nhóm một thẻ "… gồm những cơ nào?", liệt kê ĐỦ, mỗi cơ một dòng, tên trần, bỏ chữ "Cơ".
3. Mỗi cơ: "Cơ X, NU-BT-TK-CN?" (4 dòng - NU: / - BT: / - TK: / - CN:) và "Cơ X, sờ nắn?" nếu bài có cách sờ.
4. Thẻ tra chéo từ mục Tra chéo (ví dụ "Thần kinh đùi chi phối những cơ nào?").
5. Cuối cùng: thẻ so sánh, phối hợp, phân tích động tác.
Quy tắc: bám sát bài, không thêm ngoài bài; mặt trước ngắn, không kèm tiếng Anh; mặt sau chỉ có kiến thức, gạch đầu dòng "- …", mỗi ý một dòng; viết hoa chữ đầu mỗi mục; danh từ chính trước, chi tiết trong ngoặc; TK ghi tên dây + đoạn tuỷ trong ngoặc, không ghi chữ "TK" trong nội dung; không đưa "<u>", "+ ", mục "${NOTICE_HEADING}", đoạn <span>(Slide …)</span> hay dòng "(Cần kiểm tra: …)" vào thẻ; dòng "(Bổ sung: …)" được dùng như kiến thức của bài.
Chỉ trả về một mảng JSON: [{"front": "…", "back": "…"}, …], không giải thích.

---
${source}`;
}

// Claude hay bọc cả bài trong ```md … ```: bỏ lớp bọc ngoài cùng, giữ nguyên phần trong.
export const stripFence = text => String(text || '').trim().replace(/^```(?:markdown|md)?[ \t]*\n([\s\S]*?)\n```$/, '$1').trim();

// Mục "Cần lưu tâm" của bản chuẩn hoá → danh sách để anh tick.
export function noticeItems(markdown) {
  const [, section = ''] = String(markdown || '').split(new RegExp(`^##\\s+${NOTICE_HEADING}\\s*$`, 'm'));
  return section.split('\n#')[0].split('\n').map(line => line.match(/^\s*-\s*\[[ xX]?\]\s*(.+)$/)?.[1]?.trim()).filter(Boolean);
}

// Lời trả về của Claude có thể bọc trong ```json … ``` hoặc kèm câu chữ: lấy mảng JSON đầu tiên.
export function parseCards(text) {
  const raw = String(text || '');
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/)?.[1] ?? raw;
  const start = fenced.indexOf('['), end = fenced.lastIndexOf(']');
  if (start < 0 || end < start) throw new Error('Không thấy danh sách thẻ trong kết quả.');
  let items;
  try { items = JSON.parse(fenced.slice(start, end + 1)); } catch { throw new Error('Kết quả không đúng dạng danh sách thẻ.'); }
  if (!Array.isArray(items)) throw new Error('Kết quả không đúng dạng danh sách thẻ.');
  const cards = items
    .map(item => normalizeCard({ id: newId(), type: 'flip', front: String(item?.front || '').trim(), back: String(item?.back || '').trim() }))
    .filter(card => !validateCard(card));
  if (!cards.length) throw new Error('Không có thẻ hợp lệ nào.');
  return cards;
}
