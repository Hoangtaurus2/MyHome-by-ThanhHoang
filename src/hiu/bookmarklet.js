// Tạo nút dấu trang "Lấy lịch HIU": bọc collector.js (nguyên văn) và gắn địa chỉ My Home đang dùng,
// để lịch đọc được gửi đúng về bản Local / Dev / Production đã tạo ra nút.
export function buildHiuBookmarklet(collectorSource, myHomeOrigin) {
  const code = `(function(MYHOME_ORIGIN){${collectorSource}\n})(${JSON.stringify(String(myHomeOrigin || ''))});void 0;`;
  return `javascript:${encodeURIComponent(code)}`;
}
