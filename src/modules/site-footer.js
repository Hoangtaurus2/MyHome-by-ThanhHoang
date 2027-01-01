// Chân trang chung của My Home: lời giới thiệu của anh Hoàng, link mã nguồn trên GitHub và chỗ đặt mã QR Zalo để liên hệ.

// qrSrc: đường dẫn ảnh QR Zalo (main.js truyền src/assets/zalo-qr.webp); để trống thì hiện ô chờ.
export const SOURCE_REPO_URL = 'https://github.com/Hoangtaurus2/MyHome-by-ThanhHoang';

export function siteFooterHtml(qrSrc = '') {
  const qr = qrSrc
    ? `<img class="site-footer-qr" src="${qrSrc}" alt="Mã QR Zalo" width="112" height="112">`
    : '<span class="site-footer-qr is-empty" aria-label="Chỗ đặt mã QR Zalo">QR Zalo</span>';
  return `<footer class="site-footer"><div class="site-footer-inner">
    <div class="site-footer-text">
      <p>Website này là kết quả của một hành trình dài, bắt đầu từ những ngày đầu tiên mình bước chân vào giảng đường đại học.<br>Ban đầu, trang web chỉ đơn thuần phục vụ nhu cầu học tập và ghi chép cá nhân.<br>Về sau, mình mở rộng chia sẻ cho bạn bè cùng lớp, và hiện tại là các bạn sinh viên chung trường.</p>
      <p>Mọi tài nguyên tại đây đều được chia sẻ hoàn toàn phi lợi nhuận, với mong muốn duy nhất là tiếp sức và đồng hành cùng các bạn trên con đường học tập.</p>
      <p>Nếu có bất kỳ vấn đề nào liên quan đến bản quyền, góp ý nội dung hay sai sót, xin vui lòng liên hệ qua Zalo.</p>
      <p class="site-footer-thanks">Cảm ơn các bạn đã ghé thăm!</p>
      <p class="site-footer-source">Mã nguồn: <a href="${SOURCE_REPO_URL}" target="_blank" rel="noopener">MyHome by ThanhHoang trên GitHub</a></p>
    </div>
    <figure class="site-footer-contact">${qr}<figcaption>Liên hệ qua Zalo</figcaption></figure>
  </div></footer>`;
}
