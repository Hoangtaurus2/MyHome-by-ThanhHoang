// Nén ảnh ngay trên trình duyệt trước khi lưu: cạnh dài tối đa 1200px, WebP, cố gắng dưới 200 KB.
// Ảnh nhẹ thì lưu thẳng trong Firestore được, không cần bật Firebase Storage.
export const MAX_IMAGE_SIDE = 1200;
export const TARGET_BYTES = 200 * 1024;
export const MAX_BYTES = 700 * 1024;

export const dataUrlBytes = dataUrl => Math.ceil((String(dataUrl).split(',')[1] || '').length * 3 / 4);

// Kích thước sau khi thu nhỏ, giữ tỉ lệ.
export function fitSize(width, height, max = MAX_IMAGE_SIDE) {
  const scale = Math.min(1, max / Math.max(width, height, 1));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

const loadBitmap = file => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.onload = () => { URL.revokeObjectURL(url); resolve(image); };
  image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Không đọc được ảnh này.')); };
  image.src = url;
});

export async function compressImage(file) {
  if (!file || !String(file.type).startsWith('image/')) throw new Error('Chỉ nhận file ảnh.');
  const image = await loadBitmap(file);
  let { width, height } = fitSize(image.naturalWidth, image.naturalHeight);
  const canvas = document.createElement('canvas');
  for (let attempt = 0; attempt < 6; attempt += 1) {
    canvas.width = width; canvas.height = height;
    const context = canvas.getContext('2d');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    for (const quality of [0.8, 0.7, 0.6, 0.5]) {
      let dataUrl = canvas.toDataURL('image/webp', quality);
      // Trình duyệt không hỗ trợ WebP thì dùng JPEG.
      if (!dataUrl.startsWith('data:image/webp')) dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrlBytes(dataUrl) <= TARGET_BYTES) return { dataUrl, width, height };
      if (quality === 0.5 && dataUrlBytes(dataUrl) <= MAX_BYTES && attempt >= 2) return { dataUrl, width, height };
    }
    width = Math.round(width * 0.8); height = Math.round(height * 0.8);
  }
  throw new Error('Ảnh quá lớn, hãy cắt bớt rồi thử lại.');
}

// Lấy ảnh từ lần dán (Cmd/Ctrl+V): ảnh chụp màn hình, ảnh chép từ web hay file ảnh chép từ Finder.
// Safari / app Mac (WebKit) đôi khi để ảnh trong items chứ không trong files, nên xem cả hai.
// Chép chữ từ Word / Docs thì máy cũng kèm một ảnh chụp đoạn chữ: có HTML mà không có <img> thì coi là dán chữ.
export function clipboardImageFile(data) {
  if (!data) return null;
  const html = [...(data.types || [])].includes('text/html') ? String(data.getData?.('text/html') || '') : '';
  if (html && !/<img[\s>]/i.test(html)) return null;
  const file = [...(data.files || [])].find(item => String(item.type).startsWith('image/'));
  if (file) return file;
  for (const item of [...(data.items || [])]) {
    if (item.kind === 'file' && String(item.type).startsWith('image/')) { const found = item.getAsFile?.(); if (found) return found; }
  }
  return null;
}
