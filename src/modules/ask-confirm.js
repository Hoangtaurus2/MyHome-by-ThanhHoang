import { escapeHtml } from './access-policy.js';

// Hộp hỏi xác nhận vẽ ngay trong trang. App Mac (Tauri) không hiện được window.confirm: nó trả "Không" ngay,
// làm nút như Chạy DataLab lại im lặng dừng ("Xong sau 00:00"). Trả về Promise<boolean>.
export function askConfirm(message, { ok = 'Đồng ý', cancel = 'Huỷ' } = {}) {
  return new Promise(resolve => {
    document.body.insertAdjacentHTML('beforeend', `<div class="admin-dialog-backdrop ask-confirm" style="z-index:1000" data-ask-confirm><section class="admin-dialog" role="alertdialog" aria-modal="true"><p>${escapeHtml(message).replace(/\n/g, '<br>')}</p><footer><button type="button" class="outline-btn" data-ask-no>${escapeHtml(cancel)}</button><button type="button" class="primary-btn" data-ask-yes>${escapeHtml(ok)}</button></footer></section></div>`);
    const box = document.body.lastElementChild;
    const done = answer => { box.remove(); document.removeEventListener('keydown', onKey, true); resolve(answer); };
    const onKey = event => {
      if (event.key === 'Escape') { event.stopPropagation(); done(false); }
      if (event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); done(true); }
    };
    document.addEventListener('keydown', onKey, true);
    box.addEventListener('click', event => {
      if (event.target === box || event.target.closest('[data-ask-no]')) done(false);
      else if (event.target.closest('[data-ask-yes]')) done(true);
    });
    box.querySelector('[data-ask-yes]').focus();
  });
}
