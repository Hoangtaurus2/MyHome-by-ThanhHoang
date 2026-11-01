// Ô Tra cứu (⌘K / Ctrl+K): tìm trong thẻ MyHome; riêng app Mac tìm thêm trong kho Obsidian.
import { escapeHtml } from './access-policy.js';
import { searchDecks } from './card-search.js';
import { formatSessionDate } from './library-link.js';
import { currentEffectiveRole } from './role-preview.js';
import { isTauriApp, vaultOpen, vaultPath, vaultSearch } from './tauri-app.js';
import { libraryData } from './curriculum-store.js';

const DEBOUNCE_MS = 200;
const MIN_QUERY = 2;

const hitHtml = (attributes, place, hit) => `<button type="button" class="vault-hit" ${attributes}><small>${place}</small><span>${escapeHtml(hit.before)}<mark>${escapeHtml(hit.matched)}</mark>${escapeHtml(hit.after)}</span></button>`;

export function cardResultsHtml(decks) {
  return decks.map(({ deckId, label, count, hits }) => {
    const more = count > hits.length ? `<small>${count} thẻ khớp</small>` : '';
    return `<section class="vault-file"><header><strong>${escapeHtml(label)}</strong><small class="search-source">Thẻ MyHome</small>${more}</header>${hits.map(hit => hitHtml(`data-deck="${escapeHtml(deckId)}" data-card="${escapeHtml(hit.cardId)}"`, `Thẻ ${hit.number}`, hit)).join('')}</section>`;
  }).join('');
}

export function vaultResultsHtml(files) {
  return files.map(({ file, count, hits }) => {
    const parts = file.split('/');
    const name = parts.pop();
    const more = count > hits.length ? `<small>${count} chỗ khớp</small>` : '';
    return `<section class="vault-file"><header><strong>${escapeHtml(name)}</strong><small class="search-source">Kho Obsidian</small>${more}<small class="vault-folder">${escapeHtml(parts.join(' / '))}</small></header>${hits.map(hit => hitHtml(`data-file="${escapeHtml(file)}" data-page="${hit.page ?? ''}"`, hit.page ? `Trang ${hit.page}` : `Dòng ${hit.line}`, hit)).join('')}</section>`;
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

let closeOpen = null;

export async function toggleSearchPalette() {
  if (closeOpen) { closeOpen(); return; }
  const inApp = isTauriApp();
  const hint = inApp ? 'Tìm trong thẻ, ghi chú và PDF… (gõ không dấu cũng được)' : 'Tìm trong các bộ thẻ… (gõ không dấu cũng được)';
  document.body.insertAdjacentHTML('beforeend', `<div class="vault-search" role="dialog" aria-modal="true" aria-label="Tra cứu">
    <section class="vault-search-panel">
      <input type="search" placeholder="${hint}" aria-label="Từ cần tìm" spellcheck="false" autocomplete="off">
      <p class="vault-search-status" role="status" aria-live="polite">Gõ ít nhất ${MIN_QUERY} ký tự. ↑↓ chọn, Enter mở, Esc đóng.</p>
      <div class="vault-search-results"></div>
    </section>
  </div>`);
  const root = document.body.lastElementChild;
  const input = root.querySelector('input');
  const status = root.querySelector('.vault-search-status');
  const results = root.querySelector('.vault-search-results');
  let timer = null;
  let ticket = 0;
  const close = () => { clearTimeout(timer); ticket += 1; root.remove(); closeOpen = null; };
  closeOpen = close;

  // Tải một lần lúc mở: gõ phím chỉ tìm trong bộ nhớ, không tốn thêm lượt đọc Firebase.
  const decksReady = import('./anki-store.js')
    .then(({ loadSearchDecks }) => loadSearchDecks(currentEffectiveRole()))
    .then(decks => decks.map(({ id, meta, cards }) => ({ id, label: deckSearchLabel(meta), cards })))
    .catch(() => []);

  const hits = () => [...results.querySelectorAll('.vault-hit')];
  const select = hit => {
    results.querySelector('.is-selected')?.classList.remove('is-selected');
    hit?.classList.add('is-selected');
    hit?.scrollIntoView({ block: 'nearest' });
  };
  const openCard = async ({ deck, card }) => {
    const { requestStudyNode, studyNodeForDeck } = await import('./study-room.js');
    requestStudyNode(studyNodeForDeck(deck), card);
    close();
    // Đang ở Phòng học thì đổi hash không có tác dụng: tự mở lại trang để nhận yêu cầu.
    if (location.hash === '#study-room') window.onhashchange?.();
    else location.hash = '#study-room';
  };
  const open = async hit => {
    try {
      if (hit.dataset.deck) { await openCard(hit.dataset); return; }
      await vaultOpen(await vaultPath(), hit.dataset.file, hit.dataset.page ? Number(hit.dataset.page) : null);
      close();
    } catch (error) { status.textContent = error?.message || 'Không mở được kết quả này.'; }
  };
  const search = async query => {
    const current = ++ticket;
    status.textContent = 'Đang tìm…';
    let vaultError = '';
    const [decks, vault] = await Promise.all([
      decksReady,
      inApp ? vaultPath().then(path => vaultSearch(path, query)).catch(error => { vaultError = error?.message || 'Không tìm được trong kho.'; return null; }) : null
    ]);
    if (current !== ticket) return;
    const cards = searchDecks(decks, query);
    status.textContent = `${resultsSummary(cards, vault)}${vaultError ? ` ${vaultError}` : ''}`;
    results.innerHTML = cardResultsHtml(cards.decks) + vaultResultsHtml(vault?.files || []);
    select(hits()[0]);
  };

  input.addEventListener('input', () => {
    clearTimeout(timer);
    const query = input.value.trim();
    if (query.length < MIN_QUERY) { ticket += 1; results.innerHTML = ''; return; }
    timer = setTimeout(() => search(query), DEBOUNCE_MS);
  });
  input.addEventListener('keydown', event => {
    const list = hits();
    const index = list.findIndex(hit => hit.classList.contains('is-selected'));
    if (event.key === 'Escape') { event.preventDefault(); close(); }
    else if (event.key === 'ArrowDown' && list.length) { event.preventDefault(); select(list[Math.min(index + 1, list.length - 1)]); }
    else if (event.key === 'ArrowUp' && list.length) { event.preventDefault(); select(list[Math.max(index - 1, 0)]); }
    else if (event.key === 'Enter' && !event.isComposing && list[index]) { event.preventDefault(); open(list[index]); }
  });
  results.addEventListener('click', event => { const hit = event.target.closest('.vault-hit'); if (hit) open(hit); });
  root.addEventListener('click', event => { if (event.target === root) close(); });
  input.focus();
}
