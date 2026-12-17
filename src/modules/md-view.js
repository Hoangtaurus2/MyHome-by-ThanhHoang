// Hiển thị markdown trong Soạn bài (0.6.61): công thức $...$ / $$...$$ vẽ bằng KaTeX, chữ đậm, nghiêng, tiêu đề, danh sách lồng, bảng.
// Bên nguồn của Bộ câu hỏi sửa được: công thức là một khối không sửa (data-raw giữ nguyên chữ gốc), đọc lại bằng rawText().
import katex from 'katex';

const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
// $$…$$ trước, rồi $…$ (không bắt đầu/kết thúc bằng khoảng trắng, không qua dòng) để "giá $5 và $6" không bị nhận nhầm.
export const MATH = /\$\$([\s\S]+?)\$\$|\$(?![\s$])((?:\\\$|[^$\n])+?)(?<![\s\\])\$/g;

export const hasMath = text => { MATH.lastIndex = 0; return MATH.test(String(text || '')); };

export function mathHtml(raw, tex, display, editable) {
  const html = katex.renderToString(tex.trim(), { throwOnError: false, displayMode: display, output: 'html', strict: 'ignore' });
  return editable
    ? `<span class="md-math" contenteditable="false" data-raw="${esc(raw)}">${html}</span>`
    : `<span class="md-math${display ? ' is-display' : ''}">${html}</span>`;
}

// Một dòng chữ → HTML. editable: chỉ vẽ những gì shownLine() đã bỏ dấu (chữ đậm) + công thức, để sửa xong ghi lại đúng md.
export function inlineHtml(text, { editable = false, rich = false } = {}) {
  const parts = [];
  const hold = html => `\u0000${parts.push(html) - 1}\u0000`;
  let source = String(text ?? '');
  if (!editable) {
    source = source
      .replace(/\s*<span[^>]*>([\s\S]*?)<\/span>/g, (_, inner) => ` ${hold(`<span class="md-note">${esc(inner.replace(/<[^>]+>/g, ''))}</span>`)}`)
      .replace(/\[\[([^\]|]*)(?:\|([^\]]*))?\]\]/g, (_, target, label) => label || target.split('/').pop().replace(/#/g, ' › '));
  }
  source = source.replace(MATH, (raw, block, inline) => hold(mathHtml(raw, block ?? inline, block !== undefined && !editable, editable)));
  let html = esc(source).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  if (!editable || rich) { // rich: sửa tại chỗ (0.6.85) vẫn thấy nghiêng/tô/gạch như khi xem
    html = html
      .replace(/(^|[^*\w])\*(?![\s*])(.+?)\*(?!\w)/g, '$1<em>$2</em>')
      .replace(/==(.+?)==/g, '<mark>$1</mark>')
      .replace(/~~(.+?)~~/g, '<s>$1</s>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');
  }
  return html.replace(/\u0000(\d+)\u0000/g, (_, index) => parts[Number(index)]);
}

// Đọc chữ gốc của một vùng đã vẽ: công thức trả lại "$…$", <br> thành xuống dòng.
export function rawText(node) {
  if (!node) return '';
  if (node.nodeType === 3) return node.nodeValue;
  if (node.nodeType !== 1 && node.nodeType !== 11) return '';
  if (node.nodeType === 1 && node.dataset?.raw !== undefined) return node.dataset.raw;
  if (node.nodeName === 'BR') return '\n';
  let out = '';
  for (const child of node.childNodes) out += rawText(child);
  return out;
}

// Đọc lại md của một ô đang sửa tại chỗ (0.6.85): chữ đậm/nghiêng… trả lại dấu md, công thức trả "$…$".
export function mdFromEdit(node) {
  if (!node) return '';
  if (node.nodeType === 3) return node.nodeValue.replace(/\u00a0/g, ' ');
  if (node.nodeType !== 1 && node.nodeType !== 11) return '';
  if (node.nodeType === 1 && node.dataset?.raw !== undefined) return node.dataset.raw;
  if (node.nodeName === 'BR') return ' ';
  let inner = '';
  for (const child of node.childNodes) inner += mdFromEdit(child);
  const wrap = mark => (inner.trim() ? `${mark}${inner}${mark}` : inner);
  switch (node.nodeName) {
    case 'STRONG': case 'B': return wrap('**');
    case 'EM': case 'I': return wrap('*');
    case 'MARK': return wrap('==');
    case 'S': case 'DEL': return wrap('~~');
    case 'CODE': return wrap('`');
    case 'DIV': case 'P': return ` ${inner}`;
    default: return inner;
  }
}

const cells = line => line.trim().replace(/^\||\|$/g, '').split('|').map(cell => cell.trim());
const isRule = line => /^\s*\|?\s*:?-{2,}/.test(line);

// Cả file md → HTML để xem (bước Nội dung / Chuẩn hoá / Dàn ý): danh sách lồng theo thụt lề, bảng, công thức riêng dòng.
// Mỗi khối mang data-line = số dòng trong file md, để bấm đôi vào chữ thì mở đúng chỗ đó mà sửa.
export function markdownHtml(markdown) {
  // Link Obsidian đổi trước (dấu | trong [[đích|nhãn]] không bị tách thành cột bảng).
  const lines = String(markdown || '').replace(/\r/g, '').replace(/<!--[\s\S]*?-->/g, match => match.replace(/[^\n]/g, ''))
    .replace(/\[\[([^\]|]*)(?:\|([^\]]*))?\]\]/g, (_, target, label) => label || target.split('/').pop().replace(/#/g, ' › ')).split('\n');
  const out = [];
  const stack = []; // các danh sách đang mở: { kind, indent }
  const closeTo = indent => { while (stack.length && stack[stack.length - 1].indent >= indent) out.push(`</li></${stack.pop().kind}>`); };
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!line.trim()) { closeTo(0); continue; }
    if (/^\s*\$\$\s*$/.test(line)) { // khối $$ nhiều dòng
      const body = [];
      index += 1;
      while (index < lines.length && !/^\s*\$\$\s*$/.test(lines[index])) { body.push(lines[index]); index += 1; }
      closeTo(0);
      out.push(`<div class="md-block" data-line="${index - body.length - 1}">${mathHtml('', body.join('\n'), true, false)}</div>`);
      continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      closeTo(0);
      const level = heading[1].length;
      // Mục trong chủ đề (### trở xuống) chỉ hiện chữ: "A. Định nghĩa", "1. Khái niệm", "1.1. Nguyên lý" → bỏ số/chữ đầu (file giữ nguyên).
      const title = level >= 3 ? heading[2].replace(/^(?:[A-Za-zĐđ]|\d+(?:\.\d+)*)[.)]\s+/, '') : heading[2];
      out.push(`<h${level} data-line="${index}">${inlineHtml(title)}</h${level}>`);
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { closeTo(0); out.push('<hr>'); continue; }
    if (/^\s*\|/.test(line)) {
      closeTo(0);
      const rows = [], start = index;
      while (index < lines.length && /^\s*\|/.test(lines[index])) { rows.push(lines[index]); index += 1; }
      index -= 1;
      const head = rows.length > 1 && isRule(rows[1]);
      const body = rows.map((row, at) => ({ row, line: start + at })).filter(({ row }) => !isRule(row));
      out.push(`<div class="md-table" data-line="${start}"><table>${body.map(({ row, line: rowLine }, at) => `<tr>${cells(row).map((cell, col) => { const tag = head && at === 0 ? 'th' : 'td'; return `<${tag} data-cell="${rowLine}:${col}">${inlineHtml(cell)}</${tag}>`; }).join('')}</tr>`).join('')}</table></div>`);
      continue;
    }
    // Dòng thông tin đầu bài (không phải kiến thức): chữ nhỏ, xám, kể cả khi viết dạng gạch đầu dòng.
    const meta = line.match(/^\s*(?:[-*+]\s+)?((?:\*\*)?(?:Học phần|Giảng viên|Thời gian soạn|Tài liệu)(?:\*\*)?\s*:.*)$/);
    if (meta) { closeTo(0); out.push(`<p class="md-meta" data-line="${index}">${inlineHtml(meta[1])}</p>`); continue; }
    const item = line.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
    if (item) {
      const indent = item[1].replace(/\t/g, '  ').length;
      const kind = /\d/.test(item[2]) ? 'ol' : 'ul';
      const top = stack[stack.length - 1];
      if (top && top.indent > indent) closeTo(indent + 1);
      const same = stack[stack.length - 1];
      if (same && same.indent === indent && same.kind === kind) out.push('</li>');
      else {
        if (same && same.indent === indent) { out.push(`</li></${stack.pop().kind}>`); }
        out.push(kind === 'ol' ? `<ol start="${parseInt(item[2], 10)}">` : '<ul>');
        stack.push({ kind, indent });
      }
      out.push(`<li data-line="${index}"><span class="md-li-text" data-line="${index}">${inlineHtml(item[3])}</span>`);
      continue;
    }
    closeTo(0);
    out.push(`<p data-line="${index}">${inlineHtml(line.trim())}</p>`);
  }
  closeTo(0);
  return out.join('\n');
}
