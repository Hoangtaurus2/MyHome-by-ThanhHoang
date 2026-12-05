// Ảnh giảng viên: tên tệp = họ tên không dấu, bỏ học vị (src/assets/giang-vien/README.md).
export const lecturerSlug = name => String(name || '')
  .normalize('NFC')
  .replace(/^.*\.\s*/, '')
  .normalize('NFD')
  .replace(/[̀-ͯ]/g, '')
  .replace(/[đĐ]/g, 'd')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '');

// files: { 'đường/dẫn/tran-thi-diep.webp': url } (import.meta.glob) → url của ảnh khớp tên, không có thì ''.
export const lecturerPhotoFor = (name, files = {}) => {
  const slug = lecturerSlug(name);
  if (!slug) return '';
  const hit = Object.entries(files).find(([path]) => path.split('/').pop().replace(/\.[^.]+$/, '').toLowerCase() === slug);
  return hit ? hit[1] : '';
};
