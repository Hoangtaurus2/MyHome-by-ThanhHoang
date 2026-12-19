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

// 0.6.96: hộp hỏi chọn một trong vài việc (vd giữ bản soạn nào). Trả về Promise<số thứ tự nút>, -1 khi bấm ra ngoài / Esc.
//   Nút cuối là nút phụ (viền), các nút trước là nút chính.
export function askChoice(message, options) {
  return new Promise(resolve => {
    const buttons = options.map((label, at) => `<button type="button" class="${at === options.length - 1 ? 'outline-btn' : 'primary-btn'}" data-ask-choice="${at}">${escapeHtml(label)}</button>`).join('');
    document.body.insertAdjacentHTML('beforeend', `<div class="admin-dialog-backdrop ask-confirm" style="z-index:1000" data-ask-confirm><section class="admin-dialog" role="alertdialog" aria-modal="true"><p>${escapeHtml(message).replace(/\n/g, '<br>')}</p><footer class="ask-choice">${buttons}</footer></section></div>`);
    const box = document.body.lastElementChild;
    const done = answer => { box.remove(); document.removeEventListener('keydown', onKey, true); resolve(answer); };
    const onKey = event => { if (event.key === 'Escape') { event.stopPropagation(); done(-1); } };
    document.addEventListener('keydown', onKey, true);
    box.addEventListener('click', event => {
      const button = event.target.closest('[data-ask-choice]');
      if (button) done(Number(button.dataset.askChoice));
      else if (event.target === box) done(-1);
    });
  });
}
