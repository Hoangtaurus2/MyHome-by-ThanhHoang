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
export const vaultPrune = (vault, dir) => call('vault_prune', { vault, dir });
export const vaultRemove = (vault, file) => call('vault_remove', { vault, file });
export const vaultOpen = (vault, file, page = null) => call('vault_open', { vault, file, page });
export const vaultSearch = (vault, query) => call('vault_search', { vault, query });
export const lessonImportFile = () => call('lesson_import_file');
export const lessonPasteText = () => call('lesson_paste_text');
export const lessonClaude = (prompt, model) => call('lesson_claude', { prompt, model });
// Phòng tập: Claude soạn câu hỏi từ chữ + ảnh (data URL); đổi HEIC/RAW/PDF sang JPEG (base64) bằng sips.
export const practiceClaude = (prompt, images, model) => call('practice_claude', { prompt, images, model });
export const practiceImage = (ext, data) => call('practice_image', { ext, data });
// Sự kiện ĐRL: sổ ~/MyHome/Điểm rèn luyện/DiemRenLuyen.json, file quét trong Lần quét/, mở trang quét của tiện ích.
// local = true (bản Local): thư mục "Điểm rèn luyện (Local)", không đụng sổ thật.
export const drlBookRead = local => call('drl_book_read', { local: Boolean(local) });
export const drlBookWrite = (content, local) => call('drl_book_write', { content, local: Boolean(local) });
export const drlCollectDownloads = local => call('drl_collect_downloads', { local: Boolean(local) });
export const drlScanFiles = local => call('drl_scan_files', { local: Boolean(local) });
export const drlScanRead = (name, local) => call('drl_scan_read', { name, local: Boolean(local) });
export const drlOpenScanner = job => call('drl_open_scanner', { job: job || null });
export const drlPreflight = () => call('drl_preflight');
export const drlCloseScanner = () => call('drl_close_scanner');
export const drlFix = (kind, local) => call('drl_fix', { kind, local: Boolean(local) });
export const openLink = url => call('open_link', { url });
// Link Drive của Slide: mở file đã đồng bộ trên máy (Preview…), không có trên máy thì mở link web.
export const openDriveFile = url => call('open_drive_file', { url });
export const driveFindDoc = key => call('drive_find_doc', { key });
export const driveTrashDoc = key => call('drive_trash_doc', { key });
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
