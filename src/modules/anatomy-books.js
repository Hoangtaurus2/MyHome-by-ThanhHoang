// Sách giải phẫu (0.7.57): ô "Sách giải phẫu" ở Thư viện mở kệ sách PDF tiếng Việt (bìa + tên), mỗi cuốn có nút Xem online (trình xem Google Drive ngay trong web) và Tải pdf.
// Danh sách sách + bìa nằm sẵn trong code (ANATOMY_BOOKS); file PDF ở Drive của anh, chia sẻ "ai có liên kết đều xem được".
// Guest thấy kệ và bìa, bấm đọc thì báo đăng nhập; tài khoản đang hoạt động đọc được.
import { icon } from '../components/icons.js';
import { currentEffectiveRole } from './role-preview.js';
import { escapeHtml } from './access-policy.js';

const cover = name => new URL(`../assets/sach-giai-phau/${name}.webp`, import.meta.url).href;

export const ANATOMY_BOOKS = []; // bản công khai không kèm danh sách sách

export const drivePreviewUrl = driveId => `https://drive.google.com/file/d/${encodeURIComponent(driveId)}/preview`;
// Tải thẳng file (confirm=t bỏ qua trang cảnh báo "không quét virus" của file lớn).
export const driveDownloadUrl = driveId => `https://drive.usercontent.google.com/download?id=${encodeURIComponent(driveId)}&export=download&confirm=t`;

let root = null;

const onKey = event => {
  if (event.key !== 'Escape' || !root) return;
  event.stopPropagation();
  if (root.classList.contains('is-reading')) showShelf(); else closeAnatomyBooks();
};

function shelfHtml() {
  return `<div class="books-heading"><div><span class="eyebrow ink">Phòng khách</span><h2>Sách giải phẫu</h2></div></div>
    <div class="books-grid">${ANATOMY_BOOKS.map(book => `<div class="books-card is-book has-cover anatomy-card"><button type="button" class="anatomy-cover" data-anatomy-book="${book.id}" aria-label="Xem online ${escapeHtml(book.title)}"><img class="books-card-cover" src="${book.cover}" alt="" loading="lazy"></button>
      <div class="anatomy-info"><div class="anatomy-meta"><strong>${escapeHtml(book.author)}</strong><small>${escapeHtml(book.school)}</small><small>(${book.year})</small></div>
      <div class="anatomy-actions"><button type="button" class="outline-btn" data-anatomy-book="${book.id}">Xem online</button><a class="outline-btn" href="${driveDownloadUrl(book.driveId)}" data-anatomy-download target="_blank" rel="noopener noreferrer">Tải pdf</a></div></div></div>`).join('')}</div>`;
}

const guestBlocked = () => {
  if (currentEffectiveRole() !== 'guest') return false;
  const toast = root.querySelector('[data-anatomy-toast]');
  toast.textContent = 'Đăng nhập để đọc sách giải phẫu.';
  toast.classList.add('is-visible');
  clearTimeout(guestBlocked.timer);
  guestBlocked.timer = setTimeout(() => toast.classList.remove('is-visible'), 2600);
  return true;
};

function showShelf() {
  root.classList.remove('is-reading');
  root.querySelector('[data-anatomy-title]').textContent = 'Sách giải phẫu';
  root.querySelector('[data-anatomy-body]').innerHTML = shelfHtml();
}

function openBook(book) {
  if (guestBlocked()) return;
  root.classList.add('is-reading');
  root.querySelector('[data-anatomy-title]').textContent = `${book.title} · ${book.author}`;
  root.querySelector('[data-anatomy-body]').innerHTML = `<iframe class="anatomy-frame" src="${drivePreviewUrl(book.driveId)}" title="${escapeHtml(book.title)}" allow="autoplay" referrerpolicy="no-referrer"></iframe>`;
}

export function openAnatomyBooks() {
  if (root) return;
  document.body.insertAdjacentHTML('beforeend', `<div class="books-view anatomy-view" data-anatomy role="dialog" aria-modal="true" aria-label="Sách giải phẫu">
    <header class="books-bar">
      <button type="button" class="icon-btn books-back" data-anatomy-back aria-label="Quay lại">${icon('chevronLeft', 18)}</button>
      <strong class="anatomy-title" data-anatomy-title>Sách giải phẫu</strong>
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
    if (event.target.closest('[data-anatomy-download]') && guestBlocked()) { event.preventDefault(); return; }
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
