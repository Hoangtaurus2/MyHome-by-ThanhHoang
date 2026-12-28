// Khung đọc sách chữ (0.7.38, kệ Phục hồi chức năng): Cuộn dọc giữ nguyên trang web của file; Lật trang chia nội dung thành từng trang vừa màn hình (cột CSS), kéo chuột hoặc vuốt ngang để chuyển.
import { columnLayout, dragTurn, inkBox, unionBox, fitCrop, clampPan, zoomAt } from './translated-books-data.js';

const STYLE = `
/* Thanh Mục lục / Chỉnh sửa / Lưu của file chạy bằng script, mà khung đọc chặn script nên bấm không được: ẩn đi, bỏ chỗ chừa cho nó. */
#bar, #toc { display: none !important; }
body.toc main, main { margin-left: auto !important; padding-top: 24px !important; }
html.bk-lat, html.bk-lat body { height: 100%; margin: 0; padding: 0; overflow: hidden; }
html.bk-lat { touch-action: pinch-zoom; scroll-behavior: auto; }
html.bk-lat body { user-select: none; -webkit-user-select: none; cursor: grab; }
html.bk-lat.bk-keo body, html.bk-lat.bk-keo a { cursor: grabbing; }
html.bk-lat .bk-cot { position: relative; box-sizing: border-box; height: 100%; column-fill: auto; }
html.bk-lat .bk-cot::after { content: ''; position: absolute; top: 0; left: var(--bk-cuoi, 0); width: 1px; height: 1px; }
html.bk-lat main { max-width: none !important; margin: 0 !important; padding: 0 !important; }
html.bk-lat :is(h1, h2, h3, h4, h5, h6, .tag, .bh, .boxt, .tbl figcaption) { break-after: avoid; break-inside: avoid; }
/* Safari bỏ qua break-after: chừa sẵn vài dòng trống để tiêu đề không nằm trơ cuối trang. */
html.bk-lat :is(h1, h2, h3, h4, h5, h6, .tag, .bh, .boxt, .tbl figcaption)::after { content: ''; display: block; height: 84px; margin-bottom: -84px; break-inside: avoid; pointer-events: none; }
/* Chrome hiểu break-after: bỏ phần chừa chỗ, vì nó bị cắt giữa hai trang thì kéo dòng chữ lên khỏi mép trên. */
@supports (not (font: -apple-system-body)) and (not (-moz-appearance: none)) {
  html.bk-lat :is(h1, h2, h3, h4, h5, h6, .tag, .bh, .boxt, .tbl figcaption)::after { display: none; }
}
html.bk-lat :is(figure, aside, tr, td, th, img, svg) { break-inside: avoid; }
html.bk-lat .tbl { break-inside: auto; }
html.bk-lat :is(p, li) { orphans: 2; widows: 2; }
html.bk-lat :is(.box, aside) { -webkit-box-decoration-break: clone; box-decoration-break: clone; }
html.bk-lat .scroll { overflow: visible; }
html.bk-lat table { min-width: 0 !important; }
html.bk-lat :is(img, svg) { min-width: 0 !important; max-width: 100%; max-height: var(--bk-hinh); }
/* Sách hình (Grays Atlas): mỗi <section> có hình .kh là một trang sách gốc → Lật trang tách đúng từng trang, hình co vừa khung (JS đặt bề rộng). */
html.bk-lat .bk-trang-hinh { break-before: column; -webkit-column-break-before: always; break-inside: avoid; -webkit-column-break-inside: avoid; }
html.bk-lat .bk-trang-hinh.bk-dau { break-before: auto; -webkit-column-break-before: auto; }
/* Hình atlas giữ đúng tỉ lệ khung (nhãn đặt theo % khung): bỏ giới hạn chiều cao chung của hình, JS đã co cả khung. */
html.bk-lat .bk-trang-hinh .kh img { max-height: none; height: auto; }
html.bk-lat .bk-trang-hinh .hinh { overflow: hidden; margin: 2px auto 0; }
/* Lật trang / Điện thoại của sách hình là để xem hình: bỏ phần đầu chương, tiêu đề trang nhỏ lại, nhường chỗ cho hình. */
html.bk-lat.bk-sach-hinh main > header, html.bk-lat .bk-trang-hinh .vuot { display: none; }
html.bk-lat .bk-trang-hinh h2 { margin: 0; font-size: 15px; line-height: 1.3; }
html.bk-lat .bk-trang-hinh h2 .tr { font-size: 12px; }
html.bk-lat .bk-trang-hinh .kh { min-width: 0 !important; max-width: none; margin: 0; transform-origin: 0 0; }
/* Phóng to hình: kéo hai ngón / chụm bàn rê / bấm đúp. Ô hình tự xử lý cảm ứng (không để trình duyệt phóng cả trang). */
html.bk-lat .bk-trang-hinh .hinh { touch-action: none; }
html.bk-zoom .bk-trang-hinh .hinh { cursor: grab; }
html.bk-zoom.bk-keo .bk-trang-hinh .hinh { cursor: grabbing; }
/* Điện thoại (kệ Giải phẫu): như Lật trang, thêm che nhãn chữ trên hình; chạm nhãn để hiện / che lại. */
html.bk-che .kh .n { color: transparent !important; background: #e8ddd0; box-shadow: 0 0 0 2px #e8ddd0; border-radius: 3px; cursor: pointer; }
html.bk-che .kh .n * { visibility: hidden; }
html.bk-che .kh .n.bk-mo { color: #231f20 !important; background: #fff6dc; box-shadow: 0 0 0 2px #f0c65a, 0 3px 10px rgba(40, 35, 25, .25); z-index: 3; }
/* Nhãn trên màn hình nhỏ chỉ cao vài px: nới vùng chạm ra quanh ô che. */
html.bk-che .kh .n::before { content: ''; position: absolute; inset: -7px -5px; }
html.bk-che .kh .n.bk-mo * { visibility: visible; }
@media (max-width: 600px) { html.bk-lat table { font-size: 12.5px; } html.bk-lat :is(td, th) { padding: 4px 5px; } }
`;

// onPage(trang, tổng): đổi số trang trên thanh công cụ. onTap: chạm chỗ trống.
// topInset(): chiều cao thanh công cụ của app đang nổi đè lên khung đọc (điện thoại), 0 nếu không đè.
export function openTextBook(frame, { onPage, onTap, topInset = () => 0 }) {
  const doc = frame.contentDocument;
  const win = frame.contentWindow;
  const html = doc.documentElement;
  const style = doc.createElement('style');
  style.textContent = STYLE;
  doc.head.append(style);
  const flow = doc.createElement('div');
  flow.className = 'bk-cot';
  flow.append(...doc.body.childNodes);
  doc.body.append(flow);

  // Trang sách hình: section chứa hình .kh (khung có nhãn chữ đè lên hình). Trang đầu đi liền phần tiêu đề chương.
  const figurePages = [...flow.querySelectorAll('section')].filter(section => section.querySelector(':scope > .hinh > .kh'));
  // Đọc tỉ lệ một lần từ chữ gốc trong style, trước khi JS đặt width (Safari/app Mac viết lại aspect-ratio khi đọc qua box.style).
  const ratios = new Map(figurePages.map(section => {
    const box = section.querySelector(':scope > .hinh > .kh');
    const [, w, h] = (box.getAttribute('style') || '').match(/aspect-ratio:\s*([\d.]+)\s*\/\s*([\d.]+)/) || [];
    return [box, w > 0 && h > 0 ? w / h : 0];
  }));
  figurePages.forEach((section, index) => section.classList.add('bk-trang-hinh', ...(index ? [] : ['bk-dau'])));
  if (figurePages.length) html.classList.add('bk-sach-hinh');
  // Vùng có nội dung của mỗi hình (nét vẽ trong ảnh + các nhãn chữ), để cắt lề trắng của trang gốc cho hình to hơn.
  const crops = new Map();
  async function measureCrops() {
    const canvas = doc.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true });
    for (const section of figurePages) {
      const box = section.querySelector(':scope > .hinh > .kh');
      const image = box.querySelector(':scope > img');
      try { await image.decode(); } catch { continue; }
      if (!image.naturalWidth) continue;
      canvas.width = 240;
      canvas.height = Math.max(1, Math.round(image.naturalHeight * 240 / image.naturalWidth));
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      let ink = null;
      try { ink = inkBox(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height); } catch { continue; }
      // Không đọc được nét vẽ (ảnh chưa vẽ xong…) thì giữ nguyên cả trang, không cắt theo mỗi nhãn kẻo mất phần hình không có nhãn.
      if (!ink) continue;
      const frameRect = box.getBoundingClientRect();
      if (!frameRect.width || !frameRect.height) continue;
      const labels = [...box.querySelectorAll('.n')].map(label => {
        const rect = label.getBoundingClientRect();
        return rect.width ? { x0: (rect.left - frameRect.left) / frameRect.width, y0: (rect.top - frameRect.top) / frameRect.height, x1: (rect.right - frameRect.left) / frameRect.width, y1: (rect.bottom - frameRect.top) / frameRect.height } : null;
      });
      crops.set(box, unionBox([ink, ...labels]));
    }
    layout();
  }
  const FULL = { x0: 0, y0: 0, x1: 1, y1: 1 };
  const fits = new WeakMap();
  // Hình đang phóng to (mỗi lúc một hình). Lật sang trang khác hoặc đổi cỡ màn hình thì trả về cỡ thường.
  let zoom = null;
  // Lúc phóng, ô nhìn nới ra cả trang (bề ngang cột × chiều cao còn lại) để thấy được nhiều chi tiết; trả về cỡ cũ khi thôi phóng.
  function widen(state, on) {
    const fit = fits.get(state.box);
    state.box.closest('section').style.paddingTop = on ? `${fit.inset}px` : fit.pad;
    Object.assign(state.holder.style, on ? { width: `${fit.pageWidth}px`, height: `${fit.pageHeight}px` } : fit.view);
  }
  function applyZoom(next) {
    const on = Boolean(next && next.s > 1.01);
    if (!on) return resetZoom();
    if (zoom && zoom.holder !== next.holder) resetZoom();
    if (!zoom) widen(next, true);
    zoom = next;
    next.box.style.transform = `translate(${next.x}px, ${next.y}px) scale(${next.s})`;
    html.classList.add('bk-zoom');
    sizeOpenLabels(next.box);
  }
  // Nhãn đang mở: phóng chữ lên tối thiểu ~15px trên màn hình cho dễ đọc (tính cả độ phóng hình), neo đúng phía đường chỉ.
  const ANCHOR = { l: ['left center', ''], r: ['right center', ''], c: ['center', 'translateX(-50%) '], x: ['center', 'translate(-50%, -50%) rotate(-90deg) '] };
  function sizeLabel(label) {
    const kind = ['x', 'c', 'r', 'l'].find(name => label.classList.contains(name)) || 'l';
    const [origin, base] = ANCHOR[kind];
    if (!label.classList.contains('bk-mo')) { label.style.transform = ''; label.style.transformOrigin = ''; return; }
    const scale = zoom?.box.contains(label) ? zoom.s : 1;
    label.style.transform = '';
    const view = label.closest('.hinh')?.getBoundingClientRect();
    const plain = label.getBoundingClientRect();
    const size = parseFloat(win.getComputedStyle(label).fontSize) * scale || 15;
    // Không phóng chữ to hơn bề ngang khung hình (nhãn dài như "Đầu dài cơ nhị đầu cánh tay (đã cắt)").
    const room = view && plain.width ? (view.width - 8) / plain.width : 4;
    const grow = Math.min(4, room, Math.max(1, 15 / size));
    label.style.transformOrigin = origin;
    if (grow <= 1.02) return;
    label.style.transform = `${base}scale(${grow})`;
    if (!view) return;
    // Phóng xong mà tràn ra mép khung (bị cắt) thì đẩy nhãn vào trong.
    const rect = label.getBoundingClientRect();
    const dx = rect.right > view.right - 4 ? view.right - 4 - rect.right : rect.left < view.left + 4 ? view.left + 4 - rect.left : 0;
    const dy = rect.bottom > view.bottom - 4 ? view.bottom - 4 - rect.bottom : rect.top < view.top + 4 ? view.top + 4 - rect.top : 0;
    if (dx || dy) label.style.transform = `translate(${dx / scale}px, ${dy / scale}px) ${base}scale(${grow})`;
  }
  const sizeOpenLabels = box => box?.querySelectorAll('.n.bk-mo').forEach(sizeLabel);

  function resetZoom() {
    const box = zoom?.box;
    if (zoom) { zoom.box.style.transform = ''; widen(zoom, false); }
    zoom = null;
    html.classList.remove('bk-zoom');
    sizeOpenLabels(box);
  }
  const holderOf = target => (flipping() ? target?.closest?.('.bk-trang-hinh .hinh') : null);
  function zoomState(holder) {
    const box = holder.querySelector(':scope > .kh');
    if (zoom?.holder === holder) return zoom;
    const fit = fits.get(box);
    // Ô nhìn tính theo cỡ cả trang (sẽ nới ra khi phóng); chưa phóng thì hình nằm giữa như đang thấy.
    return fit ? clampPan({ box, holder, s: 1, x: 0, y: 0, left: fit.left, top: fit.top, cw: fit.cw, ch: fit.ch, vw: fit.pageWidth, vh: fit.pageHeight }) : null;
  }
  // Toạ độ điểm trong ô nhìn đã nới (ô nới ra đều hai bên, nội dung không xê dịch so với lúc chưa nới).
  function pointInWide(holder, x, y) {
    const box = holder.querySelector(':scope > .kh');
    const fit = fits.get(box);
    const [px, py] = pointIn(holder, x, y);
    if (zoom?.holder === holder || !fit) return [px, py];
    return [px + (fit.pageWidth - fit.cw) / 2, py + (fit.pageHeight - fit.ch) / 2];
  }
  const pointIn = (holder, x, y) => { const rect = holder.getBoundingClientRect(); return [x - rect.left, y - rect.top]; };
  // Phóng hình cho vừa trang: cả khung (ảnh + nhãn) phóng cùng tỉ lệ, chỉ cắt phần lề trắng nằm ngoài vùng nội dung.
  function fitFigures(room, column) {
    const inset = topInset();
    for (const section of figurePages) {
      const box = section.querySelector(':scope > .hinh > .kh');
      const ratio = ratios.get(box);
      if (!ratio) continue;
      const tall = element => { const css = win.getComputedStyle(element); return element.offsetHeight + parseFloat(css.marginTop) + parseFloat(css.marginBottom); };
      const holder = box.parentElement;
      let other = [...section.children].reduce((sum, child) => sum + (child === holder ? 2 : tall(child)), 0);
      if (section.classList.contains('bk-dau') && section.previousElementSibling) other += tall(section.previousElementSibling);
      const space = Math.max(room - other - 6 - inset, 160);
      const fit = fitCrop(ratio, crops.get(box) || FULL, column, space);
      // Hình đã chạm hai mép ngang (màn hình đứng) thì còn dư chiều cao: hạ cả trang xuống giữa, chừa chỗ thanh công cụ nổi để thấy tiêu đề trang.
      const pad = `${Math.floor(inset + Math.max(0, space - fit.viewHeight) / 2)}px`;
      const view = { width: `${Math.floor(fit.viewWidth)}px`, height: `${Math.floor(fit.viewHeight)}px` };
      fits.set(box, { left: fit.left, top: fit.top, cw: Math.floor(fit.viewWidth), ch: Math.floor(fit.viewHeight), pageWidth: Math.floor(column), pageHeight: Math.floor(space), inset, pad, view });
      section.style.paddingTop = pad;
      Object.assign(holder.style, view);
      Object.assign(box.style, { width: `${fit.full}px`, marginLeft: `${-fit.left}px`, marginTop: `${-fit.top}px` });
    }
  }
  function unfitFigures() {
    for (const section of figurePages) {
      const box = section.querySelector(':scope > .hinh > .kh');
      Object.assign(box.parentElement.style, { width: '', height: '' });
      section.style.paddingTop = '';
      Object.assign(box.style, { width: '', marginLeft: '', marginTop: '' });
    }
  }
  if (figurePages.length) setTimeout(measureCrops, 0);

  let page = 0;
  let total = 1;
  let place = null; // khối đang đọc: giữ đúng chỗ khi đổi chế độ hoặc đổi cỡ màn hình
  const flipping = () => html.classList.contains('bk-lat');
  const width = () => frame.clientWidth || 1;
  // Trượt bằng scrollLeft: hiệu ứng transform trên khối rộng cả trăm trang mất tới 2 giây mới chạy.
  let frameId = 0;
  function slideTo(left, instant) {
    win.cancelAnimationFrame(frameId);
    const from = doc.body.scrollLeft;
    if (instant || from === left || win.matchMedia('(prefers-reduced-motion: reduce)').matches) { doc.body.scrollLeft = left; return; }
    let start = 0;
    const step = now => {
      start ||= now;
      const part = Math.min((now - start) / 240, 1);
      doc.body.scrollLeft = from + (left - from) * (1 - (1 - part) ** 3);
      if (part < 1) frameId = win.requestAnimationFrame(step);
    };
    frameId = win.requestAnimationFrame(step);
  }
  const firstRect = element => [...element.getClientRects()].find(rect => rect.width || rect.height);
  // Đo so với mép đầu bài nên không phụ thuộc trang đang mở.
  const pageOf = element => {
    const rect = firstRect(element);
    return rect ? Math.floor((rect.left - flow.getBoundingClientRect().left) / width()) : -1;
  };
  // Các khối theo thứ tự trong bài; tìm kiểu chia đôi vì đo cả chương mỗi lần lật sẽ bị khựng.
  const blocks = [...flow.querySelectorAll('h1, h2, h3, h4, h5, p, li, figure, tr')];
  const firstBlock = test => {
    let low = 0;
    let high = blocks.length;
    while (low < high) { const mid = (low + high) >> 1; if (test(blocks[mid])) high = mid; else low = mid + 1; }
    return low;
  };

  function go(next, { instant = false } = {}) {
    const target = Math.min(Math.max(next, 0), total - 1);
    if (target !== page) resetZoom();
    page = target;
    slideTo(page * width(), instant);
    // Trang nằm giữa một khối dài thì không có khối nào bắt đầu ở đó: lấy khối liền trước.
    const at = firstBlock(element => pageOf(element) >= page);
    place = page ? (blocks[at] && pageOf(blocks[at]) === page ? blocks[at] : blocks[at - 1]) : null;
    onPage(page, total);
  }

  function layout() {
    resetZoom();
    if (!flipping()) return;
    const size = columnLayout(width(), figurePages.length > 0);
    Object.assign(flow.style, { columnWidth: `${size.column}px`, columnGap: `${size.gap}px`, padding: `${size.top}px ${size.gap / 2}px` });
    html.style.setProperty('--bk-hinh', `${Math.max(frame.clientHeight - size.top * 2 - 110, 120)}px`);
    fitFigures(frame.clientHeight - size.top * 2, size.column);
    html.style.setProperty('--bk-cuoi', '0px');
    total = Math.max(1, Math.round(flow.scrollWidth / width()));
    // Mốc ở mép phải trang cuối để cuộn tới được trọn trang đó.
    html.style.setProperty('--bk-cuoi', `${total * width() - 1}px`);
    go(place ? pageOf(place) : 0, { instant: true });
  }

  function setMode(mode) {
    // Điện thoại = Lật trang + che nhãn trên hình.
    html.classList.toggle('bk-che', mode === 'phone');
    const paged = mode === 'flip' || mode === 'phone';
    if (paged === flipping()) return;
    if (paged) {
      place = win.scrollY < 40 ? null : blocks[firstBlock(element => (firstRect(element)?.top ?? 0) > 60) - 1] || null;
      win.scrollTo(0, 0);
      html.classList.add('bk-lat');
      layout();
    } else {
      html.classList.remove('bk-lat', 'bk-keo');
      win.cancelAnimationFrame(frameId);
      doc.body.scrollLeft = 0;
      flow.removeAttribute('style');
      resetZoom();
      unfitFigures();
      if (place) place.scrollIntoView({ behavior: 'instant' });
      else win.scrollTo({ top: 0, behavior: 'instant' });
      onPage(-1, 0);
    }
  }

  // Kéo chuột (máy tính) hoặc vuốt ngang (điện thoại).
  let drag = null;
  let dragged = false;
  // Phóng to: touches = các ngón đang chạm lên ô hình, pinch = đang chụm/xoè hai ngón, pan = đang kéo hình đã phóng.
  const touches = new Map();
  let pinch = null;
  let pan = null;
  let lastTap = null;
  doc.addEventListener('pointerdown', event => {
    dragged = false;
    const holder = holderOf(event.target);
    if (holder && event.pointerType === 'touch') {
      touches.set(event.pointerId, [event.clientX, event.clientY]);
      if (touches.size === 2) {
        const state = zoomState(holder);
        if (state) {
          // Ngón thứ hai chạm: bỏ lượt vuốt lật trang đang dở, chuyển sang chụm phóng.
          if (drag && dragged) slideTo(page * width(), true);
          drag = null; pan = null; dragged = true;
          const [[ax, ay], [bx, by]] = [...touches.values()];
          pinch = { holder, start: state, distance: Math.hypot(ax - bx, ay - by) || 1, mid: pointInWide(holder, (ax + bx) / 2, (ay + by) / 2), zoomed: zoom?.holder === holder };
          return;
        }
      }
    }
    if (zoom && holder === zoom.holder && event.isPrimary && event.button === 0) {
      pan = { x: event.clientX, y: event.clientY, start: zoom };
      drag = null;
      return;
    }
    if (flipping() && event.isPrimary && event.button === 0) drag = { x: event.clientX, y: event.clientY, at: event.timeStamp, left: 0 };
    else drag = null;
  });
  doc.addEventListener('pointermove', event => {
    if (touches.has(event.pointerId)) touches.set(event.pointerId, [event.clientX, event.clientY]);
    if (pinch) {
      if (touches.size < 2) return;
      const [[ax, ay], [bx, by]] = [...touches.values()];
      // Ô nhìn chỉ nới ra từ lượt chụm đầu tiên: trước đó toạ độ đo theo ô cũ thì quy đổi sang ô nới.
      const [mx, my] = zoom?.holder === pinch.holder ? pointIn(pinch.holder, (ax + bx) / 2, (ay + by) / 2) : pointInWide(pinch.holder, (ax + bx) / 2, (ay + by) / 2);
      const scaled = zoomAt(pinch.start, pinch.start.s * Math.hypot(ax - bx, ay - by) / pinch.distance, pinch.mid[0], pinch.mid[1]);
      applyZoom(clampPan({ ...scaled, x: scaled.x + mx - pinch.mid[0], y: scaled.y + my - pinch.mid[1] }));
      return;
    }
    if (pan) {
      const dx = event.clientX - pan.x;
      const dy = event.clientY - pan.y;
      if (!dragged && Math.hypot(dx, dy) < 5) return;
      dragged = true;
      html.classList.add('bk-keo');
      applyZoom(clampPan({ ...pan.start, x: pan.start.x + dx, y: pan.start.y + dy }));
      return;
    }
    if (!drag || !event.isPrimary) return;
    const dx = event.clientX - drag.x;
    if (!dragged) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(event.clientY - drag.y)) return;
      dragged = true;
      win.cancelAnimationFrame(frameId);
      drag.left = doc.body.scrollLeft;
      html.classList.add('bk-keo');
      html.setPointerCapture?.(event.pointerId);
    }
    doc.body.scrollLeft = drag.left - dx;
  });
  const release = event => {
    touches.delete(event.pointerId);
    if (pinch) { if (touches.size < 2) pinch = null; return; }
    if (pan) { pan = null; html.classList.remove('bk-keo'); return; }
    // Chạm đúp lên hình (điện thoại): phóng to 2,5 lần tại chỗ chạm, chạm đúp lần nữa trả về.
    const holder = event.type === 'pointerup' && event.pointerType === 'touch' && !dragged ? holderOf(event.target) : null;
    if (holder) {
      const near = lastTap && event.timeStamp - lastTap.at < 320 && Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) < 30;
      lastTap = near ? null : { at: event.timeStamp, x: event.clientX, y: event.clientY };
      if (near) toggleZoom(holder, event.clientX, event.clientY);
    }
    if (!drag || !event.isPrimary) return;
    const step = dragged && event.type === 'pointerup' ? dragTurn(event.clientX - drag.x, event.timeStamp - drag.at, width()) : 0;
    drag = null;
    html.classList.remove('bk-keo');
    if (dragged) go(page + step);
  };
  doc.addEventListener('pointerup', release);
  doc.addEventListener('pointercancel', release);
  doc.addEventListener('dragstart', event => { if (flipping()) event.preventDefault(); });
  function toggleZoom(holder, clientX, clientY) {
    const state = zoomState(holder);
    if (!state) return;
    if (zoom?.holder === holder) return applyZoom({ ...state, s: 1, x: 0, y: 0 });
    const [cx, cy] = pointInWide(holder, clientX, clientY);
    applyZoom(zoomAt(state, 2.5, cx, cy));
  }
  // Máy tính: bấm đúp lên hình để phóng / trả về; chụm bàn rê (hoặc Ctrl + lăn chuột) để phóng dần; đang phóng thì lăn / vuốt hai ngón để dời hình.
  doc.addEventListener('dblclick', event => {
    const holder = holderOf(event.target);
    if (!holder || event.pointerType === 'touch') return;
    event.preventDefault();
    toggleZoom(holder, event.clientX, event.clientY);
  });
  doc.addEventListener('wheel', event => {
    const holder = holderOf(event.target);
    if (!holder || (!event.ctrlKey && zoom?.holder !== holder)) return;
    event.preventDefault();
    const state = zoomState(holder);
    if (!state) return;
    if (zoom && zoom.holder !== holder) resetZoom();
    if (event.ctrlKey) {
      const [cx, cy] = pointInWide(holder, event.clientX, event.clientY);
      applyZoom(zoomAt(state, state.s * Math.exp(-event.deltaY * 0.01), cx, cy));
    } else applyZoom(clampPan({ ...state, x: state.x - event.deltaX, y: state.y - event.deltaY }));
  }, { passive: false });
  doc.addEventListener('click', event => {
    if (dragged) { dragged = false; event.preventDefault(); return; }
    const label = html.classList.contains('bk-che') && event.target.closest?.('.kh .n');
    if (label) { event.preventDefault(); label.classList.toggle('bk-mo'); sizeLabel(label); return; }
    const link = event.target.closest?.('a[href]');
    const hash = link?.getAttribute('href') || '';
    if (flipping() && hash.startsWith('#')) {
      event.preventDefault();
      const goal = doc.getElementById(decodeURIComponent(hash.slice(1)));
      if (goal) go(pageOf(goal));
      return;
    }
    if (event.pointerType !== 'mouse' && !event.target.closest?.('a, button, summary')) onTap();
  });
  win.addEventListener('resize', layout);

  return {
    setMode,
    goStart: () => { if (flipping()) go(0); else win.scrollTo(0, 0); },
    turn: step => { if (flipping()) go(page + step); },
    // Phím ↑ (all) mở / che hết nhãn trang đang xem, ↓ mở nhãn kế tiếp; chỉ khi nhãn đang bị che (Điện thoại).
    reveal: all => {
      if (!flipping() || !html.classList.contains('bk-che')) return;
      const labels = figurePages.filter(section => pageOf(section) === page).flatMap(section => [...section.querySelectorAll('.kh .n')]);
      const open = all ? labels.some(label => !label.classList.contains('bk-mo')) : true;
      (all ? labels : labels.filter(label => !label.classList.contains('bk-mo')).slice(0, 1)).forEach(label => { label.classList.toggle('bk-mo', open); sizeLabel(label); });
    },
    atStart: () => (flipping() ? page === 0 : win.scrollY < 40)
  };
}
