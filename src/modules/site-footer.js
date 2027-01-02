// Chân trang chung của My Home: lời giới thiệu của anh Hoàng, link mã nguồn trên GitHub và chỗ đặt mã QR Zalo để liên hệ.

// qrSrc: đường dẫn ảnh QR Zalo (main.js truyền src/assets/zalo-qr.webp); để trống thì hiện ô chờ.
export const SOURCE_REPO_URL = 'https://github.com/Hoangtaurus2/MyHome-by-ThanhHoang';

export function siteFooterHtml(qrSrc = '') {
  const qr = qrSrc
    ? `<img class="site-footer-qr" src="${qrSrc}" alt="Mã QR Zalo" width="112" height="112">`
    : '<span class="site-footer-qr is-empty" aria-label="Chỗ đặt mã QR Zalo">QR Zalo</span>';
  return `<footer class="site-footer"><div class="site-footer-inner">
    <div class="site-footer-text">
      <p>Bất kỳ vấn đề nào liên quan đến bản quyền, góp ý nội dung hay sai sót, xin vui lòng liên hệ Zalo.</p>
      <p class="site-footer-thanks">Cảm ơn các bạn đã ghé thăm!</p>
      <p class="site-footer-source">Mã nguồn: <a href="${SOURCE_REPO_URL}" target="_blank" rel="noopener">MyHome by ThanhHoang</a></p>
    </div>
    <figure class="site-footer-contact">${qr}<figcaption>Liên hệ qua Zalo</figcaption></figure>
  </div></footer>`;
}
