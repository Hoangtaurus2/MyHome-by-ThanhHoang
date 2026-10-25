// Phần hiển thị dùng chung cho trình soạn và màn hình học Anki.
// Firebase chỉ được nạp khi cần ảnh, để phần vẽ kiểm thử được không cần Firebase.
const store = () => import('./anki-store.js');
import { formatEscaped } from './anki-format.js';

export const escapeText = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
// Giữ xuống dòng, khoảng trắng, Tab như khi gõ (CSS .rich-text: pre-wrap) và hiện in đậm, nghiêng…
export const richText = value => (value ? `<span class="rich-text">${formatEscaped(escapeText(value))}</span>` : '');

export const imageTag = (id, alt = '', className = 'anki-image') => id ? `<img class="${className}" data-anki-image="${escapeText(id)}" alt="${escapeText(alt)}" draggable="false">` : '';

// Ảnh được tải sau khi chèn vào trang (từ máy nếu đã có, không thì từ Firebase).
export function hydrateImages(root) {
  root?.querySelectorAll('img[data-anki-image]:not([src])').forEach(image => {
    store().then(module => module.loadImage(image.dataset.ankiImage)).then(src => {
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
