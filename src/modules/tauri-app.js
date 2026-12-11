// Nhận biết web đang chạy trong app Mac (Tauri) và gọi lệnh phía Rust.
export const isTauriApp = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

// Import động để bản web không phải tải thư viện Tauri. Lỗi từ Rust là chuỗi, đổi sang Error để giao diện hiện được.
async function call(command, args) {
  const { invoke } = await import('@tauri-apps/api/core');
  try {
    return await invoke(command, args);
  } catch (error) {
    throw new Error(String(error));
  }
}

export const googleIdTokenFromApp = () => call('google_sign_in');
export const vaultDefaultPath = () => call('vault_default_path');
export const vaultCheck = path => call('vault_check', { path });
export const vaultRead = (vault, file) => call('vault_read', { vault, file });
export const vaultCreate = (vault, file, content) => call('vault_create', { vault, file, content });
export const vaultWrite = (vault, file, content) => call('vault_write', { vault, file, content });
export const vaultRename = (vault, from, to) => call('vault_rename', { vault, from, to });
export const vaultOpen = (vault, file, page = null) => call('vault_open', { vault, file, page });
export const vaultSearch = (vault, query) => call('vault_search', { vault, query });
export const lessonFetchSlide = url => call('lesson_fetch_slide', { url });
export const lessonDatalab = file => call('lesson_datalab', { file });
export const datalabKeySaved = () => call('lesson_datalab_key_saved');
export const saveDatalabKey = key => call('lesson_save_datalab_key', { key });
export const datalabKeys = () => call('lesson_datalab_keys');
export const removeDatalabKey = index => call('lesson_remove_datalab_key', { index });
export const moveDatalabKey = (index, up) => call('lesson_move_datalab_key', { index, up });
export const lessonClaude = (prompt, model) => call('lesson_claude', { prompt, model });
// Phòng tập: Claude soạn câu hỏi từ chữ + ảnh (data URL); đổi HEIC/RAW/PDF sang JPEG (base64) bằng sips.
export const practiceClaude = (prompt, images, model) => call('practice_claude', { prompt, images, model });
export const practiceImage = (ext, data) => call('practice_image', { ext, data });
// Quét sự kiện ĐRL: mở link Facebook trong cửa sổ riêng của app, chạy script, nhận kết quả (chuỗi JSON).
export const drlScanPage = (url, script) => call('drl_scan_page', { url, script });
export const drlAppendRows = rows => call('drl_append_rows', { rows });
// Quét kiểu mới: ghi tiếp vào trang tính `tab` (chưa có thì tạo kèm hàng tiêu đề).
export const drlWriteTab = (tab, header, rows) => call('drl_write_tab', { tab, header, rows });
// Chỉnh sự kiện ĐRL: ghi các cột (tên cột → giá trị) vào mọi dòng có Link bài trong links.
export const drlUpdateRow = (links, fields) => call('drl_update_row', { links, fields });
export const drlLatestExport = () => call('drl_latest_export');
export const drlOpenScanner = () => call('drl_open_scanner');
export const openLink = url => call('open_link', { url });
// Link Drive của Slide: mở file đã đồng bộ trên máy (Preview…), không có trên máy thì mở link web.
export const openDriveFile = url => call('open_drive_file', { url });
export const driveFindDoc = key => call('drive_find_doc', { key });
export const driveSaveDoc = (parent, name, key, markdown) => call('drive_save_doc', { parent, name, key, markdown });
// Trong app, link mở tab mới (target="_blank") không tự mở: chuyển sang trình duyệt mặc định.
// Nghe ở pha nổi bọt để các bộ chặn trước (giới hạn mở thử link) chạy trước và có thể huỷ.
export function routeExternalLinks(root = document) {
  root.addEventListener('click', event => {
    const link = event.target.closest?.('a[target="_blank"][href]');
    if (!link || event.defaultPrevented || !/^https?:/i.test(link.href)) return;
    event.preventDefault();
    ('localFile' in link.dataset ? openDriveFile : openLink)(link.href).catch(() => {});
  });
}
export const vaultContext = (vault, file, line, query) => call('vault_context', { vault, file, line, query });

const VAULT_STORAGE_KEY = 'myhome-obsidian-vault';
export const vaultPath = async () => localStorage.getItem(VAULT_STORAGE_KEY) || vaultDefaultPath();
export const saveVaultPath = path => path ? localStorage.setItem(VAULT_STORAGE_KEY, path) : localStorage.removeItem(VAULT_STORAGE_KEY);
