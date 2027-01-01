// Sách dịch (0.6.66): Kệ sách → Sách → Chương. Mỗi chương là một file HTML trên Storage: books/<mã chương>.html.
// Mục lục nằm ở Firestore translatedBooks/catalog: { shelves: [{ id, name, books: [{ id, title, chapters: [{ id, title, size, version, split? }] }] }] }.
// Quyền đọc theo thứ tự chương (anh chốt 2026-12-12): Guest đọc chương 1, User đọc 2 chương đầu, Member/Mod/Admin đọc hết.
// Từ 0.7.38 (2026-12-26): User đọc nửa đầu cuốn (userChapterCount).
// Từ 0.7.59 (anh chốt 2027-01-01): Guest đọc 2 chương đầu, User đọc 50% số chương (làm tròn lên) + 1 chương, Member đọc hết.
// Quyền này ghi vào metadata minRole của file để Storage Rules chặn thật, không chỉ ẩn ở giao diện.

export const READER_ROLES = ['guest', 'user', 'member'];

// Guest đọc 2 chương đầu; User đọc 50% số chương làm tròn lên rồi cộng 1 (10 chương → 6, 7 → 5, 11 → 7), không quá số chương của cuốn.
export const guestChapterCount = total => Math.min(2, Number(total) || 0);
export const userChapterCount = total => Math.min(Number(total) || 0, Math.ceil((Number(total) || 0) / 2) + 1);

// Chương thứ index (đếm từ 0) trong sách có total chương cần tối thiểu vai trò nào.
export function chapterMinRole(index, total) {
  if (index < guestChapterCount(total)) return 'guest';
  if (index < userChapterCount(total)) return 'user';
  return 'member';
}

export function canReadChapter(role, index, total) {
  if (['admin', 'mod', 'member'].includes(role)) return true;
  if (role === 'user') return index < userChapterCount(total);
  return index < guestChapterCount(total);
}

export function lockedMessage(role, total) {
  return role === 'guest'
    ? 'Khách đọc thử được 2 chương đầu. Đăng nhập để đọc thêm, Member đọc được cả cuốn.'
    : `Tài khoản User đọc được ${userChapterCount(total)} chương đầu. Chương này chỉ dành cho Member.`;
}

export const chapterPath = chapterId => `books/${chapterId}.html`;
// Bìa sách (0.7.56): ảnh webp ở Storage covers/<mã bìa>, mã ghi vào sách trong mục lục (book.cover).
export const isCoverId = id => /^cov_[a-z0-9]+$/.test(String(id || ''));
export const coverPath = coverId => `covers/${coverId}`;

export function newBookId(prefix) {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return `${prefix}_${[...bytes].map(byte => alphabet[byte % alphabet.length]).join('')}`;
}

export function emptyCatalog() {
  return { shelves: [] };
}

export function normalizeCatalog(data) {
  const shelves = Array.isArray(data?.shelves) ? data.shelves : [];
  return {
    shelves: shelves.map(shelf => ({
      id: String(shelf.id || ''),
      name: String(shelf.name || ''),
      books: (Array.isArray(shelf.books) ? shelf.books : []).map(book => ({
        id: String(book.id || ''),
        title: String(book.title || ''),
        ...(isCoverId(book.cover) ? { cover: book.cover } : {}),
        chapters: (Array.isArray(book.chapters) ? book.chapters : []).map(chapter => ({
          id: String(chapter.id || ''),
          title: String(chapter.title || ''),
          size: Number(chapter.size) || 0,
          version: Number(chapter.version) || 0,
          ...(chapter.split ? { split: true } : {})
        })).filter(chapter => chapter.id)
      })).filter(book => book.id)
    })).filter(shelf => shelf.id)
  };
}

// Các chương đổi bậc quyền sau khi thêm/xoá/đổi thứ tự: so mục lục cũ với mới, trả [{ id, minRole }] cần cập nhật metadata.
// Số chương chưa tách hình (0.7.62): chương tải lên/tách từ nay mang split: true; chương cũ chưa đánh dấu thì bấm Tách hình một lần để kiểm.
export const unsplitCount = book => (book?.chapters || []).filter(chapter => !chapter.split).length;

export function changedMinRoles(beforeBook, afterBook) {
  const beforeTotal = beforeBook?.chapters?.length || 0;
  const afterTotal = afterBook?.chapters?.length || 0;
  const before = new Map((beforeBook?.chapters || []).map((chapter, index) => [chapter.id, chapterMinRole(index, beforeTotal)]));
  return (afterBook?.chapters || []).flatMap((chapter, index) => {
    const minRole = chapterMinRole(index, afterTotal);
    return before.has(chapter.id) && before.get(chapter.id) !== minRole ? [{ id: chapter.id, minRole }] : [];
  });
}

// Tên chương gợi ý: tiêu đề chương trong trang (Netter "Đầu và Cổ"), rồi tên file có dấu ("8. Đầu và cổ.html" → "Đầu và cổ"),
// rồi <h1>, <title>. Gray's không có tiêu đề chương (h1 là tên thẻ đầu tiên) nên tên file đứng trước h1.
export function chapterFileOrder(fileName = '') {
  const match = String(fileName).match(/^\s*(\d+)/);
  return match ? Number(match[1]) : Infinity;
}
export function suggestChapterTitle(html, fileName = '') {
  const pick = pattern => (String(html).match(pattern)?.[1] || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  const banner = pick(/class="banner-main-title"[^>]*>([\s\S]*?)<\/div>/i);
  if (banner) return banner.slice(0, 120);
  const fromFile = String(fileName).replace(/\.html?$/i, '').replace(/^\s*\d+\s*[._)-]?\s*/, '').replace(/[_]+/g, ' ').trim();
  if (/[^\x00-\x7f]/.test(fromFile)) return fromFile.slice(0, 120);
  const heading = pick(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  if (heading) return heading.slice(0, 120);
  const title = pick(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (title) return title.slice(0, 120);
  return fromFile.replace(/-+/g, ' ').slice(0, 120) || 'Chương mới';
}

export function formatBookSize(bytes) {
  if (!bytes) return '';
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

// Lật trang: số trang mỗi lượt (2 trang cạnh nhau khi màn hình rộng) và trang đầu của lượt chứa trang index.
export function spreadStart(index, perView) {
  return perView > 1 ? index - (index % perView) : index;
}

// Khung đọc phải cho trang web gắn sự kiện (chạm để mở băng che, vuốt lật trang) nên không dùng sandbox được;
// thay vào đó chèn luật cấm mọi script ngay đầu <head> để file sách không chạy được mã nào.
export const NO_SCRIPT_POLICY = '<meta http-equiv="Content-Security-Policy" content="script-src \'none\'; object-src \'none\'; frame-src \'none\'; connect-src \'none\'; form-action \'none\'; base-uri \'none\'">';
export function withNoScriptPolicy(html) {
  const text = String(html);
  const head = text.match(/<head\b[^>]*>/i);
  if (head) return text.slice(0, head.index + head[0].length) + NO_SCRIPT_POLICY + text.slice(head.index + head[0].length);
  return `<!DOCTYPE html><head>${NO_SCRIPT_POLICY}</head>${text.replace(/^\s*<!DOCTYPE[^>]*>/i, '')}`;
}

// Điện thoại hay máy tính (anh cần để biết lúc nào tự xoay ngang khi Lật trang). Máy tính bảng không tính là điện thoại.
export function isPhoneDevice({ userAgent = '', coarse = false, screenWidth = 0, screenHeight = 0 } = {}) {
  if (/iPad|Tablet/i.test(userAgent)) return false;
  if (/iPhone|iPod|Android.+Mobile|Mobile.+Firefox|Windows Phone/i.test(userAgent)) return true;
  return coarse && Math.min(screenWidth, screenHeight) > 0 && Math.min(screenWidth, screenHeight) < 600;
}

// Lật trang: xếp 2 trang cạnh nhau khi khung đủ rộng hoặc đang nằm ngang.
export function spreadFits(width, height) {
  return width >= 900 || (width > 0 && width > height * 1.1);
}

// Kệ sách chữ (anh chốt 2026-12-27): không có chú thích để che nên bỏ chế độ Điện thoại, đọc như trang web (translated-books-web.js).
// Từ 2026-12-28 anh đổi kệ thẻ hình thành "Flash Cards" (Gray's, Netter): chỉ kệ này đọc kiểu thẻ (che chú thích, Điện thoại),
// mọi kệ khác (Phục hồi chức năng, Giải phẫu, kệ thêm sau) là sách chữ. Nhận theo tên kệ: đổi tên kệ Flash Cards thì sửa ở đây.
export const isCardShelf = shelf => String(shelf?.name || '').normalize('NFC').toLowerCase().replace(/[\s-]+/g, '').replace(/s$/, '') === 'flashcard';
export const isTextShelf = shelf => Boolean(shelf) && !isCardShelf(shelf);
// Kệ Giải phẫu (sách hình Grays Atlas, anh chốt 2026-12-28): đọc như sách chữ nhưng có thêm Điện thoại = mỗi lần một trang, che nhãn chữ trên hình, chạm để hiện.
export const isAtlasShelf = shelf => String(shelf?.name || '').normalize('NFC').trim().toLowerCase() === 'giải phẫu';

// Lật trang sách chữ: mỗi trang rộng đúng khung đọc, chữ rộng tối đa 800px nằm giữa. gap là khoảng trống giữa hai trang liền nhau.
// wide (sách hình như Grays Atlas): trang rộng hết khung, không giới hạn 800px, để hình bung theo cỡ cửa sổ.
export function columnLayout(frameWidth, wide = false) {
  const phone = frameWidth <= 600;
  // Sách hình chừa lề hẹp (16/32px) để hình to hết cỡ; sách chữ chừa lề rộng cho dễ đọc.
  const room = frameWidth - (wide ? (phone ? 16 : 32) : (phone ? 36 : 96));
  const column = wide ? room : Math.min(800, room);
  return { column, gap: frameWidth - column, top: wide ? (phone ? 6 : 10) : phone ? 18 : 32 };
}

// Kéo ngang dx px trong ms mili giây: 1 sang trang sau, -1 về trang trước, 0 kéo chưa đủ (trả về chỗ cũ).
export function dragTurn(dx, ms, frameWidth) {
  const far = Math.abs(dx) >= Math.min(120, frameWidth * 0.2);
  const quick = Math.abs(dx) >= 30 && Math.abs(dx) / Math.max(ms, 1) > 0.4;
  return far || quick ? (dx < 0 ? 1 : -1) : 0;
}

// Sách hình: tìm vùng có nét vẽ trong ảnh (bỏ lề trắng của trang PDF gốc). pixels = RGBA của ảnh thu nhỏ w×h.
// Trả về phần trăm (0–1) { x0, y0, x1, y1 }, hoặc null nếu ảnh trắng trơn.
export function inkBox(pixels, w, h) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      if (pixels[i + 3] < 16 || pixels[i] + pixels[i + 1] + pixels[i + 2] > 3 * 240) continue;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  return x1 < 0 ? null : { x0: x0 / w, y0: y0 / h, x1: (x1 + 1) / w, y1: (y1 + 1) / h };
}

// Gộp các vùng (phần trăm), nới thêm pad mỗi bên, giữ trong 0–1.
export function unionBox(boxes, pad = 0.01) {
  const list = boxes.filter(Boolean);
  if (!list.length) return { x0: 0, y0: 0, x1: 1, y1: 1 };
  const clamp = value => Math.min(1, Math.max(0, value));
  return {
    x0: clamp(Math.min(...list.map(box => box.x0)) - pad), y0: clamp(Math.min(...list.map(box => box.y0)) - pad),
    x1: clamp(Math.max(...list.map(box => box.x1)) + pad), y1: clamp(Math.max(...list.map(box => box.y1)) + pad)
  };
}

// Phóng khung hình (tỉ lệ ngang/cao = ratio) sao cho vùng crop vừa khít ô width×height.
// full: bề rộng cả khung; view: ô nhìn thấy; left/top: phần khung bị đẩy ra ngoài ô (cắt lề trắng).
export function fitCrop(ratio, crop, width, height) {
  const cropWidth = crop.x1 - crop.x0;
  const cropHeight = (crop.y1 - crop.y0) / ratio;
  const full = Math.min(width / cropWidth, height / cropHeight);
  return { full, viewWidth: full * cropWidth, viewHeight: full * cropHeight, left: full * crop.x0, top: full * crop.y0 / ratio };
}

// Phóng to hình (sách hình): z = { s, x, y, left, top, cw, ch, vw, vh } — s độ phóng, x/y dịch chuyển (px),
// left/top phần khung nằm ngoài vùng nội dung (lề trắng đã cắt), cw×ch cỡ vùng nội dung lúc chưa phóng, vw×vh cỡ ô nhìn
// (lúc phóng, ô nhìn nới ra cả trang). Một điểm p của khung (chưa phóng) nằm ở -left + x + s·p trong ô nhìn.
export const ZOOM_MAX = 6;
// Mỗi chiều: nội dung nhỏ hơn ô nhìn thì nằm giữa, lớn hơn thì luôn phủ kín ô (không kéo lộ khoảng trống).
function panAxis(pos, offset, scale, content, view) {
  const start = -offset + pos + scale * offset;
  const size = scale * content;
  const want = size <= view ? (view - size) / 2 : Math.min(0, Math.max(view - size, start));
  return pos + want - start;
}
export function clampPan(z) {
  return { ...z, x: panAxis(z.x, z.left, z.s, z.cw, z.vw), y: panAxis(z.y, z.top, z.s, z.ch, z.vh) };
}
// Đổi độ phóng sang scale mà điểm (cx, cy) trong ô nhìn đứng yên dưới ngón tay / con trỏ.
export function zoomAt(z, scale, cx, cy) {
  const s = Math.min(ZOOM_MAX, Math.max(1, scale));
  const px = (cx + z.left - z.x) / z.s;
  const py = (cy + z.top - z.y) / z.s;
  return clampPan({ ...z, s, x: cx + z.left - s * px, y: cy + z.top - s * py });
}

// Bộ đếm thời gian chờ mở chương (0.7.58): "8 giây", "1 phút 05 giây".
export function waitText(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return minutes ? `${minutes} phút ${String(seconds).padStart(2, '0')} giây` : `${seconds} giây`;
}

// Tách hình khỏi file chương (0.7.58): hình nhúng base64 làm file nặng và phải tải hết mới hiện trang đầu.
// Hình từ 16 KB trở lên (hoặc hình nhỏ lặp lại) được tách thành file riêng books/<mã chương>/<số>.<đuôi> (giữ nguyên byte, không nén lại);
// trong HTML chỉ còn <img data-bk-img="001.jpg" width height> để giữ chỗ, app tải hình dần khi cuộn tới.
export const SPLIT_MIN_BYTES = 16 * 1024;
export const chapterImagePath = (chapterId, name) => `books/${chapterId}/${name}`;
// Bản gốc (hình nhúng) giữ lại khi Admin bấm Tách hình cho chương đã có, để quay về được. Chỉ Admin đọc.
export const chapterOriginalPath = chapterId => `books/${chapterId}/goc.html`;
const IMAGE_EXT = { jpeg: 'jpg', jpg: 'jpg', png: 'png', webp: 'webp', gif: 'gif' };

function base64Bytes(text) {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

// Kích thước hình đọc thẳng từ byte (JPEG: khung SOF, PNG: IHDR) để trang giữ đúng chỗ khi hình chưa tải.
export function imageSize(bytes) {
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return { width: (bytes[16] << 24 | bytes[17] << 16 | bytes[18] << 8 | bytes[19]) >>> 0, height: (bytes[20] << 24 | bytes[21] << 16 | bytes[22] << 8 | bytes[23]) >>> 0 };
  // WebP (RIFF….WEBP): VP8X / VP8 (có mất dữ liệu) / VP8L (không mất dữ liệu).
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[8] === 0x57 && bytes[9] === 0x45) {
    const chunk = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
    if (chunk === 'VP8X') return { width: 1 + (bytes[24] | bytes[25] << 8 | bytes[26] << 16), height: 1 + (bytes[27] | bytes[28] << 8 | bytes[29] << 16) };
    if (chunk === 'VP8 ') return { width: (bytes[26] | bytes[27] << 8) & 0x3FFF, height: (bytes[28] | bytes[29] << 8) & 0x3FFF };
    if (chunk === 'VP8L') { const b = bytes.slice(21, 25); return { width: 1 + ((b[1] & 0x3F) << 8 | b[0]), height: 1 + ((b[3] & 0xF) << 10 | b[2] << 2 | (b[1] & 0xC0) >> 6) }; }
    return null;
  }
  if (bytes[0] !== 0xFF || bytes[1] !== 0xD8) return null;
  let i = 2;
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xFF) { i += 1; continue; }
    const marker = bytes[i + 1];
    if (marker >= 0xC0 && marker <= 0xCF && ![0xC4, 0xC8, 0xCC].includes(marker)) return { width: bytes[i + 7] << 8 | bytes[i + 8], height: bytes[i + 5] << 8 | bytes[i + 6] };
    i += 2 + (bytes[i + 2] << 8 | bytes[i + 3]);
  }
  return null;
}

export const placeholderSrc = ({ width, height }) => `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='${width}' height='${height}'/%3E`;
const IMG_SRC = /\ssrc\s*=\s*(["'])data:image\/([a-z+]+);base64,([A-Za-z0-9+/=\s]+)\1/i;
export function splitChapterImages(html) {
  const images = [];
  const source = String(html);
  // Hình nhỏ lặp lại nhiều lần (biểu tượng mục của Gray's) cũng tách, chung một file.
  const seen = new Map();
  for (const tag of source.match(/<img\b[^>]*>/gi) || []) {
    const data = tag.match(IMG_SRC)?.[3].replace(/\s+/g, '');
    if (data) seen.set(data, (seen.get(data) || 0) + 1);
  }
  const named = new Map();
  const text = source.replace(/<img\b[^>]*>/gi, tag => tag.replace(IMG_SRC, (whole, quote, kind, data) => {
    const ext = IMAGE_EXT[kind.toLowerCase()];
    const clean = data.replace(/\s+/g, '');
    if (!ext || (clean.length * 3 / 4 < SPLIT_MIN_BYTES && seen.get(clean) < 2)) return whole;
    let image = named.get(clean);
    if (!image) {
      const bytes = base64Bytes(clean);
      image = { name: `${String(images.length + 1).padStart(3, '0')}.${ext}`, bytes, type: `image/${kind.toLowerCase() === 'jpg' ? 'jpeg' : kind.toLowerCase()}` };
      images.push(image);
      named.set(clean, image);
    }
    const { name, bytes } = image;
    const size = imageSize(bytes);
    // Giữ chỗ bằng một hình SVG trong suốt cùng cỡ (0.7.61): CSS của file (max-width, max-height…) co hình y như hình thật,
    // trang không xê dịch khi hình thật về. Không ghi width/height vào thẻ vì sẽ làm méo hình khi file chỉ đặt max-width/max-height.
    return ` data-bk-img="${name}"${size ? ` src="${placeholderSrc(size)}"` : ''}`;
  }));
  return { html: images.length ? allowBlobImages(text) : text, images };
}

// File chương có thể tự chặn hình ngoài (CSP img-src data:) → cho thêm blob: (hình app tải về rồi gắn vào).
export function allowBlobImages(html) {
  return html.replace(/(<meta\b[^>]*http-equiv\s*=\s*["']Content-Security-Policy["'][^>]*content\s*=\s*)(["'])(.*?)\2/gi, (whole, start, quote, policy) => {
    if (/img-src[^;]*blob:/.test(policy)) return whole;
    const next = /img-src/.test(policy) ? policy.replace(/img-src/, 'img-src blob:') : /default-src/.test(policy) ? `${policy.replace(/;?\s*$/, '')}; img-src data: blob:` : policy;
    return `${start}${quote}${next}${quote}`;
  });
}
