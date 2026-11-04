// Soạn bài (Admin, app Mac): slide → md → md chuẩn hoá → thẻ lật. Ba chặng, dừng cho anh duyệt sau mỗi chặng.
// Không phụ thuộc Firebase/Tauri để kiểm thử được.
import { newId, normalizeCard, validateCard } from './anki-cards.js';
import { lessonLines } from './library-link.js';
import { safeName, sessionNotePath } from './obsidian-vault.js';

export const STAGES = [
  { id: 'extract', label: 'File → md', file: '1. Trích slide.md' },
  { id: 'normalize', label: 'Chuẩn hoá md', file: '2. Chuẩn hoá.md' },
  { id: 'cards', label: 'Md → thẻ lật', file: '' }
];
export const APP_ONLY = 'Chỉ sử dụng được ở app.';
export const NOTICE_HEADING = 'Cần lưu tâm';

// Bản md của từng chặng nằm cạnh ghi chú buổi, mỗi bài một thư mục.
export function lessonFolder(session, lessonTitle = '') {
  const base = sessionNotePath(session).replace(/\/[^/]+$/, '');
  const title = lessonLines(lessonTitle)[0] || '';
  return `${base}/Soạn bài${title ? ` - ${safeName(title)}` : ''}`;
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
const minutes = time => { const [h, m] = String(time || '').split(':').map(Number); return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : NaN; };
// Lịch HIU chỉ có giờ học, chưa có số tiết: ước theo tiết 45 phút (13:50–17:30 → 5 tiết, 07:30–09:00 → 2 tiết).
export const periodCount = (start, end) => { const span = minutes(end) - minutes(start); return span > 0 ? Math.max(1, Math.round(span / 45)) : 0; };
// Giờ bắt đầu + số tiết cạnh ngày buổi học: "13h50 (5t)", "7h (2t)".
export function sessionTimeLabel(start, end) {
  if (!/^\d{1,2}:\d{2}$/.test(String(start || ''))) return '';
  const [h, m] = start.split(':').map(Number);
  const periods = periodCount(start, end);
  return `${h}h${m ? String(m).padStart(2, '0') : ''}${periods ? ` (${periods}t)` : ''}`;
}
// Tên bài thường có sẵn "Thực hành. B1." ở đầu: bỏ đi vì dòng tên bài đã ghi buổi và loại.
export const bareLessonTitle = title => lessonLines(title)[0].replace(/^(?:(?:lý thuyết|thực hành|b\d+|lt\d*|th\d*)\s*[.:\-–]\s*)+/iu, '').trim();

// Tiêu đề form theo cách anh ghi bài: tên học phần / tên giảng viên / "B1 – LT1 (2 tiết): Cẳng chân".
export function lessonHeading({ courseName, lecturerName, number, tag, tagNumber, start, end, title }) {
  const kind = TAG_SHORT[tag] ? `${TAG_SHORT[tag]}${tagNumber || ''}` : '';
  const periods = periodCount(start, end);
  const head = [number ? `B${number}` : '', kind].filter(Boolean).join(' – ');
  const lesson = `${head}${periods ? ` (${periods} tiết)` : ''}`;
  const name = bareLessonTitle(title);
  return { course: courseName || '', lecturer: lecturerName || '', lesson: name ? `${lesson}${lesson ? ': ' : ''}${name}` : lesson };
}
const headingLines = heading => [heading.course, heading.lecturer, heading.lesson].filter(Boolean);

// DataLab đọc slide (cả chữ trong hình và chú thích hình); Claude chỉ sắp lại cho đúng yêu cầu, không thêm ý.
export function extractPrompt(source, heading) {
  const lines = headingLines(heading);
  return `Dưới đây là bản Markdown DataLab đọc từ slide bài giảng (${lines.join(' · ')}). Sắp lại thành bản md tiếng Việt:
- Mở đầu đúng ${lines.length} dòng sau, mỗi dòng một dòng riêng, không thêm mã học phần:
${lines.join('\n')}
- Đi đúng cấu trúc và thứ tự của slide. Mỗi slide một mục "## Slide N: <tiêu đề>".
- Không bịa, không thêm ý ngoài bản đọc. Không bỏ sót ý giảng nào, kể cả chữ nằm trong hình.
- Hình minh hoạ: ghi "Hình:" rồi làm rõ hình thể hiện gì và ý nghĩa của nó với bài, chỉ theo chú thích và chữ DataLab đọc được.
- Sửa lỗi chính tả/OCR nhưng không đổi nghĩa. Chỗ không chắc thì ghi "(cần kiểm tra)".
Chỉ trả về nội dung Markdown, không giải thích thêm.

---
${source}`;
}

export function normalizePrompt(source, extras = []) {
  const add = extras.length ? `\nAnh đã chọn bổ sung các mục sau, viết thêm vào đúng chỗ (ý mới đặt dưới ý cũ):\n${extras.map(item => `- ${item}`).join('\n')}\n` : '';
  return `Đây là bản Markdown trích từ slide bài giảng. Chuẩn hoá thành bài học để nắm được bài, trình bày kiểu sửa bài:
- Giữ nguyên ý gốc. Ý nào sửa hay làm rõ thì bọc phần thay đổi bằng <u>…</u>. Ý mới đặt ngay dưới ý liên quan, mở đầu bằng "+ ".
- Đề xuất thêm, bớt, làm rõ những nội dung cần học. Không đổi nghĩa học thuật.
- Bài có nhiều cơ thì thêm mục "## Tra chéo" gồm các bảng như: thần kinh nào chi phối những cơ nào, xương/mốc nào là nguyên uỷ hoặc bám tận của những cơ nào, động tác nào do những cơ nào.
- Cuối bài thêm mục "## ${NOTICE_HEADING}": mỗi dòng "- [ ] …" là một thứ bài có nhắc tới nhưng chưa giảng đủ (ví dụ có nhắc cơ delta mà chưa có NU-BT-TK-CN). Không tự viết phần đó vào bài.${add}
Chỉ trả về nội dung Markdown.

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
Quy tắc: bám sát bài, không thêm ngoài bài; mặt trước ngắn, không kèm tiếng Anh; mặt sau chỉ có kiến thức, gạch đầu dòng "- …", mỗi ý một dòng; viết hoa chữ đầu mỗi mục; danh từ chính trước, chi tiết trong ngoặc; TK ghi tên dây + đoạn tuỷ trong ngoặc, không ghi chữ "TK" trong nội dung; không đưa "<u>", "+ " hay mục "${NOTICE_HEADING}" vào thẻ.
Chỉ trả về một mảng JSON: [{"front": "…", "back": "…"}, …], không giải thích.

---
${source}`;
}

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
