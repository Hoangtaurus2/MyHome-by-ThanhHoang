// Nhận biết web đang chạy trong app Mac (Tauri) và gọi lệnh phía Rust.
export const isTauriApp = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

// Import động để bản web không phải tải thư viện Tauri. Lỗi từ Rust là chuỗi, đổi sang Error để giao diện hiện được.
export async function googleIdTokenFromApp() {
  const { invoke } = await import('@tauri-apps/api/core');
  try {
    return await invoke('google_sign_in');
  } catch (error) {
    throw new Error(String(error));
  }
}
