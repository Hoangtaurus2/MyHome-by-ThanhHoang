// Hộp thoại Sao lưu / Khôi phục dữ liệu (Admin gốc).
import { escapeHtml } from './access-policy.js';
import { exportBackup, importBackup, summarizeBackup, validateBackup } from './data-backup.js';
import { isLocalEmulator } from '../firebase.js';

const envLabel = () => isLocalEmulator ? 'Local' : 'Production';
const summaryList = summary => `<ul class="backup-summary">
  <li><strong>${summary.links}</strong> link tài liệu</li>
  <li><strong>${summary.lecturerProfiles}</strong> thông tin giảng viên đã sửa</li>
  <li><strong>${summary.plans}</strong> danh sách buổi học (${summary.planTitles} tên bài giảng, ${summary.published} đã đăng)</li>
  <li><strong>${summary.lessons}</strong> buổi trong lịch HIU · <strong>${summary.memberTitles}</strong> tên bài riêng của Member</li>
  <li><strong>${summary.events}</strong> sự kiện lịch chung · <strong>${summary.semesters}</strong> học kỳ</li>
  <li><strong>${summary.ankiDecks || 0}</strong> bộ thẻ Anki (${summary.ankiCards || 0} thẻ) · <strong>${summary.practiceQuestions || 0}</strong> câu hỏi Phòng tập · tiến độ học <strong>${summary.ankiProgress || 0}</strong> câu của Member</li>
  <li><strong>${summary.starred || 0}</strong> buổi có sao · <strong>${summary.customItems || 0}</strong> nội dung tự thêm · <strong>${summary.deadlineEdits || 0}</strong> deadline đã sửa · <strong>${summary.lessonEdits || 0}</strong> buổi học đã sửa · <strong>${summary.notes || 0}</strong> ghi chú</li>
</ul>`;

export function openBackupDialog(rootAccount) {
  document.querySelector('[data-backup-dialog]')?.remove();
  const env = envLabel();
  document.body.insertAdjacentHTML('beforeend', `<div class="drive-editor" role="dialog" aria-modal="true" aria-labelledby="backup-title" data-backup-dialog>
    <section class="drive-editor-panel backup-panel">
      <header><div><span class="eyebrow ink">Admin · ${env}</span><h2 id="backup-title">Sao lưu dữ liệu</h2><p>Toàn bộ dữ liệu: link tài liệu, giảng viên, buổi học, bộ thẻ Anki, lịch HIU, tên bài, buổi có sao, nội dung tự thêm, deadline và tiến độ học của Member.</p></div><button type="button" data-close-backup aria-label="Đóng">×</button></header>
      <div class="backup-actions">
        <button type="button" class="primary-btn" data-backup-export>Tải file sao lưu</button>
        <label class="outline-btn backup-file">Khôi phục từ file…<input type="file" accept="application/json,.json" data-backup-file hidden></label>
      </div>
      <div class="backup-result" data-backup-result role="status" aria-live="polite"></div>
    </section>
  </div>`);
  const root = document.body.lastElementChild;
  const result = root.querySelector('[data-backup-result]');
  const close = () => root.remove();
  root.querySelectorAll('[data-close-backup]').forEach(button => button.addEventListener('click', close));
  root.addEventListener('click', event => { if (event.target === root) close(); });
  root.querySelector('[data-backup-export]').addEventListener('click', async event => {
    const button = event.currentTarget; button.disabled = true; result.textContent = 'Đang đọc dữ liệu…';
    try {
      const backup = await exportBackup(rootAccount);
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `myhome-sao-luu-${env.toLowerCase()}-${backup.exportedAt.slice(0, 10)}.json`;
      document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
      result.innerHTML = `<p>Đã tạo file sao lưu gồm:</p>${summaryList(summarizeBackup(backup))}`;
    } catch (error) {
      result.textContent = `Không sao lưu được: ${error?.message || 'lỗi không rõ'}`;
    } finally { button.disabled = false; }
  });
  root.querySelector('[data-backup-file]').addEventListener('change', async event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    let backup;
    try { backup = validateBackup(JSON.parse(await file.text())); } catch (error) { result.textContent = error?.message || 'Không đọc được file.'; return; }
    result.innerHTML = `<p>File <strong>${escapeHtml(file.name)}</strong> (từ ${escapeHtml(backup.sourceProject || '?')}, ${escapeHtml((backup.exportedAt || '').slice(0, 10))}) gồm:</p>${summaryList(summarizeBackup(backup))}
      <p class="backup-note">Dữ liệu sẽ được <strong>gộp thêm</strong> vào bản ${env}: không xoá gì đang có; link trùng chỗ sẽ lấy theo file.</p>
      <button type="button" class="primary-btn" data-backup-confirm>Nhập vào bản ${env}</button>`;
    result.querySelector('[data-backup-confirm]').addEventListener('click', async confirmEvent => {
      confirmEvent.currentTarget.disabled = true;
      const status = document.createElement('p'); status.textContent = 'Đang nhập…'; result.append(status);
      try {
        const { steps } = await importBackup(backup, rootAccount);
        result.innerHTML = `<p class="backup-done">Đã nhập xong ✓</p><ul class="backup-summary">${steps.map(step => `<li>${escapeHtml(step)}</li>`).join('')}</ul><p class="backup-note">Tải lại trang để thấy dữ liệu mới.</p>`;
      } catch (error) {
        status.textContent = `Nhập chưa xong: ${error?.message || 'lỗi không rõ'}. Phần đã nhập vẫn được giữ, có thể nhập lại file này.`;
      }
    });
  });
}
