// Xem tổng quan bộ thẻ (Member trở lên, mở từ nút cài đặt ở trang Bộ thẻ trong Phòng học).
// Giống trình soạn của Admin: danh sách thẻ bên trái, thẻ đang chọn bên phải, nhưng chỉ xem, không sửa.
import { CARD_TYPE_LABELS, cardPreview, deckItemIds, searchCards } from './anki-cards.js';
import { icon } from '../components/icons.js';
import { TYPE_SHORT, cardDetail, escapeText, hydrateImages } from './anki-view.js';

// decks: [{ label, cards }] (thẻ ẩn đã bỏ ra). Mỗi thẻ có khoá riêng "thứ tự bộ:id" vì nhiều bộ có thể gộp chung.
export function overviewEntries(decks = []) {
  return decks.flatMap((deck, deckIndex) => (deck.cards || []).map((card, index) => ({ key: `${deckIndex}:${card.id}`, deckIndex, number: index + 1, card })));
}

export function overviewListHtml(decks, { selected = '', query = '' } = {}) {
  const many = decks.length > 1;
  const row = entry => `<li><button type="button" data-overview-select="${escapeText(entry.key)}" class="${entry.key === selected ? 'is-current' : ''}"><span class="anki-card-number">${entry.number}</span><span class="anki-type-dot is-${entry.card.type}">${TYPE_SHORT[entry.card.type]}</span><span class="anki-card-preview">${escapeText(cardPreview(entry.card))}${entry.match && entry.match !== cardPreview(entry.card) ? `<small>${escapeText(entry.match)}</small>` : ''}</span></button></li>`;
  const searching = query.trim();
  const groups = decks.map((deck, deckIndex) => {
    const entries = searching
      ? searchCards(deck.cards, query).map(({ card, index, match }) => ({ key: `${deckIndex}:${card.id}`, number: index + 1, card, match }))
      : (deck.cards || []).map((card, index) => ({ key: `${deckIndex}:${card.id}`, number: index + 1, card }));
    if (!entries.length) return '';
    return `${many ? `<li class="anki-list-deck">${escapeText(deck.label)}</li>` : ''}${entries.map(row).join('')}`;
  }).join('');
  if (!groups) return `<p class="anki-list-empty">${searching ? 'Không có thẻ nào khớp.' : 'Bộ thẻ chưa có thẻ nào.'}</p>`;
  return `<ol${searching ? ' class="is-search"' : ''}>${groups}</ol>`;
}

export function openDeckOverview({ title, decks = [], cardId = '' }) {
  document.querySelector('[data-deck-overview]')?.remove();
  const entries = overviewEntries(decks);
  const state = { selected: (entries.find(entry => entry.card.id === cardId) || entries[0])?.key || '', query: '' };
  const cardCount = entries.length;
  const itemCount = decks.reduce((sum, deck) => sum + deckItemIds(deck.cards).length, 0);
  document.body.insertAdjacentHTML('beforeend', `<div class="drive-editor anki-editor anki-overview" role="dialog" aria-modal="true" aria-labelledby="deck-overview-title" data-deck-overview><section class="anki-editor-panel"></section></div>`);
  const root = document.body.lastElementChild;
  const panel = root.querySelector('.anki-editor-panel');
  document.body.classList.add('modal-open');

  const detailHtml = () => {
    const entry = entries.find(item => item.key === state.selected);
    if (!entry) return '<div class="anki-form-empty"><strong>Chưa chọn thẻ</strong><p>Bấm một thẻ bên trái để xem.</p></div>';
    const deck = decks.length > 1 ? `<p>${escapeText(decks[entry.deckIndex].label)}</p>` : '';
    return `<header><span class="anki-type-dot is-${entry.card.type}">${TYPE_SHORT[entry.card.type]}</span><div><h3>Thẻ ${entry.number} · ${CARD_TYPE_LABELS[entry.card.type]}</h3>${deck}</div></header>
      <div class="anki-peek-body">${cardDetail(entry.card)}</div>`;
  };
  const listScroll = () => panel.querySelector('[data-overview-list] ol')?.scrollTop || 0;
  const drawList = () => {
    const top = listScroll();
    panel.querySelector('[data-overview-list]').innerHTML = overviewListHtml(decks, { selected: state.selected, query: state.query });
    const list = panel.querySelector('[data-overview-list] ol');
    if (list) list.scrollTop = top;
  };
  const drawDetail = () => {
    const box = panel.querySelector('[data-overview-detail]');
    box.innerHTML = detailHtml();
    box.scrollTop = 0;
    hydrateImages(box);
  };
  const draw = () => {
    panel.innerHTML = `<header class="anki-editor-head">
        <div class="anki-editor-title"><span class="eyebrow ink">Tổng quan bộ thẻ</span><h2 id="deck-overview-title">${escapeText(title)}</h2></div>
        <button type="button" class="anki-close" data-overview-close aria-label="Đóng">×</button>
      </header>
      <div class="anki-editor-body">
        <aside class="anki-card-list" aria-label="Danh sách thẻ">
          <label class="anki-search">${icon('search', 16)}<input type="search" data-overview-search value="${escapeText(state.query)}" placeholder="Tìm câu hỏi, đáp án… (phím /)" aria-label="Tìm trong bộ thẻ"><button type="button" data-overview-search-clear aria-label="Xoá tìm kiếm">×</button></label>
          <div data-overview-list></div>
        </aside>
        <section class="anki-overview-detail" data-overview-detail aria-live="polite"></section>
      </div>
      <footer class="anki-editor-foot"><span>${cardCount} thẻ · ${itemCount} câu hỏi</span><span class="anki-message">Chỉ xem, không sửa được ở đây.</span></footer>`;
    drawList();
    drawDetail();
  };
  const select = key => {
    if (!entries.some(item => item.key === key)) return;
    state.selected = key;
    panel.querySelectorAll('[data-overview-select]').forEach(button => button.classList.toggle('is-current', button.dataset.overviewSelect === key));
    panel.querySelector(`[data-overview-select="${CSS.escape(key)}"]`)?.scrollIntoView({ block: 'nearest' });
    drawDetail();
  };
  const close = () => {
    root.remove();
    document.removeEventListener('keydown', onKey);
    if (!document.querySelector('.drive-editor')) document.body.classList.remove('modal-open');
  };
  const search = () => panel.querySelector('[data-overview-search]');
  const onKey = event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      // Đang tìm thì Esc xoá ô tìm trước, bấm lần nữa mới đóng.
      if (state.query) { state.query = ''; search().value = ''; drawList(); return; }
      close(); return;
    }
    if (event.target.matches?.('[data-overview-search]') && event.key === 'Enter') {
      event.preventDefault();
      const first = panel.querySelector('[data-overview-select]');
      if (first) select(first.dataset.overviewSelect);
      return;
    }
    if (event.target.closest?.('input, textarea, select')) return;
    if (event.key === '/') { event.preventDefault(); search()?.focus(); return; }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    // Lên/xuống theo thứ tự đang hiện trong danh sách (kể cả khi đang tìm).
    const keys = [...panel.querySelectorAll('[data-overview-select]')].map(button => button.dataset.overviewSelect);
    const at = keys.indexOf(state.selected);
    const next = keys[Math.max(0, Math.min(keys.length - 1, at + (event.key === 'ArrowDown' ? 1 : -1)))];
    if (next) { event.preventDefault(); select(next); }
  };
  root.addEventListener('click', event => {
    if (event.target === root || event.target.closest('[data-overview-close]')) return close();
    const pick = event.target.closest('[data-overview-select]');
    if (pick) return select(pick.dataset.overviewSelect);
    if (event.target.closest('[data-overview-search-clear]')) { state.query = ''; search().value = ''; drawList(); search().focus(); }
  });
  root.addEventListener('input', event => {
    if (!event.target.matches('[data-overview-search]')) return;
    state.query = event.target.value;
    drawList();
  });
  document.addEventListener('keydown', onKey);
  draw();
  if (cardId) select(state.selected);
  panel.querySelector('[data-overview-close]')?.focus();
  return close;
}
