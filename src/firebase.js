import { deleteApp, getApp, getApps, initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { connectAuthEmulator, getAuth, inMemoryPersistence, setPersistence, signInWithCustomToken } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';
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

// Kết nối gốc lưu bản sao dữ liệu Firestore trong trình duyệt: lần mở sau dữ liệu cũ hiện ngay rồi mới cập nhật.
// Phiên phụ (tài khoản con, Guest) có tên app ngẫu nhiên nên chỉ giữ trong bộ nhớ, tránh sinh database rác.
function createFirestore(app) {
  if (useEmulators || app !== rootApp) return getFirestore(app);
  return initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
}

function createSession(app) {
  const session = { app, auth: getAuth(app), db: createFirestore(app), functions: getFunctions(app, 'asia-southeast1') };
  if (useEmulators) {
    const port = Number(emulatorOrigin.port) || 80;
    connectAuthEmulator(session.auth, `${emulatorOrigin.protocol}//${emulatorOrigin.hostname}:${port}`, { disableWarnings: true });
    connectFirestoreEmulator(session.db, emulatorOrigin.hostname, port);
    connectFunctionsEmulator(session.functions, emulatorOrigin.hostname, port);
  }
  return session;
}

const rootApp = getApps().length ? getApp() : initializeApp(firebaseConfig);
const sessionStack = [createSession(rootApp)];

// App Check tải reCAPTCHA (~450 KB) nên không bật lúc mở trang. Hiện chỉ Cloud Functions bắt buộc App Check
// (Firestore chưa bật Enforce), nên bật ngay trước lần gọi Functions đầu tiên. Nếu sau này bật Enforce cho Firestore
// thì phải gọi hàm này ngay khi khởi động.
let rootAppCheckStarted = false;
export function ensureAppCheck() {
  if (rootAppCheckStarted) return;
  rootAppCheckStarted = true;
  initializeFirebaseAppCheck(rootApp);
}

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
export const isDevelopment = import.meta.env.MODE === 'development';
export const isLocalEmulator = useEmulators;
export const firebaseProjectId = firebaseConfig.projectId;
