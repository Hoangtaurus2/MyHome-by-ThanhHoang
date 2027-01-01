// Sách giải phẫu (0.7.57): ô "Sách giải phẫu" ở Thư viện mở kệ sách PDF tiếng Việt (bìa + tên), bấm một cuốn là đọc file PDF trên Google Drive ngay trong web.
// Danh sách sách + bìa nằm sẵn trong code (ANATOMY_BOOKS); file PDF ở Drive của anh, chia sẻ "ai có liên kết đều xem được".
// Guest thấy kệ và bìa, bấm đọc thì báo đăng nhập; tài khoản đang hoạt động đọc được.
import { icon } from '../components/icons.js';
import { currentEffectiveRole } from './role-preview.js';
import { escapeHtml } from './access-policy.js';

const cover = name => new URL(`../assets/sach-giai-phau/${name}.webp`, import.meta.url).href;

export const ANATOMY_BOOKS = []; // bản công khai không kèm danh sách sách

export const drivePreviewUrl = driveId => `https://drive.google.com/file/d/${encodeURIComponent(driveId)}/preview`;
export const driveViewUrl = driveId => `https://drive.google.com/file/d/${encodeURIComponent(driveId)}/view`;

let root = null;

const onKey = event => {
  if (event.key !== 'Escape' || !root) return;
  event.stopPropagation();
  if (root.classList.contains('is-reading')) showShelf(); else closeAnatomyBooks();
};

function shelfHtml() {
  return `<div class="books-heading"><div><span class="eyebrow ink">Thư viện</span><h2>Sách giải phẫu</h2></div></div>
    <div class="books-grid">${ANATOMY_BOOKS.map(book => `<div class="books-card-wrap"><button type="button" class="books-card is-book has-cover" data-anatomy-book="${book.id}"><img class="books-card-cover" src="${book.cover}" alt="" loading="lazy"><strong>${escapeHtml(book.title)}</strong><small>${escapeHtml(book.author)}</small></button></div>`).join('')}</div>`;
}

function showShelf() {
  root.classList.remove('is-reading');
  root.querySelector('[data-anatomy-title]').textContent = 'Sách giải phẫu';
  root.querySelector('[data-anatomy-drive]').hidden = true;
  root.querySelector('[data-anatomy-body]').innerHTML = shelfHtml();
}

function openBook(book) {
  if (currentEffectiveRole() === 'guest') {
    const toast = root.querySelector('[data-anatomy-toast]');
    toast.textContent = 'Đăng nhập để đọc sách giải phẫu.';
    toast.classList.add('is-visible');
    clearTimeout(openBook.timer);
    openBook.timer = setTimeout(() => toast.classList.remove('is-visible'), 2600);
    return;
  }
  root.classList.add('is-reading');
  root.querySelector('[data-anatomy-title]').textContent = `${book.title} · ${book.author.split(' · ')[0]}`;
  const drive = root.querySelector('[data-anatomy-drive]');
  drive.href = driveViewUrl(book.driveId);
  drive.hidden = false;
  root.querySelector('[data-anatomy-body]').innerHTML = `<iframe class="anatomy-frame" src="${drivePreviewUrl(book.driveId)}" title="${escapeHtml(book.title)}" allow="autoplay" referrerpolicy="no-referrer"></iframe>`;
}

export function openAnatomyBooks() {
  if (root) return;
  document.body.insertAdjacentHTML('beforeend', `<div class="books-view anatomy-view" data-anatomy role="dialog" aria-modal="true" aria-label="Sách giải phẫu">
    <header class="books-bar">
      <button type="button" class="icon-btn books-back" data-anatomy-back aria-label="Quay lại">${icon('chevronLeft', 18)}</button>
      <strong class="anatomy-title" data-anatomy-title>Sách giải phẫu</strong>
      <a class="outline-btn anatomy-drive" data-anatomy-drive target="_blank" rel="noopener noreferrer" hidden>Mở trên Drive</a>
      <button type="button" class="icon-btn" data-anatomy-close aria-label="Đóng">${icon('times', 18)}</button>
    </header>
    <main class="books-body" data-anatomy-body></main>
    <p class="lecturer-copy-toast is-wrap" data-anatomy-toast role="status"></p>
  </div>`);
  root = document.body.lastElementChild;
  document.body.classList.add('modal-open');
  root.querySelector('[data-anatomy-close]').addEventListener('click', closeAnatomyBooks);
  root.querySelector('[data-anatomy-back]').addEventListener('click', () => (root.classList.contains('is-reading') ? showShelf() : closeAnatomyBooks()));
  root.addEventListener('click', event => {
    const button = event.target.closest('[data-anatomy-book]');
    const book = button && ANATOMY_BOOKS.find(item => item.id === button.dataset.anatomyBook);
    if (book) openBook(book);
  });
  document.addEventListener('keydown', onKey, true);
  showShelf();
}

export function closeAnatomyBooks() {
  if (!root) return;
  root.remove();
  root = null;
  document.body.classList.remove('modal-open');
  document.removeEventListener('keydown', onKey, true);
}
