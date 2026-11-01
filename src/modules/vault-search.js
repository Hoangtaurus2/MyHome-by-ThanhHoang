// Bảng tìm ⌘K trong app Mac: Rust tìm trong kho Obsidian, bấm kết quả thì mở bằng Obsidian.
import { escapeHtml } from './access-policy.js';
import { vaultOpen, vaultPath, vaultSearch } from './tauri-app.js';

const DEBOUNCE_MS = 200;
const MIN_QUERY = 2;

const hitHtml = (file, hit) => {
  const place = hit.page ? `Trang ${hit.page}` : `Dòng ${hit.line}`;
  return `<button type="button" class="vault-hit" data-file="${escapeHtml(file)}" data-page="${hit.page ?? ''}"><small>${place}</small><span>${escapeHtml(hit.before)}<mark>${escapeHtml(hit.matched)}</mark>${escapeHtml(hit.after)}</span></button>`;
};

export function resultsHtml(files) {
  return files.map(({ file, count, hits }) => {
    const parts = file.split('/');
    const name = parts.pop();
    const more = count > hits.length ? `<small>${count} chỗ khớp</small>` : '';
    return `<section class="vault-file"><header><strong>${escapeHtml(name)}</strong>${more}<small class="vault-folder">${escapeHtml(parts.join(' / '))}</small></header>${hits.map(hit => hitHtml(file, hit)).join('')}</section>`;
  }).join('');
}

export function resultsSummary({ files, total_files: total, pdfs_read: pdfs }) {
  if (!total) return `Không thấy kết quả. Đã tìm trong ghi chú và ${pdfs} file PDF đã đọc chữ.`;
  return `${total} file có kết quả${total > files.length ? `, hiện ${files.length} file đầu` : ''}. Đã tìm trong ghi chú và ${pdfs} file PDF đã đọc chữ.`;
}

let closeOpen = null;

export function toggleVaultSearch() {
  if (closeOpen) { closeOpen(); return; }
  document.body.insertAdjacentHTML('beforeend', `<div class="vault-search" role="dialog" aria-modal="true" aria-label="Tìm trong kho Obsidian">
    <section class="vault-search-panel">
      <input type="search" placeholder="Tìm trong ghi chú, thẻ và PDF… (gõ không dấu cũng được)" aria-label="Từ cần tìm" spellcheck="false" autocomplete="off">
      <p class="vault-search-status" role="status" aria-live="polite">Gõ ít nhất ${MIN_QUERY} ký tự. ↑↓ chọn, Enter mở trong Obsidian, Esc đóng.</p>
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

  const hits = () => [...results.querySelectorAll('.vault-hit')];
  const select = hit => {
    results.querySelector('.is-selected')?.classList.remove('is-selected');
    hit?.classList.add('is-selected');
    hit?.scrollIntoView({ block: 'nearest' });
  };
  const open = async hit => {
    try {
      await vaultOpen(await vaultPath(), hit.dataset.file, hit.dataset.page ? Number(hit.dataset.page) : null);
      close();
    } catch (error) { status.textContent = error?.message || 'Không mở được Obsidian.'; }
  };
  const search = async query => {
    const current = ++ticket;
    status.textContent = 'Đang tìm…';
    try {
      const found = await vaultSearch(await vaultPath(), query);
      if (current !== ticket) return;
      status.textContent = resultsSummary(found);
      results.innerHTML = resultsHtml(found.files);
      select(hits()[0]);
    } catch (error) {
      if (current === ticket) { status.textContent = error?.message || 'Không tìm được.'; results.innerHTML = ''; }
    }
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
