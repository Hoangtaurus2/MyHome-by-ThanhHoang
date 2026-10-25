// Định dạng chữ trong thẻ Anki: in đậm, nghiêng, gạch chân, gạch ngang, tô sáng.
// Thẻ vẫn lưu chữ thường kèm dấu (**đậm**, *nghiêng*, __gạch chân__, ~~gạch ngang~~, ==tô sáng==);
// khi hiển thị, chữ được thoát HTML trước rồi mới đổi dấu thành thẻ cố định, nên không chèn được HTML tuỳ ý.
export const FORMATS = [
  { marker: '**', key: 'b', label: 'In đậm', icon: '<b>B</b>' },
  { marker: '*', key: 'i', label: 'In nghiêng', icon: '<i>I</i>' },
  { marker: '__', key: 'u', label: 'Gạch chân', icon: '<u>U</u>' },
  { marker: '~~', key: 'x', shift: true, label: 'Gạch ngang', icon: '<s>S</s>' },
  { marker: '==', key: 'h', shift: true, label: 'Tô sáng', icon: '<mark>H</mark>' }
];

const keyLabel = format => `⌘${format.shift ? '⇧' : ''}${format.key.toUpperCase()}`;

// Hàng nút định dạng đặt trên ô chữ; bấm nút áp dụng cho ô chữ cùng khung (label/.anki-field).
export const formatToolbar = () => `<span class="rich-toolbar" role="toolbar" aria-label="Định dạng chữ">${FORMATS.map(format => `<button type="button" data-rich="${format.marker}" title="${format.label} (${keyLabel(format)})" aria-label="${format.label}">${format.icon}</button>`).join('')}<small>Bôi đen chữ rồi bấm · Tab để thụt lề</small></span>`;

// Đổi chữ đã thoát HTML thành chữ có định dạng (chỉ trong một dòng).
const INLINE = [
  [/\*\*\*(?=\S)([^\n]*?\S)\*\*\*/g, '<strong><em>$1</em></strong>'],
  [/\*\*(?=\S)([^\n]*?\S)\*\*/g, '<strong>$1</strong>'],
  [/\*(?=[^\s*])((?:[^*\n]*[^\s*])?)\*/g, '<em>$1</em>'],
  [/__(?=\S)([^\n]*?\S)__/g, '<u>$1</u>'],
  [/~~(?=\S)([^\n]*?\S)~~/g, '<s>$1</s>'],
  [/==(?=\S)([^\n]*?\S)==/g, '<mark>$1</mark>']
];
export const formatEscaped = html => INLINE.reduce((value, [pattern, tag]) => value.replace(pattern, tag), html);

// Bỏ dấu định dạng (dùng cho dòng xem trước ngắn).
export const stripFormat = value => String(value ?? '').replace(/(\*{1,3}|__|~~|==)(?=\S)([^\n]*?\S)\1/g, '$2');

const runLength = (value, index, step, char) => { let count = 0; while (value[index + step * count] === char && count < 4) count += 1; return count; };
const isWrapRun = (run, marker) => run === marker.length || (marker[0] === '*' && run === 3);

// Bật/tắt một kiểu định dạng cho đoạn đang chọn. Trả về đoạn cần thay [from, to) bằng text,
// và vùng chọn mới. Chọn nhiều dòng thì định dạng từng dòng, giữ nguyên khoảng trắng đầu dòng.
export function toggleFormat(value, start, end, marker) {
  const m = marker.length;
  const selected = value.slice(start, end);
  if (start === end) return { from: start, to: end, text: marker + marker, selStart: start + m, selEnd: start + m };
  const char = marker[0];
  const before = runLength(value, start - 1, -1, char);
  const after = runLength(value, end, 1, char);
  if (before >= m && after >= m && isWrapRun(before, marker) && isWrapRun(after, marker)) {
    return { from: start - m, to: end + m, text: selected, selStart: start - m, selEnd: end - m };
  }
  const edgeRun = (index, step) => runLength(selected, index, step, char);
  if (selected.length > 2 * m && !selected.includes('\n') && isWrapRun(edgeRun(0, 1), marker) && isWrapRun(edgeRun(selected.length - 1, -1), marker)) {
    const inner = selected.slice(m, -m);
    return { from: start, to: end, text: inner, selStart: start, selEnd: start + inner.length };
  }
  const lines = selected.split('\n').map(line => line.match(/^(\s*)(.*?)(\s*)$/));
  const text = lines.map(([line, lead, core, trail]) => (core ? lead + marker + core + marker + trail : line)).join('\n');
  // Một dòng: giữ vùng chọn ở phần chữ bên trong để bấm tiếp kiểu khác (vd đậm + nghiêng).
  if (lines.length === 1 && lines[0][2]) {
    const inner = start + lines[0][1].length + m;
    return { from: start, to: end, text, selStart: inner, selEnd: inner + lines[0][2].length };
  }
  return { from: start, to: end, text, selStart: start, selEnd: start + text.length };
}

// Tab: thụt lề (chèn Tab, hoặc thêm Tab đầu mỗi dòng đang chọn); Shift+Tab: bỏ bớt một mức.
export function indentLines(value, start, end, outdent = false) {
  if (!outdent && !value.slice(start, end).includes('\n')) return { from: start, to: end, text: '\t', selStart: start + 1, selEnd: start + 1 };
  const from = value.lastIndexOf('\n', start - 1) + 1;
  const block = value.slice(from, end);
  const text = block.split('\n').map(line => outdent ? line.replace(/^(\t| {1,4})/, '') : `\t${line}`).join('\n');
  return { from, to: end, text, selStart: from, selEnd: from + text.length };
}

// Thay chữ qua execCommand để Cmd+Z hoàn tác được; trình duyệt không hỗ trợ thì thay trực tiếp.
function applyEdit(field, edit) {
  field.focus();
  field.setSelectionRange(edit.from, edit.to);
  const done = edit.text ? document.execCommand?.('insertText', false, edit.text) : document.execCommand?.('delete');
  if (!done) {
    field.setRangeText(edit.text, edit.from, edit.to, 'end');
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }
  field.setSelectionRange(edit.selStart, edit.selEnd);
}

// Ô chữ tự cao theo nội dung (không phải kéo góc).
export function fitTextarea(field) {
  if (!field?.matches?.('textarea[data-autosize]')) return;
  field.style.height = 'auto';
  field.style.height = `${field.scrollHeight + 2}px`;
}
export const fitTextareas = root => root?.querySelectorAll('textarea[data-autosize]').forEach(fitTextarea);

// Gắn nút định dạng, phím tắt (⌘B, ⌘I, ⌘U, ⌘⇧X, ⌘⇧H), Tab thụt lề cho các ô textarea[data-rich] trong root.
export function attachRichFields(root) {
  const fieldFor = button => button.closest('label, .anki-field, .rich-field')?.querySelector('textarea[data-rich]');
  const onMouseDown = event => { if (event.target.closest('[data-rich]:not(textarea)')) event.preventDefault(); };
  const onClick = event => {
    const button = event.target.closest('button[data-rich]');
    const field = button && fieldFor(button);
    if (!field) return;
    event.preventDefault();
    event.stopPropagation();
    applyEdit(field, toggleFormat(field.value, field.selectionStart, field.selectionEnd, button.dataset.rich));
  };
  const onKey = event => {
    const field = event.target.closest?.('textarea[data-rich]');
    if (!field || event.isComposing) return;
    if (event.key === 'Tab' && !event.metaKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault();
      applyEdit(field, indentLines(field.value, field.selectionStart, field.selectionEnd, event.shiftKey));
      return;
    }
    if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
    const format = FORMATS.find(item => item.key === event.key.toLowerCase() && Boolean(item.shift) === event.shiftKey);
    if (!format) return;
    event.preventDefault();
    event.stopPropagation();
    applyEdit(field, toggleFormat(field.value, field.selectionStart, field.selectionEnd, format.marker));
  };
  const onInput = event => fitTextarea(event.target);
  root.addEventListener('mousedown', onMouseDown);
  root.addEventListener('click', onClick, true);
  root.addEventListener('keydown', onKey);
  root.addEventListener('input', onInput);
  return () => {
    root.removeEventListener('mousedown', onMouseDown);
    root.removeEventListener('click', onClick, true);
    root.removeEventListener('keydown', onKey);
    root.removeEventListener('input', onInput);
  };
}
