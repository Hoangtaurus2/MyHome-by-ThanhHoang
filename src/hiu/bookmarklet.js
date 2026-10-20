// Tạo nút dấu trang "Lấy lịch HIU": bọc collector.js (nguyên văn) và gắn địa chỉ My Home sẽ nhận lịch.
export const PRODUCTION_ORIGIN = 'https://thanhhoang.web.app';
const DEV_ORIGINS = ['https://my-home-by-thanh-hoang-dev.web.app', 'https://my-home-by-thanh-hoang-dev.firebaseapp.com'];

// Lịch HIU luôn gửi về web chính thức, kể cả khi kéo nút từ bản Local (trước đây kéo từ Local thì nút mở Local).
// Chỉ nút kéo từ bản Dev mới gửi về Dev, để thử nghiệm.
export const hiuTargetOrigin = origin => (DEV_ORIGINS.includes(origin) ? origin : PRODUCTION_ORIGIN);

export function buildHiuBookmarklet(collectorSource, myHomeOrigin) {
  const code = `(function(MYHOME_ORIGIN){${collectorSource}\n})(${JSON.stringify(String(myHomeOrigin || ''))});void 0;`;
  return `javascript:${encodeURIComponent(code)}`;
}
