// Soạn bài (Admin, app Mac): slide → md → md chuẩn hoá → thẻ lật. Ba chặng, dừng cho anh duyệt sau mỗi chặng.
// Không phụ thuộc Firebase/Tauri để kiểm thử được.
import { newId, normalizeCard, validateCard } from './anki-cards.js';
import { lessonLines, periodCount } from './library-link.js';
import { safeName, sessionNotePath } from './obsidian-vault.js';

export const STAGES = [
  { id: 'extract', label: 'File → md', file: '1. File → md.md' },
  { id: 'normalize', label: 'Chuẩn hoá md', file: '2. Chuẩn hoá md.md' },
  { id: 'cards', label: 'Md → Anki', file: '3. Md → Anki.md' },
  // File 4 do nút Chuẩn hoá tạo ngay sau file 2 (đánh số 4 để thư mục xếp 1, 2, 3, 4).
  { id: 'outline', label: 'Dàn ý & tổng kết', file: '4. Dàn ý & tổng kết.md' }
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

// Google Docs đọc Markdown kém (dòng thường bị dính vào gạch đầu dòng, khoảng trống lớn, (Slide N) to bằng tiêu đề):
// app tự đổi bản chuẩn hoá sang HTML rồi mới gửi lên Drive để Docs hiển thị giống trong Obsidian.
const htmlText = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const SLIDE_STYLE = 'font-size:8pt;font-style:italic;font-weight:normal;color:#9a9a9a';
function docInline(text) {
  const notes = [];
  // Đoạn <span>(Slide …)</span> của Obsidian → chữ nhỏ, nghiêng, xám.
  const raw = String(text).replace(/\s*<span[^>]*>([\s\S]*?)<\/span>/g, (_, inner) => { notes.push(inner.replace(/<[^>]+>/g, '')); return `\u0000${notes.length - 1}\u0000`; });
  return htmlText(raw)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/__(.+?)__/g, '<u>$1</u>')
    .replace(/~~(.+?)~~/g, '<s>$1</s>')
    .replace(/==(.+?)==/g, '<span style="background:#fff3a3">$1</span>')
    .replace(/(^|[^*\w])\*(?!\s)(.+?)\*(?!\w)/g, '$1<i>$2</i>')
    .replace(/\u0000(\d+)\u0000/g, (_, index) => `&nbsp;&nbsp;&nbsp;<span style="${SLIDE_STYLE}">${htmlText(notes[Number(index)])}</span>`);
}
// Liền mạch như trong md: đoạn và danh sách không có khoảng cách; chỉ tiêu đề có khoảng trống phía trên.
const HEADING_GAP = { 1: 0, 2: 4, 3: 10, 4: 6 };
const tableCells = line => line.trim().replace(/^\||\|$/g, '').split('|').map(cell => cell.trim());
export function docHtml(markdown) {
  const lines = String(markdown || '').replace(/\r/g, '').split('\n');
  const out = [];
  let list = '';
  const closeList = () => { if (list) { out.push(`</${list}>`); list = ''; } };
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!line.trim()) { closeList(); continue; }
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) { closeList(); const level = heading[1].length;
      // Mục lớn (##) cách mục trước đúng số dòng trống như trong md (skill để 4 dòng): chèn dòng trống thật.
      if (level === 2 && out.length) { let blank = 0; while (blank < index && !lines[index - 1 - blank].trim()) blank += 1; for (let n = 0; n < Math.min(blank, 4); n += 1) out.push('<p style="margin:0">&nbsp;</p>'); }
      out.push(`<h${level} style="margin:${HEADING_GAP[level] ?? 6}pt 0 2pt">${docInline(heading[2])}</h${level}>`); continue; }
    // Bảng: các dòng bắt đầu bằng "|"; dòng "|---|---|" chỉ để ngăn tiêu đề.
    if (/^\s*\|/.test(line)) {
      closeList();
      const rows = [];
      while (index < lines.length && /^\s*\|/.test(lines[index])) { rows.push(lines[index]); index += 1; }
      index -= 1;
      const body = rows.filter(row => !/^\s*\|?\s*:?-{2,}/.test(row));
      const hasHead = rows.length > 1 && /^\s*\|?\s*:?-{2,}/.test(rows[1]);
      out.push(`<table style="border-collapse:collapse">${body.map((row, at) => `<tr>${tableCells(row).map(cell => { const tag = hasHead && at === 0 ? 'th' : 'td'; return `<${tag} style="border:1px solid #bbb;padding:4px 8px;vertical-align:top">${docInline(cell)}</${tag}>`; }).join('')}</tr>`).join('')}</table>`);
      continue;
    }
    const bullet = line.match(/^\s*[-*+]\s+(.*)$/);
    const number = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (bullet || number) {
      const kind = bullet ? 'ul' : 'ol';
      if (list !== kind) { closeList(); out.push(`<${kind} style="margin:0;padding-left:24pt">`); list = kind; }
      out.push(`<li style="margin:0">${docInline((bullet || number)[1])}</li>`);
      continue;
    }
    closeList();
    out.push(`<p style="margin:0">${docInline(line)}</p>`);
  }
  closeList();
  return `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>${out.join('\n')}</body></html>`;
}
export const APP_ONLY = 'Chỉ sử dụng được ở app.';
export const NOTICE_HEADING = 'Cần lưu tâm';

// Bản md của từng chặng nằm cạnh ghi chú buổi. Tên thư mục không theo tên bài, để đổi tên bài vẫn mở lại được.
// Thư mục mang tên bài lấy theo MyHome (vd "B1 – LT1 (5 tiết) Cảm giác"); chưa có tên thì "Soạn bài".
export function lessonFolder(session, lessonIndex = 0, lessonName = '') {
  const base = sessionNotePath(session).replace(/\/[^/]+$/, '');
  if (String(lessonName).trim()) return `${base}/${safeName(lessonName)}`;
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

// Bộ thẻ ↔ file "3. Md → Anki" trong Obsidian: app nhớ (trên máy này) file thẻ của mỗi bộ khi mở Soạn bài,
// để khung sửa bộ thẻ có nút đồng bộ với Obsidian.
const DECK_FILE_KEY = deckId => `myhome-deck-obsidian:${deckId}`;
export function rememberDeckFile(deckId, file, storage = globalThis.localStorage) {
  try { if (deckId && file) storage.setItem(DECK_FILE_KEY(deckId), file); } catch { /* bỏ qua */ }
}
export function deckFile(deckId, storage = globalThis.localStorage) {
  try { return storage.getItem(DECK_FILE_KEY(deckId)) || ''; } catch { return ''; }
}
// Lấy thẻ từ Obsidian: thay các thẻ lật, giữ nguyên thẻ trắc nghiệm / che ảnh (Obsidian chỉ chứa thẻ lật).
export const mergeFlipCards = (current, fromVault) => [...fromVault, ...(current || []).filter(card => card.type !== 'flip')];
// Đẩy sang Obsidian: chỉ thẻ lật đang hiện; trả kèm số thẻ không ghi được (ẩn, trắc nghiệm, che ảnh).
export function flipCardsForVault(cards) {
  const list = (cards || []).filter(card => card.type === 'flip' && !card.hidden && String(card.front || '').trim() && String(card.back || '').trim());
  return { cards: list, skipped: (cards || []).length - list.length };
}
// Mã file Google Docs trong link (để biết icon Doc đã trỏ đúng Docs này chưa).
export const googleDocId = value => String(value || '').match(/\/document\/d\/([\w-]+)/)?.[1] || '';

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
// DataLab phân trang chèn dòng "{0}-----…" trước mỗi trang (đếm từ 0): đổi thành "[Slide N]" để chặng 2 ghi nguồn slide cạnh tiêu đề.
export const markSlides = text => String(text || '').replace(/^\{(\d+)\}-{10,}[ \t]*$/gm, (_, page) => `[Slide ${Number(page) + 1}]`);
export const extractMarkdown = (source, heading) => `${headingLines(heading).join('\n')}\n\n${markSlides(stripImageCaptions(source))}\n`;

// DataLab đôi khi vẫn chèn đoạn tiếng Anh mô tả hình dù đã gửi disable_image_captions (gặp ở B1 Neuron, 2026-11-07).
// Bỏ: chú thích được DataLab bọc <!-- -->, đoạn mở đầu kiểu "This diagram illustrates…", và các đoạn mô tả tiếng Anh nối tiếp ngay sau nó.
const CAPTION_START = /^(?:\([a-z]\)\s*)?(?:this is (?:an?|the)\s+|this\s+|the\s+|an?\s+)?(?:[\w-]+\s+){0,3}?(?:diagram|image|figure|illustration|photo(?:graph)?|picture|drawing|schematic|infographic|chart|graph|rendering|micrograph|cartoon|screenshot)s?\b[^\n]*?\b(?:is|are|shows?|showing|illustrat\w*|depict\w*|display\w*|present\w*|contain\w*|feature\w*|consists?|represent\w*|classif\w*|of|with)\b/i;
const CAPTION_FOLLOW = /\b(?:is|are) (?:shown|labeled|depicted|visible|highlighted|indicated)\b|\barrows? (?:point|indicate)|^labels?\b|\blabels? (?:include|indicate|identify)|^(?:an?|the) (?:inset|magnified|detailed|sagittal|cross[- ]section)/i;
const VIETNAMESE = /[ăâđêôơưàảãáạằẳẵắặầẩẫấậèẻẽéẹềểễếệìỉĩíịòỏõóọồổỗốộờởỡớợùủũúụừửữứựỳỷỹýỵ]/i;
const plain = block => block.replace(/[*_`#>]/g, '').trim();
export function stripImageCaptions(source) {
  const text = String(source || '').replace(/<!--[\s\S]*?-->/g, '');
  const out = [];
  let inCaption = false;
  for (const block of text.split(/\n{2,}/)) {
    const line = plain(block);
    if (line.length >= 40 && CAPTION_START.test(line)) { inCaption = line.endsWith(':') ? 'list' : true; continue; }
    // Chú thích kết thúc bằng ":" thường kèm danh sách nhãn tiếng Anh lấy từ hình: bỏ luôn nếu không có chữ tiếng Việt.
    if (inCaption === 'list' && /^\s*(?:[-*+]|\d+[.)])\s/.test(block) && !VIETNAMESE.test(line)) continue;
    // Sau một chú thích: bỏ tiếp câu mô tả tiếng Anh ("Orange arrows point…", "Labels: …") và tiêu đề đậm tiếng Anh kết thúc bằng ":".
    if (inCaption && !VIETNAMESE.test(line) && (CAPTION_FOLLOW.test(line) || /^\*\*[^*\n]+:\*\*$/.test(block.trim()))) continue;
    inCaption = false;
    out.push(block);
  }
  return out.join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
}

// Chặng 2 chạy skill "chuẩn hoá md": file SKILL.md nằm trong kho Obsidian (anh đọc, sửa trực tiếp), app gửi nguyên skill kèm bản md.
export const NORMALIZE_SKILL = '_Skill/chuan-hoa-md/SKILL.md';
export const skillBody = text => String(text || '').replace(/^---\n[\s\S]*?\n---\n/, '').trim();
// Ghi thời gian soạn ngay dưới dòng Giảng viên (app ghi, không nhờ Claude) để biết file làm lúc nào.
export function stampTime(markdown, date = new Date()) {
  const pad = value => String(value).padStart(2, '0');
  const line = `- Thời gian soạn: ${pad(date.getHours())}:${pad(date.getMinutes())} ${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`;
  const lines = String(markdown || '').split('\n').filter(text => !/^- Thời gian soạn:/.test(text));
  const at = lines.findIndex(text => /^-\s*Giảng viên:/.test(text));
  const head = at >= 0 ? at : lines.findIndex(text => /^# /.test(text));
  lines.splice(head + 1, 0, line);
  return lines.join('\n');
}
export function normalizePrompt(skill, source, extras = []) {
  const add = extras.length ? `\n\nAnh đã chọn bổ sung các mục sau vào bài đã chuẩn hoá bên dưới (mỗi ý một dòng "- (Bổ sung: …)" ngay dưới ý liên quan), giữ nguyên phần còn lại:\n${extras.map(item => `- ${item}`).join('\n')}` : '';
  return `Làm theo đúng skill dưới đây. Lần này chỉ viết file "2. Chuẩn hoá md" (file dàn ý làm ở bước sau, chưa viết).\n\n<skill name="chuan-hoa-md">\n${skillBody(skill)}\n</skill>${add}\n\nBản md cần chuẩn hoá:\n\n---\n${source}`;
}
// Bước 2 của nút Chuẩn hoá: từ bản chuẩn hoá viết file "4. Dàn ý & tổng kết" theo phần "File dàn ý" của skill.
export function outlinePrompt(skill, normalized) {
  return `Làm theo đúng skill dưới đây. Lần này chỉ viết file "4. Dàn ý & tổng kết" (theo phần "File dàn ý" của skill) từ bài đã chuẩn hoá bên dưới. Link phải ghi đúng tên tiêu đề có trong bài đã chuẩn hoá.\n\n<skill name="chuan-hoa-md">\n${skillBody(skill)}\n</skill>\n\nBài đã chuẩn hoá (file "2. Chuẩn hoá md"):\n\n---\n${normalized}`;
}

// Link trong file dàn ý trỏ tới mục chính bên file chuẩn hoá: [[đường dẫn file 2#I. Mục|Nhãn]] (ý con không link).
// Claude có thể ghi sai chữ tiêu đề: app đối chiếu với tiêu đề thật, sửa lại cho đúng; không tìm thấy thì để chữ thường (không link hỏng).
const headingKey = text => String(text || '').normalize('NFC').replace(/<[^>]+>[^<]*<\/[^>]+>/g, '').replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const bareHeading = text => headingKey(text).replace(/^(?:[ivxlcdm]+|\d+|[a-zđ])[.)]\s+/i, '');
// Obsidian không cho các kí tự # | ^ : [ ] trong link tới tiêu đề: thay bằng khoảng trắng như Obsidian tự làm.
const linkSafe = text => String(text).replace(/<[^>]+>[^<]*<\/[^>]+>/g, '').replace(/[#|^:\[\]]/g, ' ').replace(/\s+/g, ' ').trim();
// Tiêu đề của bài chuẩn hoá kèm tiêu đề cha (mục chính chứa nó). Dòng "# Tên bài" đầu file không tính, trừ khi bài dùng "#" cho các mục chính.
export function documentHeadings(markdown) {
  const all = [];
  for (const line of String(markdown || '').split('\n')) {
    const match = line.match(/^(#{1,4})\s+(.*\S)\s*$/);
    if (match) all.push({ level: match[1].length, text: linkSafe(match[2]) });
  }
  const useTop = all.filter(item => item.level === 1).length > 1;
  const list = [];
  const stack = [];
  for (const item of all.filter(entry => useTop || entry.level > 1)) {
    while (stack.length && stack[stack.length - 1].level >= item.level) stack.pop();
    list.push({ ...item, parent: stack[stack.length - 1] || null });
    stack.push(list[list.length - 1]);
  }
  return list;
}
export function fixOutlineLinks(outline, normalized, target) {
  const headings = documentHeadings(normalized);
  let kept = 0, fixed = 0, dropped = 0, plain = 0;
  const text = String(outline || '').replace(/\[\[([^\]|#]*)((?:#[^\]|]*)?)(?:\|([^\]]*))?\]\]/g, (whole, file, sub, label) => {
    const parts = sub.split('#').map(part => part.trim()).filter(Boolean);
    if (!parts.length) return whole; // link tới file khác, không phải tiêu đề: giữ nguyên
    const shown = (label || parts[parts.length - 1]).trim();
    const last = headingKey(linkSafe(parts[parts.length - 1]));
    const parentKey = parts.length > 1 ? headingKey(linkSafe(parts[parts.length - 2])) : '';
    let found = headings.filter(item => headingKey(item.text) === last);
    if (found.length > 1 && parentKey) found = found.filter(item => item.parent && headingKey(item.parent.text) === parentKey).concat(found).slice(0, 1);
    let hit = found[0];
    if (!hit) { const want = bareHeading(shown) || bareHeading(last); hit = headings.find(item => bareHeading(item.text) === want); }
    if (!hit) { dropped += 1; return shown; }
    // Anh chỉ muốn link ở ý lớn (mục chính I, II…); ý con (tiêu đề có mục cha) để chữ thường cho đỡ rối.
    if (hit.parent) { plain += 1; return shown; }
    const link = `[[${target}#${hit.parent ? `${hit.parent.text}#` : ''}${hit.text}|${shown}]]`;
    if (link === whole) kept += 1; else fixed += 1;
    return link;
  });
  return { text, kept, fixed, dropped, plain };
}

export const CARDS_SKILL = '_Skill/soan-the-anki/SKILL.md';
// Quy tắc soạn thẻ dự phòng khi kho chưa có skill soan-the-anki (bình thường app đọc skill trong kho, anh sửa ở Obsidian).
const CARDS_RULES = `Thứ tự: đi từ lý thuyết cơ bản rồi tăng dần.
1. Thẻ tổng quan: "Vùng X có những lớp/nhóm cơ nào?".
2. Mỗi nhóm một thẻ "… gồm những cơ nào?", liệt kê ĐỦ, mỗi cơ một dòng, tên trần, bỏ chữ "Cơ".
3. Mỗi cơ: "Cơ X, NU-BT-TK-CN?" (4 dòng - NU: / - BT: / - TK: / - CN:) và "Cơ X, sờ nắn?" nếu bài có cách sờ.
4. Thẻ tra chéo từ mục Tra chéo (ví dụ "Thần kinh đùi chi phối những cơ nào?").
5. Cuối cùng: thẻ so sánh, phối hợp, phân tích động tác.
Câu hỏi phải rõ ràng: KHÔNG dùng dạng chung chung "X là gì?"; ghi tên khái niệm rồi nêu khung các ý cần nhớ, khớp đúng mặt sau, như "Cơ X, NU-BT-TK-CN?" (ví dụ "Hệ thần kinh: cấu tạo từ gì, sắp xếp ra sao, vai trò?", "Điện thế nghỉ: định nghĩa, giá trị?"). Viết "neuron", không viết "nơron".
Quy tắc: bám sát bài, không thêm ngoài bài; mặt trước ngắn, không kèm tiếng Anh; mặt sau chỉ có kiến thức, gạch đầu dòng "- …", mỗi ý một dòng; viết hoa chữ đầu mỗi mục; danh từ chính trước, chi tiết trong ngoặc; TK ghi tên dây + đoạn tuỷ trong ngoặc, không ghi chữ "TK" trong nội dung; không đưa "<u>", "+ ", đoạn <span>(Slide …)</span> hay dòng "(Cần kiểm tra: …)" vào thẻ; dòng "(Bổ sung: …)" được dùng như kiến thức của bài.`;

// Chặng 3 đọc file dàn ý trước (khung, thứ tự từ tổng quát đến chi tiết), rồi mới tới bản chuẩn hoá (nội dung).
export function cardsPrompt(source, outline = '', skill = '') {
  const frame = String(outline || '').trim() ? `Đọc file "4. Dàn ý & tổng kết" trước: đó là khung của bài. Thẻ đi theo đúng thứ tự dàn ý, từ tổng quát (phần, mục) đến chi tiết (mục con); nội dung thẻ lấy từ bài đã chuẩn hoá ở sau.

<dan-y>
${String(outline).replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, '$1')}
</dan-y>

` : '';
  const rules = String(skill || '').trim() ? `Làm theo đúng skill dưới đây.

<skill name="soan-the-anki">
${skillBody(skill)}
</skill>` : CARDS_RULES;
  return `${frame}Từ bài học Markdown đã chuẩn hoá dưới đây, soạn bộ thẻ lật (lý thuyết) cho MyHome.
${rules}
Không đưa mục "${NOTICE_HEADING}" vào thẻ.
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
