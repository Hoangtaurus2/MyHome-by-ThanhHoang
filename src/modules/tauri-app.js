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
export const vaultOpen = (vault, file) => call('vault_open', { vault, file });
