// Khởi tạo Firebase (Auth, Firestore, Storage, App Check), phiên tài khoản con / Guest, chế độ emulator.
import { deleteApp, getApp, getApps, initializeApp } from 'firebase/app';
import { initializeAppCheck, onTokenChanged, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  connectAuthEmulator,
  getAuth,
  getRedirectResult,
  indexedDBLocalPersistence,
  initializeAuth,
  inMemoryPersistence,
  setPersistence,
  signInWithCustomToken
} from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager, persistentSingleTabManager } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions } from 'firebase/functions';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID
};

const appCheckSiteKey = import.meta.env.VITE_FIREBASE_APPCHECK_SITE_KEY;
// Local emulator mode (npm run local): Auth, Firestore and Functions run on this machine
// under a demo- project, so nothing touches Firebase Dev or Production.
const useEmulators = import.meta.env.MODE === 'emulator';
// Emulator traffic goes through the Vite dev server origin (see vite.config.js proxy).
const emulatorOrigin = useEmulators && typeof location !== 'undefined' ? location : null;
const isLocalDevelopment = import.meta.env.MODE === 'development'
  && typeof location !== 'undefined'
  && (location.hostname === 'localhost' || location.hostname === '127.0.0.1');

if (isLocalDevelopment) self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;

function initializeFirebaseAppCheck(app) {
  if (useEmulators) return null;
  if (!appCheckSiteKey) return null;
  return initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(appCheckSiteKey),
    isTokenAutoRefreshEnabled: true
  });
}

function isAppleMobile() {
  if (typeof navigator === 'undefined') return false;
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

// Kết nối gốc lưu bản sao dữ liệu Firestore trong trình duyệt: lần mở sau dữ liệu cũ hiện ngay rồi mới cập nhật.
// Phiên phụ (tài khoản con, Guest) có tên app ngẫu nhiên nên chỉ giữ trong bộ nhớ, tránh sinh database rác.
// Safari/WebKit từ bản 26.4 giữ phản hồi Firestore (kiểu luồng liên tục) tới khi hết keep-alive 30 giây,
// nên mỗi lần đọc chờ 10–30 giây. Ép Firestore dùng long polling trên WebKit thì hết.
// https://github.com/firebase/firebase-js-sdk/issues/9789
// WebKit: mọi trình duyệt trên iPhone/iPad, Safari trên Mac, app Mac (WKWebView). Chrome/Edge/Android thì không.
function isWebKitEngine() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return isAppleMobile() || (ua.includes('AppleWebKit') && !/Chrome|Chromium|Android|Edg\//.test(ua));
}

function createFirestore(app) {
  if (useEmulators) return getFirestore(app);
  const forceLongPolling = isWebKitEngine();
  if (app !== rootApp) return forceLongPolling ? initializeFirestore(app, { experimentalForceLongPolling: true }) : getFirestore(app);
  // iPhone/iPad (mọi trình duyệt đều là WebKit): chế độ nhiều tab ghi IndexedDB liên tục để giành quyền giữa các tab,
  // WebKit làm việc này rất chậm → dùng chế độ một tab cho nhẹ. Máy khác giữ nhiều tab như cũ.
  const tabManager = isAppleMobile() ? persistentSingleTabManager({ forceOwnership: true }) : persistentMultipleTabManager();
  return initializeFirestore(app, { localCache: persistentLocalCache({ tabManager }), ...(forceLongPolling ? { experimentalForceLongPolling: true } : {}) });
}

// getAuth() gắn sẵn bộ đăng nhập popup/chuyển trang: trên iPhone/Safari/điện thoại Firebase sẽ chờ tải xong
// khung đăng nhập Google (iframe) rồi mới báo trạng thái đăng nhập → trang trắng ~10 giây lúc mở web.
// Khởi tạo Auth không kèm bộ đó; chỉ truyền signInResolver khi thật sự bấm đăng nhập.
function createAuth(app) {
  try {
    return initializeAuth(app, { persistence: app === rootApp ? [indexedDBLocalPersistence, browserLocalPersistence] : inMemoryPersistence });
  } catch {
    return getAuth(app);
  }
}

export const signInResolver = browserPopupRedirectResolver;

function createSession(app) {
  const session = { app, auth: createAuth(app), db: createFirestore(app), functions: getFunctions(app, 'asia-southeast1') };
  if (useEmulators) {
    const port = Number(emulatorOrigin.port) || 80;
    connectAuthEmulator(session.auth, `${emulatorOrigin.protocol}//${emulatorOrigin.hostname}:${port}`, { disableWarnings: true });
    connectFirestoreEmulator(session.db, emulatorOrigin.hostname, port);
    connectFunctionsEmulator(session.functions, emulatorOrigin.hostname, port);
  }
  return session;
}

const rootApp = getApps().length ? getApp() : initializeApp(firebaseConfig);
// Firestore và Cloud Functions bắt buộc App Check: bật ngay lúc khởi động, trước lần đọc/ghi đầu tiên,
// nếu không các yêu cầu gửi đi khi chưa có token sẽ bị từ chối.
const rootAppCheck = initializeFirebaseAppCheck(rootApp);
const sessionStack = [createSession(rootApp)];

// Không lấy được mã App Check (mạng hoặc tiện ích chặn reCAPTCHA của Google): Firestore sẽ từ chối mọi đọc/ghi.
export function onAppCheckFailure(callback) {
  if (rootAppCheck) onTokenChanged(rootAppCheck, () => {}, callback);
}

// Chỉ khi vừa quay về từ đăng nhập kiểu chuyển trang (có cờ) mới hoàn tất đăng nhập bằng getRedirectResult.
// Không nạp sẵn khung đăng nhập Google: trên iPhone tải iframe đó làm trang đứng 10–19 giây.
export const AUTH_REDIRECT_KEY = 'myhome-auth-redirect';
export function warmUpSignIn() {
  if (sessionStorage.getItem(AUTH_REDIRECT_KEY) !== '1') return;
  sessionStorage.removeItem(AUTH_REDIRECT_KEY);
  getRedirectResult(sessionStack[0].auth, browserPopupRedirectResolver).catch(() => null);
}

// Kết nối gốc (tài khoản đăng nhập thật), không đổi theo tài khoản con.
export const rootFirestore = sessionStack[0].db;
export let auth = sessionStack[0].auth;
export let db = sessionStack[0].db;
export let functions = sessionStack[0].functions;

function useSession(session) {
  auth = session.auth;
  db = session.db;
  functions = session.functions;
}

export async function activateManagedFirebaseSession(token) {
  const app = initializeApp(firebaseConfig, `managed-${sessionStack.length}-${crypto.randomUUID()}`);
  initializeFirebaseAppCheck(app);
  const session = createSession(app);
  try {
    await setPersistence(session.auth, inMemoryPersistence);
    await signInWithCustomToken(session.auth, token);
    sessionStack.push(session);
    useSession(session);
    return session.auth.currentUser;
  } catch (error) {
    await deleteApp(app);
    throw error;
  }
}

// Guest: một Firebase app phụ không đăng nhập, nên Firestore Rules thấy đúng là khách (request.auth == null).
export async function activateGuestFirebaseSession() {
  const app = initializeApp(firebaseConfig, `guest-${sessionStack.length}-${crypto.randomUUID()}`);
  initializeFirebaseAppCheck(app);
  const session = { ...createSession(app), guest: true };
  await setPersistence(session.auth, inMemoryPersistence);
  sessionStack.push(session);
  useSession(session);
  return null;
}

export const isGuestFirebaseSession = () => sessionStack.at(-1).guest === true;

export async function returnToParentFirebaseSession() {
  if (sessionStack.length === 1) return sessionStack[0].auth.currentUser;
  const current = sessionStack.pop();
  useSession(sessionStack.at(-1));
  await deleteApp(current.app);
  return auth.currentUser;
}

export async function clearManagedFirebaseSessions() {
  while (sessionStack.length > 1) {
    const current = sessionStack.pop();
    await deleteApp(current.app);
  }
  useSession(sessionStack[0]);
}

export const managedSessionDepth = () => sessionStack.length - 1;

// Kho ảnh Firebase Storage (ảnh Phòng tập, 0.6.51): ai cũng xem được (luật storage.rules), chỉ Admin tải lên.
// Xem ảnh bằng địa chỉ thẳng, không tốn lượt đọc Firestore; trình duyệt tự nhớ ảnh (Cache-Control lúc tải lên).
const storageBucket = firebaseConfig.storageBucket || '';
export function storageObjectUrl(path) {
  const object = encodeURIComponent(path);
  const base = useEmulators ? `${emulatorOrigin.protocol}//${emulatorOrigin.host}` : 'https://firebasestorage.googleapis.com';
  return `${base}/v0/b/${storageBucket}/o/${object}?alt=media`;
}
const storageReady = new WeakMap();
// Chỉ nạp thư viện Storage khi cần tải ảnh lên (trang Admin), không làm nặng lúc mở web.
export async function currentStorage() {
  const { connectStorageEmulator, getStorage } = await import('firebase/storage');
  const app = sessionStack.at(-1).app;
  if (!storageReady.has(app)) {
    const storage = getStorage(app);
    if (useEmulators) connectStorageEmulator(storage, emulatorOrigin.hostname, Number(emulatorOrigin.port) || 80);
    storageReady.set(app, storage);
  }
  return storageReady.get(app);
}
export const isLocalEmulator = useEmulators;
export const firebaseProjectId = firebaseConfig.projectId;
