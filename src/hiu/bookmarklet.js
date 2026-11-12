// Tạo nút dấu trang "Lấy lịch HIU": bọc collector.js (nguyên văn) và gắn địa chỉ My Home sẽ nhận lịch.
export const PRODUCTION_ORIGIN = 'https://thanhhoang.web.app';

// Lịch HIU luôn gửi về web chính thức, kể cả khi kéo nút từ bản Local (trước đây kéo từ Local thì nút mở Local).
export const hiuTargetOrigin = () => PRODUCTION_ORIGIN;

export function buildHiuBookmarklet(collectorSource, myHomeOrigin) {
  const code = `(function(MYHOME_ORIGIN){${collectorSource}\n})(${JSON.stringify(String(myHomeOrigin || ''))});void 0;`;
  return `javascript:${encodeURIComponent(code)}`;
}
