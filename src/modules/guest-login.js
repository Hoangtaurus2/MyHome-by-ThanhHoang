// Hộp "Đăng kí hoặc đăng nhập?" (0.7.9): web mở ra là Phòng khách với vai Guest, chỉ khi bấm nút Guest trên thanh đầu trang mới hiện hộp này.
//   Một nút Google dùng chung cho đăng kí và đăng nhập (chỉ Gmail); "Để sau" đóng hộp; mục Thông tin phiên bản giữ lối vào như menu cũ.
import { escapeHtml } from './access-policy.js';
import { authenticate } from './auth.js';

export const GUEST_LOGIN_TITLE = 'Đăng kí hoặc đăng nhập?';
export const GUEST_LOGIN_TEXT = 'Đăng nhập để lưu sự kiện, học bài và luyện tập với flashcard giải phẫu.';
export const GUEST_LOGIN_NOTE = 'Chỉ hỗ trợ tài khoản Gmail (@gmail.com).';

export const closeGuestLogin = () => document.querySelector('[data-guest-login-dialog]')?.remove();

// notice: câu báo sẵn (vd vừa đăng nhập bằng email không phải Gmail). infoHtml: phần Thông tin phiên bản (main.js dựng).
export function openGuestLogin({ notice = '', infoHtml = '' } = {}) {
  closeGuestLogin();
  document.body.insertAdjacentHTML('beforeend', `<div class="admin-dialog-backdrop guest-login" data-guest-login-dialog>
    <section class="admin-dialog guest-login-dialog" role="dialog" aria-modal="true" aria-labelledby="guest-login-title">
      <header><div><span class="eyebrow">My Home</span><h2 id="guest-login-title">${GUEST_LOGIN_TITLE}</h2></div><button type="button" aria-label="Đóng" data-guest-close>×</button></header>
      <p class="guest-login-text">${GUEST_LOGIN_TEXT}</p>
      <p class="admin-dialog-error" role="status" aria-live="polite" data-guest-message>${escapeHtml(notice)}</p>
      <footer><button type="button" class="outline-btn" data-guest-later>Để sau</button><button type="button" class="primary-btn" data-google-login>Tiếp tục bằng Google</button></footer>
      <p class="admin-dialog-note">${GUEST_LOGIN_NOTE}</p>
      ${infoHtml ? `<details class="guest-login-info"><summary>Thông tin</summary>${infoHtml}</details>` : ''}
    </section></div>`);
  const box = document.body.lastElementChild;
  const message = box.querySelector('[data-guest-message]');
  const google = box.querySelector('[data-google-login]');
  const close = () => { box.remove(); document.removeEventListener('keydown', onKey, true); };
  const onKey = event => { if (event.key === 'Escape' && box.isConnected) { event.stopPropagation(); close(); } };
  document.addEventListener('keydown', onKey, true);
  box.addEventListener('click', event => { if (event.target === box || event.target.closest('[data-guest-close], [data-guest-later]')) close(); });
  google.addEventListener('click', async () => {
    google.disabled = true;
    message.textContent = '';
    try {
      if (await authenticate()) close(); // null = đang chuyển sang trang đăng nhập Google (popup bị chặn)
    } catch (error) {
      if (!/popup-closed-by-user|cancelled-popup-request/.test(error?.code || '')) message.textContent = error?.message || 'Không thể đăng nhập bằng Google. Vui lòng thử lại.'; // tự đóng cửa sổ Google: không báo lỗi
    } finally {
      google.disabled = false;
    }
  });
  google.focus();
  return box;
}
