// Ô Tra cứu (⌘K / Ctrl+K): tìm trong thẻ MyHome; riêng app Mac tìm thêm trong kho Obsidian.
// Chỉ là lớp nổi trên trang đang xem: mở, xem trước, đóng đều không đổi trang, không vẽ lại trang bên dưới,
// nên đang học thẻ nào thì đóng xong vẫn ở đúng thẻ đó. Chỉ hai nút "Mở bộ thẻ" / "Mở trong Obsidian" mới rời trang.
import { escapeHtml } from './access-policy.js';
import { cardDetail, hydrateImages } from './anki-view.js';
import { highlightHtml, searchDecks } from './card-search.js';
import { formatSessionDate } from './library-link.js';
import { currentEffectiveRole } from './role-preview.js';
import { isTauriApp, vaultContext, vaultOpen, vaultPath, vaultSearch } from './tauri-app.js';
import { libraryData } from './curriculum-store.js';
import { TRIAL_LIMITS, isTrialRole, loadTrialUsage, trialLimit, trialRemaining, useTrial } from './trial-usage.js';

const DEBOUNCE_MS = 200;
const MIN_QUERY = 2;

const hitHtml = (attributes, place, hit) => `<button type="button" class="vault-hit" ${attributes}><small>${place}</small><span>${escapeHtml(hit.before)}<mark>${escapeHtml(hit.matched)}</mark>${escapeHtml(hit.after)}</span></button>`;

export function cardResultsHtml(decks) {
  return decks.map(({ deckId, label, count, hits }) => {
    const more = count > hits.length ? `<small>${count} thẻ khớp</small>` : '';
    return `<section class="vault-file"><header><strong>${escapeHtml(label)}</strong><small class="search-source">Thẻ MyHome</small>${more}</header>${hits.map(hit => hitHtml(`data-deck="${escapeHtml(deckId)}" data-card="${escapeHtml(hit.cardId)}" data-number="${hit.number}"`, `Thẻ ${hit.number}`, hit)).join('')}</section>`;
  }).join('');
}

export function vaultResultsHtml(files) {
  return files.map(({ file, count, hits }) => {
    const parts = file.split('/');
    const name = parts.pop();
    const more = count > hits.length ? `<small>${count} chỗ khớp</small>` : '';
    return `<section class="vault-file"><header><strong>${escapeHtml(name)}</strong><small class="search-source">Kho Obsidian</small>${more}<small class="vault-folder">${escapeHtml(parts.join(' / '))}</small></header>${hits.map(hit => hitHtml(`data-file="${escapeHtml(file)}" data-line="${hit.line}" data-page="${hit.page ?? ''}"`, hit.page ? `Trang ${hit.page}` : `Dòng ${hit.line}`, hit)).join('')}</section>`;
  }).join('');
}

export function resultsSummary(cards, vault) {
  const parts = [cards.totalDecks ? `${cards.totalDecks} bộ thẻ` : ''];
  if (vault) parts.push(vault.total_files ? `${vault.total_files} file trong kho` : '');
  const found = parts.filter(Boolean).join(', ');
  const scope = vault ? ` Đã tìm trong thẻ, ghi chú và ${vault.pdfs_read} file PDF đã đọc chữ.` : '';
  return `${found ? `Có kết quả trong ${found}.` : 'Không thấy kết quả.'}${scope}`;
}

const courseName = id => libraryData.flatMap(semester => semester.courses).find(course => course.id === id)?.name || '';

export function deckSearchLabel(meta) {
  const name = meta.title || (meta.number ? `Buổi ${meta.number}` : formatSessionDate(meta.date));
  return [courseName(meta.courseId), name].filter(Boolean).join(' · ');
}

const previewHead = (title, place, action) => `<header class="vault-preview-head"><button type="button" class="text-btn" data-preview-back>← Kết quả</button><div><strong>${escapeHtml(title)}</strong><small>${escapeHtml(place)}</small></div>${action}</header>`;

export function cardPreviewHtml(deck, card, number, note = '') {
  return previewHead(deck.label, `Thẻ ${number}`, '<button type="button" class="outline-btn" data-open-deck>Mở bộ thẻ</button>')
    + `<div class="anki-peek-body">${cardDetail(card)}${note ? `<p class="anki-hint">${escapeHtml(note)}</p>` : ''}</div>`;
}

// Tra cứu: Guest thấy danh sách kết quả nhưng không mở được; User mở 50 kết quả mỗi ngày (10 trước 0.6.53); Member trở lên không giới hạn.
export const GUEST_SEARCH_MESSAGE = `Khách chỉ xem được danh sách kết quả. Đăng nhập tài khoản User để mở ${TRIAL_LIMITS.user.search} kết quả mỗi ngày.`;
export function lockedPreviewHtml(label, number, message) {
  return previewHead(label, `Thẻ ${number}`, '') + `<p class="vault-search-status">${escapeHtml(message)}</p>`;
}

// Dòng PDF dạng "# Page 12^page=12" là mốc trang, hiện gọn thành "Trang 12".
export function vaultPreviewHtml(file, context, line, query) {
  const parts = file.split('/');
  const lines = context.lines.map((text, index) => {
    const number = context.first_line + index;
    const page = text.match(/^# Page (\d+)\^page=\d+$/);
    const body = page ? `<em>Trang ${page[1]}</em>` : highlightHtml(text, query) || '&nbsp;';
    return `<div class="vault-context-line${number === line ? ' is-hit' : ''}">${body}</div>`;
  }).join('');
  return previewHead(parts.pop(), parts.join(' / '), '<button type="button" class="outline-btn" data-open-vault>Mở trong Obsidian</button>')
    + `<div class="vault-context">${lines}</div>`;
}

let closeOpen = null;

export async function toggleSearchPalette() {
  if (closeOpen) { closeOpen(); return; }
  const inApp = isTauriApp();
  const hint = inApp ? 'Tìm trong thẻ, ghi chú và PDF… (gõ không dấu cũng được)' : 'Tìm trong các bộ thẻ… (gõ không dấu cũng được)';
  const returnFocus = document.activeElement;
  document.body.insertAdjacentHTML('beforeend', `<div class="vault-search" role="dialog" aria-modal="true" aria-label="Tra cứu">
    <section class="vault-search-panel">
      <input type="search" placeholder="${hint}" aria-label="Từ cần tìm" spellcheck="false" autocomplete="off">
      <p class="vault-search-status" role="status" aria-live="polite">Gõ ít nhất ${MIN_QUERY} ký tự. ↑↓ chọn, Enter xem, Esc quay lại / đóng.</p>
      <div class="vault-search-results"></div>
      <div class="vault-search-preview" hidden></div>
    </section>
  </div>`);
  const root = document.body.lastElementChild;
  const input = root.querySelector('input');
  const status = root.querySelector('.vault-search-status');
  const results = root.querySelector('.vault-search-results');
  const preview = root.querySelector('.vault-search-preview');
  let timer = null;
  let ticket = 0;
  let decks = [];
  let shown = null;

  // Tải một lần lúc mở: gõ phím chỉ tìm trong bộ nhớ, không tốn thêm lượt đọc Firebase.
  const decksReady = import('./anki-store.js')
    .then(({ loadSearchDecks }) => loadSearchDecks(currentEffectiveRole()))
    .then(loaded => { decks = loaded.map(({ id, meta, cards }) => ({ id, label: deckSearchLabel(meta), cards })); return decks; })
    .catch(() => []);

  const hits = () => [...results.querySelectorAll('.vault-hit')];
  const select = hit => {
    results.querySelector('.is-selected')?.classList.remove('is-selected');
    hit?.classList.add('is-selected');
    hit?.scrollIntoView({ block: 'nearest' });
  };
  const backToList = () => {
    shown = null;
    preview.hidden = true;
    preview.innerHTML = '';
    results.hidden = false;
    input.focus({ preventScroll: true });
    results.querySelector('.is-selected')?.scrollIntoView({ block: 'nearest' });
  };
  const showPreview = async hit => {
    select(hit);
    const query = input.value.trim();
    shown = hit;
    results.hidden = true;
    preview.hidden = false;
    preview.scrollTop = 0;
    if (hit.dataset.deck) {
      const deck = decks.find(item => item.id === hit.dataset.deck);
      const card = deck?.cards.find(item => item.id === hit.dataset.card);
      const role = currentEffectiveRole();
      if (card && role === 'guest') { preview.innerHTML = lockedPreviewHtml(deck.label, hit.dataset.number, GUEST_SEARCH_MESSAGE); return; }
      let note = '';
      if (card && isTrialRole(role)) {
        preview.innerHTML = '<p class="vault-search-status">Đang kiểm tra lượt tra cứu…</p>';
        const key = `${deck.id}:${card.id}`;
        const uid = (await import('../firebase.js').then(module => module.auth.currentUser?.uid).catch(() => '')) || '';
        const limited = await useTrial(uid, role, 'search', key).catch(() => '');
        if (shown !== hit) return;
        if (limited) { preview.innerHTML = lockedPreviewHtml(deck.label, hit.dataset.number, limited); return; }
        const used = (await loadTrialUsage(uid, new Date(), ['search']).catch(() => ({ search: [] }))).search;
        if (shown !== hit) return;
        note = `Lượt tra cứu hôm nay: còn ${trialRemaining(used, trialLimit(role, 'search'))}/${trialLimit(role, 'search')}.`;
      }
      preview.innerHTML = card ? cardPreviewHtml(deck, card, hit.dataset.number, note) : '<p class="vault-search-status">Không tìm thấy thẻ này.</p>';
      hydrateImages(preview);
    } else {
      preview.innerHTML = '<p class="vault-search-status">Đang tải đoạn văn…</p>';
      try {
        const context = await vaultContext(await vaultPath(), hit.dataset.file, Number(hit.dataset.line), query);
        if (shown === hit) preview.innerHTML = vaultPreviewHtml(hit.dataset.file, context, Number(hit.dataset.line), query);
      } catch (error) {
        if (shown === hit) preview.innerHTML = `${previewHead(hit.dataset.file, '', '<button type="button" class="outline-btn" data-open-vault>Mở trong Obsidian</button>')}<p class="vault-search-status">${escapeHtml(error?.message || 'Không đọc được đoạn văn.')}</p>`;
      }
    }
    preview.querySelector('[data-preview-back]')?.focus({ preventScroll: true });
  };
  const openDeck = async ({ deck, card }) => {
    const { requestStudyNode, studyNodeForDeck } = await import('./study-room.js');
    requestStudyNode(studyNodeForDeck(deck), card);
    close();
    // Đang ở Phòng học thì đổi hash không có tác dụng: tự mở lại trang để nhận yêu cầu.
    if (location.hash === '#study-room') window.onhashchange?.();
    else location.hash = '#study-room';
  };
  const openVault = async ({ file, page }) => {
    try {
      await vaultOpen(await vaultPath(), file, page ? Number(page) : null);
      close();
    } catch (error) { status.textContent = error?.message || 'Không mở được Obsidian.'; }
  };
  const search = async query => {
    const current = ++ticket;
    status.textContent = 'Đang tìm…';
    let vaultError = '';
    const [loaded, vault] = await Promise.all([
      decksReady,
      inApp ? vaultPath().then(path => vaultSearch(path, query)).catch(error => { vaultError = error?.message || 'Không tìm được trong kho.'; return null; }) : null
    ]);
    if (current !== ticket) return;
    const cards = searchDecks(loaded, query);
    status.textContent = `${resultsSummary(cards, vault)}${vaultError ? ` ${vaultError}` : ''}`;
    results.innerHTML = cardResultsHtml(cards.decks) + vaultResultsHtml(vault?.files || []);
    if (shown) backToList();
    select(hits()[0]);
  };

  // Khi ô Tra cứu mở, mọi phím dừng ở đây (bắt từ window, trước mọi trang khác):
  // phím tắt học thẻ (Space, 1–5…), Esc của cửa sổ bên dưới đều không chạy, nên trang đang học không bị đụng tới.
  const onKey = event => {
    event.stopPropagation();
    const list = hits();
    const index = list.findIndex(hit => hit.classList.contains('is-selected'));
    if (event.key === 'Escape') { event.preventDefault(); if (shown) backToList(); else close(); }
    else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); close(); }
    else if (shown) return;
    else if (event.key === 'ArrowDown' && list.length) { event.preventDefault(); select(list[Math.min(index + 1, list.length - 1)]); }
    else if (event.key === 'ArrowUp' && list.length) { event.preventDefault(); select(list[Math.max(index - 1, 0)]); }
    else if (event.key === 'Enter' && !event.isComposing && list[index]) { event.preventDefault(); showPreview(list[index]); }
  };
  const close = () => {
    clearTimeout(timer);
    ticket += 1;
    window.removeEventListener('keydown', onKey, true);
    root.remove();
    closeOpen = null;
    if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
  };
  closeOpen = close;
  window.addEventListener('keydown', onKey, true);

  input.addEventListener('input', () => {
    clearTimeout(timer);
    const query = input.value.trim();
    if (query.length < MIN_QUERY) { ticket += 1; results.innerHTML = ''; if (shown) backToList(); return; }
    timer = setTimeout(() => search(query), DEBOUNCE_MS);
  });
  results.addEventListener('click', event => { const hit = event.target.closest('.vault-hit'); if (hit) showPreview(hit); });
  preview.addEventListener('click', event => {
    if (event.target.closest('[data-preview-back]')) backToList();
    else if (event.target.closest('[data-open-deck]') && shown) openDeck(shown.dataset);
    else if (event.target.closest('[data-open-vault]') && shown) openVault(shown.dataset);
  });
  root.addEventListener('click', event => { if (event.target === root) close(); });
  input.focus({ preventScroll: true });
}
