// Việc trên cả bộ thẻ trong Soạn bài › Câu hỏi (Admin, app Mac): Lịch sử bộ thẻ + Khôi phục.
// 0.7.53: chuyển từ khung sửa bộ thẻ cũ (anki-editor.js) sang, khi nút Anki chỉ còn mở Phòng học.
import { cardPreview } from './anki-cards.js';
import { listDeckHistory, restoreDeckVersion } from './anki-store.js';
import { escapeText } from './anki-view.js';
import { askConfirm } from './ask-confirm.js';

const HISTORY_LABELS = { edit: 'Sửa thẻ', hide: 'Ẩn/hiện thẻ', review: 'Duyệt đề xuất', restore: 'Khôi phục' };
const formatTime = value => { const date = value?.toDate?.(); return date ? date.toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : ''; };

export function historyRow(entry) {
  const visible = (entry.cards || []).filter(card => !card.hidden);
  const preview = visible.slice(0, 3).map(card => `<li>${escapeText(cardPreview(card))}</li>`).join('');
  return `<li class="anki-history-item"><div><strong>Phiên bản ${escapeText(entry.version)}</strong><span>${escapeText(formatTime(entry.savedAt))} · ${escapeText(entry.savedByName || entry.savedBy || '')}</span></div>
    <p>Trước lần "${escapeText(HISTORY_LABELS[entry.action] || 'Sửa thẻ')}" · ${visible.length} thẻ${entry.cards.length > visible.length ? ` (+${entry.cards.length - visible.length} ẩn)` : ''} · ${entry.status === 'published' ? 'Đã đăng' : 'Nháp'}</p>
    ${preview ? `<ol>${preview}</ol>` : ''}<button type="button" class="outline-btn" data-history-restore="${escapeText(entry.id)}">Khôi phục bản này</button></li>`;
}

// Hộp Lịch sử phủ lên `host` (khung Soạn bài). Khôi phục xong gọi onRestored(deck).
export async function openDeckHistory({ host, deckId, editor, onRestored = () => {} }) {
  host.querySelector('[data-deck-history]')?.remove();
  host.insertAdjacentHTML('beforeend', `<div class="anki-peek deck-history" data-deck-history role="dialog" aria-modal="true" aria-labelledby="deck-history-title">
    <section class="anki-peek-box anki-history-box"><header><div><h3 id="deck-history-title">Lịch sử bộ thẻ</h3></div><button type="button" class="anki-close" data-history-close aria-label="Đóng">×</button></header>
    <div class="anki-peek-body" data-history-list><p class="anki-loading">Đang tải lịch sử…</p></div></section></div>`);
  const box = host.lastElementChild;
  const close = () => box.remove();
  let entries = [];
  let busy = false;
  box.addEventListener('click', async event => {
    if (event.target === box || event.target.closest('[data-history-close]')) return close();
    const restore = event.target.closest('[data-history-restore]');
    const entry = restore && entries.find(item => item.id === restore.dataset.historyRestore);
    if (!entry || busy || !(await askConfirm(`Khôi phục bộ thẻ về phiên bản ${entry.version}? Bản đang có sẽ được cất vào lịch sử.`, { ok: 'Khôi phục' }))) return;
    busy = true; restore.disabled = true;
    try { const deck = await restoreDeckVersion(deckId, entry, editor); close(); onRestored(deck, entry); }
    catch { busy = false; restore.disabled = false; window.alert('Không khôi phục được. Kiểm tra mạng rồi thử lại.'); }
  });
  const list = box.querySelector('[data-history-list]');
  try {
    entries = await listDeckHistory(deckId);
    list.innerHTML = entries.length ? `<ul class="anki-history-list">${entries.map(historyRow).join('')}</ul>` : '<p class="anki-list-empty">Chưa có lịch sử. Lịch sử bắt đầu được ghi từ lần sửa tiếp theo.</p>';
  } catch { list.innerHTML = '<p class="anki-list-empty">Không tải được lịch sử.</p>'; }
}
