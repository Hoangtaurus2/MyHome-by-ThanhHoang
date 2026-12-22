// Đăng nhập, đăng xuất, chuyển sang tài khoản con và màn hình đăng nhập.
import { GoogleAuthProvider, onAuthStateChanged, signInWithCredential, signInWithPopup, signInWithRedirect, signOut } from 'firebase/auth';
import {
  activateGuestFirebaseSession,
  activateManagedFirebaseSession,
  auth,
  AUTH_REDIRECT_KEY,
  clearManagedFirebaseSessions,
  isGuestFirebaseSession,
  managedSessionDepth,
  returnToParentFirebaseSession,
  signInResolver,
  warmUpSignIn
} from '../firebase.js';
import { ensureUserProfile, getUserProfile } from './user-store.js';
import { escapeHtml, normalizeProfile } from './access-policy.js';
import { findOrCreateTestChild, requestManagedToken } from './managed-accounts.js';
import { testAccountName } from './account-display.js';
import { googleIdTokenFromApp, isTauriApp } from './tauri-app.js';

let session = null;
let rootSession = null;
const GUEST_SESSION = Object.freeze({ uid: null, name: 'Khách', email: '', role: 'guest', status: 'active', isGuestSession: true });
const rememberRoot = value => { if (!managedSessionDepth()) rootSession = value; return value; };
// Nhớ loại tài khoản Admin đang dùng (chỉ lưu tên loại, không lưu token) để tab mới / tải lại trang tự quay về.
const ACTIVE_TYPE_KEY = uid => `myhome-active-account-type:${uid}`;
const readActiveType = uid => { try { return localStorage.getItem(ACTIVE_TYPE_KEY(uid)) || ''; } catch { return ''; } };
const writeActiveType = (uid, role) => { try { if (!role || role === 'admin') localStorage.removeItem(ACTIVE_TYPE_KEY(uid)); else localStorage.setItem(ACTIVE_TYPE_KEY(uid), role); } catch { /* bỏ qua */ } };
let restoreAttempted = false;
// Câu báo hiện ở màn đăng nhập sau khi bị đăng xuất (vd tài khoản không phải Gmail), giữ qua lần vẽ lại trang.
let loginNotice = '';
const refuseNonGmail = async error => {
  if (error?.code !== 'myhome/gmail-only') return false;
  loginNotice = error.message;
  await signOut(auth).catch(() => {});
  return true;
};
let stopObserver = null;
let sessionListener = () => {};

const accountFrom = (user, rawProfile) => {
  if (!user || !rawProfile) return null;
  const profile = normalizeProfile(rawProfile);
  return {
    uid: user.uid,
    name: profile.displayName || user.displayName || user.email || 'Thành viên',
    email: profile.email || user.email || '',
    photoURL: profile.photoURL || user.photoURL || '',
    role: profile.role,
    status: profile.status,
    accountType: profile.accountType,
    titleCode: profile.titleCode,
    title: profile.title,
    isManaged: profile.isManaged,
    parentUid: profile.parentUid,
    rootUid: profile.rootUid,
    depth: profile.depth,
    ancestorUids: profile.ancestorUids,
    createdAt: profile.createdAt,
    lastActiveAt: profile.lastActiveAt,
    schemaVersion: profile.schemaVersion
  };
};

function observeCurrentAuth() {
  stopObserver?.();
  stopObserver = onAuthStateChanged(auth, async user => {
    // Trang đã có trạng thái đăng nhập: giờ mới nạp ngầm khung đăng nhập Google (web, không phải app Mac).
    if (!isTauriApp()) setTimeout(warmUpSignIn, 300);
    if (isGuestFirebaseSession()) {
      session = GUEST_SESSION;
      sessionListener(session);
      return;
    }
    if (!user) {
      rememberRoot(null);
      session = null;
      sessionListener(null);
      return;
    }
    try {
      const rawProfile = managedSessionDepth() ? await getUserProfile(user.uid) : await ensureUserProfile(user);
      session = rememberRoot(accountFrom(user, rawProfile));
      sessionListener(session);
      if (!managedSessionDepth() && !restoreAttempted && session?.role === 'admin' && session.status === 'active') {
        restoreAttempted = true;
        const saved = readActiveType(session.uid);
        if (['mod', 'member', 'user', 'guest'].includes(saved)) switchToAccountType(saved).catch(() => writeActiveType(session.uid, 'admin'));
      }
    } catch (error) {
      session = null;
      if (await refuseNonGmail(error)) return; // onAuthStateChanged sẽ báo đăng xuất và vẽ lại màn đăng nhập kèm câu báo
      sessionListener(null, error);
    }
  });
}

export function getSession() {
  return session;
}

export function onSessionChanged(listener) {
  sessionListener = listener;
  observeCurrentAuth();
  return () => stopObserver?.();
}

export async function authenticate() {
  // App Mac: webview không mở được popup Google, nên đăng nhập qua trình duyệt ngoài rồi đưa id_token vào Firebase.
  if (isTauriApp()) {
    const credential = GoogleAuthProvider.credential(await googleIdTokenFromApp());
    const { user } = await signInWithCredential(auth, credential);
    session = rememberRoot(accountFrom(user, await ensureUserProfile(user).catch(async error => { await refuseNonGmail(error); throw error; })));
    return session;
  }
  const provider = new GoogleAuthProvider();
  let result;
  try {
    result = await signInWithPopup(auth, provider, signInResolver);
  } catch (error) {
    // Popup bị trình duyệt chặn (thường gặp trên di động/webview): chuyển sang đăng nhập trong cùng tab.
    // Sau khi quay về, onAuthStateChanged sẽ gọi ensureUserProfile như bình thường.
    if (error?.code === 'auth/popup-blocked') {
      sessionStorage.setItem(AUTH_REDIRECT_KEY, '1');
      await signInWithRedirect(auth, provider, signInResolver);
      return null;
    }
    throw error;
  }
  session = rememberRoot(accountFrom(result.user, await ensureUserProfile(result.user).catch(async error => { await refuseNonGmail(error); throw error; })));
  return session;
}

export async function switchManagedAccount(targetUid) {
  const { token } = await requestManagedToken(targetUid);
  stopObserver?.();
  const user = await activateManagedFirebaseSession(token);
  session = accountFrom(user, await getUserProfile(user.uid));
  observeCurrentAuth();
  sessionListener(session);
  return session;
}

export async function returnToParentAccount() {
  if (!managedSessionDepth()) return session;
  stopObserver?.();
  const user = await returnToParentFirebaseSession();
  session = accountFrom(user, await getUserProfile(user.uid));
  observeCurrentAuth();
  sessionListener(session);
  return session;
}

export const hasParentSession = () => managedSessionDepth() > 0;
export const getRootAccount = () => rootSession;

// Admin gốc chuyển nhanh giữa các loại tài khoản. Mỗi loại là một tài khoản độc lập (UID riêng);
// Guest là phiên không đăng nhập. Luôn quay về tài khoản gốc trước rồi mới chuyển.
export async function switchToAccountType(role) {
  if (rootSession?.role !== 'admin' || rootSession.status !== 'active') throw new Error('Chỉ Admin gốc được chuyển loại tài khoản.');
  stopObserver?.();
  await clearManagedFirebaseSessions();
  session = rootSession;
  try {
    if (role === 'guest') {
      await activateGuestFirebaseSession();
      session = GUEST_SESSION;
    } else if (role !== 'admin') {
      const targetUid = await findOrCreateTestChild(rootSession.uid, role, testAccountName(rootSession, role));
      const { token } = await requestManagedToken(targetUid);
      const user = await activateManagedFirebaseSession(token);
      session = accountFrom(user, await getUserProfile(user.uid));
    }
  } finally {
    observeCurrentAuth();
    sessionListener(session);
  }
  writeActiveType(rootSession.uid, role);
  return session;
}

export async function endSession() {
  if (rootSession?.uid) writeActiveType(rootSession.uid, 'admin');
  restoreAttempted = false;
  stopObserver?.();
  await clearManagedFirebaseSessions();
  await signOut(auth);
  session = null;
  observeCurrentAuth();
}

export function renderLogin() {
  return `
    <main class="login-page">
      <section class="login-story" aria-label="Giới thiệu My Home">
        <a class="login-brand" href="#" aria-label="My Home">My Home</a>
        <div><span class="eyebrow">Chúng ta là một gia đình</span><h1>Chào mừng<br>trở về nhà.</h1></div>
      </section>
      <section class="login-panel"><div class="login-card">
        <div class="login-actions"><button class="primary-btn login-submit" type="button" data-google-login>Tiếp tục với Google</button><button class="outline-btn login-submit" type="button" data-guest-visit>Ghé thăm chút thôi</button></div>
        <p id="login-message" class="login-message" role="status" aria-live="polite">${escapeHtml(loginNotice)}</p>
        <p class="preview-note">Đăng kí bằng tài khoản Gmail (@gmail.com) là dùng được ngay với tài khoản User.</p>
      </div></section>
    </main>`;
}

export function renderAccountStatus(account) {
  const suspended = account?.status === 'suspended';
  const disabled = account?.status === 'disabled';
  const title = suspended ? 'Tài khoản đang tạm đình chỉ' : disabled ? 'Tài khoản đã bị vô hiệu hóa' : 'Đang chờ phê duyệt';
  const message = suspended
    ? 'Quản trị viên đã tạm đình chỉ tài khoản này. Vui lòng liên hệ để được xem xét mở lại.'
    : disabled
      ? 'Quản trị viên đã vô hiệu hóa tài khoản này. Vui lòng liên hệ để được hỗ trợ.'
      : 'Tài khoản của bạn đã đăng nhập thành công và đang chờ Quản trị viên kích hoạt.';
  return `<main class="access-status page"><section class="access-status-card"><span class="eyebrow">My Home</span><h1>${title}</h1><p>${message}</p><button class="primary-btn" data-logout>Rời nhà</button></section></main>`;
}

export function mountLogin(options = {}) {
  const button = document.querySelector('[data-google-login]');
  const message = document.querySelector('#login-message');
  // Ghé thăm: đổi chữ nút ngay ("Đang mở…") và để trình duyệt vẽ xong rồi mới dựng Phòng khách,
  // để người bấm thấy có phản hồi tức thì (iPhone trước đây đứng im vài giây).
  const guest = document.querySelector('[data-guest-visit]');
  guest?.addEventListener('click', () => {
    if (guest.disabled) return;
    guest.disabled = true;
    guest.textContent = 'Đang mở…';
    requestAnimationFrame(() => setTimeout(() => options.onGuestVisit?.(), 0));
  });
  button?.addEventListener('click', async () => {
    button.disabled = true;
    message.textContent = '';
    loginNotice = '';
    try { await authenticate(); } catch (error) { message.textContent = error.message || 'Không thể đăng nhập bằng Google. Vui lòng thử lại.'; } finally { button.disabled = false; }
  });
}
