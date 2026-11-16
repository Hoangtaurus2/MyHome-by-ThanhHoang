// Tài khoản › Khoá Gemini: Member, Mod, Admin tự thêm khoá Gemini của mình để dùng nút Dịch và hướng dẫn ở Phòng học.
// Khoá gửi thẳng lên hàm máy chủ (geminiKey) và cất ở máy chủ; trang web chỉ nhận lại 4 ký tự cuối.
import { escapeHtml } from './access-policy.js';
import { askConfirm } from './ask-confirm.js';

export const GEMINI_KEY_ROLES = ['member', 'mod', 'admin'];
export const canUseGeminiKey = role => GEMINI_KEY_ROLES.includes(role);
export const GEMINI_KEY_URL = 'https://aistudio.google.com/apikey';

async function callGeminiKey(data) {
  const [{ httpsCallable }, { functions }] = await Promise.all([import('firebase/functions'), import('../firebase.js')]);
  return (await httpsCallable(functions, 'geminiKey', { timeout: 30_000 })(data)).data || {};
}

const statusText = status => status.hasKey
  ? `Đã lưu khoá <code>••••${escapeHtml(status.last4 || '')}</code>. Dán khoá mới bên dưới nếu muốn thay.`
  : 'Chưa có khoá. Chưa có khoá thì nút Dịch ở Phòng học chưa dùng được.';

export async function openGeminiKeyDialog() {
  document.querySelector('[data-gemini-dialog]')?.remove();
  document.body.insertAdjacentHTML('beforeend', `<div class="drive-editor" role="dialog" aria-modal="true" aria-labelledby="gemini-title" data-gemini-dialog>
    <section class="drive-editor-panel backup-panel">
      <header><div><span class="eyebrow ink">Member · Mod · Admin</span><h2 id="gemini-title">Khoá Gemini</h2><p>Dùng cho nút Dịch và hướng dẫn làm bài ở Phòng học. Mỗi tài khoản dùng khoá của chính mình (gói miễn phí của Google là đủ học). Lấy khoá: vào <a href="${GEMINI_KEY_URL}" target="_blank" rel="noopener">aistudio.google.com/apikey</a>, đăng nhập Google, bấm Create API key rồi copy.</p></div><button type="button" data-close-gemini aria-label="Đóng">×</button></header>
      <p class="gemini-key-status" data-gemini-status>Đang xem khoá đã lưu…</p>
      <label for="gemini-key">Dán khoá Gemini</label>
      <input id="gemini-key" type="password" spellcheck="false" autocomplete="off" placeholder="AIza…">
      <div class="backup-actions"><button type="button" class="primary-btn" data-gemini-save>Lưu khoá</button><button type="button" class="outline-btn" data-gemini-remove style="display:none">Xoá khoá</button></div>
      <div class="backup-result" data-gemini-result role="status" aria-live="polite"></div>
    </section>
  </div>`);
  const root = document.body.lastElementChild;
  const status = root.querySelector('[data-gemini-status]');
  const result = root.querySelector('[data-gemini-result]');
  const removeButton = root.querySelector('[data-gemini-remove]');
  const show = value => { status.innerHTML = statusText(value); removeButton.style.display = value.hasKey ? '' : 'none'; };
  const fail = (error, fallback) => { result.innerHTML = `<p class="backup-error">${escapeHtml(error?.message || fallback)}</p>`; };
  const close = () => root.remove();
  root.querySelector('[data-close-gemini]').addEventListener('click', close);
  root.addEventListener('click', event => { if (event.target === root) close(); });
  root.addEventListener('keydown', event => { if (event.key === 'Escape') close(); });
  callGeminiKey({ action: 'status' }).then(show, error => { status.textContent = ''; fail(error, 'Không xem được khoá đã lưu.'); });
  root.querySelector('[data-gemini-save]').addEventListener('click', async event => {
    const button = event.currentTarget;
    const field = root.querySelector('#gemini-key');
    if (!field.value.trim()) { result.innerHTML = '<p class="backup-error">Anh chưa dán khoá.</p>'; field.focus(); return; }
    button.disabled = true; button.textContent = 'Đang kiểm tra khoá…'; result.textContent = '';
    try {
      show(await callGeminiKey({ action: 'save', key: field.value.trim() }));
      field.value = '';
      result.innerHTML = '<p class="backup-ok">Khoá dùng được, đã lưu.</p>';
    } catch (error) { fail(error, 'Không lưu được khoá.'); }
    button.disabled = false; button.textContent = 'Lưu khoá';
  });
  removeButton.addEventListener('click', async () => {
    if (!(await askConfirm('Xoá khoá Gemini của tài khoản này?', { ok: 'Xoá' }))) return;
    try { show(await callGeminiKey({ action: 'remove' })); result.textContent = ''; } catch (error) { fail(error, 'Không xoá được khoá.'); }
  });
  root.querySelector('#gemini-key').focus();
}
