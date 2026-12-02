// Phần hiển thị dùng chung cho trình soạn và màn hình học Anki.
// Firebase chỉ được nạp khi cần ảnh, để phần vẽ kiểm thử được không cần Firebase.
const store = () => import('./anki-store.js');
import { formatEscaped } from './anki-format.js';
import { CHOICE_LETTERS } from './anki-cards.js';

export const TYPE_SHORT = { mcq: 'TN', flip: 'Lật', occlusion: 'Ảnh' };

export const escapeText = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
// Giữ xuống dòng, khoảng trắng, Tab như khi gõ (CSS .rich-text: pre-wrap) và hiện in đậm, nghiêng…
export const richText = value => (value ? `<span class="rich-text">${formatEscaped(escapeText(value))}</span>` : '');
// Giải thích của câu trắc nghiệm (Soạn bài 0.6.12): các dòng nhận xét "(1) ✓", "(4) ✗ đây là mô thần kinh" (câu tổ hợp)
// hoặc ""lựa chọn" ✗ lý do" (câu thường) được tách ra để hiện dưới các lựa chọn khi lật; phần còn lại là định nghĩa trong bài.
// Nhãn mức độ câu hỏi (Soạn bài 0.6.13): dòng "Nhãn: Nhận biết · Đảo chiều" ở đầu ô Giải thích.
export const LEVELS = [{ id: 'nb', label: 'Nhận biết' }, { id: 'th', label: 'Thông hiểu' }, { id: 'vd', label: 'Vận dụng' }];
const LABEL_LINE = /^\s*Nhãn\s*:\s*(.+)$/i;
const fold = value => String(value || '').normalize('NFC').toLowerCase();
export function cardLabel(explanation) {
  const line = String(explanation ?? '').split('\n').find(item => item.trim());
  const match = line?.match(LABEL_LINE);
  if (!match) return null;
  const text = match[1].trim();
  const level = LEVELS.find(item => fold(text).startsWith(fold(item.label)));
  return { level: level?.id || null, text };
}
export const cardLevel = card => (card?.type === 'mcq' ? cardLabel(card.explanation)?.level || null : null);
// Đổi mức của thẻ: thay chữ mức ở dòng Nhãn (giữ phần cách hỏi), chưa có dòng Nhãn thì thêm vào đầu.
export function setLabelLevel(explanation, levelId) {
  const level = LEVELS.find(item => item.id === levelId);
  const lines = String(explanation ?? '').split('\n');
  const at = lines.findIndex(item => item.trim());
  const current = at >= 0 ? lines[at].match(LABEL_LINE) : null;
  if (!level) return current ? lines.filter((_, index) => index !== at).join('\n').replace(/^\n+/, '') : String(explanation ?? '');
  if (!current) return [`Nhãn: ${level.label}`, ...lines].join('\n').replace(/\n+$/, '');
  const rest = current[1].split('·').slice(1).map(part => part.trim()).filter(Boolean);
  lines[at] = `Nhãn: ${[level.label, ...rest].join(' · ')}`;
  return lines.join('\n');
}
// Phòng học: mức đang bật của một bộ thẻ. Mở dần theo lần học (lần đầu chỉ Nhận biết; học lại từ đầu lần 2 thêm Thông hiểu; lần 3 đủ cả 3).
export const defaultLevels = pass => LEVELS.slice(0, Math.min(3, Math.max(1, Number(pass) || 1))).map(item => item.id);
export const activeLevels = prefs => (Array.isArray(prefs?.levels) && prefs.levelsPass === (prefs.pass || 1) ? prefs.levels : defaultLevels(prefs?.pass));
// Lọc câu hỏi theo mức: thẻ không có nhãn (thẻ cũ, thẻ lật, thẻ tự soạn) luôn được học.
export const filterByLevel = (itemIds, levelOf, levels) => (itemIds || []).filter(id => { const level = levelOf[id]; return !level || levels.includes(level); });
// Nhận mọi kiểu ngoặc kép Claude hay dùng: " “ ” „ « ».
const VERDICT = /^(?:-\s+)?(?:\((\d+)\)|["“„«]([^"“”„«»\n]+)["”“»])\s*\[?\s*(✓|✗|✔|✘|×)\s*\]?\s*:?\s*(.*)$/;
export function splitVerdicts(value) {
  const statements = new Map(), choices = new Map(), rest = [];
  let first = true;
  for (const line of String(value ?? '').split('\n')) {
    if (first && line.trim()) { first = false; if (LABEL_LINE.test(line)) continue; }
    const match = line.trim().match(VERDICT);
    if (!match) { rest.push(line); continue; }
    const verdict = { ok: match[3] === '✓' || match[3] === '✔', note: match[4].trim() };
    if (match[1]) statements.set(Number(match[1]), verdict); else choices.set(match[2].trim().toLowerCase(), verdict);
  }
  return { statements, choices, rest: rest.join('\n').replace(/^\n+|\n+$/g, '') };
}
// Soạn thẻ trắc nghiệm (0.6.16): tách ô Giải thích thành dòng Nhãn, nhận xét của từng lựa chọn (theo vị trí lựa chọn) và phần còn lại
// (định nghĩa, nhận xét mệnh đề "(n)" của câu tổ hợp). Ghép lại thì nhận xét luôn xếp đúng thứ tự lựa chọn, đáp án đúng ghi ✓.
const foldText = value => String(value ?? '').trim().toLowerCase();
export function explainParts(explanation, choices = []) {
  const lines = String(explanation ?? '').split('\n');
  let label = '';
  const first = lines.findIndex(line => line.trim());
  if (first >= 0 && LABEL_LINE.test(lines[first])) { label = lines[first].trim(); lines.splice(first, 1); }
  const notes = (choices || []).map(() => '');
  const rest = [];
  for (const line of lines) {
    const match = line.trim().match(VERDICT);
    const at = match?.[2] ? (choices || []).findIndex(choice => choice && foldText(choice) === foldText(match[2])) : -1;
    if (at >= 0) { notes[at] = match[3] === '✓' || match[3] === '✔' ? '' : match[4].trim(); continue; }
    rest.push(line);
  }
  const hasNotes = lines.some(line => line.trim().match(VERDICT)?.[2]);
  return { label, notes, rest: rest.join('\n').replace(/^\n+|\s+$/g, ''), hasNotes };
}
export function composeExplain({ label = '', notes = [], rest = '', hasNotes = false }, choices = [], correct = 0) {
  const noteLines = hasNotes || notes.some(Boolean)
    ? (choices || []).map((choice, at) => (String(choice || '').trim() ? (at === correct ? `"${choice.trim()}" ✓` : `"${choice.trim()}" ✗${notes[at] ? ` ${notes[at]}` : ''}`) : null)).filter(Boolean)
    : [];
  const head = [label, ...noteLines].filter(Boolean).join('\n');
  return [head, rest].filter(Boolean).join(head && noteLines.length && rest ? '\n\n' : '\n');
}
const verdictTag = verdict => `<span class="verdict ${verdict.ok ? 'is-ok' : 'is-no'}">${verdict.ok ? '✓' : '✗'}</span>${verdict.note ? ` <span class="explain-detail">${formatEscaped(escapeText(verdict.note))}</span>` : ''}`;
// Nhận xét hiện dưới từng lựa chọn khi lật. Câu thường: lấy dòng ""lựa chọn" ✓/✗ lý do".
// Câu tổ hợp (lựa chọn dạng "(1), (2), (4)"): tự suy từ nhận xét từng mệnh đề — chỉ nêu mệnh đề sai kèm lời giải thích của nó.
export function choiceVerdict(choice, explanation) {
  const { statements, choices } = splitVerdicts(explanation);
  const text = String(choice ?? '').trim();
  let verdict = choices.get(text.toLowerCase());
  const picked = [...text.matchAll(/\((\d+)\)/g)].map(match => Number(match[1]));
  if (!verdict && statements.size && picked.length && !text.replace(/\(\d+\)|,|\s|và|and/gi, '')) {
    const wrong = picked.filter(number => statements.get(number)?.ok === false).map(number => `(${number}) ${statements.get(number).note || 'chưa đúng'}`.trim());
    // Giải thích bên dưới đã nói vì sao đúng: ở đây chỉ nêu mệnh đề sai và mệnh đề đó thật ra là gì.
    const missing = [...statements].some(([number, item]) => item.ok && !picked.includes(number));
    verdict = { ok: !wrong.length && !missing, note: wrong.join('; ') };
  }
  return verdict ? `<span class="choice-verdict">${verdictTag(verdict)}</span>` : '';
}
// Khung Giải thích: bỏ các dòng nhận xét (đã hiện dưới các lựa chọn). Dòng kiểu cũ (0.6.11) "- "lựa chọn": lý do" hiện chữ mờ.
export const explanationText = value => {
  // Bỏ dấu # của tiêu đề md trong phần định nghĩa (thẻ soạn trước 0.6.15 còn "### A. Định nghĩa").
  const rest = splitVerdicts(value).rest.replace(/^[ \t]*#{1,6}[ \t]+/gm, '');
  if (!rest) return '';
  if (!/^- "/m.test(rest)) return richText(rest);
  return `<span class="rich-text">${rest.split('\n').map(line => (line.startsWith('- "') ? `<span class="explain-detail">${formatEscaped(escapeText(line))}</span>` : formatEscaped(escapeText(line)))).join('\n')}</span>`;
};

// Ảnh đã tải một lần thì nhớ trong phiên: vẽ lại trang có sẵn src ngay, không chớp ảnh và không giật trang.
const loadedImages = new Map();
export const imageTag = (id, alt = '', className = 'anki-image') => {
  if (!id) return '';
  const src = loadedImages.get(id);
  return `<img class="${className}" data-anki-image="${escapeText(id)}"${src ? ` src="${escapeText(src)}"` : ''} alt="${escapeText(alt)}" draggable="false">`;
};

// Ảnh được tải sau khi chèn vào trang (từ máy nếu đã có, không thì từ Firebase).
export function hydrateImages(root) {
  root?.querySelectorAll('img[data-anki-image]:not([src])').forEach(image => {
    store().then(module => module.loadImage(image.dataset.ankiImage)).then(src => {
      if (src) loadedImages.set(image.dataset.ankiImage, src);
      if (src && image.isConnected) image.src = src;
      else if (image.isConnected) image.replaceWith(Object.assign(document.createElement('span'), { className: 'anki-image-missing', textContent: 'Không tải được ảnh' }));
    }, () => {
      if (image.isConnected) image.replaceWith(Object.assign(document.createElement('span'), { className: 'anki-image-missing', textContent: 'Không tải được ảnh' }));
    });
  });
}

export const maskStyle = mask => `left:${mask.x}%;top:${mask.y}%;width:${mask.w}%;height:${mask.h}%`;

// Ảnh che: options.target = ô đang hỏi, options.revealed = đã hiện đáp án.
export function occlusionStage(card, { target = '', revealed = false, editing = false, selected = '' } = {}) {
  const masks = card.masks.map((mask, index) => {
    if (editing) return `<div class="occ-mask is-editing${mask.id === selected ? ' is-selected' : ''}" data-mask-id="${mask.id}" style="${maskStyle(mask)}"><span>${index + 1}</span><i class="occ-handle" data-mask-handle="${mask.id}" aria-hidden="true"></i></div>`;
    const isTarget = mask.id === target;
    if (card.mode === 'one' && !isTarget) return '';
    if (isTarget && revealed) return `<div class="occ-mask is-revealed" style="${maskStyle(mask)}"><span class="occ-answer">${escapeText(mask.label)}</span></div>`;
    return `<div class="occ-mask${isTarget ? ' is-target' : ''}" style="${maskStyle(mask)}">${isTarget ? '<span>?</span>' : ''}</div>`;
  }).join('');
  return `<div class="occ-stage${editing ? ' is-editing' : ''}" data-occ-stage>${imageTag(card.image, card.title || 'Ảnh che', 'occ-image')}${masks}</div>`;
}

// Toàn bộ nội dung một thẻ (chỉ đọc): cửa sổ xem thẻ của trình soạn và Tổng quan bộ thẻ.
export function cardDetail(card) {
  const block = (label, html) => html ? `<section><h4>${label}</h4><div>${html}</div></section>` : '';
  if (card.type === 'mcq') return block('Câu hỏi', richText(card.question) + imageTag(card.image, 'Ảnh câu hỏi'))
    + block('Lựa chọn', `<ol class="anki-peek-choices">${card.choices.map((choice, index) => !choice ? '' : `<li class="${index === card.correct ? 'is-correct' : ''}"><b>${CHOICE_LETTERS[index]}</b> ${richText(choice)}</li>`).join('')}</ol>`)
    + block('Giải thích', richText(card.explanation) + imageTag(card.explanationImage, 'Ảnh giải thích') + imageTag(card.explanationImage2, 'Ảnh giải thích 2'));
  if (card.type === 'occlusion') return block('Tên ảnh', richText(card.title)) + block('Ảnh', occlusionStage(card, { revealed: !card.questionOnly }))
    + (card.masks.some(mask => mask.label) ? block('Đáp án các ô', `<ol>${card.masks.map(mask => `<li>${escapeText(mask.label)}</li>`).join('')}</ol>`) : '');
  return block('Mặt trước', richText(card.front) + imageTag(card.frontImage, 'Mặt trước')) + block('Mặt sau', richText(card.back) + imageTag(card.backImage, 'Mặt sau'))
    + (card.reverse ? '<p class="anki-hint">Có thẻ đảo chiều.</p>' : '');
}
