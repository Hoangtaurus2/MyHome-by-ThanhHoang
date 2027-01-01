// Sách dịch (0.6.66): ô "Sách dịch" ở Thư viện mở trang phủ màn hình: Kệ sách → Sách → Chương → đọc.
// Đọc: Cuộn dọc (mặc định) hoặc Lật trang. Lật trang che tên chú thích (danh sách số 1., 2., …) bằng băng màu,
// rê chuột hoặc chạm vào thì hiện (vừa đọc vừa học). File chương mở trong khung riêng, chèn luật cấm script (withNoScriptPolicy).
// Admin thêm/sửa/xoá kệ, sách, chương ngay tại đây. Quy tắc quyền: translated-books-data.js + storage.rules.
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, currentStorage, db, storageObjectUrl } from '../firebase.js';
import { bookLevel } from '../../functions/src/book-claims.js';
import { clipboardImageFile, compressImage } from './anki-image.js';
import { icon } from '../components/icons.js';
import { currentEffectiveRole } from './role-preview.js';
import { escapeHtml } from './access-policy.js';
import { askConfirm } from './ask-confirm.js';
import { canReadChapter, changedMinRoles, chapterMinRole, userChapterCount, guestChapterCount, chapterPath, coverPath, emptyCatalog, formatBookSize, lockedMessage, newBookId, normalizeCatalog, spreadStart, suggestChapterTitle, withNoScriptPolicy, chapterFileOrder, isPhoneDevice, isTextShelf, isAtlasShelf, spreadFits, waitText, splitChapterImages, chapterImagePath, chapterOriginalPath, unsplitCount } from './translated-books-data.js';
import { isTauriApp } from './tauri-app.js';
import { readPins } from './translated-books-pins.js';
import { openTextBook } from './translated-books-web.js';

const MODE_KEY = 'myhome-book-mode';
const CACHE_NAME = 'myhome-books';
const MAX_FILE = 60 * 1024 * 1024;
const catalogRef = () => doc(db, 'translatedBooks', 'catalog');
const role = () => currentEffectiveRole();
const isAdmin = () => role() === 'admin';

let view = null;

// Điện thoại hay máy tính: điện thoại dựng đứng thì Lật trang tự xoay ngang để xem 2 trang.
const isPhone = () => isPhoneDevice({
  userAgent: navigator.userAgent,
  coarse: matchMedia('(pointer: coarse)').matches,
  screenWidth: screen.width,
  screenHeight: screen.height
});

// Bóng đèn góc dưới bên phải: hướng dẫn sử dụng.
const BULB_ICON = '<svg viewBox="-2.5 -2.5 29 29" width="28" height="28" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
  + '<g class="study-bulb-rays" stroke-width="1.6"><path d="M12 -1.6v2"/><path d="M3.6 2.2l1.4 1.4"/><path d="M20.4 2.2 19 3.6"/><path d="M-.6 9.6h2"/><path d="M24.6 9.6h-2"/></g>'
  + '<path class="study-bulb-glass" stroke-width="1.7" d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1.1 2V16h5v-.2c.1-.8.5-1.5 1.1-2A6 6 0 0 0 12 3z"/>'
  + '<path class="study-bulb-filament" stroke-width="1" d="M10.8 15.7v-2.2l.6-.9.6.7.6-.7.6.9v2.2"/>'
  + '<path class="study-bulb-base" stroke-width="1.7" d="M9.5 18.5h5M10.5 21h3"/></svg>';
// Nút "Co vừa trang": bốn mũi tên chụm vào giữa.
const FIT_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
  + '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>';
const FIT_KEY = 'myhome-book-fit';
// Bóng đèn: chỉ hướng dẫn phần đang xem. Ngoài cùng / trong kệ: hướng dẫn chung của kệ; đang đọc: chỉ chế độ đang chọn.
const ESC_KEY = '<li><kbd>Esc</kbd> về trang đầu chương, bấm tiếp để lùi ra ngoài</li>';
const LR_KEY = '<li><kbd>←</kbd> <kbd>→</kbd> lật trang trước / sau</li>';
const keys = (...items) => `<h3>Phím tắt (máy tính)</h3><ul class="books-help-keys">${items.join('')}${ESC_KEY}</ul>`;
const ZOOM_TIP = '<li><b>Phóng to</b>: chụm / xoè hai ngón, chạm hoặc bấm đúp lên hình, Ctrl + lăn chuột. Đang phóng thì kéo để dời hình; bấm đúp lần nữa trả về. Sang trang khác tự về cỡ thường.</li>';
const HELP = {
  root: `<h3>Bản Việt hóa</h3><ul>
    <li>Chọn kệ → sách → chương để đọc. Mỗi kệ đọc một kiểu: mở kệ rồi bấm bóng đèn để xem hướng dẫn của kệ đó.</li>
    <li>Bấm tên trên đường dẫn để quay lại tầng trước.</li></ul>`,
  card: {
    all: `<h3>Kệ Flash Cards</h3><ul>
      <li><b>Cuộn dọc</b>: kéo xuống đọc liền mạch.</li>
      <li><b>Lật trang</b>: mỗi lượt 2 trang (hình + chú thích), tên chú thích bị băng che.</li>
      <li><b>Điện thoại</b>: tên chú thích nằm ngay chỗ số trên hình, chạm vào băng để xem.</li></ul>`,
    scroll: `<h3>Cuộn dọc</h3><ul>
      <li>Kéo xuống đọc liền mạch. Trang Mục lục: bấm tên thẻ để tới thẻ đó.</li>
      <li><b>Co vừa trang</b> (nút góc trên bên trái): mỗi trang thu nhỏ vừa khít màn hình, bấm lần nữa để tắt.</li></ul>${keys()}`,
    flip: `<h3>Lật trang</h3><ul>
      <li>Mỗi lượt 2 trang (hình + chú thích), điện thoại tự xoay ngang.</li>
      <li>Tên chú thích bị băng che: rê chuột hoặc chạm vào băng để xem.</li></ul>
      ${keys(LR_KEY, '<li><kbd>↑</kbd> mở hết băng che, bấm lần nữa che lại</li>', '<li><kbd>↓</kbd> mở lần lượt từng chú thích 1 → 2 → 3…</li>')}`,
    phone: `<h3>Điện thoại</h3><ul>
      <li>Tên chú thích nằm ngay chỗ số trên hình, chạm vào băng để xem. Số nào chưa gắn được lên hình thì liệt kê ngay dưới hình.</li>
      <li><b>Co vừa trang</b> (nút góc trên bên trái): mỗi trang thu nhỏ vừa khít màn hình, bấm lần nữa để tắt.</li></ul>${keys()}`
  },
  text: {
    all: `<h3>Sách chữ</h3><ul>
      <li><b>Cuộn dọc</b>: đọc như một trang web. <b>Lật trang</b>: mỗi trang vừa một màn hình.</li></ul>`,
    scroll: `<h3>Cuộn dọc</h3><ul><li>Đọc như một trang web, kéo xuống để đọc tiếp.</li></ul>${keys()}`,
    flip: `<h3>Lật trang</h3><ul>
      <li>Mỗi trang vừa một màn hình. Chuyển trang: điện thoại vuốt ngang, máy tính kéo chuột sang trái / phải.</li></ul>${keys(LR_KEY)}`
  },
  atlas: {
    all: `<h3>Kệ Giải phẫu (sách hình)</h3><ul>
      <li><b>Cuộn dọc</b>: kéo xuống xem lần lượt từng trang.</li>
      <li><b>Lật trang</b>: mỗi lần một trang sách, hình to vừa màn hình, phóng to được.</li>
      <li><b>Điện thoại</b>: như Lật trang nhưng che nhãn chữ để tự kiểm tra.</li></ul>`,
    scroll: `<h3>Cuộn dọc</h3><ul><li>Kéo xuống xem lần lượt từng trang sách, nhãn chữ hiện sẵn.</li></ul>${keys()}`,
    flip: `<h3>Lật trang</h3><ul>
      <li>Mỗi lần một trang sách, hình to vừa màn hình. Điện thoại vuốt ngang để lật.</li>${ZOOM_TIP}</ul>${keys(LR_KEY)}`,
    phone: `<h3>Điện thoại</h3><ul>
      <li>Mỗi lần một trang, nhãn chữ bị che: chạm nhãn để hiện / che lại. Trang đầu chương (mục lục) hiện sẵn nhãn.</li>${ZOOM_TIP}</ul>
      ${keys(LR_KEY, '<li><kbd>↑</kbd> mở hết nhãn trang đang xem, bấm lần nữa che lại</li>', '<li><kbd>↓</kbd> mở lần lượt từng nhãn</li>')}`
  }
};
function helpHtml() {
  const shelf = view && findShelf(view.shelfId);
  if (!shelf) return HELP.root;
  const kind = HELP[isAtlasShelf(shelf) ? 'atlas' : isTextShelf(shelf) ? 'text' : 'card'];
  return kind[view.reader?.mode] || kind.all;
}
const refreshHelp = () => {
  const panel = view?.root.querySelector('[data-books-help-panel]');
  if (panel && !panel.hidden) panel.innerHTML = helpHtml();
};

// Toàn màn hình khi đọc: web dùng Fullscreen API (cần gọi ngay trong lượt bấm), app Mac phóng cửa sổ.
function enterFullscreen() {
  if (isTauriApp()) {
    import('@tauri-apps/api/window').then(({ getCurrentWindow }) => getCurrentWindow().setFullscreen(true)).catch(() => {});
    return;
  }
  const el = view?.root;
  if (!el || document.fullscreenElement) return;
  (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el)?.catch?.(() => {});
}
function exitFullscreen() {
  if (isTauriApp()) {
    import('@tauri-apps/api/window').then(({ getCurrentWindow }) => getCurrentWindow().setFullscreen(false)).catch(() => {});
    return;
  }
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  else if (document.webkitFullscreenElement) document.webkitExitFullscreen?.();
}

// Thanh công cụ khi đọc: ẩn đi cho chỉ còn sách; hiện lại khi rê lên mép trên hoặc chạm chỗ trống.
function showBar(ms = 2600) {
  if (!view?.root.classList.contains('is-reading')) return;
  view.root.classList.add('show-bar');
  clearTimeout(showBar.timer);
  if (ms) showBar.timer = setTimeout(() => view?.root.classList.remove('show-bar'), ms);
}
function toggleBar() {
  if (view?.root.classList.contains('show-bar')) { clearTimeout(showBar.timer); view.root.classList.remove('show-bar'); }
  else showBar(4000);
}

// Điện thoại dựng đứng + Lật trang: thử khoá màn hình ngang (Android), không được thì xoay cả khung sách 90°.
function updateRotation() {
  const reader = view?.reader;
  const want = Boolean(reader && !reader.text && reader.mode === 'flip' && isPhone());
  if (want) screen.orientation?.lock?.('landscape').catch(() => {});
  else if (screen.orientation?.unlock) { try { screen.orientation.unlock(); } catch {} }
  view?.root.classList.toggle('is-rotated', want && window.innerHeight > window.innerWidth);
}
const onViewportChange = () => { if (view?.reader) { updateRotation(); if (view.reader.mode === 'flip' && !view.reader.text) requestAnimationFrame(showPages); } };

const findShelf = id => view.catalog.shelves.find(shelf => shelf.id === id);
const findBook = (shelf, id) => shelf?.books.find(book => book.id === id);

export function openTranslatedBooks() {
  if (view) return;
  document.body.insertAdjacentHTML('beforeend', `<div class="books-view" data-books role="dialog" aria-modal="true" aria-label="Bản Việt hóa">
    <header class="books-bar">
      <button type="button" class="icon-btn books-back" data-books-back aria-label="Quay lại">${icon('chevronLeft', 18)}</button>
      <button type="button" class="icon-btn books-fit-btn" data-books-fit aria-label="Co vừa trang" title="Co vừa trang: mỗi trang vừa khít màn hình" aria-pressed="false" hidden>${FIT_ICON}</button>
      <nav class="library-breadcrumb books-crumbs" data-books-crumbs aria-label="Đường dẫn Bản Việt hóa"></nav>
      <div class="books-tools" data-books-tools></div>
      <button type="button" class="icon-btn" data-books-close aria-label="Đóng">${icon('times', 18)}</button>
    </header>
    <main class="books-body" data-books-body><p class="books-empty">Đang mở tủ sách…</p></main>
    <button type="button" class="study-bulb books-help-btn" data-books-help aria-label="Hướng dẫn sử dụng" aria-expanded="false" title="Hướng dẫn sử dụng">${BULB_ICON}</button>
    <section class="books-help" data-books-help-panel hidden></section>
    <p class="lecturer-copy-toast is-wrap" data-books-toast role="status"></p>
  </div>`);
  const root = document.body.lastElementChild;
  view = { root, catalog: emptyCatalog(), shelfId: null, bookId: null, reader: null, busy: '' };
  document.body.classList.add('modal-open');
  root.querySelector('[data-books-close]').addEventListener('click', closeTranslatedBooks);
  root.querySelector('[data-books-help]').addEventListener('click', () => {
    const panel = root.querySelector('[data-books-help-panel]');
    panel.hidden = !panel.hidden;
    if (!panel.hidden) panel.innerHTML = helpHtml();
    root.querySelector('[data-books-help]').setAttribute('aria-expanded', String(!panel.hidden));
    root.querySelector('[data-books-help]').classList.toggle('is-on', !panel.hidden);
  });
  root.addEventListener('mousemove', event => { if (event.clientY < 70) showBar(); });
  window.addEventListener('resize', onViewportChange);
  root.querySelector('[data-books-back]').addEventListener('click', goBack);
  root.addEventListener('click', onClick);
  root.querySelector('[data-books-crumbs]').addEventListener('click', event => {
    const button = event.target.closest('[data-crumb]');
    if (!button) return;
    // Bấm tên chương trên đường dẫn: về trang đầu của chương.
    if (button.dataset.crumb === 'chapter') return goToPage(0);
    closeReader();
    if (button.dataset.crumb === 'root') Object.assign(view, { shelfId: null, bookId: null });
    if (button.dataset.crumb === 'shelf') view.bookId = null;
    draw();
  });
  document.addEventListener('keydown', onKey);
  loadCatalog();
}

export function closeTranslatedBooks() {
  if (!view) return;
  closeReader();
  window.removeEventListener('resize', onViewportChange);
  view.root.remove();
  view = null;
  document.body.classList.remove('modal-open');
  document.removeEventListener('keydown', onKey);
}

async function loadCatalog() {
  try {
    const snap = await getDoc(catalogRef());
    if (!view) return;
    view.catalog = normalizeCatalog(snap.exists() ? snap.data() : null);
  } catch (error) {
    if (!view) return;
    view.loadError = error?.message || 'Không mở được tủ sách.';
  }
  draw();
}

function goBack() {
  if (!view) return;
  if (view.reader) { closeReader(); draw(); return; }
  if (view.bookId) view.bookId = null;
  else if (view.shelfId) view.shelfId = null;
  else return closeTranslatedBooks();
  draw();
}

// Esc: đang đọc mà chưa ở trang đầu thì về trang đầu chương; ở trang đầu rồi thì lùi ra từng tầng (sách → kệ → tủ → đóng).
function escapeBack() {
  const reader = view?.reader;
  if (reader?.doc) {
    const atStart = reader.web ? reader.web.atStart() : reader.mode === 'flip' ? reader.page === 0 : reader.frame.contentWindow.scrollY < 40;
    if (!atStart) return goToPage(0);
  }
  goBack();
}

// Đang lật từng trang: Lật trang, hoặc Điện thoại của sách hình (kệ Giải phẫu, cũng lật từng trang).
const paging = reader => reader?.mode === 'flip' || Boolean(reader?.web && reader.mode === 'phone');

function onKey(event) {
  if (!view || document.querySelector('[data-ask-confirm], [data-books-ask]')) return;
  if (event.key === 'Escape') { event.preventDefault(); escapeBack(); return; }
  if (paging(view.reader)) flipKey(event);
}

function toast(message, event) {
  const box = view.root.querySelector('[data-books-toast]');
  const x = event?.clientX ?? window.innerWidth / 2;
  const y = event?.clientY ?? window.innerHeight - 80;
  box.style.left = `${Math.min(Math.max(x, 140), window.innerWidth - 140)}px`;
  box.style.top = `${y + 14}px`;
  box.textContent = message;
  box.classList.add('is-visible');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => box.classList.remove('is-visible'), 3200);
}

// ——— Vẽ các tầng: kệ → sách → chương ———
function crumbs() {
  const shelf = findShelf(view.shelfId);
  const book = findBook(shelf, view.bookId);
  const chapter = view.reader?.chapter;
  const part = (label, crumb, last) => last ? `<span>${escapeHtml(label)}</span>` : `<button type="button" data-crumb="${crumb}">${escapeHtml(label)}</button>`;
  return [
    part('Bản Việt hóa', 'root', !shelf),
    shelf && part(shelf.name, 'shelf', !book),
    book && part(book.title, 'book', !chapter),
    chapter && `<button type="button" data-crumb="chapter" title="Về trang đầu">${escapeHtml(chapter.title)}</button>`
  ].filter(Boolean).join(icon('chevron', 14));
}

function draw() {
  if (!view) return;
  view.root.querySelector('[data-books-crumbs]').innerHTML = crumbs();
  refreshHelp();
  if (view.reader) return;
  view.root.querySelector('[data-books-tools]').innerHTML = '';
  const body = view.root.querySelector('[data-books-body]');
  const shelf = findShelf(view.shelfId);
  const book = findBook(shelf, view.bookId);
  if (view.shelfId && !shelf) view.shelfId = null;
  if (view.bookId && !book) view.bookId = null;
  body.innerHTML = view.loadError ? `<p class="books-empty">${escapeHtml(view.loadError)}</p>`
    : book ? bookPage(shelf, book) : shelf ? shelfPage(shelf) : shelvesPage();
  // Admin mở sách lần đầu trong phiên: đồng bộ quyền đọc trên file theo luật nửa cuốn (chạy ngầm).
  if (book && isAdmin() && !checkedBooks.has(book.id)) ensureMinRoles(book);
}

const adminButton = (action, label, iconName = 'plus') => `<button type="button" class="outline-btn books-add" data-act="${action}">${icon(iconName, 16)}${label}</button>`;
// Nút Tách hình đổi thành "Đã tách hình" khi mọi chương đã tách (vẫn bấm được để kiểm lại).
const splitButton = book => {
  const left = unsplitCount(book);
  return left ? adminButton('split-chapters', `Tách hình (${left} chương)`, 'wrench') : adminButton('split-chapters', 'Đã tách hình', 'check');
};
const rowTools = (kind, id, { move = false } = {}) => isAdmin() ? `<span class="books-row-tools">
    ${move ? `<button type="button" class="icon-btn" data-act="up-${kind}" data-id="${id}" aria-label="Lên trên" title="Lên trên">${icon('chevronUp', 15)}</button><button type="button" class="icon-btn" data-act="down-${kind}" data-id="${id}" aria-label="Xuống dưới" title="Xuống dưới">${icon('chevronDown', 15)}</button>` : ''}
    ${kind === 'chapter' ? `<button type="button" class="icon-btn" data-act="replace-chapter" data-id="${id}" aria-label="Thay file" title="Thay file HTML">${icon('refresh', 15)}</button>` : ''}
    <button type="button" class="icon-btn" data-act="rename-${kind}" data-id="${id}" aria-label="Đổi tên" title="Đổi tên">${icon('pencil', 15)}</button>
    <button type="button" class="icon-btn" data-act="delete-${kind}" data-id="${id}" aria-label="Xoá" title="Xoá">${icon('trash', 15)}</button>
  </span>` : '';

function shelvesPage() {
  const shelves = view.catalog.shelves;
  return `<div class="books-heading"><div><span class="eyebrow ink">Phòng khách</span><h2>Bản Việt hóa</h2></div>${isAdmin() ? adminButton('add-shelf', 'Thêm kệ sách') : ''}</div>
    ${shelves.length ? `<div class="books-grid">${shelves.map(shelf => {
      const count = shelf.books.length;
      return `<div class="books-card-wrap"><button type="button" class="books-card" data-open-shelf="${shelf.id}"><span class="books-card-icon">${icon('library', 22)}</span><strong>${escapeHtml(shelf.name)}</strong><small>${count} cuốn</small></button>${rowTools('shelf', shelf.id, { move: true })}</div>`;
    }).join('')}</div>` : `<p class="books-empty">${isAdmin() ? 'Chưa có kệ sách nào. Bấm "Thêm kệ sách" để bắt đầu, ví dụ Giải phẫu, Sinh lý.' : 'Tủ sách đang được chuẩn bị.'}</p>`}`;
}

function shelfPage(shelf) {
  return `<div class="books-heading"><div><span class="eyebrow ink">Kệ sách</span><h2>${escapeHtml(shelf.name)}</h2></div>${isAdmin() ? adminButton('add-book', 'Thêm sách') : ''}</div>
    ${shelf.books.length ? `<div class="books-grid">${shelf.books.map(book => `<div class="books-card-wrap"><button type="button" class="books-card is-book${book.cover ? ' has-cover' : ''}" data-open-book="${book.id}">${book.cover ? `<img class="books-card-cover" src="${storageObjectUrl(coverPath(book.cover))}" alt="" loading="lazy">` : `<span class="books-card-icon">${icon('book', 22)}</span>`}<strong>${escapeHtml(book.title)}</strong><small>${book.chapters.length} chương</small></button>${rowTools('book', book.id, { move: true })}</div>`).join('')}</div>`
      : `<p class="books-empty">${isAdmin() ? 'Kệ này chưa có sách. Bấm "Thêm sách".' : 'Kệ này chưa có sách.'}</p>`}`;
}

// Chế độ đọc: Cuộn dọc, Lật trang, Điện thoại (tên chú thích nằm ngay chỗ số trên hình). Điện thoại mặc định chế độ Điện thoại.
const MODES = ['scroll', 'flip', 'phone'];
// Kệ sách chữ (isTextShelf) chỉ có Cuộn dọc và Lật trang; kệ Giải phẫu (isAtlasShelf) có thêm Điện thoại (che nhãn trên hình).
const readMode = (text = false, atlas = false) => {
  const saved = localStorage.getItem(MODE_KEY);
  if (text) return saved === 'flip' || (atlas && saved === 'phone') ? saved : 'scroll';
  return MODES.includes(saved) ? saved : isPhone() ? 'phone' : 'scroll';
};
const modeSwitch = (mode, text = false, atlas = false) => `<div class="books-mode" role="group" aria-label="Chế độ đọc">
    <button type="button" data-mode="scroll" class="${mode === 'scroll' ? 'is-active' : ''}" aria-pressed="${mode === 'scroll'}">Cuộn dọc</button>
    <button type="button" data-mode="flip" class="${mode === 'flip' ? 'is-active' : ''}" aria-pressed="${mode === 'flip'}">Lật trang</button>
    ${text && !atlas ? '' : `<button type="button" data-mode="phone" class="${mode === 'phone' ? 'is-active' : ''}" aria-pressed="${mode === 'phone'}">Điện thoại</button>`}
  </div>`;

function bookPage(shelf, book) {
  const current = role();
  return `<div class="books-heading"><div><span class="eyebrow ink">${escapeHtml(shelf.name)}</span><h2>${escapeHtml(book.title)}</h2></div>${isAdmin() ? `<div class="books-tools">${book.chapters.length ? splitButton(book) : ''}${adminButton('add-chapter', 'Thêm chương')}</div>` : ''}</div>
    <div class="books-mode-row"><span>Chế độ đọc</span>${modeSwitch(readMode(isTextShelf(shelf), isAtlasShelf(shelf)), isTextShelf(shelf), isAtlasShelf(shelf))}</div>
    ${view.busy ? `<p class="books-busy">${escapeHtml(view.busy)}</p>` : ''}
    ${book.chapters.length ? `<ol class="books-chapters">${book.chapters.map((chapter, index) => {
      const open = canReadChapter(current, index, book.chapters.length);
      return `<li class="books-chapter-row${open ? '' : ' is-locked'}"><button type="button" class="books-chapter" data-open-chapter="${chapter.id}"><span class="books-chapter-no">${index + 1}</span><strong>${escapeHtml(chapter.title)}</strong><small>${formatBookSize(chapter.size)}</small>${icon(open ? 'arrow' : 'lock', 16)}</button>${rowTools('chapter', chapter.id, { move: true })}</li>`;
    }).join('')}</ol>` : `<p class="books-empty">${isAdmin() ? 'Sách chưa có chương. Bấm "Thêm chương" rồi chọn file HTML (chọn được nhiều file một lúc).' : 'Sách này chưa có chương.'}</p>`}
    ${isAdmin() ? `<p class="admin-dialog-note">Quyền đọc: Khách đọc ${guestChapterCount(book.chapters.length)} chương đầu, User đọc ${userChapterCount(book.chapters.length)} chương đầu (50% + 1), Member đọc hết. File giữ nguyên chất lượng hình.</p>` : ''}`;
}

// ——— Bấm ———
async function onClick(event) {
  if (!view) return;
  const target = event.target;
  const shelfButton = target.closest('[data-open-shelf]');
  if (shelfButton) { view.shelfId = shelfButton.dataset.openShelf; return draw(); }
  const bookButton = target.closest('[data-open-book]');
  if (bookButton) { view.bookId = bookButton.dataset.openBook; return draw(); }
  if (target.closest('[data-books-fit]')) {
    localStorage.setItem(FIT_KEY, localStorage.getItem(FIT_KEY) === '1' ? '0' : '1');
    return fitToScreen(view.reader);
  }
  const modeButton = target.closest('[data-mode]');
  if (modeButton) {
    localStorage.setItem(MODE_KEY, modeButton.dataset.mode);
    if (view.reader) setReaderMode(modeButton.dataset.mode);
    else draw();
    return;
  }
  const chapterButton = target.closest('[data-open-chapter]');
  if (chapterButton) return openChapter(chapterButton.dataset.openChapter, event);
  const flip = target.closest('[data-flip]');
  if (flip) return turnPage(Number(flip.dataset.flip));
  const act = target.closest('[data-act]');
  if (act && isAdmin()) {
    try { await adminAction(act.dataset.act, act.dataset.id); }
    catch (error) { view.busy = ''; draw(); toast(error?.message || 'Không lưu được, thử lại sau.'); }
  }
}

// ——— Admin ———
function askText(title, value = '') {
  return new Promise(resolve => {
    document.body.insertAdjacentHTML('beforeend', `<div class="admin-dialog-backdrop" style="z-index:1000" data-books-ask><section class="admin-dialog" role="dialog" aria-modal="true"><header><div><span class="eyebrow ink">Bản Việt hóa</span><h2>${escapeHtml(title)}</h2></div></header><form><input class="books-ask-input" maxlength="120" value="${escapeHtml(value)}" required><footer><button type="button" class="outline-btn" data-no>Huỷ</button><button type="submit" class="primary-btn">Lưu</button></footer></form></section></div>`);
    const box = document.body.lastElementChild;
    const input = box.querySelector('input');
    const done = answer => { box.remove(); document.removeEventListener('keydown', onEsc, true); resolve(answer); };
    const onEsc = event => { if (event.key === 'Escape') { event.stopPropagation(); done(null); } };
    document.addEventListener('keydown', onEsc, true);
    box.addEventListener('click', event => { if (event.target === box || event.target.closest('[data-no]')) done(null); });
    box.querySelector('form').addEventListener('submit', event => { event.preventDefault(); done(input.value.trim() || null); });
    input.focus(); input.select();
  });
}

// Hộp sửa sách (0.7.56): tên + bìa. Dán ảnh (⌘V) khi hộp đang mở hoặc bấm Chọn ảnh. Trả { title, file, remove } hoặc null.
function askBook(book) {
  return new Promise(resolve => {
    const current = book.cover ? storageObjectUrl(coverPath(book.cover)) : '';
    document.body.insertAdjacentHTML('beforeend', `<div class="admin-dialog-backdrop" style="z-index:1000" data-books-ask><section class="admin-dialog" role="dialog" aria-modal="true"><header><div><span class="eyebrow ink">Bản Việt hóa</span><h2>Sửa sách</h2></div></header><form><input class="books-ask-input" maxlength="120" value="${escapeHtml(book.title)}" required>
      <div class="books-cover-pick"><div class="books-cover-box" data-cover-box>${current ? `<img src="${current}" alt="">` : '<span>Chưa có bìa</span>'}</div><div class="books-cover-actions"><strong>Bìa sách</strong><small>Chép ảnh bìa rồi dán (⌘V) vào đây.</small><button type="button" class="outline-btn" data-cover-file>Chọn ảnh</button><button type="button" class="outline-btn" data-cover-clear${current ? '' : ' hidden'}>Bỏ bìa</button></div></div>
      <footer><button type="button" class="outline-btn" data-no>Huỷ</button><button type="submit" class="primary-btn">Lưu</button></footer></form></section></div>`);
    const box = document.body.lastElementChild;
    const input = box.querySelector('input');
    const preview = box.querySelector('[data-cover-box]');
    const clear = box.querySelector('[data-cover-clear]');
    let file = null, remove = false, url = '';
    const show = next => {
      if (url) URL.revokeObjectURL(url);
      file = next; remove = !next; url = next ? URL.createObjectURL(next) : '';
      preview.innerHTML = url ? `<img src="${url}" alt="">` : '<span>Chưa có bìa</span>';
      clear.hidden = !url;
    };
    const done = answer => { if (url) URL.revokeObjectURL(url); box.remove(); document.removeEventListener('keydown', onEsc, true); document.removeEventListener('paste', onPaste, true); resolve(answer); };
    const onEsc = event => { if (event.key === 'Escape') { event.stopPropagation(); done(null); } };
    const onPaste = event => { const image = clipboardImageFile(event.clipboardData); if (image) { event.preventDefault(); show(image); } };
    document.addEventListener('keydown', onEsc, true);
    document.addEventListener('paste', onPaste, true);
    box.addEventListener('click', async event => {
      if (event.target === box || event.target.closest('[data-no]')) done(null);
      else if (event.target.closest('[data-cover-clear]')) show(null);
      else if (event.target.closest('[data-cover-file]')) { const [image] = await pickFiles(false, 'image/*'); if (image) show(image); }
    });
    box.querySelector('form').addEventListener('submit', event => { event.preventDefault(); const title = input.value.trim(); if (title) done({ title, file, remove }); });
    input.focus(); input.select();
  });
}

async function uploadCover(file) {
  const { dataUrl } = await compressImage(file, { maxSide: 900, target: 250 * 1024, max: 700 * 1024 });
  const blob = await (await fetch(dataUrl)).blob();
  const id = newBookId('cov');
  const { ref, uploadBytes } = await import('firebase/storage');
  await uploadBytes(ref(await currentStorage(), coverPath(id)), blob, { contentType: blob.type, cacheControl: 'public, max-age=31536000, immutable' });
  return id;
}
async function deleteCover(id) {
  if (!id) return;
  const { ref, deleteObject } = await import('firebase/storage');
  try { await deleteObject(ref(await currentStorage(), coverPath(id))); } catch { /* bìa cũ mất thì thôi */ }
}

function pickFiles(multiple, accept = '.html,.htm,text/html') {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = accept; input.multiple = multiple;
    // Phải gắn vào trang: ô không gắn có thể bị WebKit (app Mac) dọn khi hộp chọn còn mở, mất lượt chọn mà không báo.
    input.hidden = true;
    document.body.append(input);
    input.addEventListener('change', () => { input.remove(); resolve([...input.files]); }, { once: true });
    input.addEventListener('cancel', () => input.remove(), { once: true });
    input.click();
  });
}

async function saveCatalog(next) {
  await setDoc(catalogRef(), { shelves: next.shelves, updatedAt: serverTimestamp() });
  view.catalog = next;
}

function showBusy(text) {
  view.busy = text;
  const line = view.root.querySelector('.books-busy');
  if (line) line.textContent = view.busy; else draw();
}

// Tải chương lên (0.7.58): tách hình nhúng ra file riêng books/<mã chương>/<số>.jpg (giữ nguyên byte), rồi tải HTML nhẹ.
// Trả về tổng dung lượng (HTML + hình) để ghi vào mục lục. original: bản gốc cần giữ (nút Tách hình).
async function uploadChapter(chapterId, file, minRole, label, original = null) {
  if (file.size > MAX_FILE) throw new Error(`File "${file.name}" quá 60 MB.`);
  const { ref, uploadBytes, uploadBytesResumable } = await import('firebase/storage');
  const storage = await currentStorage();
  const { html, images } = splitChapterImages(await file.text());
  await deleteChapterImages(chapterId);
  const meta = { cacheControl: 'private, max-age=0', customMetadata: { minRole } };
  if (original) {
    showBusy(`Đang lưu bản gốc ${label}…`);
    await uploadBytes(ref(storage, chapterOriginalPath(chapterId)), original, { ...meta, contentType: 'text/html' });
  }
  let done = 0;
  const imageBytes = images.reduce((sum, image) => sum + image.bytes.length, 0);
  showBusy(`Đang tải lên ${label}: hình 0/${images.length}`);
  const queue = [...images];
  await Promise.all(Array.from({ length: Math.min(4, queue.length) }, async () => {
    while (queue.length) {
      const image = queue.shift();
      await uploadBytes(ref(storage, chapterImagePath(chapterId, image.name)), image.bytes, { ...meta, contentType: image.type });
      showBusy(`Đang tải lên ${label}: hình ${++done}/${images.length}`);
    }
  }));
  const page = new Blob([html], { type: 'text/html' });
  const task = uploadBytesResumable(ref(storage, chapterPath(chapterId)), page, { ...meta, contentType: 'text/html' });
  task.on('state_changed', snap => showBusy(`Đang tải lên ${label}: ${Math.round(snap.bytesTransferred / snap.totalBytes * 100)}%`));
  await task;
  return page.size + imageBytes;
}

// Hình tách riêng của một chương (thư mục books/<mã chương>/).
async function chapterImageRefs(chapterId) {
  const { ref, listAll } = await import('firebase/storage');
  try { return (await listAll(ref(await currentStorage(), `books/${chapterId}`))).items; } catch { return []; }
}
async function deleteChapterImages(chapterId) {
  const { deleteObject } = await import('firebase/storage');
  for (const item of await chapterImageRefs(chapterId)) await deleteObject(item).catch(() => {});
}
// Quyền đọc (minRole) ghi trên file HTML và trên từng hình của chương.
async function setChapterRole(chapterId, minRole) {
  const { ref, updateMetadata } = await import('firebase/storage');
  const storage = await currentStorage();
  await updateMetadata(ref(storage, chapterPath(chapterId)), { customMetadata: { minRole } });
  for (const item of await chapterImageRefs(chapterId)) await updateMetadata(item, { customMetadata: { minRole } });
}

async function syncMinRoles(beforeBook, afterBook) {
  const changes = changedMinRoles(beforeBook, afterBook);
  if (!changes.length) return;
  for (const { id, minRole } of changes) await setChapterRole(id, minRole);
}

// Đối chiếu quyền đọc ghi trên từng file với luật hiện tại (User đọc nửa cuốn), lệch thì sửa. Chỉ Admin.
const checkedBooks = new Set();
async function ensureMinRoles(book) {
  if (!isAdmin() || !book?.chapters?.length) return;
  checkedBooks.add(book.id);
  const { ref, getMetadata } = await import('firebase/storage');
  const storage = await currentStorage();
  const total = book.chapters.length;
  for (const [index, chapter] of book.chapters.entries()) {
    const minRole = chapterMinRole(index, total);
    try {
      const file = ref(storage, chapterPath(chapter.id));
      if ((await getMetadata(file)).customMetadata?.minRole !== minRole) await setChapterRole(chapter.id, minRole);
    } catch (error) { console.warn('Không chỉnh được quyền đọc chương', chapter.id, error?.code || error); }
  }
}

async function deleteChapterFile(id) {
  const { ref, deleteObject } = await import('firebase/storage');
  try { await deleteObject(ref(await currentStorage(), chapterPath(id))); } catch (error) { if (error?.code !== 'storage/object-not-found') throw error; }
  await deleteChapterImages(id);
}

function move(list, id, step) {
  const from = list.findIndex(item => item.id === id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= list.length) return false;
  list.splice(to, 0, list.splice(from, 1)[0]);
  return true;
}

async function adminAction(action, id) {
  const next = structuredClone(view.catalog);
  const shelf = next.shelves.find(item => item.id === view.shelfId);
  const book = shelf?.books.find(item => item.id === view.bookId);
  const before = book && structuredClone(book);
  const [verb, kind] = action.split('-');
  const list = kind === 'shelf' ? next.shelves : kind === 'book' ? shelf?.books : book?.chapters;
  const item = list?.find(entry => entry.id === id);

  if (action === 'add-shelf') {
    const name = await askText('Thêm kệ sách');
    if (!name) return;
    next.shelves.push({ id: newBookId('shelf'), name, books: [] });
    await saveCatalog(next);
  } else if (action === 'add-book') {
    const title = await askText('Thêm sách');
    if (!title || !shelf) return;
    shelf.books.push({ id: newBookId('book'), title, chapters: [] });
    await saveCatalog(next);
  } else if (action === 'split-chapters' && book) {
    // Tách hình cho các chương đã tải lên trước 0.7.58 (hình nhúng trong HTML). Chương đã tách thì bỏ qua; bản gốc giữ ở books/<mã>/goc.html.
    if (!await askConfirm(`Tách hình cho ${book.chapters.length} chương của "${book.title}"? Hình giữ nguyên chất lượng, bản gốc được giữ lại. Chương đã tách sẽ bỏ qua.`, { ok: 'Tách hình' })) return;
    const { ref, getBlob } = await import('firebase/storage');
    const storage = await currentStorage();
    let changed = 0;
    for (const [index, chapter] of book.chapters.entries()) {
      showBusy(`Đang kiểm chương ${index + 1}/${book.chapters.length}: ${chapter.title}`);
      const original = await getBlob(ref(storage, chapterPath(chapter.id)));
      const text = await original.text();
      if (!splitChapterImages(text).images.length) {
        if (!chapter.split) { chapter.split = true; await saveCatalog(structuredClone(next)); }
        continue;
      }
      const file = new File([text], `${chapter.id}.html`, { type: 'text/html' });
      chapter.size = await uploadChapter(chapter.id, file, chapterMinRole(index, book.chapters.length), `${index + 1}/${book.chapters.length} ${chapter.title}`, original);
      Object.assign(chapter, { version: Date.now(), split: true });
      await saveCatalog(structuredClone(next));
      changed += 1;
    }
    view.busy = '';
    toast(changed ? `Đã tách hình ${changed} chương.` : 'Các chương đều đã tách hình.');
  } else if (action === 'add-chapter') {
    if (!book) return;
    // Chọn nhiều file: xếp theo số đầu tên file (1, 2, … 10, 11), không theo chữ cái.
    const files = (await pickFiles(true)).sort((a, b) => chapterFileOrder(a.name) - chapterFileOrder(b.name));
    for (const file of files) {
      const html = await file.text();
      const title = files.length === 1 ? await askText('Tên chương', suggestChapterTitle(html, file.name)) : suggestChapterTitle(html, file.name);
      if (!title) continue;
      const chapter = { id: newBookId('ch'), title, version: Date.now(), split: true };
      chapter.size = await uploadChapter(chapter.id, file, chapterMinRole(book.chapters.length, book.chapters.length + 1), title);
      book.chapters.push(chapter);
      await saveCatalog(structuredClone(next));
    }
    // Thêm chương làm đổi "nửa cuốn" → chỉnh lại quyền đọc các chương cũ.
    await ensureMinRoles(book);
    view.busy = '';
  } else if (action === 'replace-chapter' && item) {
    const [file] = await pickFiles(false);
    if (!file) return;
    const size = await uploadChapter(item.id, file, chapterMinRole(book.chapters.indexOf(item), book.chapters.length), item.title);
    Object.assign(item, { size, version: Date.now(), split: true });
    await saveCatalog(next);
    view.busy = '';
  } else if (action === 'rename-book' && item) {
    const answer = await askBook(item);
    if (!answer) return;
    const old = item.cover;
    item.title = answer.title;
    if (answer.file) { view.busy = 'Đang tải bìa…'; draw(); item.cover = await uploadCover(answer.file); }
    else if (answer.remove) delete item.cover;
    await saveCatalog(next);
    view.busy = '';
    if (old && old !== item.cover) await deleteCover(old);
  } else if (verb === 'rename' && item) {
    const name = await askText('Đổi tên', item.name ?? item.title);
    if (!name) return;
    if (kind === 'shelf') item.name = name; else item.title = name;
    await saveCatalog(next);
  } else if ((verb === 'up' || verb === 'down') && item) {
    if (!move(list, id, verb === 'up' ? -1 : 1)) return;
    await saveCatalog(next);
    if (kind === 'chapter') await syncMinRoles(before, book);
  } else if (verb === 'delete' && item) {
    if (kind === 'shelf' && item.books.length) return toast('Kệ còn sách. Xoá hoặc chuyển hết sách trước khi xoá kệ.');
    const files = kind === 'book' ? item.chapters : kind === 'chapter' ? [item] : [];
    const label = item.name ?? item.title;
    if (!await askConfirm(`Xoá "${label}"${files.length ? ` cùng ${files.length} file chương` : ''}? Không khôi phục được.`, { ok: 'Xoá' })) return;
    list.splice(list.indexOf(item), 1);
    await saveCatalog(next);
    if (kind === 'chapter') await syncMinRoles(before, book);
    for (const chapter of files) await deleteChapterFile(chapter.id);
    if (kind === 'book') await deleteCover(item.cover);
  }
  draw();
}

// ——— Đọc ———
// Khoá lưu trên máy: chương = mã chương, hình = mã chương/tên hình; cùng version với chương.
const cacheUrl = (key, version) => `${location.origin}/__sach-dich/${key}?v=${version}`;

// Kho dự phòng khi trình duyệt không có Cache API (app Mac WKWebView, vài bản Safari): IndexedDB, mỗi chương một bản theo version.
function idbBooks() {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('myhome-books', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('chapters');
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
}
async function idbGet(key, version) {
  const db = await idbBooks();
  const row = await new Promise((resolve, reject) => {
    const req = db.transaction('chapters').objectStore('chapters').get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return row && row.version === version ? row.blob : null;
}
async function idbPut(key, version, blob) {
  const db = await idbBooks();
  await new Promise((resolve, reject) => {
    const tx = db.transaction('chapters', 'readwrite');
    tx.objectStore('chapters').put({ version, blob }, key);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

// Chương đã mở một lần thì lấy lại từ máy (không tải lại), trừ khi Admin thay file (version đổi).
// Hình tách riêng (0.7.58) cũng lưu trên máy theo cách này; tải chương mới (version đổi) thì xoá hình bản cũ.
async function loadStoredBlob(key, version, path, onDownload = () => {}) {
  let cache = null;
  try {
    cache = await caches.open(CACHE_NAME);
    const hit = await cache.match(cacheUrl(key, version));
    if (hit) return await hit.blob();
  } catch { cache = null; }
  if (!cache) {
    try { const saved = await idbGet(key, version); if (saved) return saved; } catch {}
  }
  onDownload();
  const { ref, getBlob } = await import('firebase/storage');
  const blob = await getBlob(ref(await currentStorage(), path));
  if (cache) {
    try {
      const isChapter = !key.includes('/');
      for (const old of await (isChapter ? cache.keys() : [])) if (old.url.includes(`/__sach-dich/${key}?`) || old.url.includes(`/__sach-dich/${key}/`)) await cache.delete(old);
      // Lưu vào máy chạy ngầm, không bắt hình phải chờ lưu xong mới hiện.
      cache.put(cacheUrl(key, version), new Response(blob, { headers: { 'content-type': blob.type || 'application/octet-stream' } })).catch(() => {});
    } catch {}
  } else {
    idbPut(key, version, blob).catch(() => {});
  }
  return blob;
}
const loadChapterBlob = (chapter, onDownload) => loadStoredBlob(chapter.id, chapter.version || 0, chapterPath(chapter.id), onDownload);
const loadChapterImage = (chapter, name) => loadStoredBlob(`${chapter.id}/${name}`, chapter.version || 0, chapterImagePath(chapter.id, name));

// Hình tách riêng: hình sắp cuộn tới (cách màn hình ~1,5 trang) luôn được tải trước; đồng thời tải ngầm
// các hình còn lại theo thứ tự trang (4 hình ngầm cùng lúc, tổng tối đa 8, chỗ còn lại dành cho hình sắp cuộn tới)
// để cả chương về máy nhanh như tải một file, cuộn hay lật trang là có hình.
function loadFrameImages(frame, reader) {
  const images = [...frame.contentDocument.querySelectorAll('img[data-bk-img]')];
  if (!images.length) return;
  reader.imageUrls = [];
  const queue = [];
  const started = new Set();
  let active = 0;
  const next = () => queue.shift() || (active < 4 ? images.find(img => !started.has(img)) : null);
  const pump = () => {
    if (view?.reader !== reader) return;
    for (let img = next(); img && active < 8; img = active < 8 ? next() : null) {
      if (started.has(img)) continue;
      started.add(img);
      reader.imageObserver.unobserve(img);
      active += 1;
      load(img);
    }
  };
  // Cùng một hình dùng nhiều chỗ (biểu tượng lặp lại) thì chỉ tải một lần.
  const urls = new Map();
  const urlOf = name => {
    if (!urls.has(name)) urls.set(name, loadChapterImage(reader.chapter, name).then(blob => {
      const url = URL.createObjectURL(blob);
      reader.imageUrls.push(url);
      return url;
    }));
    return urls.get(name);
  };
  const load = img => urlOf(img.dataset.bkImg)
    .then(url => { if (view?.reader === reader) img.src = url; })
    .catch(error => { img.alt = 'Không tải được hình'; console.warn('Không tải được hình', img.dataset.bkImg, error?.code || error); })
    .finally(() => { active -= 1; pump(); });
  const Observer = frame.contentWindow.IntersectionObserver;
  reader.imageObserver = new Observer(entries => entries.forEach(entry => {
    if (!entry.isIntersecting) return;
    reader.imageObserver.unobserve(entry.target);
    queue.push(entry.target);
    pump();
  }), { rootMargin: '1500px' });
  images.forEach(img => reader.imageObserver.observe(img));
  setTimeout(pump, 50);
}

// Mức đọc sách trong phiên đăng nhập (claim bk, 0.7.59) lệch với vai trò hiện tại (vừa được nâng/hạ quyền) → làm mới phiên
// để mở hình không phải tra hồ sơ (tốn lượt đọc). Mỗi phút thử tối đa một lần.
let levelCheckedAt = 0;
async function refreshBookLevel() {
  const user = auth.currentUser;
  if (!user || Date.now() - levelCheckedAt < 60_000) return;
  levelCheckedAt = Date.now();
  try {
    const want = bookLevel({ role: role(), status: 'active' });
    if (((await user.getIdTokenResult()).claims.bk ?? null) !== want) await user.getIdToken(true);
  } catch { /* không làm mới được thì luật vẫn tra hồ sơ */ }
}

async function openChapter(chapterId, event) {
  const shelf = findShelf(view.shelfId);
  const book = findBook(shelf, view.bookId);
  const index = book?.chapters.findIndex(chapter => chapter.id === chapterId) ?? -1;
  if (index < 0) return;
  if (!canReadChapter(role(), index, book.chapters.length)) return toast(lockedMessage(role(), book.chapters.length), event);
  const chapter = book.chapters[index];
  const text = isTextShelf(shelf);
  const atlas = text && isAtlasShelf(shelf);
  const mode = readMode(text, atlas);
  view.reader = { chapter, mode, text, pages: [], page: 0, url: '', doc: null };
  // Chỉ điện thoại mới phóng toàn màn hình + ẩn thanh công cụ (máy tính đủ chỗ, giữ nguyên).
  if (isPhone()) {
    enterFullscreen();
    view.root.classList.add('is-reading');
    showBar();
  }
  updateRotation();
  view.root.querySelector('[data-books-crumbs]').innerHTML = crumbs();
  view.root.querySelector('[data-books-tools]').innerHTML = `<span class="books-page-count" data-page-count></span>${modeSwitch(mode, text, atlas)}`;
  const body = view.root.querySelector('[data-books-body]');
  const flipButton = (step, side, label, name) => text ? '' : `<button type="button" class="icon-btn books-flip-btn is-${side}" data-flip="${step}" aria-label="${label}">${icon(name, 22)}</button>`;
  body.innerHTML = `<div class="books-reader is-${mode === 'flip' ? 'flip' : 'scroll'}">${waitBox(chapter)}
    ${flipButton(-1, 'prev', 'Trang trước', 'chevronLeft')}
    <iframe class="books-frame" title="${escapeHtml(chapter.title)}" hidden></iframe>
    ${flipButton(1, 'next', 'Trang sau', 'chevron')}</div>`;
  const reader = view.reader;
  startWait(reader);
  try {
    await refreshBookLevel();
    const blob = await loadChapterBlob(chapter, () => setWaitStage('Đang tải chương về máy…'));
    if (view?.reader !== reader) return;
    setWaitStage('Đang dựng trang và hiện hình…');
    reader.url = URL.createObjectURL(new Blob([withNoScriptPolicy(await blob.text())], { type: 'text/html' }));
    const frame = body.querySelector('iframe');
    frame.addEventListener('load', () => (text ? prepareTextFrame : prepareFrame)(frame, reader), { once: true });
    frame.src = reader.url;
  } catch (error) {
    if (view?.reader !== reader) return;
    const denied = error?.code === 'storage/unauthorized';
    stopWait(reader);
    body.querySelector('[data-reader-status]').textContent = denied ? lockedMessage(role(), book.chapters.length) : `Không tải được chương: ${error?.message || 'lỗi mạng'}`;
  }
}

// Màn chờ mở chương (0.7.58): cuốn sách lật trang + bước đang làm + đồng hồ đếm giây.
function waitBox(chapter) {
  return `<div class="books-empty books-wait" data-reader-status role="status">
    <span class="books-wait-book" aria-hidden="true"><i></i><i></i><i></i></span>
    <strong>${escapeHtml(chapter.title)}</strong>
    <span data-wait-stage>Đang mở chương…</span>
    <span class="books-wait-time">Đã chờ <b data-wait-time>0 giây</b></span>
  </div>`;
}
function startWait(reader) {
  reader.waitStart = performance.now();
  reader.waitTimer = setInterval(() => {
    const clock = view?.root.querySelector('[data-wait-time]');
    if (!clock || view.reader !== reader) return stopWait(reader);
    clock.textContent = waitText(performance.now() - reader.waitStart);
  }, 250);
}
function setWaitStage(text) {
  const stage = view?.root.querySelector('[data-wait-stage]');
  if (stage) stage.textContent = text;
}
function stopWait(reader) {
  clearInterval(reader?.waitTimer);
  if (reader) reader.waitTimer = null;
}
// Mở xong: tắt đồng hồ, báo tổng thời gian chờ (chỉ khi chờ từ 1 giây trở lên).
function finishWait(reader) {
  if (!reader?.waitTimer) return;
  stopWait(reader);
  const ms = performance.now() - reader.waitStart;
  if (ms >= 1000) toast(`Mở chương sau ${waitText(ms)}`);
}

const FRAME_STYLE = `
img[data-bk-img]:not([src^="blob:"]) { background: linear-gradient(100deg, #eef0f2 30%, #f7f8f9 50%, #eef0f2 70%) 0 0 / 300% 100%; animation: bk-img-wait 1.4s linear infinite; border-radius: 4px; }
/* Chương tách hình đời đầu có sẵn width/height trên thẻ img: ảnh bị khoá chiều cao thì khung vẫn rộng, ô che số (theo % khung) lệch → khung ôm sát ảnh. */
:where(img[data-bk-img][width][src^="blob:"]) { width: auto; height: auto; }
@keyframes bk-img-wait { to { background-position: -150% 0; } }
@media (prefers-reduced-motion: reduce) { img[data-bk-img]:not([src^="blob:"]) { animation: none; } }
html.bk-flip body { display: flex; flex-direction: column; align-items: center; gap: 22px; }
html.bk-flip.bk-spread body { flex-direction: row; justify-content: center; align-items: flex-start; }
html.bk-flip .bk-show { width: 100%; }
html.bk-flip.bk-spread .bk-show { aspect-ratio: 1 / 1.4142; overflow: hidden; }
html.bk-flip.bk-spread .bk-inner { display: flex; flex-direction: column; transform-origin: top center; }
html.bk-flip.bk-spread .bk-inner > :is(.page-footer, .card-footer, .netter-footer) { margin-top: auto; }
html.bk-flip .pdf-page, html.bk-flip body > .bk-page { display: none !important; }
html.bk-flip .pdf-page.bk-show, html.bk-flip body > .bk-page.bk-show { display: block !important; margin: 0 !important; }
html.bk-flip.bk-spread { overflow: hidden; }
html.bk-flip.bk-spread .bk-show { flex: 0 0 var(--page-width, 760px); width: var(--page-width, 760px); max-width: none; }
html.bk-flip .bk-band {
  background: #dccfbd; color: transparent !important; border-radius: 4px; cursor: pointer; user-select: none;
  -webkit-box-decoration-break: clone; box-decoration-break: clone; transition: background .18s ease, color .18s ease;
}
html.bk-flip .bk-band.bk-open { background: transparent; color: inherit !important; }
@media (hover: hover) { html.bk-flip .bk-band:hover { background: transparent; color: inherit !important; } }
/* Chế độ Điện thoại: băng tên chú thích đặt ngay chỗ số trên hình (data-bk-pins), chạm để mở. */
.bk-pin-wrap { position: relative; display: block; width: fit-content; max-width: 100%; margin-inline: auto; line-height: 0; }
.bk-pin-wrap > img { display: block; max-width: 100%; height: auto; }
.bk-pins { display: none; }
html.bk-phone .bk-pins { display: block; position: absolute; inset: 0; pointer-events: none; }
.bk-pin {
  position: absolute; display: flex; align-items: center; padding: 0; border-radius: 4px; pointer-events: auto; cursor: pointer;
  background: #dccfbd; color: transparent; font: 600 clamp(9px, 2.6vw, 13px)/1.25 system-ui, sans-serif; white-space: nowrap; user-select: none;
  box-shadow: 0 0 0 1px rgba(255,255,255,.7); transition: background .18s ease, color .18s ease; overflow: hidden;
}
.bk-pin { translate: -50% 0; }
.bk-pin > span { display: none; }
.bk-pin.bk-open > span { display: inline; }
.bk-pin.is-left { justify-content: flex-end; translate: 50% 0; }
.bk-pin.is-left.bk-open { translate: .6em 0; }
.bk-pin.bk-open { aspect-ratio: auto !important; translate: -.6em 0; height: auto !important; min-height: 1.4em; padding: .1em .45em; overflow: visible; z-index: 3; background: #fffdf7; color: #8a3b12; box-shadow: 0 1px 6px rgba(40,35,25,.28), 0 0 0 1px #e0b98f; }
html.bk-phone .bk-text-page { display: none !important; }
.bk-missing { display: none; }
html.bk-phone .bk-missing { display: block; margin: 10px 0 0; padding: 8px 12px 8px 34px; border-radius: 8px; background: #f6f1e8; font: 500 13px/1.6 system-ui, sans-serif; text-align: left; }
html.bk-phone .bk-band { background: #dccfbd; color: transparent !important; border-radius: 4px; cursor: pointer; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
html.bk-phone .bk-band.bk-open { background: transparent; color: inherit !important; }
[data-bk-card] { cursor: pointer; transition: color .16s ease; }
[data-bk-card]:hover { color: var(--doc-primary, #559876); }
`;

// Đánh dấu tên chú thích cần che (.bk-band):
//   Netter: <ol class="legend-list"><li><span class="leg-num">1.</span><span>Tên</span></li>
//   Gray's: <ol class="answer-list"><li>Tên</li> (số do danh sách tự đánh) → bọc chữ trong li vào <span class="bk-band">.
//   Netter chương 1: <ol class="key-list"><li value="n">Tên</li> (có thể chia nhiều cột, số liên tiếp) → bọc như Gray's.
function markBands(doc) {
  doc.querySelectorAll('ol.legend-list li > span:last-child:not(.leg-num)').forEach(span => span.classList.add('bk-band'));
  doc.querySelectorAll('ol.answer-list > li, ol.key-list > li').forEach(item => {
    if (item.querySelector('.bk-band') || !item.textContent.trim()) return;
    const band = doc.createElement('span');
    band.className = 'bk-band';
    band.append(...item.childNodes);
    item.append(band);
  });
}

// Gắn băng tên lên hình theo vị trí số (do scripts/gan-so-hinh.mjs đọc sẵn). Tên lấy ở danh sách đáp án trang sau;
// số nào đã gắn lên hình thì ẩn khỏi danh sách ở chế độ Điện thoại, số không đọc được vẫn nằm trong danh sách.
function addPins(doc, pages) {
  doc.querySelectorAll('img[data-bk-pins]').forEach(img => {
    const pins = readPins(img.dataset.bkPins);
    const at = pages.findIndex(page => page.contains(img));
    const bands = at >= 0 && pages[at + 1] ? [...pages[at + 1].querySelectorAll('.bk-band')] : [];
    if (!bands.length) return;
    // Hình không đọc được số nào: vẫn ẩn trang chữ (Điện thoại) và liệt kê hết tên dưới hình.
    const wrap = doc.createElement('span');
    wrap.className = 'bk-pin-wrap';
    img.replaceWith(wrap);
    wrap.append(img);
    const layer = doc.createElement('span');
    layer.className = 'bk-pins';
    wrap.append(layer);
    // Cùng một hình thì ô che cao bằng nhau (lấy chiều cao chữ số ở giữa), rộng theo số chữ số → ô đều nhau.
    const heights = pins.map(pin => pin[4]).sort((a, b) => a - b);
    const digitH = heights[Math.floor(heights.length / 2)];
    pins.forEach(([n, x, y, w, h]) => {
      const band = bands[n - 1];
      if (!band) return;
      const pin = doc.createElement('span');
      const left = x + w / 2 < 0.5;
      pin.className = `bk-pin${left ? ' is-left' : ''}`;
      // Tên nằm trong span, chỉ hiện khi mở → lúc che ô không bị kéo dài theo tên (kể cả trình duyệt cũ).
      const name = doc.createElement('span');
      name.textContent = band.textContent.trim();
      pin.append(name);
      pin.title = String(n);
      // Lúc che: ô vừa đúng con số, đặt giữa con số. Chạm thì bung ra tên về phía ngoài hình
      // (số bên trái bung sang trái, bên phải bung sang phải).
      const boxH = digitH * 1.3;
      const cx = x + w / 2;
      const cy = y + h / 2;
      // Safari (app Mac, iPhone) không hiểu calc() trong aspect-ratio → ghi thẳng con số tỉ lệ.
      pin.style.aspectRatio = String(Math.round((String(n).length * 0.62 + 0.45) * 100) / 100);
      Object.assign(pin.style, {
        top: `${(cy - boxH / 2) * 100}%`,
        height: `${boxH * 100}%`,
        ...(left ? { right: `${(1 - cx) * 100}%` } : { left: `${cx * 100}%` })
      });
      layer.append(pin);
      band.closest('li')?.classList.add('bk-pinned');
    });
    // Chế độ Điện thoại chỉ còn trang hình: ẩn trang chữ, số nào chưa gắn được lên hình thì liệt kê gọn ngay dưới hình.
    pages[at + 1].classList.add('bk-text-page');
    const missing = bands.map((band, index) => ({ band, n: index + 1 })).filter(({ band }) => !band.closest('li')?.classList.contains('bk-pinned'));
    if (missing.length) {
      const list = doc.createElement('ol');
      list.className = 'bk-missing';
      missing.forEach(({ band, n }) => {
        const item = doc.createElement('li');
        item.value = n;
        const copy = doc.createElement('span');
        copy.className = 'bk-band';
        copy.textContent = band.textContent.trim();
        item.append(copy);
        list.append(item);
      });
      wrap.after(list);
    }
  });
}

// Băng đã mở mà tràn ra ngoài khung trang (tên dài ở mép phải/trái) thì dịch vào trong cho đọc hết.
function fitPin(pin) {
  pin.style.transform = '';
  if (!pin.classList.contains('bk-open')) return;
  const page = (pin.closest('section.pdf-page, .bk-page') || pin.ownerDocument.documentElement).getBoundingClientRect();
  const right = Math.min(page.right, pin.ownerDocument.documentElement.clientWidth) - 4;
  const left = Math.max(page.left, 0) + 4;
  const box = pin.getBoundingClientRect();
  let dx = 0;
  if (box.right > right) dx = right - box.right;
  if (box.left + dx < left) dx = left - box.left;
  if (dx) pin.style.transform = `translateX(${dx}px)`;
}

function prepareFrame(frame, reader) {
  if (view?.reader !== reader) return;
  const doc = frame.contentDocument;
  if (!doc) return;
  const style = doc.createElement('style');
  style.textContent = FRAME_STYLE;
  doc.head.append(style);
  let pages = [...doc.querySelectorAll('section.pdf-page')];
  if (!pages.length) {
    pages = [...doc.body.children].filter(element => !['SCRIPT', 'STYLE'].includes(element.tagName));
    pages.forEach(page => page.classList.add('bk-page'));
  }
  // Bọc nội dung mỗi trang để Lật trang thu nhỏ phần chữ dài vào khung trang khổ A4 (trang nào cũng bằng nhau).
  pages.forEach(page => {
    const inner = doc.createElement('div');
    inner.className = 'bk-inner';
    inner.append(...page.childNodes);
    page.append(inner);
  });
  markBands(doc);
  addPins(doc, pages);
  Object.assign(reader, { doc, frame, pages });
  // Mục lục: bấm "1-1 Hộp sọ…" thì tới thẻ đó (mặt hình có chân trang ghi mã 1-1).
  const cardPage = new Map();
  pages.forEach((page, index) => {
    const code = page.querySelector('.page-footer > :last-child')?.textContent.trim();
    if (page.classList.contains('card-front') && code && !cardPage.has(code)) cardPage.set(code, index);
  });
  doc.querySelectorAll('ul.toc-list li').forEach(item => {
    const code = item.querySelector('strong')?.textContent.trim();
    if (cardPage.has(code)) item.dataset.bkCard = cardPage.get(code);
  });
  doc.addEventListener('click', event => {
    const tocItem = event.target.closest?.('[data-bk-card]');
    if (tocItem) return goToPage(Number(tocItem.dataset.bkCard));
    const band = event.target.closest?.('.bk-band');
    if (band && reader.mode !== 'scroll') return band.classList.toggle('bk-open');
    const pin = event.target.closest?.('.bk-pin');
    if (pin) { pin.classList.toggle('bk-open'); return fitPin(pin); }
    // Chạm chỗ trống (điện thoại) thì hiện/ẩn thanh công cụ.
    if (event.pointerType !== 'mouse' && !event.target.closest?.('a, button')) toggleBar();
  });
  doc.addEventListener('mousemove', event => { if (event.clientY * (parseFloat(doc.documentElement.style.zoom) || 1) < 70) showBar(); });
  doc.addEventListener('keydown', event => { if (event.key === 'Escape') { event.preventDefault(); escapeBack(); } else if (reader.mode === 'flip') flipKey(event); });
  let touch = null;
  doc.addEventListener('touchstart', event => { touch = event.touches.length === 1 ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null; }, { passive: true });
  doc.addEventListener('touchend', event => {
    if (!touch || reader.mode !== 'flip') return;
    const dx = event.changedTouches[0].clientX - touch.x;
    const dy = event.changedTouches[0].clientY - touch.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) turnPage(dx < 0 ? 1 : -1);
    touch = null;
  });
  reader.onResize = () => { if (reader.mode === 'flip') showPages(); else fitToScreen(reader); };
  frame.contentWindow.addEventListener('resize', reader.onResize);
  loadFrameImages(frame, reader);
  finishWait(reader);
  view.root.querySelector('[data-reader-status]')?.remove();
  frame.hidden = false;
  setReaderMode(reader.mode);
  // Hình lớn vẽ xong mới đo được chiều cao thật của trang.
  setTimeout(() => { if (reader.mode !== 'flip') fitToScreen(reader); }, 400);
}

// Sách chữ: giữ nguyên trang web của file, phần lật trang nằm ở translated-books-web.js.
function prepareTextFrame(frame, reader) {
  if (view?.reader !== reader || !frame.contentDocument) return;
  loadFrameImages(frame, reader);
  finishWait(reader);
  view.root.querySelector('[data-reader-status]')?.remove();
  frame.hidden = false;
  const doc = frame.contentDocument;
  reader.web = openTextBook(frame, {
    onPage: (page, total) => { const counter = view?.root.querySelector('[data-page-count]'); if (counter) counter.textContent = total ? `${page + 1} / ${total}` : ''; },
    onTap: toggleBar,
    topInset: () => (view?.root.classList.contains('is-reading') ? view.root.querySelector('.books-bar')?.offsetHeight || 0 : 0)
  });
  Object.assign(reader, { doc, frame });
  doc.addEventListener('mousemove', event => { if (event.clientY < 70) showBar(); });
  doc.addEventListener('keydown', event => { if (event.key === 'Escape') { event.preventDefault(); escapeBack(); } else if (paging(reader)) flipKey(event); });
  setReaderMode(reader.mode);
}

// Mỗi lượt 2 trang (mặt hình + mặt chú thích): màn hình rộng xếp cạnh nhau và thu nhỏ cho vừa trọn 2 trang,
// hẹp (điện thoại) xếp trên dưới, chỉ thu cho vừa bề ngang rồi cuộn.
const PER_VIEW = 2;
const isWide = reader => spreadFits(reader.frame?.clientWidth || 0, reader.frame?.clientHeight || 0);

function goToPage(index) {
  const reader = view?.reader;
  if (reader?.web) return reader.web.goStart();
  const page = reader?.pages[index];
  if (!page) return;
  if (reader.mode === 'flip') { reader.page = index; showPages(); }
  else page.scrollIntoView();
}

// Trang chỉ có một hình: file khoá chiều cao hình (680–820px) và không cho to hơn cỡ ảnh gốc, mà khung trang là khổ A4 nên dư chỗ
// trống phía dưới → phóng hình lấp chỗ trống đó, tới hết bề ngang thẻ.
function growFigure(page, spare) {
  const images = page.querySelectorAll('figure img');
  const [image] = images;
  if (images.length !== 1 || spare < 8 || !image.offsetWidth || !image.offsetHeight) return;
  const figure = image.closest('figure');
  const style = page.ownerDocument.defaultView.getComputedStyle(figure);
  const room = figure.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  // Tỉ lệ lấy từ cỡ ảnh thật, không lấy từ khung: khung của chương tách hình đời đầu (0.7.58) rộng hơn ảnh.
  const ratio = (Number(image.getAttribute('width')) || image.naturalWidth) / (Number(image.getAttribute('height')) || image.naturalHeight);
  if (!(ratio > 0)) return;
  const height = Math.floor(Math.min(room / ratio, image.offsetHeight + spare - 4));
  if (height <= image.offsetHeight) return;
  image.dataset.bkTo = '';
  Object.assign(image.style, { width: `${height * ratio}px`, height: `${height}px`, maxWidth: 'none', maxHeight: 'none' });
}

function resetPageFit(doc) {
  doc.querySelectorAll('.bk-inner[style]').forEach(inner => { inner.style.transform = ''; inner.style.minHeight = ''; });
  doc.querySelectorAll('img[data-bk-to]').forEach(image => {
    delete image.dataset.bkTo;
    Object.assign(image.style, { width: '', height: '', maxWidth: '', maxHeight: '' });
  });
}

// Khổ trang A4 (màn hình rộng): nội dung dài hơn khung thì thu nhỏ (giữ nguyên cách xuống dòng), chân trang nằm sát đáy.
function fitPageContent(page) {
  const inner = page.querySelector(':scope > .bk-inner');
  if (!inner) return;
  const style = page.ownerDocument.defaultView.getComputedStyle(page);
  const room = page.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
  growFigure(page, room - inner.offsetHeight);
  const scale = Math.min(1, room / Math.max(inner.offsetHeight, 1));
  inner.style.minHeight = `${room / scale}px`;
  if (scale < 0.999) inner.style.transform = `scale(${scale})`;
}

function fitPages(reader, wide) {
  const html = reader.doc.documentElement;
  html.style.zoom = '';
  const shown = reader.pages.filter(page => page.classList.contains('bk-show'));
  if (!shown.length) return;
  resetPageFit(reader.doc);
  // Màn hình rộng: khổ A4 như PDF. Điện thoại: giữ trang dài tự nhiên cho chữ đủ to, cuộn trong lượt.
  if (wide) shown.forEach(fitPageContent);
  const rects = shown.map(page => page.getBoundingClientRect());
  const style = reader.doc.defaultView.getComputedStyle(reader.doc.body);
  const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) + 8;
  const padY = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom) + 8;
  const gap = 22 * (shown.length - 1);
  const width = wide ? rects.reduce((sum, rect) => sum + rect.width, 0) + gap + padX : Math.max(...rects.map(rect => rect.width)) + padX;
  const height = wide ? Math.max(...rects.map(rect => rect.height)) + padY : 0;
  const scale = Math.min(1, reader.frame.clientWidth / width, wide ? reader.frame.clientHeight / height : 1);
  if (scale < 0.999) html.style.zoom = String(scale);
}

function showPages() {
  const reader = view?.reader;
  if (!reader?.doc) return;
  const count = PER_VIEW;
  reader.page = spreadStart(Math.min(Math.max(reader.page, 0), reader.pages.length - 1), count);
  const wide = isWide(reader);
  reader.doc.documentElement.classList.toggle('bk-spread', wide);
  reader.pages.forEach((page, index) => page.classList.toggle('bk-show', index >= reader.page && index < reader.page + count));
  fitPages(reader, wide);
  reader.frame.contentWindow.scrollTo(0, 0);
  const last = Math.min(reader.page + count, reader.pages.length);
  const counter = view.root.querySelector('[data-page-count]');
  if (counter) counter.textContent = `${reader.page + 1}${last > reader.page + 1 ? `–${last}` : ''} / ${reader.pages.length}`;
  view.root.querySelector('[data-flip="-1"]').disabled = reader.page <= 0;
  view.root.querySelector('[data-flip="1"]').disabled = reader.page + count >= reader.pages.length;
}

function turnPage(step) {
  const reader = view?.reader;
  if (!reader?.doc || !paging(reader)) return;
  if (reader.web) return reader.web.turn(step);
  const count = PER_VIEW;
  const next = reader.page + step * count;
  if (next < 0 || next >= reader.pages.length) return;
  reader.page = next;
  showPages();
  // Lật sang lượt mới thì che lại hết để học tiếp.
  reader.doc.querySelectorAll('.bk-open').forEach(band => band.classList.remove('bk-open'));
}

// Băng che trên lượt đang xem, theo thứ tự 1, 2, 3…
const shownBands = reader => reader.pages.filter(page => page.classList.contains('bk-show'))
  .flatMap(page => [...page.querySelectorAll('.bk-band')]);

function flipKey(event) {
  if (['ArrowRight', 'PageDown'].includes(event.key)) { event.preventDefault(); turnPage(1); }
  if (['ArrowLeft', 'PageUp'].includes(event.key)) { event.preventDefault(); turnPage(-1); }
  const bands = view?.reader?.doc ? shownBands(view.reader) : [];
  // ↑: mở hết băng che, bấm lần nữa che lại hết.
  if (event.key === 'ArrowUp') {
    event.preventDefault();
    view?.reader?.web?.reveal(true);
    const openAll = bands.some(band => !band.classList.contains('bk-open'));
    bands.forEach(band => band.classList.toggle('bk-open', openAll));
  }
  // ↓: mở lần lượt từng băng 1 → 2 → 3…
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    view?.reader?.web?.reveal(false);
    bands.find(band => !band.classList.contains('bk-open'))?.classList.add('bk-open');
  }
}

function setReaderMode(mode) {
  const reader = view?.reader;
  if (!reader) return;
  const wasScroll = reader.mode !== 'flip';
  reader.mode = mode;
  refreshHelp();
  view.root.querySelectorAll('[data-mode]').forEach(button => {
    button.classList.toggle('is-active', button.dataset.mode === mode);
    button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
  });
  view.root.querySelector('.books-reader')?.classList.toggle('is-flip', mode === 'flip');
  view.root.querySelector('.books-reader')?.classList.toggle('is-scroll', mode !== 'flip');
  const fitButton = view.root.querySelector('[data-books-fit]');
  if (fitButton) fitButton.hidden = mode === 'flip' || reader.text;
  updateRotation();
  if (!reader.doc) return;
  if (reader.web) return reader.web.setMode(mode);
  const html = reader.doc.documentElement;
  if (mode === 'flip') {
    // Lật từ đúng trang đang đọc khi cuộn.
    if (wasScroll && html.classList.contains('bk-flip') === false) {
      const at = reader.pages.findIndex(page => page.getBoundingClientRect().bottom > 60);
      if (at > 0) reader.page = at;
    }
    html.classList.remove('bk-phone');
    reader.pages.forEach(page => { page.style.zoom = ''; });
    html.classList.add('bk-flip');
    showPages();
  } else {
    const current = reader.pages[reader.page];
    const wasFlip = html.classList.contains('bk-flip');
    html.classList.toggle('bk-phone', mode === 'phone');
    html.classList.remove('bk-flip', 'bk-spread');
    html.style.zoom = '';
    reader.pages.forEach(page => page.classList.remove('bk-show'));
    resetPageFit(reader.doc);
    reader.doc.querySelectorAll('.bk-open').forEach(band => band.classList.remove('bk-open'));
    fitToScreen(reader);
    if (wasFlip && current) current.scrollIntoView();
    const counter = view.root.querySelector('[data-page-count]');
    if (counter) counter.textContent = '';
  }
}

// Co vừa trang (Cuộn dọc / Điện thoại): trang nào cao hơn màn hình thì thu nhỏ cho vừa khít, không phải cuộn trong một trang.
function fitToScreen(reader) {
  if (!reader?.doc || !view) return;
  const on = localStorage.getItem(FIT_KEY) === '1' && reader.mode !== 'flip';
  const button = view.root.querySelector('[data-books-fit]');
  if (button) { button.classList.toggle('is-on', on); button.setAttribute('aria-pressed', String(on)); }
  const room = reader.frame.contentWindow.innerHeight - 24;
  reader.pages.forEach(page => {
    page.style.zoom = '';
    if (!on) return;
    const height = page.getBoundingClientRect().height;
    if (height > room) page.style.zoom = String(Math.max(room / height, 0.2));
  });
}

function closeReader() {
  if (!view?.reader) return;
  const fitButton = view.root.querySelector('[data-books-fit]');
  if (fitButton) fitButton.hidden = true;
  view.reader.mode = 'scroll';
  updateRotation();
  view.root.classList.remove('is-reading', 'show-bar');
  exitFullscreen();
  if (view.reader.url) URL.revokeObjectURL(view.reader.url);
  stopWait(view.reader);
  view.reader.imageObserver?.disconnect();
  view.reader.imageUrls?.forEach(url => URL.revokeObjectURL(url));
  view.reader = null;
}
