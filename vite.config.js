import { defineConfig } from 'vite';

// Chế độ "emulator" (npm run local): mọi kết nối Firebase Emulator đi chung qua cổng của Vite (5173),
// để trình duyệt chỉ cần nói chuyện với một địa chỉ duy nhất.
const AUTH = 'http://127.0.0.1:9099';
const FIRESTORE = 'http://127.0.0.1:8080';
const FUNCTIONS = 'http://127.0.0.1:5001';
const STORAGE = 'http://127.0.0.1:9199';
const LOCAL_PROJECT = 'demo-my-home-local';

export default defineConfig(({ mode }) => ({
  server: mode === 'emulator'
    ? {
        proxy: {
          '/identitytoolkit.googleapis.com': { target: AUTH, changeOrigin: true },
          '/securetoken.googleapis.com': { target: AUTH, changeOrigin: true },
          '/emulator': { target: AUTH, changeOrigin: true },
          '/google.firestore.v1.Firestore': { target: FIRESTORE, changeOrigin: true },
          '/v1/projects': { target: FIRESTORE, changeOrigin: true },
          '/v0/b': { target: STORAGE, changeOrigin: true },
          [`/${LOCAL_PROJECT}/`]: { target: FUNCTIONS, changeOrigin: true }
        }
      }
    : {},
  // Thư viện Firebase tách thành file riêng: ít thay đổi giữa các bản nên trình duyệt giữ lại được lâu.
  build: {
    rollupOptions: {
      output: { manualChunks: id => (id.includes('/node_modules/firebase/') || id.includes('/node_modules/@firebase/') ? 'firebase' : undefined) }
    }
  }
}));
