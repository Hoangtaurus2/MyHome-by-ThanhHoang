// Soạn bài (Admin, app Mac): slide → md → md chuẩn hoá → thẻ lật. Ba chặng, dừng cho anh duyệt sau mỗi chặng.
// Không phụ thuộc Firebase/Tauri để kiểm thử được.
import { MCQ_CHOICES, newId, normalizeCard, validateCard } from './anki-cards.js';
import { aidDocId, cardHash } from './card-guide.js';
import { splitNumbered } from './anki-view.js';
import { cardLanguage } from './card-tools.js';
import { lessonLines, periodCount } from './library-link.js';
import { safeName, semesterFolder, sessionNotePath } from './obsidian-vault.js';

// 0.6.77: ba bước Nội dung → Chuẩn hoá → Bộ câu hỏi (bỏ hẳn bước Tổng quan; trước đó: Nội dung → Chuẩn hoá → Dàn ý → Bộ câu hỏi). Mỗi bước là một file md trong Obsidian
// (số đầu tên file theo đúng thứ tự bước) và một Google Docs riêng để xem online. "old" là tên file trước 0.5.96, app tự đổi tên.
// Bộ câu hỏi (0.6.3) thay bước Flashcard soạn cả bài: anh chọn từng đoạn, bôi đen ý chính rồi mới tạo câu hỏi.
// File "4. Flashcard" cũ giữ nguyên (khung sửa bộ thẻ vẫn đồng bộ được với nó), không đổi tên sang file mới.
export const STAGES = [
  { id: 'extract', label: 'Nội dung', file: '1. Nội dung.md', old: '1. File → md.md' },
  { id: 'normalize', label: 'Chuẩn hoá', file: '2. Chuẩn hoá.md', old: '2. Chuẩn hoá md.md' },
  { id: 'cards', label: 'Câu hỏi', file: '4. Bộ câu hỏi.md', old: '' } // 0.7.2: tên bước "Câu hỏi" (file giữ tên cũ)
];
export const FLASHCARD_FILE = '4. Flashcard.md';
// 0.7.50 (anh chốt): câu hỏi đang soạn/kiểm là một ngăn dữ liệu riêng của bước Câu hỏi, lưu thành file trong thư mục bài (.soan-bai) như Nội dung, Chuẩn hoá.
//   App chỉ ghi được file .md trong kho, nên dữ liệu JSON nằm trong một khối ```json của file md (anh không cần sửa tay).
export const QUESTION_DRAFT_FILE = '4. Câu hỏi đang soạn.md';
export const draftFileText = data => `# Câu hỏi đang soạn\n\nApp MyHome tự ghi file này (bước Câu hỏi của Soạn bài): các câu chưa đăng vào bộ thẻ. Anh sửa câu trong app, không sửa tay ở đây.\n\n\`\`\`json\n${JSON.stringify(data, null, 1)}\n\`\`\`\n`;
export function draftFileData(text) {
  const raw = String(text || '');
  const start = raw.indexOf('```json\n'), end = raw.lastIndexOf('\n```');
  if (start < 0 || end <= start) return null;
  return JSON.parse(raw.slice(start + 8, end));
}
const FLASHCARD_OLD = '3. Md → Anki.md';
// File Tổng quan (trước là Dàn ý) của bài cũ: không xoá, chỉ đổi tên để anh tự xem / xoá (0.6.77).
export const OUTLINE_FILES = ['3. Dàn ý.md', '4. Dàn ý & tổng kết.md'];
// Nút Soạn bài chỉ chạy tới Chuẩn hoá; Bộ câu hỏi anh tự làm từng đoạn.
export const AUTO_STAGES = STAGES.filter(stage => stage.id !== 'cards');
export const stageIndex = id => STAGES.findIndex(stage => stage.id === id);
// Model Claude cho bước Chuẩn hoá, Bộ câu hỏi (bước 1 anh tự Nhập/Dán md). App chỉ nhận đúng các id này.
export const MODELS = [
  { id: 'claude-opus-5-6', label: 'Opus 5.6', power: 'Mạnh nhất', speed: 'Chậm nhất, tốn hạn mức nhất', hint: 'Chuẩn hoá: bài khó, nhiều thuật ngữ, cần sắp xếp lại kỹ.' },
  { id: 'claude-sonnet-5-6', label: 'Sonnet 5.6', power: 'Mạnh', speed: 'Nhanh vừa, tốn vừa', hint: 'Bộ câu hỏi.' },
  { id: 'claude-haiku-5-5', label: 'Haiku 5.5', power: 'Nhẹ', speed: 'Nhanh nhất, rẻ nhất', hint: 'Bài ngắn, việc đơn giản. Soạn thẻ dễ sót ý.' }
];
export const DEFAULT_MODEL = 'claude-sonnet-5-6';
// Anh chốt 2026-11-25: Chuẩn hoá dùng Opus, các bước còn lại dùng Sonnet.
export const STAGE_MODELS = { normalize: 'claude-opus-5-6', cards: 'claude-sonnet-5-6' };
export const stageModel = (stageId, saved) => modelFor(saved || STAGE_MODELS[stageId]).id;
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
// Google Docs không hiểu LaTeX: đổi công thức $…$ sang chữ thường + chỉ số trên/dưới (app và Obsidian vẫn tự vẽ $…$ nên file md giữ nguyên).
const TEX_SYMBOLS = { rightarrow: '→', to: '→', leftarrow: '←', leftrightarrow: '↔', Rightarrow: '⇒', Leftarrow: '⇐', Leftrightarrow: '⇔', uparrow: '↑', downarrow: '↓', longrightarrow: '⟶',
  times: '×', cdot: '·', div: '÷', pm: '±', mp: '∓', le: '≤', leq: '≤', ge: '≥', geq: '≥', neq: '≠', ne: '≠', approx: '≈', sim: '~', equiv: '≡', infty: '∞', circ: '°', degree: '°',
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', Delta: 'Δ', epsilon: 'ε', theta: 'θ', lambda: 'λ', mu: 'μ', pi: 'π', rho: 'ρ', sigma: 'σ', Sigma: 'Σ', tau: 'τ', phi: 'φ', omega: 'ω', Omega: 'Ω',
  sum: '∑', sqrt: '√', partial: '∂', ldots: '…', cdots: '⋯', dots: '…', percent: '%', '%': '%', ',': ' ', ';': ' ', ' ': ' ', quad: ' ', qquad: '  ', '{': '{', '}': '}', '_': '_', '#': '#', '&': '&' };
function texGroup(source, at) {
  // Lấy một nhóm {…} (hoặc một kí tự) bắt đầu ở vị trí at; trả [nội dung, vị trí sau nhóm].
  if (source[at] !== '{') return source[at] === '\\' ? (() => { const m = source.slice(at).match(/^\\([A-Za-z]+|.)/); return [m[0], at + m[0].length]; })() : [source[at] || '', at + 1];
  let depth = 0;
  for (let index = at; index < source.length; index += 1) {
    if (source[index] === '{') depth += 1;
    else if (source[index] === '}' && --depth === 0) return [source.slice(at + 1, index), index + 1];
  }
  return [source.slice(at + 1), source.length];
}
export function texHtml(source) {
  const tex = String(source || '');
  let out = '';
  for (let at = 0; at < tex.length;) {
    const char = tex[at];
    if (char === '^' || char === '_') {
      const [inner, next] = texGroup(tex, at + 1);
      const body = texHtml(inner);
      out += char === '^' && (body === '°' || inner.trim() === '\\circ') ? '°' : `<${char === '^' ? 'sup' : 'sub'}>${body}</${char === '^' ? 'sup' : 'sub'}>`;
      at = next; continue;
    }
    if (char === '{' || char === '}') { at += 1; continue; }
    if (char === '\\') {
      const name = tex.slice(at + 1).match(/^([A-Za-z]+|.)/)?.[1] || '';
      at += 1 + name.length;
      if (name === 'frac' || name === 'dfrac' || name === 'tfrac') {
        const [top, mid] = texGroup(tex, at); const [bottom, end] = texGroup(tex, mid);
        const wrap = value => (/^[\w.,°]+$/u.test(value) ? value : `(${value})`);
        out += `${wrap(texHtml(top))}/${wrap(texHtml(bottom))}`; at = end; continue;
      }
      if (['text', 'mathrm', 'textrm', 'mathbf', 'textbf', 'mathit', 'operatorname', 'mbox'].includes(name)) {
        const [inner, next] = texGroup(tex, at);
        const body = /^(text|mbox|textrm)$/.test(name) ? htmlText(inner) : texHtml(inner);
        out += name.includes('bf') ? `<b>${body}</b>` : body; at = next; continue;
      }
      if (name === 'sqrt') { const [inner, next] = texGroup(tex, at); out += `√${/^\w+$/u.test(inner) ? texHtml(inner) : `(${texHtml(inner)})`}`; at = next; continue; }
      if (name === 'left' || name === 'right') continue;
      out += htmlText(TEX_SYMBOLS[name] ?? name);
      continue;
    }
    out += htmlText(char === '~' ? ' ' : char);
    at += 1;
  }
  return out.replace(/\s{2,}/g, ' ');
}
const MATH = /\$\$([\s\S]+?)\$\$|\$(?!\s)([^$\n]+?)(?<!\s)\$/g;
function docInline(text) {
  const notes = [];
  const maths = [];
  text = String(text).replace(MATH, (_, block, inline) => { maths.push(texHtml((block ?? inline).trim())); return `\u0001${maths.length - 1}\u0001`; });
  // Đoạn <span>(Slide …)</span> của Obsidian → chữ nhỏ, nghiêng, xám.
  const raw = String(text).replace(/\s*<span[^>]*>([\s\S]*?)<\/span>/g, (_, inner) => { notes.push(inner.replace(/<[^>]+>/g, '')); return `\u0000${notes.length - 1}\u0000`; })
    .replace(/<font\b[^>]*>/gi, '\u0002').replace(/<\/font>/gi, '\u0003'); // chữ đỏ (0.6.91) giữ màu trong Docs
  return htmlText(raw)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/__(.+?)__/g, '<u>$1</u>')
    .replace(/~~(.+?)~~/g, '<s>$1</s>')
    .replace(/==(.+?)==/g, '<span style="background:#fff3a3">$1</span>')
    .replace(/(^|[^*\w])\*(?!\s)(.+?)\*(?!\w)/g, '$1<i>$2</i>')
    .replace(/\u0000(\d+)\u0000/g, (_, index) => `&nbsp;&nbsp;&nbsp;<span style="${SLIDE_STYLE}">${htmlText(notes[Number(index)])}</span>`)
    .replace(/\u0001(\d+)\u0001/g, (_, index) => maths[Number(index)])
    .replace(/\u0002/g, '<span style="color:#c0392b">').replace(/\u0003/g, '</span>');
}
// 0.7.0 (anh chốt): Google Docs trông giống khung Chuẩn hoá trong app — font Inter, chương (##) màu nâu, mục (### trở xuống) bỏ số/chữ đầu,
//   danh sách lồng đúng cấp theo thụt lề md, 3 dòng Học phần / Giảng viên / Thời gian soạn chữ nhỏ xám, khoảng cách bằng lề (không chèn dòng trống).
// Đổi cách dựng Docs thì tăng số này: Docs của mọi bài tự dựng lại ở lần app mở tới (ensureLessonDoc).
export const DOC_FORMAT = 2;
const DOC_FONT = "font-family:Inter,Arial,sans-serif;line-height:1.15";
const DOC_HEADING = {
  1: 'font-size:20pt;font-weight:700;color:#252722;margin:0 0 6pt',
  2: 'font-size:16pt;font-weight:700;color:#ae6248;margin:18pt 0 6pt',
  3: 'font-size:13pt;font-weight:700;color:#252722;margin:12pt 0 4pt',
  4: 'font-size:11.5pt;font-weight:700;color:#6a5a4e;margin:10pt 0 3pt'
};
const DOC_TEXT = `${DOC_FONT};font-size:11pt;color:#252722`;
const DOC_P = `${DOC_TEXT};margin:0 0 6pt`;
const DOC_LI = `${DOC_TEXT};margin:0 0 2pt`;
const DOC_META = `${DOC_FONT};font-size:10pt;color:#77776f;margin:0`;
const DOC_META_LINE = /^\s*(?:[-*+]\s+)?((?:\*\*)?(?:Học phần|Giảng viên|Thời gian soạn|Tài liệu)(?:\*\*)?\s*:.*)$/;
const DOC_ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const tableCells = line => line.trim().replace(/^\|/, '').replace(/(^|[^\\])\|$/, '$1').split(/(?<!\\)\|/).map(cell => cell.trim()); // \| là chữ trong ô (0.7.10)
export function docHtml(markdown) {
  // Docs không hiểu link Obsidian [[đích|nhãn]] và ghi chú ẩn <!-- -->: chỉ giữ chữ.
  const clean = String(markdown || '').replace(/<!--[\s\S]*?-->/g, '').replace(/\[\[([^\]|]*)(?:\|([^\]]*))?\]\]/g, (_, target, label) => label || target.split('/').pop().replace(/#/g, ' › '));
  const lines = clean.replace(/\r/g, '').split('\n');
  const out = [];
  const stack = []; // danh sách đang mở: { kind, indent }
  const closeTo = indent => { while (stack.length && stack[stack.length - 1].indent >= indent) out.push(`</li></${stack.pop().kind}>`); };
  let afterMeta = false; // hết các dòng thông tin đầu bài thì chừa một khoảng trước nội dung
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (afterMeta && line.trim() && !DOC_META_LINE.test(line)) { out.push(`<p style="${DOC_META};font-size:6pt">&nbsp;</p>`); afterMeta = false; }
    if (!line.trim()) { // dòng trống giữa hai gạch đầu không cắt danh sách (để lồng đúng cấp)
      let next = index + 1;
      while (next < lines.length && !lines[next].trim()) next += 1;
      if (!(stack.length && DOC_ITEM.test(lines[next] || '') && !DOC_META_LINE.test(lines[next] || ''))) closeTo(0);
      continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      closeTo(0);
      const level = Math.min(heading[1].length, 4);
      // Như app: mục trong chủ đề (### trở xuống) bỏ "A.", "1.", "1.1." đầu (file Obsidian giữ nguyên).
      const text = heading[1].length >= 3 ? heading[2].replace(/^(?:[A-Za-zĐđ]|\d+(?:\.\d+)*)[.)]\s+/, '') : heading[2];
      out.push(`<h${level} style="${DOC_FONT};${DOC_HEADING[level]}">${docInline(text)}</h${level}>`);
      continue;
    }
    // Bảng: các dòng bắt đầu bằng "|"; dòng "|---|---|" chỉ để ngăn tiêu đề.
    if (/^\s*\|/.test(line)) {
      closeTo(0);
      const rows = [];
      while (index < lines.length && /^\s*\|/.test(lines[index])) { rows.push(lines[index]); index += 1; }
      index -= 1;
      const body = rows.filter(row => !/^\s*\|?\s*:?-{2,}/.test(row));
      const hasHead = rows.length > 1 && /^\s*\|?\s*:?-{2,}/.test(rows[1]);
      out.push(`<table style="border-collapse:collapse;margin:4pt 0 8pt">${body.map((row, at) => `<tr>${tableCells(row).map(cell => { const tag = hasHead && at === 0 ? 'th' : 'td'; return `<${tag} style="${DOC_FONT};font-size:10.5pt;border:1px solid #bbb;padding:4px 8px;vertical-align:top${tag === 'th' ? ';background:#f3f1ea' : ''}">${cell.split(/<br\s*\/?>/i).map(part => docInline(part.replace(/\\\|/g, '|'))).join('<br>')}</${tag}>`; }).join('')}</tr>`).join('')}</table>`);
      continue;
    }
    // Dòng thông tin đầu bài: chữ nhỏ xám, không chấm đầu dòng.
    const meta = line.match(DOC_META_LINE);
    if (meta) { closeTo(0); out.push(`<p style="${DOC_META}">${docInline(meta[1])}</p>`); afterMeta = true; continue; }
    const item = line.match(DOC_ITEM);
    if (item) {
      const indent = item[1].replace(/\t/g, '    ').length;
      const kind = /\d/.test(item[2]) ? 'ol' : 'ul';
      const top = stack[stack.length - 1];
      if (top && top.indent > indent) closeTo(indent + 1);
      const same = stack[stack.length - 1];
      if (same && same.indent === indent && same.kind === kind) out.push('</li>');
      else {
        if (same && same.indent === indent) out.push(`</li></${stack.pop().kind}>`);
        out.push(`<${kind} style="margin:0 0 4pt;padding-left:22pt"${kind === 'ol' ? ` start="${parseInt(item[2], 10)}"` : ''}>`);
        stack.push({ kind, indent });
      }
      out.push(`<li style="${DOC_LI}">${docInline(item[3])}`);
      continue;
    }
    closeTo(0);
    out.push(`<p style="${DOC_P}">${docInline(line.trim())}</p>`);
  }
  closeTo(0);
  return `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body style="${DOC_TEXT}">${out.join('')}</body></html>`;
}
export const APP_ONLY = 'Chỉ sử dụng được ở app.';
export const NOTICE_HEADING = 'Cần lưu tâm';

// Bản md của từng chặng nằm cạnh ghi chú buổi. Tên thư mục không theo tên bài, để đổi tên bài vẫn mở lại được.
// Thư mục mang tên bài lấy theo MyHome (vd "B1 – LT1 (5 tiết) Cảm giác"); chưa có tên thì "Soạn bài".
// Obsidian chỉ để đọc Dàn ý (0.6.64, anh chốt): mỗi bài là MỘT file Dàn ý mang tên bài, nằm ngay trong thư mục giảng viên/tài liệu,
// vd …/Học kì V/Chẩn đoán hình ảnh/Tài liệu chuẩn đoán hình ảnh 2026/B1 1. Đại cương.md.
// Nội dung, Chuẩn hoá, Bộ câu hỏi (Soạn bài vẫn cần) nằm trong thư mục ẩn ".soan-bai/<cùng đường đi>/<bài>/": Obsidian không hiện, Drive vẫn đồng bộ.
export const WORK_ROOT = '.soan-bai';
const lecturerDir = session => sessionNotePath(session).replace(/\/Docs\/[^/]+\/[^/]+$/, '');
export function lessonFolder(session, lessonIndex = 0, lessonName = '') {
  if (!String(lessonName).trim()) return oldLessonFolder(session, lessonIndex);
  return `${WORK_ROOT}/${lecturerDir(session)}/${safeName(lessonName)}`;
}
// Chỗ của 0.6.62–0.6.63: thư mục bài thấy được trong Obsidian (chứa cả 4 file). Để chuyển bài sang chỗ mới.
export const midLessonFolder = (session, lessonName = '') => (String(lessonName).trim() ? `${lecturerDir(session)}/${safeName(lessonName)}` : '');
// Chỗ cũ (trước 0.6.62): trong thư mục buổi. Vẫn dùng làm mã của bài (Docs, thời gian, câu hỏi nhớ trên máy) để không tạo Docs trùng.
export function oldLessonFolder(session, lessonIndex = 0, lessonName = '') {
  const base = sessionNotePath(session).replace(/\/[^/]+$/, '');
  if (String(lessonName).trim()) return `${base}/${safeName(lessonName)}`;
  return `${base}/Soạn bài${lessonIndex > 0 ? ` - Bài ${lessonIndex + 1}` : ''}`;
}

// Bước Flashcard lưu thẻ ra md để xem trong Obsidian và mở lại được: mỗi thẻ "## mặt trước" rồi mặt sau.
export const cardsToMarkdown = cards => `${cards.map(card => `## ${card.front.replace(/\n+/g, ' ')}\n\n${card.back}`).join('\n\n')}\n`;
export function cardsFromMarkdown(markdown) {
  const blocks = String(markdown || '').split(/^## /m).slice(1);
  return blocks.map(block => { const [front, ...rest] = block.split('\n'); return { front: front.trim(), back: rest.join('\n').trim() }; })
    .filter(card => card.front && card.back)
    .map(card => normalizeCard({ id: newId(), type: 'flip', ...card }));
}
// File thấy được trong Obsidian "<thư mục giảng viên>/<bài>.md" là bài Chuẩn hoá (0.6.77; trước đó là Tổng quan / Dàn ý);
// Nội dung và Bộ câu hỏi nằm trong thư mục ẩn.
const visibleFile = folder => (String(folder).startsWith(`${WORK_ROOT}/`) ? `${folder.slice(WORK_ROOT.length + 1)}.md` : '');
export const stageFile = (folder, stageId) => (stageId === 'normalize' && visibleFile(folder)) || `${folder}/${STAGES.find(stage => stage.id === stageId).file}`;
// Chỗ cất file Tổng quan cũ khi Chuẩn hoá ra thay: "<bài> (Tổng quan cũ).md" cạnh file bài.
export const oldOverviewFile = folder => (visibleFile(folder) ? visibleFile(folder).replace(/\.md$/, ' (Tổng quan cũ).md') : `${folder}/3. Tổng quan (cũ).md`);
// Bài soạn trước 0.6.77: file thấy được là Tổng quan, Chuẩn hoá còn trong thư mục ẩn. Trả các lần đổi tên cần làm (theo thứ tự).
export function overviewMoves(folder) {
  const shown = visibleFile(folder);
  if (!shown) return [];
  return [[shown, oldOverviewFile(folder)], [`${folder}/2. Chuẩn hoá.md`, shown]];
}
// Soạn lại theo slide mới (0.6.81): cất file Nội dung + Chuẩn hoá cũ vào thư mục ẩn "<bài>/Bản cũ HHhMM dd.mm.yyyy/" (không xoá),
//   để bước 1 trống, anh Nhập nội dung slide mới rồi bấm Soạn bài. Trả các lần đổi tên [từ, tới].
export function redoMoves(folder, date = new Date()) {
  const pad = value => String(value).padStart(2, '0');
  const backup = `${folder}/Bản cũ ${pad(date.getHours())}h${pad(date.getMinutes())} ${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`;
  return AUTO_STAGES.map(stage => [stageFile(folder, stage.id), `${backup}/${stage.file}`]);
}
// Dàn ý không còn link sang Chuẩn hoá (file đó đã ẩn, link sẽ hỏng): [[đích|nhãn]] → nhãn.
export const plainLinks = text => String(text || '').replace(/\[\[([^\]|]*)(?:\|([^\]]*))?\]\]/g, (_, target, label) => label || target.split('/').pop().split('#').pop());
export const oldStageFile = (folder, stageId) => { const old = STAGES.find(stage => stage.id === stageId).old; return old ? `${folder}/${old}` : ''; };
export const flashcardFile = folder => `${folder}/${FLASHCARD_FILE}`;
export const oldFlashcardFile = folder => `${folder}/${FLASHCARD_OLD}`;
// Link [[…/2. Chuẩn hoá md#…]] trong file cũ → tên file mới (đổi tên file ngoài Obsidian thì Obsidian không tự sửa link).
export function renameStageLinks(text) {
  return String(text || '').replace(/\[\[([^\]]*)\]\]/g, (whole, inside) => {
    let next = inside;
    for (const { old, file } of [...STAGES.filter(stage => stage.old), { old: FLASHCARD_OLD, file: FLASHCARD_FILE }]) {
      const stage = { old, file };
      const from = stage.old.replace(/\.md$/, ''), to = stage.file.replace(/\.md$/, '');
      next = next.replace(new RegExp(`(^|/)${from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[#|])`), `$1${to}`);
    }
    return `[[${next}]]`;
  });
}
// Mỗi bước một Google Docs riêng, nhận diện bằng mã cố định theo thư mục bài (Chuẩn hoá giữ mã cũ để cập nhật đúng Docs đã có).
export const stageDocKey = (folder, stageId) => lessonDocKey(stageId === 'normalize' ? folder : `${folder}#${stageId}`);
// Từ 0.6.64 mỗi bài chỉ một Google Docs. 0.6.77: Docs đó là bài Chuẩn hoá nhưng giữ mã của Docs Tổng quan cũ để cập nhật đúng Docs đã có.
export const lessonDocKeyOf = folder => stageDocKey(folder, 'outline');
export const stageDocName = (lesson, stageId) => `${lesson} - ${stageIndex(stageId) + 1}. ${STAGES[stageIndex(stageId)].label}`;
// Tên Google Docs bài Chuẩn hoá (0.6.99, anh chốt): "[Học kì]. [Học phần]. [tên bài]", vd "HK V. Chẩn đoán hình ảnh. Đại cương về Chẩn đoán hình ảnh".
//   Tên bài thuần: bỏ "B1 – LT1 (4 tiết)" đứng trước; bài chưa có tên thì giữ nguyên chuỗi đó. (Trước 0.6.99: "Học kì V - HP - Giảng viên - Bài".)
export const docLessonName = name => {
  const text = String(name || '').trim();
  const at = text.indexOf(': ');
  const bare = at >= 0 ? text.slice(at + 2) : text.replace(/^B\d+(?:\s*[–-]\s*[\p{L}]+\d*)?(?:\s*\(\d+\s*tiết\))?\s*/u, '');
  return bare.trim() || text;
};
export const lessonDocTitle = (session, lessonName) => [semesterFolder(session.semester).replace(/^Học kì /, 'HK '), safeName(session.course?.name), safeName(docLessonName(lessonName))].join('. ');
// Các file của một bài, để chuyển từ thư mục cũ sang thư mục mới.
export const lessonFiles = () => [...STAGES.flatMap(stage => [stage.file, stage.old]).filter(Boolean), ...OUTLINE_FILES, FLASHCARD_FILE, FLASHCARD_OLD, QUESTION_DRAFT_FILE, 'Soạn bài.md', 'Lỗi Bộ câu hỏi.md'];

// Bộ thẻ ↔ file "3. Md → Anki" trong Obsidian: app nhớ (trên máy này) file thẻ của mỗi bộ khi mở Soạn bài,
// để khung sửa bộ thẻ có nút đồng bộ với Obsidian.
const DECK_FILE_KEY = deckId => `myhome-deck-obsidian:${deckId}`;
export function rememberDeckFile(deckId, file, storage = globalThis.localStorage) {
  try { if (deckId && file) storage.setItem(DECK_FILE_KEY(deckId), file); } catch { /* bỏ qua */ }
}
export function deckFile(deckId, storage = globalThis.localStorage) {
  let file = '';
  try { file = storage.getItem(DECK_FILE_KEY(deckId)) || ''; } catch { return ''; }
  // Máy còn nhớ tên file cũ (trước 0.5.96) thì đổi sang tên mới.
  return file.endsWith(`/${FLASHCARD_OLD}`) ? `${file.slice(0, -FLASHCARD_OLD.length)}${FLASHCARD_FILE}` : file;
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
// Link gắn vào icon Doc: dạng gọn https://docs.google.com/document/d/<mã>/edit (0.6.99).
export const docEditUrl = value => (googleDocId(value) ? `https://docs.google.com/document/d/${googleDocId(value)}/edit` : String(value || ''));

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

// Chặng 1: lấy nguyên văn bản md anh Nhập/Dán, chỉ chèn các dòng tiêu đề lên đầu (không qua Claude, không tốn token).
// 0.6.75 (anh chốt): md do anh chuyển bằng Gemini và đã đọc, sửa: giữ nguyên hết, kể cả chú thích/thuật ngữ tiếng Anh; không còn theo dõi số slide.
export const markSlides = text => String(text || '').replace(/^\{(\d+)\}-{10,}[ \t]*$/gm, (_, page) => `[Slide ${Number(page) + 1}]`);
export const extractMarkdown = (source, heading) => `${headingLines(heading).join('\n')}\n\n${String(source || '').trim()}\n`;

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

// Mỗi bước một skill riêng trong kho Obsidian (anh đọc, sửa trực tiếp): bước nào chỉ gửi skill của bước đó + đúng đầu vào của nó (0.6.75).
export const NORMALIZE_SKILL = '_Skill/chuan-hoa/SKILL.md';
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
// 0.7.14: Nội dung là đề trắc nghiệm thì app nhắc Claude làm theo phần "Đề trắc nghiệm" của skill.
export const QUIZ_NOTE = 'Bản md này là đề trắc nghiệm (toàn câu hỏi): làm theo phần "Đề trắc nghiệm" của skill, mọi câu nằm trong mục "## Ôn luyện".';
export function normalizePrompt(skill, source) {
  return `Làm theo đúng skill dưới đây để viết file "2. Chuẩn hoá" từ bản md của bài giảng.${looksLikeQuiz(source) ? `\n${QUIZ_NOTE}` : ''}

<skill name="chuan-hoa">
${skillBody(skill)}
</skill>

Bản md của bài giảng:

---
${source}`;
}

// Mục "Ôn luyện" cuối bài chuẩn hoá: các câu ôn tập của giảng viên, nạp thành bộ thẻ "<tên bài>. Ôn luyện".
const PRACTICE_HEADING = /^##\s+(?:[IVXLCDM]+[.)]\s+)?Ôn luyện\s*$/imu;
export function splitPractice(markdown) {
  const text = String(markdown || '').replace(/\r/g, '');
  const match = text.match(PRACTICE_HEADING);
  if (!match) return { body: text.trim(), practice: '' };
  const after = text.slice(match.index + match[0].length);
  const next = after.search(/^#{1,2}\s/m);
  const practice = (next >= 0 ? after.slice(0, next) : after).trim();
  const body = `${text.slice(0, match.index)}${next >= 0 ? after.slice(next) : ''}`.replace(/\n{5,}/g, '\n\n\n\n').trim();
  return { body, practice };
}
// Mỗi câu bắt đầu bằng "Câu N." (có thể in đậm); lựa chọn "- A. …"; dòng "- Đáp án: B" (trắc nghiệm, Đúng/Sai) hoặc "- Đáp án: <trả lời>" (thẻ lật, điền khuyết).
// Đáp án Claude tự chọn (giảng viên không cho) có ".." ở cuối: giữ ".." trên lựa chọn đúng / cuối câu trả lời để anh soát.
// 0.7.14: dưới Đáp án có "- Lời giải: …" (thành Giải thích của câu); dòng ghi chú đỏ "(Cần kiểm tra: …)" không vào thẻ, chỉ báo câu nào cần anh soát.
const QUESTION_START = /^\s*(?:\*\*)?\s*Câu\s+\d+\s*[.:)]\s*(?:\*\*)?\s*/imu;
const CHOICE_LINE = /^\s*[-*+]?\s*(?:\*\*)?([A-Ea-e])[.)](?:\*\*)?\s+(.*\S)\s*$/u;
const ANSWER_LINE = /^\s*[-*+]?\s*(?:\*\*)?Đáp án(?:\*\*)?\s*:?\s*(?:\*\*)?\s*(.*?)\s*$/iu;
const SOLUTION_LINE = /^\s*[-*+]?\s*(?:\*\*)?Lời giải(?:\*\*)?\s*:?\s*(?:\*\*)?\s*(.*?)\s*$/iu;
const noteText = line => line.replace(/<[^>]+>/g, '').replace(/^\s*[-+*]\s+/, '').trim().replace(/^\((.*)\)$/s, '$1').trim();
const isTrueFalse = choices => choices.length === 2 && /^đúng\.*$/iu.test(choices[0]) && /^sai\.*$/iu.test(choices[1]);
const practiceId = text => { let hash = 0x811c9dc5; for (const char of text) { hash ^= char.codePointAt(0); hash = Math.imul(hash, 0x01000193) >>> 0; } return `ol${hash.toString(36)}`; };
// Từng câu của mục Ôn luyện: { number, card, check } (check = các dòng ghi chú cần anh soát, rỗng nếu không có).
export function practiceItems(markdown) {
  const { practice } = splitPractice(markdown);
  const source = practice || '';
  const numbers = [...source.matchAll(new RegExp(QUESTION_START.source, 'gimu'))].map(match => Number(match[0].match(/\d+/)[0]));
  const blocks = source.split(new RegExp(QUESTION_START.source, 'gimu')).slice(1);
  const items = [];
  for (const [at, block] of blocks.entries()) {
    const lines = block.replace(/\s+$/, '').split('\n');
    const question = [], choices = [], answer = [], solution = [], check = [];
    let part = 'question';
    for (const line of lines) {
      if (/^#{1,6}\s/.test(line)) break; // tiêu đề nhóm câu kế tiếp (### Trắc nghiệm, ### Đúng sai…)
      if (NOTE_LINE.test(line) || NOTE_PLAIN.test(line)) { check.push(noteText(line)); continue; }
      const solutionLine = part === 'answer' && line.match(SOLUTION_LINE);
      if (solutionLine) { part = 'solution'; if (solutionLine[1]) solution.push(solutionLine[1]); continue; }
      const answerLine = line.match(ANSWER_LINE);
      if (answerLine && part !== 'answer' && part !== 'solution') { part = 'answer'; if (answerLine[1]) answer.push(answerLine[1]); continue; }
      const choice = part !== 'answer' && part !== 'solution' && line.match(CHOICE_LINE);
      if (choice && (part === 'choices' || question.length)) { part = 'choices'; choices.push({ letter: choice[1].toUpperCase(), text: choice[2].trim() }); continue; }
      if (part === 'question') question.push(line);
      else if (part === 'answer') answer.push(line.replace(/^ {4}/, ''));
      else if (part === 'solution') solution.push(line.replace(/^ {4}/, ''));
    }
    const front = question.join('\n').trim();
    const reply = answer.join('\n').trim();
    const explanation = solution.join('\n').trim();
    if (!front || !reply) continue;
    let card;
    if (choices.length >= 2) {
      const pick = reply.match(/^(?:\*\*)?([A-Ea-e])(?:[.)]|\b)/u);
      const index = pick ? choices.findIndex(item => item.letter === pick[1].toUpperCase()) : -1;
      if (index < 0) continue;
      const mine = /\.\.\s*$/.test(reply);
      const texts = choices.slice(0, 5).map(item => item.text.replace(/\.\.$/, ''));
      if (mine) texts[index] = `${texts[index].replace(/\.$/, '')}..`;
      card = normalizeCard({ id: practiceId(front), type: 'mcq', question: front, choices: texts, correct: index, explanation, keepOrder: isTrueFalse(texts.map(item => item.replace(/\.+$/, ''))) });
    } else card = normalizeCard({ id: practiceId(front), type: 'flip', front, back: explanation ? `${reply}\n\nLời giải: ${explanation}` : reply });
    items.push({ number: numbers[at], card, check });
  }
  // Hai câu trùng chữ thì giữ câu đầu (mã thẻ theo câu hỏi).
  const seen = new Set();
  return items.filter(item => !seen.has(item.card.id) && seen.add(item.card.id));
}
export const practiceCards = markdown => practiceItems(markdown).map(item => item.card);
// 0.7.14: bài toàn câu hỏi (đề ôn tập trắc nghiệm): ngoài mục Ôn luyện không có mục nội dung "## …" nào.
//   Dạng này nút "Tạo câu hỏi" chuyển thẳng các câu đã chuẩn hoá sang Bộ câu hỏi, không nhờ Claude soạn.
export const isQuizLesson = markdown => !/^##\s/m.test(splitPractice(markdown).body) && practiceItems(markdown).length > 0;
// Câu của mục Ôn luyện kèm dòng nguồn của nó (mã dòng, dòng đầu) để Bộ câu hỏi làm mờ / trỏ lại đúng câu khi đã Lưu.
export function quizPassages(markdown) {
  const all = sourceLines(markdown);
  const groups = new Map();
  let inside = false, current = null;
  for (const line of all) {
    if (line.level && line.level <= 2) { inside = /^(?:[IVXLCDM]+[.)]\s+)?Ôn luyện$/iu.test(shownLine(line).trim()); current = null; continue; }
    if (!inside) continue;
    if (line.level) { current = null; continue; }
    const start = shownLine(line).replace(/^[-*+]\s+/, '').match(/^\s*Câu\s+(\d+)\s*[.:)]/u);
    if (start) { current = { lines: [], keys: [], rowStart: line.row }; if (!groups.has(Number(start[1]))) groups.set(Number(start[1]), current); }
    if (current) { current.lines.push(line.text); current.keys.push(line.key); }
  }
  return practiceItems(markdown).map(item => ({ ...item, ...(groups.get(item.number) || { lines: [], keys: [], rowStart: undefined }) }));
}
// Nội dung (trước Chuẩn hoá) trông như đề trắc nghiệm: từ 3 câu "Câu N." và phần lớn câu có lựa chọn A/B.
export function looksLikeQuiz(text) {
  const blocks = String(text || '').replace(/\r/g, '').split(new RegExp(QUESTION_START.source, 'gimu')).slice(1);
  if (blocks.length < 3) return false;
  const withChoices = blocks.filter(block => block.split('\n').filter(line => CHOICE_LINE.test(line)).length >= 2).length;
  return withChoices * 2 >= blocks.length;
}
export const PRACTICE_SUFFIX = 'Ôn luyện';
export const practiceTitle = title => `${String(lessonLines(title)[0] || '').trim().replace(/[.\s]+$/, '')}. ${PRACTICE_SUFFIX}`;
export const practiceSlug = slug => `${slug}-on-luyen`;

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

// Dàn ý gọn (0.6.62, anh chốt): mục trong chủ đề chỉ ghi chữ ("### Định nghĩa", không "### A. Định nghĩa");
// gạch đầu dòng tối đa 2 tầng: ý con sâu hơn kéo về tầng 2 (thụt 4 dấu cách). Claude có quên thì app tự sửa.
export function tidyOutline(text) {
  // File Tổng quan (0.6.75): chỉ gọn phần Dàn ý (từ dòng "# … Dàn ý" trở xuống); phần Tổng quan ở trên giữ nguyên.
  const all = String(text || '').split('\n');
  const start = all.findIndex(line => /^#\s+.*Dàn ý\s*$/u.test(line));
  if (start > 0) return [...all.slice(0, start), tidyOutline(all.slice(start).join('\n'))].join('\n');
  return all.map(line => {
    const heading = line.match(/^(#{3,6})\s+(?:[A-Za-zĐđ]|\d+(?:\.\d+)*)[.)]\s+(.*)$/);
    if (heading) return `${heading[1]} ${heading[2]}`;
    const bullet = line.match(/^([ \t]+)([-*+]\s+.*)$/);
    return bullet ? `    ${bullet[2]}` : line;
  }).join('\n');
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

// Bước Flashcard soạn từng đợt 5 mục chính (## I…V, rồi VI…X…): mỗi lần trả lời ngắn nên không bị cắt, lỗi đợt nào chỉ làm lại đợt đó.
export const CARD_BATCH = 5;
// Bài chuẩn hoá → phần mở đầu + các mục chính "## …" (bỏ mục Cần lưu tâm và Tài liệu tham khảo, không có kiến thức để làm thẻ).
export function lessonSections(markdown) {
  const [intro, ...rest] = String(markdown || '').replace(/\r/g, '').split(/^(?=## )/m);
  const skip = new RegExp(`^##\\s+(?:${NOTICE_HEADING}|Tài liệu tham khảo)\\s*$`, 'i');
  return { intro: intro.trim(), sections: rest.map(part => part.trim()).filter(part => part && !skip.test(part.split('\n')[0].trim())) };
}
export function cardBatches(markdown, size = CARD_BATCH) {
  const { sections } = lessonSections(markdown);
  const batches = [];
  for (let at = 0; at < sections.length; at += size) batches.push(sections.slice(at, at + size));
  return batches;
}
const sectionName = section => section.split('\n')[0].replace(/^##\s+/, '').replace(/<[^>]+>[^<]*<\/[^>]+>/g, '').trim();
// Lời nhắc một đợt: thông tin bài + cả dàn ý (để Claude nắm tổng quát) + đúng các mục của đợt này.
export function cardsBatchPrompt({ info = {}, outline = '', skill = '', sections = [], batch = 1, total = 1 }) {
  const facts = [['Học kì', info.semester], ['Học phần', info.course], ['Giảng viên', info.lecturer], ['Bài', info.lesson]].filter(([, value]) => String(value || '').trim()).map(([key, value]) => `- ${key}: ${value}`).join('\n');
  const rules = String(skill || '').trim() ? `Làm theo đúng skill dưới đây.

<skill name="soan-the-anki">
${skillBody(skill)}
</skill>` : CARDS_RULES;
  const frame = String(outline || '').trim() ? `Dàn ý & tổng kết của cả bài (để nắm tổng quát; thẻ đi theo đúng thứ tự dàn ý, từ tổng quát đến chi tiết):

<dan-y>
${String(outline).replace(/<!--[\s\S]*?-->/g, '').replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, '$1').trim()}
</dan-y>

` : '';
  return `Soạn bộ thẻ lật (lý thuyết) cho MyHome từ bài học đã chuẩn hoá.

Thông tin bài:
${facts}

${frame}${rules}
Không đưa mục "${NOTICE_HEADING}" vào thẻ.

Đây là đợt ${batch}/${total}: chỉ soạn thẻ cho ${sections.length} mục dưới đây (${sections.map(sectionName).join('; ')}). Các mục khác soạn ở đợt khác, không soạn lại; có thể dùng dàn ý để nối ý cho đúng.
Trả về đúng dạng Markdown sau, không giải thích, không bọc trong \`\`\`:
## Mặt trước thẻ thứ nhất
- Ý mặt sau
- Ý mặt sau

## Mặt trước thẻ thứ hai
- Ý mặt sau

Mặt sau không có dòng nào bắt đầu bằng "#".

---
${sections.join('\n\n')}`;
}
// Đọc thẻ của một đợt: dạng md "## mặt trước"; Claude lỡ trả JSON thì vẫn đọc.
export function parseBatchCards(text) {
  const cards = cardsFromMarkdown(stripFence(text));
  if (cards.length) return cards;
  try { return parseCards(text); } catch { throw new Error('Không đọc được thẻ trong kết quả của Claude.'); }
}
// File Flashcard đang soạn dở ghi dấu "<!-- myhome-flashcard: 3/10 -->" ở đầu để lần sau soạn tiếp từ đợt 4.
const PROGRESS = /^<!-- myhome-flashcard: (\d+)\/(\d+) -->\n?/;
export const flashcardMarkdown = (cards, done, total) => `${done < total ? `<!-- myhome-flashcard: ${done}/${total} -->\n\n` : ''}${cardsToMarkdown(cards)}`;
export function flashcardProgress(text) {
  const match = String(text || '').match(PROGRESS);
  return match ? { done: Number(match[1]), total: Number(match[2]) } : null;
}

// Bản cũ (một lần cả bài, trả JSON). Giữ cho đồng bộ thẻ cũ; luồng mới dùng cardsBatchPrompt.
export function cardsPrompt(source, outline = '', skill = '') {
  return cardsBatchPrompt({ outline, skill, sections: [source] });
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

// ---- Bộ câu hỏi (0.6.3): chọn đoạn → bôi đen ý chính → Claude tạo câu trắc nghiệm (số câu đủ phủ các ý), anh sửa rồi Lưu vào Phòng học ----
// 0.6.8: Claude CHỈ tạo trắc nghiệm, không tạo thẻ lật; thẻ lật / trắc nghiệm anh tự soạn bằng nút "+ Thẻ lật", "+ Thẻ trắc nghiệm".
// Nguồn (bên trái) là Dàn ý hoặc Chuẩn hoá, hiện từng dòng. Anh bôi đen một vùng: các dòng chạm vào vùng đó là "đoạn" chuyển sang bên phải.
// 0.6.77: chỉ còn nguồn Chuẩn hoá (anh đã kiểm từ md, không tạo câu hỏi từ Tổng quan nữa).
export const QUESTION_SOURCES = [{ id: 'normalize', label: 'Chuẩn hoá' }];
const lineText = line => String(line)
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/\s*<span[^>]*>[\s\S]*?<\/span>/g, '')
  .replace(/<\/?font\b[^>]*>/gi, '') // chữ đỏ (ghi chú của Claude, 0.6.91): Bộ câu hỏi chỉ lấy chữ
  .replace(/\[\[([^\]|]*)(?:\|([^\]]*))?\]\]/g, (_, target, label) => label || target.split('/').pop().replace(/#/g, ' › '))
  .replace(/\s+$/, '');
// Mã của một dòng (theo chữ, bỏ dấu md) để biết dòng nào đã chuyển sang phần tạo câu hỏi, kể cả khi file được đọc lại.
export function lineKey(text) {
  const clean = String(text || '').normalize('NFC').replace(/[*_`#>=~]/g, '').replace(/^\s*(?:[-+]|\d+[.)])\s+/, '').replace(/\s+/g, ' ').trim().toLowerCase();
  let hash = 0x811c9dc5;
  for (let index = 0; index < clean.length; index += 1) { hash ^= clean.charCodeAt(index); hash = Math.imul(hash, 0x01000193) >>> 0; }
  return `k${hash.toString(16).padStart(8, '0')}`;
}
// Các dòng hiển thị của nguồn: bỏ dòng trống, ghi chú ẩn, mục Cần lưu tâm (không có kiến thức để hỏi).
// 0.6.91: dòng ghi chú của Claude khi Chuẩn hoá = cả dòng chữ đỏ "- <font color=…>(Cần kiểm tra: …)</font>". Anh kiểm, sửa xong tự xoá.
export const NOTE_LINE = /^\s*(?:[-+*]\s+|\d+[.)]\s+)?<font\b[^>]*>[\s\S]*<\/font>\s*$/i;
// 0.6.94: ghi chú của Claude dạng "(Cần kiểm tra: …)", "(Bổ sung: …)", "(Ghi chú: …)" không tô đỏ cũng không đưa vào câu hỏi / giải thích.
export const NOTE_PLAIN = /^\s*(?:[-+*]\s+|\d+[.)]\s+)?\(\s*(?:\*\*)?(?:cần kiểm tra|bổ sung|ghi chú|lưu ý của claude)\b[^]*\)\s*$/iu;
export function sourceLines(markdown) {
  const out = [];
  let skip = false;
  // Ghi chú ẩn bỏ đi nhưng giữ số dòng, để mỗi dòng hiển thị biết vị trí (row) của nó trong file md (sửa thẳng rồi ghi lại đúng chỗ).
  const rows = String(markdown || '').replace(/\r/g, '').replace(/<!--[\s\S]*?-->/g, match => match.replace(/[^\n]/g, '')).split('\n');
  for (const [row, raw] of rows.entries()) {
    if (NOTE_LINE.test(raw) || NOTE_PLAIN.test(raw)) continue; // dòng ghi chú đỏ của Claude (0.6.91): để anh kiểm, không đưa vào tạo câu hỏi
    const text = lineText(raw);
    if (!text.trim() || /^- Thời gian soạn:/.test(text.trim())) continue;
    const heading = text.match(/^(#{1,6})\s+(.*)$/);
    if (heading) skip = new RegExp(`^${NOTICE_HEADING}$`, 'i').test(heading[2].trim());
    if (skip) continue;
    const indent = (text.match(/^\s*/)[0].replace(/\t/g, '  ').length / 2) | 0;
    out.push({ text: text.trim(), level: heading ? heading[1].length : 0, indent: Math.min(indent, 4), key: lineKey(text), row });
  }
  return out;
}
// Chữ của dòng để hiện ra (bỏ dấu tiêu đề, giữ gạch đầu dòng).
export const shownLine = line => line.text.replace(/^#{1,6}\s+/, '').replace(/\*\*(.+?)\*\*/g, '$1');


// Phần "Yêu cầu" của lời nhắc tạo câu hỏi: anh tự chỉnh được ở nút Prompt (nhớ trên máy). App tự ghép thông tin bài, đoạn, ý chính và dạng JSON.
// Dòng định dạng kết quả, app luôn tự ghép vào cuối (khung Prompt hiện chữ xám để anh xem, không sửa được).
// 0.6.91 (anh chốt): không tạo giải thích nữa, anh cần thì tự thêm. Claude chỉ ghi dòng Nhãn (app dùng cho chip mức câu hỏi và lọc khi học).
//   Phần này luôn đi cuối lời nhắc nên áp dụng cả khi anh đã sửa Yêu cầu riêng.
export const EXPLANATION_RULE = `explanation chỉ ghi đúng một dòng "Nhãn: <Nhận biết | Thông hiểu | Vận dụng> · <tên dạng câu>" (vd "Nhãn: Nhận biết · Đảo chiều"). Không viết giải thích, nguồn hay căn cứ.`;
// 0.6.92: đoạn bài có mã phần [P1], [P2]…; mỗi câu ghi "part" để app gắn đúng phần làm giải thích và trỏ về nguồn.
export const PART_RULE = 'Đoạn bài chia thành các phần, mỗi phần mở đầu bằng mã riêng một dòng như [P1], [P2]. Soạn lần lượt từng phần từ trên xuống; mỗi câu ghi "part" là mã của phần chứa kiến thức của câu (vd "P1"), mỗi câu một mã.';
export const QUESTION_FORMAT = `${EXPLANATION_RULE}
${PART_RULE}

Chỉ trả về MỘT JSON đúng dạng sau, không giải thích, không bọc trong \`\`\`:
{"cards":[{"type":"mcq","part":"P1","question":"…","choices":["…","…","…","…"],"correct":0,"explanation":"…"}]}`;
export const DEFAULT_QUESTION_RULES = `VAI TRÒ & MỤC TIÊU
Bạn là chuyên gia thiết kế đề thi y sinh, giải phẫu, sinh lý và khoa học sức khỏe. Chuyển nội dung bài học được cung cấp thành câu trắc nghiệm 4 lựa chọn, đúng 1 đáp án đúng, để học sâu, nhớ lâu, chống học vẹt: cùng một đơn vị kiến thức được hỏi từ nhiều góc, phân tầng từ nhận diện mặt chữ đến xử lý chuỗi cơ chế và vận dụng lâm sàng.

NGUYÊN TẮC NỀN
1. Chỉ dùng kiến thức có trong nội dung được cung cấp; số liệu, tên mục, cơ chế đều lấy đúng từ bài.
2. Thứ tự ưu tiên: trung thành với nội dung gốc > phủ đủ ý > số lượng câu > đa dạng dạng câu.
3. Mỗi câu đúng 1 đáp án đúng; ba phương án còn lại sai rõ ràng, không đúng một phần gây tranh cãi.
4. Phương án luôn là một nội dung kiến thức cụ thể; tránh "Tất cả các phương án trên", "Không có phương án nào", "Cả A và B".
5. Câu hỏi nói thẳng vào kiến thức; tránh câu mẹo, phủ định kép, diễn đạt gây nhiễu không liên quan.
6. Hai câu cùng kiểm tra một dữ kiện (chỉ khác từ ngữ) thì giữ một câu. Các câu Điền bước của một chuỗi, mỗi câu trống một bước khác nhau, là các dữ kiện khác nhau nên giữ đủ. Mỗi danh sách có đúng 1 câu Điền khuyết (trống mục cuối).
7. Ý nào quá ngắn, mâu thuẫn hoặc thiếu dữ kiện để tạo câu đạt chuẩn thì bỏ qua ý đó.
8. Câu lâm sàng chỉ để học, mô phỏng suy luận; không đưa chẩn đoán, chỉ định điều trị hay lời khuyên cá nhân.
9. Tài liệu gốc sai chính tả hoặc thuật ngữ chưa chuẩn thì sửa cho đúng, giữ nguyên bản chất khoa học.

I. PHÂN RÃ NỘI DUNG & TRÌNH TỰ
1. "Ý" là mục nhỏ nhất trong phần được cung cấp (A, B, 1, 2, a, b… hoặc một gạch đầu dòng độc lập).
   - Ý chỉ có 1 dòng, thiếu ngữ cảnh thì gộp với ý liền kề.
   - Ý chứa nhiều dữ kiện hỏi riêng được thì tách thành ý con, giữ thứ tự và đúng nghĩa gốc.
   - Bảng: mỗi hàng/cột có ý nghĩa riêng là một ý; giữ riêng các ô khác bản chất.
   - Tiêu đề kèm các gạch đầu dòng con chỉ nêu tên mục (vd "Các yếu tố tham gia tạo nên vận động:" với 3 gạch đầu dòng) là MỘT ý dạng danh sách; soạn theo mục I.3.
2. Độ phủ: bao quát toàn bộ ý chính. Mỗi ý tối thiểu 1 câu Nhận biết; ý có quan hệ nhân quả/chuyển pha thì thêm ít nhất 1 câu Thông hiểu; ý có tình huống, số liệu hoặc chuỗi cơ chế thì thêm ít nhất 1 câu Vận dụng. Dạng câu nào nội dung của ý không đáp ứng thì bỏ qua.
3. Ý dạng danh sách (từ 3 mục trở lên): mục tiêu là nhớ đúng và đủ từng mục. Soạn 1 câu Liệt kê cho cả danh sách trước, rồi đúng 1 câu Điền khuyết: viết các mục theo thứ tự trong bài và để trống mục cuối cùng ("A, B, C, …"). Danh sách chỉ nêu tên mục thì dừng ở Nhận biết; mục nào bài giảng giải thích thêm thì soạn tiếp Thông hiểu, Vận dụng cho mục đó.
4. Thứ tự: đi lần lượt từng ý, từ tổng quát đến chi tiết; trong mỗi ý xếp Nhận biết → Thông hiểu → Vận dụng.

II. MA TRẬN DẠNG CÂU THEO 3 BẬC
BẬC 1 – NHẬN BIẾT (ghi nhớ chính xác dữ kiện và thứ tự)
1.1 Hỏi thẳng: định nghĩa, vị trí, thành phần, chức năng ("Nhục tiết là đoạn tơ cơ nằm giữa hai cấu trúc nào?").
1.2 Đảo chiều: cho mô tả, hỏi tên thuật ngữ ("Đoạn tơ cơ nằm giữa hai đĩa Z được gọi là gì?").
1.3 Liệt kê: dùng khi bài nêu một danh sách từ 3 mục trở lên. Câu hỏi nêu tên nhóm và số mục ("Ba yếu tố tham gia tạo nên vận động gồm những yếu tố nào?"); mỗi lựa chọn là một danh sách đủ số mục, viết theo thứ tự trong bài, cách nhau bằng dấu phẩy. Đáp án đúng ghi đúng và đủ các mục của bài; mỗi phương án nhiễu thay 1 mục (mỗi phương án thay một mục khác nhau) bằng một mục của danh sách khác trong bài, ưu tiên danh sách gần nhất (vd lấy "trọng lực" từ nhóm vấn đề cơ bản đặt vào nhóm yếu tố). Bài chưa có danh sách khác thì dùng thuật ngữ cùng chủ đề, nghe hợp lý.
1.4 So sánh / phân biệt bề mặt: hỏi đặc điểm của đối tượng A, phương án nhiễu lấy từ đối tượng B, C cùng nhóm ("Đặc điểm nào sau đây là của cơ xương?").
1.5 Điền khuyết: trích một câu chuẩn trong bài, thay từ khoá bằng "…"; 4 lựa chọn cùng từ loại. Với danh sách: viết lại cả danh sách theo đúng thứ tự trong bài, để trống mục cuối cùng ("Phương trình gồm: A, B, C, …"; phần khuyết là D); mỗi danh sách 1 câu điền khuyết; phương án nhiễu lấy theo cách của mục 1.3.
1.6 Con số / mốc: tỉ lệ, kích thước, ngưỡng, thời gian, mốc giải phẫu; giữ nguyên đơn vị trong bài.
1.7 Phân loại / xếp nhóm: cho đặc điểm hoặc cấu trúc, hỏi thuộc nhóm nào.
1.8 Điền bước trong chuỗi (nội dung dạng quy trình A → B → C → D): viết lại cả chuỗi theo đúng thứ tự trong bài, nối các bước bằng " → ", để trống 1 bước bằng "…" ("Chuỗi co cơ: Xung thần kinh đến tấm vận động → … → Đầu myosin bắt cầu với actin → Sợi cơ ngắn lại"). Mỗi bước của chuỗi được để trống ít nhất một lần, mỗi câu trống một bước khác nhau. Phương án nhiễu là bước của chuỗi khác trong bài hoặc bước đảo chiều nghe hợp lý.
1.9 Mắt xích liền kề: cho giai đoạn N của chuỗi, hỏi giai đoạn ngay trước hoặc ngay sau.

BẬC 2 – THÔNG HIỂU (hiểu bản chất, cơ chế chuyển pha, bắt lỗi sai)
2.1 Giải thích nguyên nhân: "Vì sao…?", "Yếu tố nào quyết định…?"
2.2 Mũi tên chuyển pha: hỏi điều kiện, tác nhân, enzyme hoặc thông số bắt buộc để chuyển từ bước A sang B; phương án nhiễu lấy tác nhân của bước lân cận.
2.3 Cơ chế phối hợp: cách các cấu trúc tương tác; phương án nhiễu đảo vai, đảo chiều hoặc đảo thứ tự.
2.4 Hệ quả trực tiếp: "Nếu… thì…?"
2.5 So sánh điểm cốt lõi: khác biệt căn bản nhất giữa hai khái niệm/cơ chế trong bài.
2.6 Diễn đạt lại: chọn câu nói khác nhưng giữ nguyên bản chất một định nghĩa trong bài.
2.7 Tìm phát biểu chưa chính xác: "Phát biểu nào sau đây về … là chưa chính xác?"; hoặc trình bày đủ 4 bước một quy trình, cài đúng 1 bước sai rõ về bản chất, hỏi bước sai.

BẬC 3 – VẬN DỤNG (tình huống, đứt gãy chuỗi, tính toán)
3.1 Tình huống thực tế / vận động: tập luyện, sinh hoạt, vận hành kỹ thuật.
3.2 Tình huống lâm sàng: triệu chứng, tổn thương liên quan trực tiếp tới cấu trúc/cơ chế trong bài, suy luận nguyên nhân hoặc biểu hiện.
3.3 Áp dụng số liệu: dùng thông số trong bài để tính hoặc suy ra kết quả; giữ đơn vị, làm tròn thì ghi rõ.
3.4 Đứt gãy chuỗi / thay đổi yếu tố: một mắt xích giữa chuỗi bị hỏng, loại bỏ hoặc đổi cường độ, hỏi hệ quả ở bước cuối.
3.5 Kết hợp đa khái niệm: phối hợp 2 mục kiến thức trong bài cho một tình huống; vẫn ghi nhãn Vận dụng.

III. TIÊU CHUẨN SOẠN THẢO
1. Câu dẫn mở đầu ngay bằng đối tượng/nội dung đang hỏi. Câu hỏi và từng lựa chọn đọc riêng vẫn đủ chủ ngữ, vị ngữ và nghĩa khoa học.
2. Bốn lựa chọn dài tương đương, cùng cấu trúc ngữ pháp, cùng mức chi tiết, cùng giọng khẳng định; đáp án đúng không lộ qua độ dài, từ tuyệt đối hay cấu trúc khác biệt.
3. Phương án nhiễu ưu tiên lấy khái niệm, cấu trúc lân cận trong cùng bài, hoặc cài lỗi đảo vai/đảo chiều hợp lý mà người chưa học kỹ dễ chọn nhầm.
4. Câu chuỗi: xác định rõ mắt xích đầu, cuối và các bước trung gian; chỉ dùng các bước có trong bài.
5. Cùng một ý có thể hỏi ở nhiều bậc nhưng mỗi câu một góc kiểm tra khác nhau.
6. Viết đúng chính tả tiếng Việt và thuật ngữ chuyên ngành; viết "neuron".

IV. EXPLANATION (chỉ một dòng Nhãn, không viết giải thích)
Đúng một dòng: "Nhãn: <Nhận biết | Thông hiểu | Vận dụng> · <tên dạng câu trong ma trận>" (vd "Nhãn: Nhận biết · Đảo chiều").`;

// Phần đầu chung của lời nhắc tạo câu hỏi từ vùng bôi đen. Vùng chọn nhiều chương thì soạn từng chương:
// chapters = tên các chương trong vùng chọn (để Claude nắm tổng thể), current = chương đang soạn.
function selectionHead({ info = {}, passage = '', focus = '', chapters = [], current = '', kind = 'câu hỏi ôn tập lý thuyết' }) {
  const facts = [['Học kì', info.semester], ['Học phần', info.course], ['Giảng viên', info.lecturer], ['Bài', info.lesson]].filter(([, value]) => String(value || '').trim()).map(([key, value]) => `- ${key}: ${value}`).join('\n');
  const scope = chapters.length > 1 ? `Anh chọn ${chapters.length} chương để soạn lần lượt:
${chapters.map((title, index) => `${index + 1}. ${title}`).join('\n')}
Lần này soạn cho chương: ${current}

` : '';
  return `Tạo ${kind} cho MyHome từ một đoạn bài học.

Thông tin bài:
${facts}

${scope}Đoạn bài học anh đã chọn:
<doan>
${String(passage).trim()}
</doan>

${String(focus || '').trim() ? `Ý chính anh bôi đen (câu hỏi xoáy vào ý này; phần còn lại của đoạn giúp hiểu ngữ cảnh):
<y-chinh>
${String(focus).trim()}
</y-chinh>
` : `Soạn cho toàn bộ nội dung của đoạn trên.
`}`;
}
export function questionsPrompt({ info = {}, passage = '', focus = '', rules = '', chapters = [], current = '' }) {
  return `${selectionHead({ info, passage, focus, chapters, current })}
Yêu cầu:
${String(rules || '').trim() || DEFAULT_QUESTION_RULES}

${QUESTION_FORMAT}`;
}
// Thẻ lật soạn từ vùng bôi đen (nút "+ Thẻ lật" khi đang bôi đen).
export const DEFAULT_FLIP_RULES = `- Tạo thẻ lật, mỗi thẻ hỏi một ý.
- Số thẻ đủ để bao quát toàn bộ nội dung trong phần được chọn: mỗi ý trong phần đó có ít nhất một thẻ.
- Sắp xếp thẻ đi từ ý tổng quát đến ý chi tiết.
- Mặt trước là một câu hỏi ngắn, cụ thể, tự đứng được: đọc riêng một mình vẫn đủ ý nghĩa và chỉ có một câu trả lời đúng.
- Mặt sau trả lời ngắn gọn đúng ý được hỏi; nhiều ý thì mỗi ý một dòng "- ".
- Viết đúng chính tả tiếng Việt. Chỗ nào trong đoạn bài học bị sai chính tả thì sửa lại cho đúng khi đưa vào thẻ.`;
export const FLIP_FORMAT = `Chỉ trả về MỘT JSON đúng dạng sau, không giải thích, không bọc trong \`\`\`:
{"cards":[{"type":"flip","front":"…","back":"…"}]}`;
export function flipQuestionsPrompt({ info = {}, passage = '', focus = '', chapters = [], current = '' }) {
  return `${selectionHead({ info, passage, focus, chapters, current, kind: 'thẻ lật ôn tập lý thuyết' })}
Yêu cầu:
${DEFAULT_FLIP_RULES}

${FLIP_FORMAT}`;
}
// Chia các dòng bôi đen theo chương. Chương là tiêu đề cấp cao nhất xuất hiện từ 2 lần trở lên trong cả bài (thường "## I.", "## II.").
// Vùng chọn có từ 2 chương thì chia; dòng đứng trước chương đầu (tên bài…) đi cùng chương đầu. Còn lại giữ nguyên một khối.
export function chapterLevel(lines) {
  const counts = new Map();
  for (const line of lines || []) if (line.level) counts.set(line.level, (counts.get(line.level) || 0) + 1);
  return [...counts.keys()].sort((x, y) => x - y).find(value => counts.get(value) >= 2) || 0;
}
// Nút "Tạo câu hỏi" cả bài (0.6.77): từ mục chính "##" đầu tiên (bỏ tiêu đề, Học phần, Giảng viên… ở đầu bài),
// bỏ mục Ôn luyện (câu của giảng viên đã nạp thành bộ riêng) và mục nguồn / tài liệu tham khảo.
const SKIP_SECTION = /^(?:[IVXLC]+[.)]\s*|\d+[.)]\s*)?(?:ôn luyện|tài liệu tham khảo|nguồn(?: tham khảo| tài liệu)?|tham khảo|references?)\s*:?\s*$/iu;
export function wholeLessonLines(all) {
  const list = Array.isArray(all) ? all : [];
  const start = list.findIndex(line => line.level === 2);
  if (start < 0) return list.filter(line => line.level !== 1);
  const out = [];
  let skip = false;
  for (const line of list.slice(start)) {
    if (line.level === 2) skip = SKIP_SECTION.test(shownLine(line).trim());
    if (!skip) out.push(line);
  }
  return out;
}
export function splitChapters(lines, all = lines) {
  const list = Array.isArray(lines) ? lines : [];
  const level = chapterLevel(all);
  if (!level || list.filter(line => line.level === level).length < 2) return [{ title: '', lines: list }];
  const chapters = [];
  let lead = [];
  for (const line of list) {
    if (line.level === level) chapters.push({ title: shownLine(line), lines: [...lead, line] }), lead = [];
    else if (chapters.length) chapters[chapters.length - 1].lines.push(line);
    else lead.push(line);
  }
  return chapters;
}
// 0.6.92: chia chương thành các PHẦN (tiêu đề ngay dưới mức chương, thường là "###"). Đoạn ngay dưới "##" trước "###" đầu tiên là một phần riêng;
//   "####" trở xuống thuộc phần chứa nó. Mỗi phần { id: 'P1', title, lines }; phần chỉ có dòng tiêu đề (không có chữ) không có mã.
export function splitParts(lines, all = lines) {
  const level = (chapterLevel(all) || 2) + 1;
  const parts = [];
  for (const line of Array.isArray(lines) ? lines : []) {
    if (!parts.length || (line.level && line.level <= level)) parts.push({ title: line.level ? shownLine(line) : '', lines: [] });
    parts[parts.length - 1].lines.push(line);
  }
  let count = 0;
  return parts.map(part => ({ ...part, id: part.lines.some(line => !line.level) ? `P${++count}` : '' }));
}
// Đoạn gửi Claude: mỗi phần có mã "[P1]" ở dòng riêng ngay trước phần đó, để Claude ghi mỗi câu thuộc phần nào.
export const partPassage = parts => parts.flatMap(part => [...(part.id ? [`[${part.id}]`] : []), ...part.lines.map(line => line.text)]).join('\n');
// Giải thích của câu = toàn bộ chữ của đúng phần đó trong bài (app tự chép, không tốn token): tiêu đề bỏ dấu #, giữ thụt lề danh sách.
export const partText = part => part.lines.map(line => (line.level ? shownLine(line) : `${'  '.repeat(Math.max(0, line.indent - 1))}${line.text}`)).join('\n').trim();

// Đọc câu hỏi Claude trả về → [{ card, aid: { guide, hints } }] (thẻ không hợp lệ thì bỏ).
// Anh không dùng chữ đậm trong câu hỏi: bỏ dấu **…** / __…__ nếu Claude lỡ thêm.
export const plainBold = value => String(value ?? '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/__(.+?)__/g, '$1').trim();
// Câu hỏi soạn dở từ bản trước (còn dấu **) cũng được bỏ chữ đậm khi mở lại.
export const plainCard = card => (card?.type === 'mcq'
  ? { ...card, question: splitNumbered(plainBold(card.question)), choices: (card.choices || []).map(plainBold), explanation: plainBold(card.explanation) }
  : { ...card, front: plainBold(card?.front), back: plainBold(card?.back) });
export function parseQuestions(text) {
  const raw = stripFence(text);
  const start = raw.indexOf('{'), end = raw.lastIndexOf('}');
  let data;
  try { data = JSON.parse(raw.slice(start, end + 1)); } catch { throw new Error('Không đọc được câu hỏi trong kết quả của Claude.'); }
  const items = Array.isArray(data?.cards) ? data.cards : Array.isArray(data) ? data : [];
  const out = [];
  for (const item of items) {
    const guide = String(item?.guide || '').trim().slice(0, 12000);
    if (item?.type === 'mcq') {
      const choices = (Array.isArray(item.choices) ? item.choices : []).map(plainBold).slice(0, MCQ_CHOICES - 1);
      const card = normalizeCard({ id: newId(), type: 'mcq', question: splitNumbered(plainBold(item.question)), choices, correct: Number(item.correct) || 0, explanation: plainHeadings(plainBold(item.explanation)) });
      const hints = choices.map((_, index) => String(item.hints?.[index] ?? '').trim().slice(0, 80));
      if (!validateCard(card)) out.push({ card, aid: { guide, hints }, part: String(item.part || '').trim().replace(/^\[|\]$/g, '').toUpperCase() });
    } else {
      const card = normalizeCard({ id: newId(), type: 'flip', front: plainBold(item?.front), back: plainBold(item?.back) });
      if (!validateCard(card)) out.push({ card, aid: { guide, hints: [] }, part: String(item?.part || '').trim().replace(/^\[|\]$/g, '').toUpperCase() });
    }
  }
  if (!out.length) throw new Error('Claude không trả về câu hỏi hợp lệ nào.');
  return out;
}
// Dòng nhận xét ""lựa chọn" ✓/✗ …" trong Giải thích: xếp theo đúng thứ tự lựa chọn đang hiện (A B C D) để anh dễ kiểm tra.
// Khớp theo chữ trong ngoặc kép; dòng "(n) …" của câu tổ hợp và các dòng khác giữ nguyên chỗ.
const CHOICE_NOTE = /^(?:-\s+)?["“„«]([^"“”„«»\n]+)["”“»]\s*\[?\s*(?:✓|✗|✔|✘|×)/;
export function orderVerdicts(explanation, choices) {
  const lines = String(explanation ?? '').split('\n');
  const notes = lines.map((line, index) => ({ line, index, text: line.trim().match(CHOICE_NOTE)?.[1]?.trim().toLowerCase() })).filter(item => item.text);
  if (notes.length < 2) return String(explanation ?? '');
  const rank = text => { const at = (choices || []).findIndex(choice => String(choice || '').trim().toLowerCase() === text); return at < 0 ? 99 : at; };
  const sorted = [...notes].sort((a, b) => rank(a.text) - rank(b.text) || a.index - b.index);
  notes.forEach((slot, at) => { lines[slot.index] = sorted[at].line; });
  return lines.join('\n');
}
// Phần định nghĩa chép nguyên văn: bỏ dấu # của tiêu đề md ("### A. Định nghĩa" → "A. Định nghĩa").
export const plainHeadings = value => String(value ?? '').replace(/^[ \t]*#{1,6}[ \t]+/gm, '');
// Claude hay để đáp án ở A: xáo các lựa chọn (gợi ý đi theo lựa chọn) để lần đầu học không đoán được.
export function shuffleChoices({ card, aid }, random = Math.random) {
  if (card.type !== 'mcq') return { card, aid };
  const filled = card.choices.map((_, index) => index).filter(index => card.choices[index]);
  const order = [...filled];
  for (let at = order.length - 1; at > 0; at -= 1) { const pick = Math.floor(random() * (at + 1)); [order[at], order[pick]] = [order[pick], order[at]]; }
  const choices = Array.from({ length: MCQ_CHOICES }, (_, index) => (index < order.length ? card.choices[order[index]] : ''));
  const hints = order.map(index => aid.hints?.[filled.indexOf(index)] || '');
  return { card: { ...card, choices, correct: order.indexOf(card.correct), explanation: orderVerdicts(card.explanation, choices) }, aid: { ...aid, hints } };
}
// Bản làm sẵn Dịch + Hướng dẫn của thẻ (cardAids): giống bản Gemini làm, mã nội dung tính theo thẻ lúc lưu (sau khi anh sửa).
// Chỉ thẻ tiếng Việt (bản dịch chỉ cần cho thẻ tiếng Anh). Không có hướng dẫn thì không ghi.
export function questionAid({ deckId, card, aid, uid, model }) {
  const guide = String(aid?.guide || '').trim();
  if (!guide || card.type === 'occlusion' || cardLanguage(card) !== 'vi') return null;
  const hints = card.type === 'mcq' ? card.choices.map((choice, index) => (choice ? String(aid.hints?.[index] || '').trim() : null)).filter(hint => hint !== null) : [];
  return { id: aidDocId(deckId, card.id), data: { deckId, cardId: card.id, reverse: false, hash: cardHash(card), lang: 'vi', kind: card.type, translations: [], hints, guide, model: String(model || 'claude'), by: uid } };
}

// File "4. Bộ câu hỏi": dòng đầu ghi mã các dòng nguồn đã lưu câu hỏi (để mờ đi), sau đó mỗi lần Lưu thêm một mục.
const USED = /^<!-- myhome-used: ([^>]*) -->\n?/;
export const usedKeys = markdown => new Set((String(markdown || '').match(USED)?.[1] || '').split(/[\s,]+/).filter(key => /^k[0-9a-f]{8}$/.test(key)));
export const savedQuestionCount = markdown => (String(markdown || '').match(/^### /gm) || []).length;
const oneLine = value => String(value || '').replace(/\s*\n\s*/g, ' ').trim();
// Thẻ trống anh tự soạn (nút "+ Thẻ lật" / "+ Thẻ trắc nghiệm"): nằm trong một đoạn riêng không có dòng nguồn.
export const MANUAL_PASSAGE = 'manual';
export const blankQuestion = type => ({ card: normalizeCard({ id: newId(), type: type === 'mcq' ? 'mcq' : 'flip' }), aid: { guide: '', hints: [] } });
// Claude chỉ tạo trắc nghiệm: lỡ trả thẻ lật thì bỏ.
export const onlyMcq = items => items.filter(item => item.card.type === 'mcq');
// Mỗi câu ghi kèm mã thẻ + mã các dòng nguồn (<!-- myhome-card: id k… -->): dòng nguồn mờ khi thẻ đó còn trong bộ thẻ (0.6.14).
export function questionsSection({ passage, focus, cards, keys = [] }) {
  const tag = card => (card.id ? `<!-- myhome-card: ${card.id}${keys.length ? ` ${keys.join(' ')}` : ''} -->\n` : '');
  const body = cards.map(card => tag(card) + (card.type === 'mcq'
    ? `### Trắc nghiệm: ${oneLine(card.question)}\n${card.choices.map((choice, index) => (choice ? `- ${choice}${index === card.correct ? ' ✓' : ''}` : '')).filter(Boolean).join('\n')}${card.explanation ? `\n\nGiải thích: ${card.explanation}` : ''}`
    : `### Thẻ lật: ${oneLine(card.front)}\n${card.back}`)).join('\n\n');
  const quote = String(passage).trim().split('\n').map(line => `> ${line}`).join('\n');
  if (!String(passage || '').trim()) return `## Tự soạn\n\n${body}\n`;
  return `## ${oneLine(focus || passage).slice(0, 80)}\n\n${quote}\n\n${focus ? `Ý chính: ${oneLine(focus)}\n\n` : ''}${body}\n`;
}
// Thẻ đã lưu → mã dòng nguồn của nó (đọc từ các dòng <!-- myhome-card: … --> trong file "4. Bộ câu hỏi").
export function savedCardKeys(markdown) {
  const out = new Map();
  for (const match of String(markdown || '').matchAll(/<!-- myhome-card: ([A-Za-z0-9_-]{4,40})((?: k[0-9a-f]{8})*) -->/g)) out.set(match[1], match[2].trim().split(/\s+/).filter(Boolean));
  return out;
}
// Dòng nguồn cần làm mờ: dòng của những thẻ còn trong bộ thẻ (thẻ đã xoá ở Anki thì dòng hết mờ).
export function liveKeys(markdown, cardIds) {
  const ids = new Set(cardIds || []);
  const used = new Set();
  for (const [id, keys] of savedCardKeys(markdown)) if (ids.has(id)) keys.forEach(key => used.add(key));
  return used;
}
export function addQuestionsSection(markdown, keys, section) {
  const used = usedKeys(markdown);
  for (const key of keys) used.add(key);
  const rest = String(markdown || '').replace(USED, '').trim();
  return `<!-- myhome-used: ${[...used].join(' ')} -->\n\n${rest ? `${rest}\n\n` : ''}${section}`;
}

// Nút "Tạo" trên một thẻ: anh tự ghi câu hỏi (hoặc mặt trước), Claude soạn phần còn lại dựa vào Dàn ý + Chuẩn hoá của bài.
// Trắc nghiệm: giữ nguyên câu hỏi và các lựa chọn anh đã ghi (lựa chọn đang chấm là đáp án đúng), chỉ soạn thêm cho đủ 4.
const FILL_CONTEXT_MAX = 30000;
const cleanContext = value => String(value || '').replace(/<!--[\s\S]*?-->/g, '').replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, '$1').trim();
export const filledChoices = card => (card?.choices || []).slice(0, 4).map(choice => String(choice || '').trim()).filter(Boolean);
export function fillQuestionPrompt({ info = {}, card, context = {} }) {
  const facts = [['Học kì', info.semester], ['Học phần', info.course], ['Giảng viên', info.lecturer], ['Bài', info.lesson]].filter(([, value]) => String(value || '').trim()).map(([key, value]) => `- ${key}: ${value}`).join('\n');
  let outline = cleanContext(context.outline), normalized = cleanContext(context.normalize);
  if (outline.length > FILL_CONTEXT_MAX) outline = outline.slice(0, FILL_CONTEXT_MAX);
  normalized = normalized.slice(0, Math.max(0, FILL_CONTEXT_MAX - outline.length));
  const lesson = [outline && `<dan-y>\n${outline}\n</dan-y>`, normalized && `<chuan-hoa>\n${normalized}\n</chuan-hoa>`].filter(Boolean).join('\n\n');
  const head = `Soạn tiếp một câu hỏi ôn tập lý thuyết cho MyHome. Anh đã tự ghi phần đề, em soạn phần còn lại.

Thông tin bài:
${facts}

Nội dung bài (chỉ dùng kiến thức trong đây):
${lesson || '(không có)'}
`;
  const style = `- Bám sát nội dung bài, chỉ dùng kiến thức có trong bài. Viết đúng chính tả tiếng Việt; chỗ nào trong bài bị sai chính tả thì sửa lại cho đúng.`;
  if (card?.type !== 'mcq') {
    return `${head}
Mặt trước thẻ lật anh đã ghi (giữ nguyên, không sửa):
<mat-truoc>
${String(card?.front || '').trim()}
</mat-truoc>

Yêu cầu:
- back: mặt sau trả lời đúng và đủ ý cho mặt trước, ngắn gọn, tự đứng được (ưu tiên gạch đầu dòng "- " khi có nhiều ý).
${style}

Chỉ trả về MỘT JSON đúng dạng sau, không giải thích, không bọc trong \`\`\`:
{"back":"…"}`;
  }
  const have = filledChoices(card);
  const mine = have.length ? `
Các lựa chọn anh đã ghi (giữ nguyên chữ, đặt ở đầu mảng choices theo đúng thứ tự này${card.choices[card.correct]?.trim() ? `; lựa chọn "${card.choices[card.correct].trim()}" là ĐÁP ÁN ĐÚNG` : ''}):
${have.map(choice => `- ${choice}`).join('\n')}
` : '';
  return `${head}
Câu hỏi anh đã ghi (giữ nguyên, không sửa):
<cau-hoi>
${String(card.question || '').trim()}
</cau-hoi>
${mine}
Yêu cầu:
- Soạn cho đủ 4 lựa chọn với 1 đáp án đúng, trả lời đúng câu hỏi theo nội dung bài.
- Mỗi lựa chọn là một nội dung kiến thức cụ thể, tự đứng được: nhắc lại chủ ngữ khi cần để đọc riêng một mình vẫn đủ và đúng nghĩa. Bốn lựa chọn dài gần bằng nhau, cùng dạng câu, cùng mức chi tiết, để người học phải hiểu bài mới chọn đúng.
- Phương án nhiễu và mệnh đề sai ưu tiên lấy nội dung gần trong cùng bài (khái niệm, cấu trúc, đặc điểm cùng nhóm, ví dụ hỏi về cơ thì dùng "bó cơ", "sợi cơ", "nhục tiết"), hoặc ý nhiễu hợp lý mà người chưa học kỹ dễ chọn nhầm; mỗi phương án nghe đều có lý, phải hiểu bài mới loại được. Viết cùng giọng khẳng định như đáp án đúng.
- Câu hỏi dạng liệt kê nhiều ý (ví dụ "gồm những xương nào?"): mỗi lựa chọn là một danh sách; đáp án đúng liệt kê đủ các ý; mỗi phương án nhiễu thiếu một ý, thêm một ý có thật trong bài hoặc tráo một ý.
- ${EXPLANATION_RULE.replace(/\n- /g, '\n  ')}
${style}

Chỉ trả về MỘT JSON đúng dạng sau, không giải thích, không bọc trong \`\`\`:
{"choices":["…","…","…","…"],"correct":0,"explanation":"…"}`;
}
// Đọc kết quả của nút "Tạo" → { card, aid, shuffle } (shuffle = được xáo lựa chọn, chỉ khi anh chưa ghi lựa chọn nào).
export function parseFill(text, card) {
  const raw = stripFence(text);
  const start = raw.indexOf('{'), end = raw.lastIndexOf('}');
  let data;
  try { data = JSON.parse(raw.slice(start, end + 1)); } catch { throw new Error('Không đọc được kết quả của Claude.'); }
  const guide = String(data?.guide || '').trim().slice(0, 12000);
  if (card.type !== 'mcq') {
    const back = plainBold(data?.back);
    if (!back) throw new Error('Claude không trả về mặt sau.');
    return { card: { ...card, back }, aid: { guide, hints: [] }, shuffle: false };
  }
  const have = filledChoices(card);
  const given = (Array.isArray(data?.choices) ? data.choices : []).map(plainBold).filter(Boolean);
  const extra = given.filter(choice => !have.some(mine => mine.toLowerCase() === choice.toLowerCase()));
  const choices = [...have, ...extra].slice(0, 4);
  if (choices.length < 4) throw new Error('Claude không trả về đủ 4 lựa chọn.');
  const mineCorrect = String(card.choices?.[card.correct] || '').trim();
  const theirs = given[Number(data?.correct)] || '';
  const correctText = mineCorrect || theirs;
  const correct = Math.max(0, choices.findIndex(choice => choice.toLowerCase() === correctText.toLowerCase()));
  const hintFor = choice => String(data?.hints?.[given.findIndex(item => item.toLowerCase() === choice.toLowerCase())] ?? '').trim().slice(0, 80);
  const explanation = String(card.explanation || '').trim() || plainHeadings(plainBold(data?.explanation));
  const next = normalizeCard({ ...card, question: card.question, choices, correct, explanation: orderVerdicts(explanation, choices) });
  return { card: next, aid: { guide, hints: choices.map(hintFor) }, shuffle: !have.length };
}
// 0.6.90: file bước "có nội dung" khi còn chữ ngoài dòng trống và tiêu đề rỗng ("# " sót lại sau khi xoá hết vẫn tính là chưa có).
export const hasContent = md => String(md || '').split('\n').some(line => line.trim() && !/^\s*#{1,6}\s*$/.test(line));
// Dấu của Nội dung lúc Chuẩn hoá (so lại để biết Nội dung đã sửa sau lần Chuẩn hoá gần nhất). Bỏ khoảng trắng đầu/cuối dòng và dòng trống.
export function contentMark(md) {
  const text = String(md || '').replace(/\r/g, '').split('\n').map(line => line.trim()).filter(Boolean).join('\n');
  let hash = 5381;
  for (let i = 0; i < text.length; i += 1) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0;
  return `${text.length}:${hash.toString(36)}`;
}
// Chuẩn hoá cần chạy lại: đã có Chuẩn hoá, có dấu Nội dung lúc chuẩn hoá (bài chuẩn hoá trước 0.6.90 không có dấu thì thôi) và Nội dung đã khác.
export const normalizeStale = (extract, normalize, mark) => hasContent(normalize) && !!mark && contentMark(extract) !== mark;
// Nút "Xoá toàn bộ nội dung bài học" (0.6.90, anh chốt "xoá là xoá hết"): mọi file Soạn bài của MỘT bài trong kho Obsidian
//   (thư mục ẩn .soan-bai/<bài>/, file Chuẩn hoá thấy được, Tổng quan cũ, cả chỗ cũ trước 0.6.62), thư mục để dọn nếu trống,
//   mã Google Docs của bài và mã nhớ trên máy. Chỉ là file mang tên các bước trong thư mục riêng của bài — không bao giờ cả thư mục GV/học phần.
// 0.6.93: tên bài đổi (kể cả từ chưa có tên sang có tên) thì thư mục Soạn bài, file "<bài>.md" và mã bài (Docs, dữ liệu máy) đổi theo.
//   Các cặp [chỗ cũ, chỗ mới] để chuyển file Soạn bài sang tên mới; mã cũ/mới để chuyển dữ liệu nhớ trên máy. Tên giống nhau thì không có gì.
//   Tên bài cũ có thể đoán: phần trước ": " (lúc chưa nhập tên bài, "B1 – LT1 (4 tiết)").
export const bareLessonName = name => String(name || '').split(': ')[0].trim();
export function renameMoves(session, lessonIndex = 0, oldName = '', newName = '') {
  const from = lessonFolder(session, lessonIndex, oldName), to = lessonFolder(session, lessonIndex, newName);
  if (from === to) return { from, to, moves: [], oldKey: '', newKey: '' };
  const moves = [...lessonFiles().map(name => [`${from}/${name}`, `${to}/${name}`]), [stageFile(from, 'normalize'), stageFile(to, 'normalize')], [oldOverviewFile(from), oldOverviewFile(to)]];
  return { from, to, moves: moves.filter(([source, target], index) => source !== target && moves.findIndex(([other]) => other === source) === index), oldKey: oldLessonFolder(session, lessonIndex, oldName), newKey: oldLessonFolder(session, lessonIndex, newName) };
}
export function lessonCleanup(session, lessonIndex = 0, lessonName = '') {
  const key = oldLessonFolder(session, lessonIndex, lessonName);
  const folders = [...new Set([lessonFolder(session, lessonIndex, lessonName), midLessonFolder(session, lessonName), key].filter(Boolean))];
  const folder = folders[0];
  const files = [...new Set([...folders.flatMap(dir => lessonFiles().map(name => `${dir}/${name}`)), stageFile(folder, 'normalize'), oldOverviewFile(folder)])];
  const docKeys = [...new Set([lessonDocKeyOf(key), ...STAGES.map(stage => stageDocKey(key, stage.id))])];
  return { key, files, folders, docKeys };
}
