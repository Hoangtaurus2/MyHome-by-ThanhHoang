// Phần hiển thị dùng chung cho trình soạn và màn hình học Anki.
// Firebase chỉ được nạp khi cần ảnh, để phần vẽ kiểm thử được không cần Firebase.
const store = () => import('./anki-store.js');
import { formatEscaped } from './anki-format.js';
import { CHOICE_LETTERS } from './anki-cards.js';

export const TYPE_SHORT = { mcq: 'TN', flip: 'Lật', occlusion: 'Ảnh' };

export const escapeText = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
// Giữ xuống dòng, khoảng trắng, Tab như khi gõ (CSS .rich-text: pre-wrap) và hiện in đậm, nghiêng…
export const richText = value => (value ? `<span class="rich-text">${formatEscaped(escapeText(value))}</span>` : '');
// Giải thích của câu trắc nghiệm: dòng bắt đầu bằng "- " (giải thích từng lựa chọn) hiện chữ mờ; thẻ không có dòng đó hiện như cũ.
export const explanationText = value => {
  if (!value || !/^- /m.test(value)) return richText(value);
  return `<span class="rich-text">${String(value).split('\n').map(line => (line.startsWith('- ') ? `<span class="explain-detail">${formatEscaped(escapeText(line))}</span>` : formatEscaped(escapeText(line)))).join('\n')}</span>`;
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
