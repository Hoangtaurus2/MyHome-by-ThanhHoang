// Hiển thị markdown trong Soạn bài (0.6.61): công thức $...$ / $$...$$ vẽ bằng KaTeX, chữ đậm, nghiêng, tiêu đề, danh sách lồng, bảng.
// Bên nguồn của Bộ câu hỏi sửa được: công thức là một khối không sửa (data-raw giữ nguyên chữ gốc), đọc lại bằng rawText().
import katex from 'katex';

const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
// $$…$$ trước, rồi $…$ (không bắt đầu/kết thúc bằng khoảng trắng, không qua dòng) để "giá $5 và $6" không bị nhận nhầm.
export const MATH = /\$\$([\s\S]+?)\$\$|\$(?![\s$])((?:\\\$|[^$\n])+?)(?<![\s\\])\$/g;

// 0.6.91: chữ đỏ = ghi chú của Claude khi Chuẩn hoá (phần bổ sung, sửa, cần kiểm lại). Lưu trong md bằng <font color> (Obsidian hiện đỏ,
//   không lẫn với <span> ghi chú (Slide …)). Khung xem/sửa vẽ thành <span class="md-red">, sửa chữ bên trong vẫn giữ màu.
export const RED = '#c0392b';
export const RED_TAG = /<font\b[^>]*>|<\/font>/gi;
export const redWrap = text => `<font color="${RED}">${text}</font>`;
export const hasMath = text => { MATH.lastIndex = 0; return MATH.test(String(text || '')); };
// 0.7.48: chữ có bảng md (dòng "| … |").
export const hasTable = text => /^\s*\|.*\|\s*$/m.test(String(text || ''));
// 0.7.48: chữ có định dạng md cần vẽ (công thức, bảng, gạch đầu dòng, tiêu đề, chữ đậm) — ô Giải thích ở bước Bộ câu hỏi.
export const hasMarkdown = text => hasMath(text) || hasTable(text) || /^\s*(?:[-*+]|\d+[.)]|#{1,6})\s|\*\*[^*\n]+\*\*/m.test(String(text || ''));
// 0.7.49 (anh chốt): ô Giải thích hiện tiêu đề phần chỉ in đậm, bỏ số đầu ("1.", "1.1.", "II.", "A."); các dòng dưới nó lùi về cấp 1.
//   Dòng đánh số chỉ coi là tiêu đề khi dòng kế tiếp là gạch đầu dòng ("1. A" rồi "2. B" vẫn là danh sách). Chỉ đổi cách hiện, md lưu giữ nguyên.
const TITLE_NUMBER = /^(?:\d+(?:\.\d+)*|[IVXLC]+|[A-Za-zĐđ])[.)][ \t]+/;
export function explainMd(md) {
  const lines = String(md || '').replace(/\r/g, '').split('\n');
  const nextLine = at => lines.slice(at + 1).find(line => line.trim()) || '';
  const isTitle = (line, at) => !/^\s/.test(line) && (/^#{1,6}[ \t]+\S/.test(line) || (TITLE_NUMBER.test(line) && /\S/.test(line.replace(TITLE_NUMBER, '')) && /^\s*[-*+][ \t]/.test(nextLine(at))));
  const indent = line => line.match(/^ */)[0].length;
  const out = [];
  for (let at = 0; at < lines.length; at += 1) {
    if (!isTitle(lines[at], at)) { out.push(lines[at]); continue; }
    const title = lines[at].replace(/^#{1,6}[ \t]+/, '').replace(TITLE_NUMBER, '').trim().replace(/^\*\*(.*)\*\*$/, '$1');
    out.push(`**${title}**`);
    let end = at + 1;
    while (end < lines.length && !isTitle(lines[end], end)) end += 1;
    const body = lines.slice(at + 1, end);
    const cut = Math.min(...body.filter(line => line.trim()).map(indent));
    out.push(...body.map(line => (Number.isFinite(cut) ? line.slice(Math.min(cut, indent(line))) : line)));
    at = end - 1;
  }
  return out.join('\n');
}

export function mathHtml(raw, tex, display, editable) {
  const html = katex.renderToString(tex.trim(), { throwOnError: false, displayMode: display, output: 'html', strict: 'ignore' });
  const cls = `md-math${display ? ' is-display' : ''}`;
  return editable
    ? `<span class="${cls}" contenteditable="false" data-raw="${esc(raw)}">${html}</span>`
    : `<span class="${cls}">${html}</span>`;
}

// Một dòng chữ → HTML. editable: chỉ vẽ những gì shownLine() đã bỏ dấu (chữ đậm) + công thức, để sửa xong ghi lại đúng md.
// live (0.6.85, khung xem sửa được): vẽ như khi xem, nhưng công thức, ghi chú <span>, link [[…]] là chip không sửa, giữ chữ gốc trong data-raw.
//   live là danh sách link đã thay bằng mã \u0001N\u0001 (markdownHtml thay trước để dấu | trong link không tách cột bảng).
export function inlineHtml(text, { editable = false, rich = false, live = null } = {}) {
  const parts = [];
  const hold = html => `\u0000${parts.push(html) - 1}\u0000`;
  const label = (target, name) => name || target.split('/').pop().replace(/#/g, ' › ');
  let source = String(text ?? '');
  if (live) {
    source = source
      .replace(/\s*<span[^>]*>([\s\S]*?)<\/span>/g, (raw, inner) => hold(`<span class="md-note" contenteditable="false" data-raw="${esc(raw)}"> ${esc(inner.replace(/<[^>]+>/g, ''))}</span>`))
      .replace(/\u0001(\d+)\u0001/g, (_, index) => { const raw = live[Number(index)]; const [, target, name] = raw.match(/^\[\[([^\]|]*)(?:\|([^\]]*))?\]\]$/); return hold(`<span class="md-link" contenteditable="false" data-raw="${esc(raw)}">${esc(label(target, name))}</span>`); });
  } else if (!editable) {
    source = source
      .replace(/\s*<span[^>]*>([\s\S]*?)<\/span>/g, (_, inner) => ` ${hold(`<span class="md-note">${esc(inner.replace(/<[^>]+>/g, ''))}</span>`)}`)
      .replace(/\[\[([^\]|]*)(?:\|([^\]]*))?\]\]/g, (_, target, name) => label(target, name));
  }
  source = source.replace(RED_TAG, tag => (editable && !live ? '' : hold(tag.startsWith('</') ? '</span>' : '<span class="md-red">')));
  source = source.replace(MATH, (raw, block, inline) => hold(mathHtml(raw, block ?? inline, block !== undefined && (live || !editable), editable || !!live)));
  let html = esc(source).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  if (!editable || rich) { // rich: sửa tại chỗ vẫn thấy nghiêng/tô/gạch như khi xem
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

// Đọc lại md của một khối đang sửa tại chỗ (0.6.85): chữ đậm/nghiêng… trả lại dấu md, công thức trả "$…$".
export function mdFromEdit(node) {
  if (!node) return '';
  if (node.nodeType === 3) return node.nodeValue.replace(/\u00a0/g, ' ');
  if (node.nodeType !== 1 && node.nodeType !== 11) return '';
  if (node.nodeType === 1 && node.dataset?.raw !== undefined) return node.dataset.raw;
  if (node.nodeName === 'BR') return ' ';
  if (node.nodeName === 'UL' || node.nodeName === 'OL') return ''; // danh sách con là khối riêng
  let inner = '';
  for (const child of node.childNodes) inner += mdFromEdit(child);
  // Khoảng trắng đầu/cuối để ngoài dấu ("** x**" không thành chữ đậm trong md).
  const wrap = mark => { const [, lead, body, tail] = inner.match(/^(\s*)([\s\S]*?)(\s*)$/); return body ? `${lead}${mark}${body}${mark}${tail}` : inner; };
  if (node.nodeName === 'SPAN' && node.classList?.contains('md-red')) { const [, lead, body, tail] = inner.match(/^(\s*)([\s\S]*?)(\s*)$/); return body ? `${lead}${redWrap(body)}${tail}` : inner; }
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

// Tách ô bảng: dấu \| (đã thoát) là chữ trong ô, không phải chỗ tách cột (0.7.10).
const cells = line => line.trim().replace(/^\|/, '').replace(/(^|[^\\])\|$/, '$1').split(/(?<!\\)\|/).map(cell => cell.trim());
const isRule = line => /^\s*\|?\s*:?-{2,}/.test(line);

// Chữ một ô bảng → HTML: \| hiện thành |, <br> là xuống dòng trong ô (data-br để đọc lại thành <br>).
const cellHtml = (cell, show) => cell.split(/<br\s*\/?>/i).map(part => show(part.replace(/\\\|/g, '|'))).join('<br data-br>');

// Cả file md → HTML để xem (bước Nội dung / Chuẩn hoá / Dàn ý): danh sách lồng theo thụt lề, bảng, công thức riêng dòng.
// Mỗi khối mang data-line = số dòng trong file md (ô bảng: data-cell = "dòng:cột"), để sửa trên khung xem thì ghi đúng dòng đó.
export function markdownHtml(markdown) {
  // Link Obsidian thay bằng mã trước (dấu | trong [[đích|nhãn]] không bị tách thành cột bảng), inlineHtml vẽ lại thành chip.
  const links = [];
  const lines = String(markdown || '').replace(/\r/g, '').replace(/<!--[\s\S]*?-->/g, match => match.replace(/[^\n]/g, ''))
    .replace(/\[\[[^\]]*\]\]/g, raw => `\u0001${links.push(raw) - 1}\u0001`).split('\n');
  const show = text => inlineHtml(text, { live: links });
  const out = [];
  const stack = []; // các danh sách đang mở: { kind, indent }
  const closeTo = indent => { while (stack.length && stack[stack.length - 1].indent >= indent) out.push(`</li></${stack.pop().kind}>`); };
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!line.trim()) { // dòng trống giữa hai dòng gạch đầu (danh sách "thưa") không cắt danh sách, để thụt lề vẫn lồng đúng cấp
      let next = index + 1;
      while (next < lines.length && !lines[next].trim()) next += 1;
      if (!(stack.length && /^\s*([-*+]|\d+[.)])\s+/.test(lines[next] || ''))) closeTo(0);
      continue;
    }
    if (/^\s*\$\$\s*$/.test(line)) { // khối $$ nhiều dòng
      const body = [];
      index += 1;
      while (index < lines.length && !/^\s*\$\$\s*$/.test(lines[index])) { body.push(lines[index]); index += 1; }
      closeTo(0);
      out.push(`<div class="md-block" contenteditable="false" data-line="${index - body.length - 1}" data-end="${index}">${mathHtml('', body.join('\n'), true, false)}</div>`);
      continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      closeTo(0);
      const level = heading[1].length;
      // Mục trong chủ đề (### trở xuống) chỉ hiện chữ: "A. Định nghĩa", "1. Khái niệm", "1.1. Nguyên lý" → bỏ số/chữ đầu (file giữ nguyên).
      const number = level >= 3 ? (heading[2].match(/^(?:[A-Za-zĐđ]|\d+(?:\.\d+)*)[.)]\s+/) || [''])[0] : '';
      const kept = number ? `<span hidden contenteditable="false" data-raw="${number.replace(/"/g, '&quot;')}"></span>` : ''; // số bỏ đi vẫn giữ khi ghi lại
      out.push(`<h${level} data-line="${index}">${kept}${show(heading[2].slice(number.length)) || '<br>'}</h${level}>`);
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { closeTo(0); out.push(`<hr contenteditable="false" data-line="${index}" data-end="${index}">`); continue; }
    if (/^\s*\|/.test(line)) {
      closeTo(0);
      const rows = [], start = index;
      while (index < lines.length && /^\s*\|/.test(lines[index])) { rows.push(lines[index]); index += 1; }
      index -= 1;
      const head = rows.length > 1 && isRule(rows[1]);
      const body = rows.map((row, at) => ({ row, line: start + at })).filter(({ row }) => !isRule(row));
      out.push(`<div class="md-table" data-line="${start}" data-end="${index}"><table>${body.map(({ row, line: rowLine }, at) => `<tr>${cells(row).map((cell, col) => { const tag = head && at === 0 ? 'th' : 'td'; return `<${tag} data-cell="${rowLine}:${col}">${cellHtml(cell, show) || '<br>'}</${tag}>`; }).join('')}</tr>`).join('')}</table></div>`);
      continue;
    }
    // Dòng thông tin đầu bài (không phải kiến thức): chữ nhỏ, xám, kể cả khi viết dạng gạch đầu dòng.
    const meta = line.match(/^\s*(?:[-*+]\s+)?((?:\*\*)?(?:Học phần|Giảng viên|Thời gian soạn|Tài liệu)(?:\*\*)?\s*:.*)$/);
    if (meta) { closeTo(0); out.push(`<p class="md-meta" data-line="${index}">${show(meta[1])}</p>`); continue; }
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
      // Dòng rỗng có <br>: WebKit (app Mac) không đặt được dấu nháy trong thẻ rỗng, chữ gõ vào sẽ chạy sang dòng dưới (0.7.9).
      out.push(`<li data-line="${index}"><span class="md-li-text" data-line="${index}">${show(item[3]) || '<br>'}</span>`);
      continue;
    }
    closeTo(0);
    out.push(`<p data-line="${index}">${show(line.trim())}</p>`);
  }
  closeTo(0);
  return out.join('\n');
}

// Thanh định dạng Soạn bài (0.6.86): đổi kiểu một dòng md. kind: h1…h3 (bấm lại cùng cấp thì về chữ thường), bullet (bật/tắt chấm tròn),
//   indent / outdent (thụt vào / lùi ra một cấp; đoạn thường thụt vào thành gạch đầu, gạch đầu ngoài cùng lùi ra thành chữ thường).
//   unit: khoảng thụt lề của file (indentUnit), mark: dấu gạch đầu của file (bulletMark). Dòng đánh số đổi kiểu thì giữ số trong chữ.
const LINE = /^(\s*)(#{1,6}\s+|(?:[-*+]|\d+[.)])\s+)?(.*)$/;
export function formatLine(line, kind, unit = '  ', mark = '-') {
  const [, indent, marker = '', rest] = String(line).match(LINE);
  const heading = /^#/.test(marker) ? marker.trim().length : 0;
  const bullet = /^[-*+]/.test(marker), numbered = /^\d/.test(marker);
  const text = numbered ? `${marker}${rest}` : rest; // "1. Định nghĩa" thành tiêu đề vẫn giữ "1."
  if (/^h[1-6]$/.test(kind)) { const level = Number(kind[1]); return heading === level ? rest : `${'#'.repeat(level)} ${text}`; }
  if (kind === 'bullet') return bullet ? rest : `${bullet || numbered ? indent : ''}${mark} ${heading ? rest : text.replace(/^\d+[.)]\s+/, '')}`;
  if (kind === 'indent') return bullet || numbered ? `${indent}${unit}${marker}${rest}` : heading ? line : `${mark} ${rest}`;
  if (kind === 'outdent') {
    if (!(bullet || numbered)) return line;
    return indent ? `${indent.replace(/\t/g, unit).slice(unit.length)}${marker}${rest}` : rest;
  }
  return line;
}
// Khoảng thụt lề một cấp của file: 4 dấu cách nếu file chỉ thụt 4, còn lại 2.
export const indentUnit = md => (!/^ {2}(?:[-*+]|\d+[.)])\s/m.test(md) && /^ {4}(?:[-*+]|\d+[.)])\s/m.test(md) ? '    ' : '  ');
// Dấu gạch đầu file hay dùng ("*" hoặc "-").
export const bulletMark = md => ((md.match(/^\s*\*\s/gm) || []).length > (md.match(/^\s*-\s/gm) || []).length ? '*' : '-');
// Enter ở dòng gạch đầu / đánh số (0.6.88, giống Google Docs): dòng at giữ phần chữ trước dấu nháy (head), dòng mới CÙNG CẤP chèn ngay dưới
//   (trước các dòng con — các con thuộc dòng mới) mang phần chữ sau dấu nháy (tail). Dòng số: dòng mới +1, các dòng số cùng cấp phía sau +1.
export function enterItem(md, at, head, tail) {
  const lines = md.split('\n');
  const m = (lines[at] ?? '').match(/^(\s*)([-*+]|(\d+)([.)]))(\s+)/);
  if (!m) return null;
  const [, indent, marker, number, mark, gap] = m;
  const bump = n => `${Number(n) + 1}`;
  lines.splice(at, 1, `${indent}${marker}${gap}${head}`, `${indent}${number ? bump(number) + mark : marker}${gap}${tail}`);
  if (number) {
    for (let i = at + 2; i < lines.length; i += 1) {
      if (!lines[i].trim()) continue;
      const own = lines[i].match(/^(\s*)/)[1].length;
      if (own > indent.length) continue; // dòng con
      const same = own === indent.length && lines[i].match(/^(\s*)(\d+)([.)])(\s+.*)$/);
      if (!same) break;
      lines[i] = `${same[1]}${bump(same[2])}${same[3]}${same[4]}`;
    }
  }
  return lines.join('\n');
}
// Enter ở dòng gạch đầu RỖNG: lùi ra một cấp (như Shift+Tab); ở cấp ngoài cùng thì thành dòng thường (rỗng).
export const enterEmptyItem = (md, at, unit = indentUnit(md)) => {
  const lines = md.split('\n');
  lines[at] = formatLine(lines[at], 'outdent', unit);
  return lines.join('\n');
};
// Xoá qua chỗ nối hai dòng (0.7.9, giống Google Docs). Chỉ đổi dòng chữ: đoạn, tiêu đề, gạch đầu; gặp bảng, công thức $$, đường kẻ thì trả null.
const PREFIX = /^(\s*(?:#{1,6}\s+|(?:[-*+]|\d+[.)])\s+)?)/;
export const linePrefix = line => String(line ?? '').match(PREFIX)[1];
const lineBody = line => String(line ?? '').slice(linePrefix(line).length);
const isTextLine = line => Boolean(String(line ?? '').trim()) && !/^\s*\|/.test(line) && !/^\s*\$\$\s*$/.test(line) && !/^\s*([-*_])(\s*\1){2,}\s*$/.test(line);
const ITEM = /^\s*(?:[-*+]|\d+[.)])(?:\s|$)/;
// Nối chữ của dòng from vào cuối dòng to (to < from), bỏ các dòng từ to+1 tới from. Dòng con của dòng from giữ nguyên chỗ.
// Hai đoạn đậm/nghiêng liền nhau sau khi nối thì gộp làm một ("**a****b**" → "**ab**").
const tidyJoin = text => text.replace(/(\S)\*\*\*\*(?=\S)/g, '$1');
const joinInto = (lines, to, from, text) => {
  lines[to] = linePrefix(lines[to]) + tidyJoin(lineBody(lines[to]).replace(/\s+$/, '') + text);
  lines.splice(to + 1, from - to);
  return lines.join('\n');
};
// Backspace ở đầu dòng at. Gạch đầu: bỏ dấu chấm (cấp con thì lùi một cấp). Tiêu đề: thành chữ thường.
//   Đoạn thường: nối vào cuối dòng chữ phía trên. Trả { md, line } (line = dòng chứa dấu nháy) hoặc null.
export function backspaceAt(md, at, unit = indentUnit(md)) {
  const lines = String(md).split('\n');
  const line = lines[at];
  if (line === undefined) return null;
  if (ITEM.test(line)) { lines[at] = formatLine(line, 'outdent', unit); return { md: lines.join('\n'), line: at }; }
  if (/^\s*#{1,6}\s/.test(line)) { lines[at] = lineBody(line); return { md: lines.join('\n'), line: at }; }
  let to = at - 1;
  while (to >= 0 && !lines[to].trim()) to -= 1;
  if (to < 0 || !isTextLine(lines[to])) return null;
  return { md: joinInto(lines, to, at, line.trim()), line: to };
}
// Delete ở cuối dòng at: nối dòng chữ kế tiếp vào (bỏ dấu chấm / # của dòng dưới).
export function deleteForwardAt(md, at) {
  const lines = String(md).split('\n');
  if (lines[at] === undefined || !isTextLine(lines[at]) && lines[at].trim()) return null;
  let from = at + 1;
  while (from < lines.length && !lines[from].trim()) from += 1;
  if (from >= lines.length || !isTextLine(lines[from])) return null;
  return joinInto(lines, at, from, lineBody(lines[from]).trim());
}
// Bôi đen từ dòng a (giữ phần chữ head trước vùng chọn) tới dòng b (giữ phần chữ tail sau vùng chọn): còn một dòng a = head + tail,
//   các dòng giữa bị bỏ (kể cả dòng trống, bảng nằm trọn trong vùng chọn). Dòng con của dòng b giữ nguyên.
export function joinLines(md, a, head, b, tail) {
  const lines = String(md).split('\n');
  if (lines[a] === undefined || lines[b] === undefined || b <= a) return null;
  lines[a] = linePrefix(lines[a]) + tidyJoin(/\s$/.test(head) ? head + tail.replace(/^\s+/, '') : head + tail); // chỗ nối chỉ giữ một dấu cách
  lines.splice(a + 1, b - a);
  return lines.join('\n');
}
// Khối bị xoá trên khung sửa (0.6.89): bảng, công thức $$, đường kẻ không phải dòng chữ nên phải tự bỏ dòng md của chúng, nếu không vẽ lại là hiện lại.
//   spans: khối đã vẽ lúc bắt đầu sửa [{ start, end, table }]; present: Set dòng đầu của khối còn trên khung;
//   cellRows: Map dòng hàng bảng → còn ô nào trên khung không. Hàng mất hết ô thì bỏ dòng; bảng mất hết hàng thì bỏ cả bảng (kể cả dòng kẻ |---|).
export function goneSpanLines(spans, present, cellRows) {
  const out = new Set();
  for (const { start, end, table } of spans) {
    const rows = [];
    for (let line = start; line <= end; line += 1) if (cellRows.has(line)) rows.push(line);
    const lost = table ? rows.filter(line => !cellRows.get(line)) : [];
    if (!present.has(start) || (table && rows.length && lost.length === rows.length)) { for (let line = start; line <= end; line += 1) out.add(line); continue; }
    lost.forEach(line => out.add(line));
  }
  return out;
}

// ---------- Bảng GFM trong khung Soạn bài (0.7.10): thêm / xoá dòng, cột, chèn bảng mới. Làm trên md, trả md mới + ô để đặt dấu nháy. ----------
const isTableLine = line => /^\s*\|/.test(String(line ?? ''));
const ALIGN = /^\s*:?-{2,}:?\s*$/;
// Chữ ô (đã gỡ \| và <br>) → chữ ghi vào md: | thành \| (trừ trong link [[…]]), xuống dòng thành <br>.
export function cellMd(text) {
  return String(text ?? '').split(/(\[\[[^\]]*\]\])/).map((part, at) => (at % 2 ? part : part.replace(/(^|[^\\])\|/g, '$1\\|').replace(/(^|[^\\])\|/g, '$1\\|'))).join('').replace(/\s*\n\s*/g, '<br>');
}
// Các ô của một dòng bảng (chữ md gốc, đã bỏ khoảng trắng hai đầu); link [[đích|nhãn]] và \| không tách cột.
export function tableCells(line) {
  const links = [];
  return cells(String(line ?? '').replace(/\[\[[^\]]*\]\]/g, raw => `\u0001${links.push(raw) - 1}\u0001`)).map(cell => cell.replace(/\u0001(\d+)\u0001/g, (_, at) => links[Number(at)]));
}
const rowMd = list => `| ${list.join(' | ')} |`;
// Bảng chứa dòng at: dòng đầu, dòng cuối, các hàng (không tính dòng kẻ) kèm số dòng, có hàng tiêu đề không, căn lề từng cột.
export function tableAt(md, at) {
  const lines = String(md ?? '').split('\n');
  if (!isTableLine(lines[at])) return null;
  let start = at, end = at;
  while (start > 0 && isTableLine(lines[start - 1])) start -= 1;
  while (end < lines.length - 1 && isTableLine(lines[end + 1])) end += 1;
  const head = end > start && isRule(lines[start + 1]) && tableCells(lines[start + 1]).every(cell => ALIGN.test(cell));
  const rows = [];
  for (let line = start; line <= end; line += 1) if (!(head && line === start + 1)) rows.push({ line, text: lines[line], cells: tableCells(lines[line]) });
  const width = Math.max(...rows.map(row => row.cells.length), head ? tableCells(lines[start + 1]).length : 0);
  const align = head ? tableCells(lines[start + 1]) : [];
  while (align.length < width) align.push('---');
  return { lines, start, end, head, rows, width, align };
}
// op: rowAbove, rowBelow, colLeft, colRight, delRow, delCol, delTable. at = dòng của hàng đang đứng, col = cột đang đứng.
// Trả { md, line, col } (ô đặt dấu nháy; line = null khi đã xoá cả bảng → đặt ở dòng ngay trước/sau bảng: above) hoặc null.
export function tableEdit(md, at, op, col = 0) {
  const table = tableAt(md, at);
  if (!table) return null;
  const { lines, start, end, head } = table;
  let { rows, width, align } = table;
  let r = rows.findIndex(row => row.line === at);
  if (r < 0) r = 0;
  const pad = list => { const out = list.slice(); while (out.length < width) out.push(''); return out; };
  const empty = () => ({ text: null, cells: Array(width).fill('') });
  let pick = { r, col };
  if (op === 'rowAbove' || op === 'rowBelow') { rows = rows.slice(); const to = op === 'rowAbove' ? r : r + 1; rows.splice(to, 0, empty()); pick = { r: to, col }; }
  else if (op === 'delRow') { rows = rows.filter((_, i) => i !== r); pick = { r: Math.min(r, rows.length - 1), col }; }
  else if (op === 'colLeft' || op === 'colRight') {
    const to = op === 'colLeft' ? col : col + 1;
    rows = rows.map(row => { const list = pad(row.cells); list.splice(to, 0, ''); return { text: null, cells: list }; });
    align = align.slice(); align.splice(to, 0, '---'); width += 1; pick = { r, col: to };
  } else if (op === 'delCol') {
    rows = rows.map(row => ({ text: null, cells: pad(row.cells).filter((_, i) => i !== col) }));
    align = align.filter((_, i) => i !== col); width -= 1; pick = { r, col: Math.max(0, Math.min(col, width - 1)) };
  } else if (op !== 'delTable') return null;
  if (op === 'delTable' || !rows.length || width < 1) {
    // Bỏ cả bảng; hai bên đều là dòng trống thì bỏ bớt một dòng trống.
    const out = lines.slice();
    const gap = start > 0 && !out[start - 1].trim() && (end + 1 >= out.length || !out[end + 1].trim()) ? 1 : 0;
    out.splice(start - gap, end - start + 1 + gap);
    return { md: out.join('\n'), line: null, above: Math.max(0, start - gap - 1) };
  }
  const body = rows.map(row => (row.text !== null && row.text !== undefined ? row.text : rowMd(pad(row.cells))));
  const rule = head ? [/^col|^delCol/.test(op) ? rowMd(align.slice(0, width)) : lines[start + 1]] : []; // thêm/xoá dòng: giữ nguyên dòng kẻ cũ
  const block = head ? [body[0], ...rule, ...body.slice(1)] : body;
  const out = [...lines.slice(0, start), ...block, ...lines.slice(end + 1)];
  const line = start + pick.r + (head && pick.r > 0 ? 1 : 0);
  return { md: out.join('\n'), line, col: pick.col };
}
// Chèn bảng mới cols × rows (hàng đầu là tiêu đề) ngay dưới dòng at (-1 = đầu bài); có dòng trống trước và sau bảng.
export function insertTable(md, at, cols = 3, rowCount = 3) {
  const lines = String(md ?? '').split('\n');
  const after = Math.min(Math.max(at, -1), lines.length - 1);
  const header = rowMd(Array(cols).fill('')), rule = rowMd(Array(cols).fill('---'));
  const block = [header, rule, ...Array(Math.max(rowCount - 1, 0)).fill(header)];
  const before = after >= 0 && lines[after].trim() ? [''] : [];
  const tail = after + 1 < lines.length && lines[after + 1].trim() ? [''] : [];
  const out = [...lines.slice(0, after + 1), ...before, ...block, ...tail, ...lines.slice(after + 1)];
  return { md: out.join('\n'), line: after + 1 + before.length, col: 0 };
}
