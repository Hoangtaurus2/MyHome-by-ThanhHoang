import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth } from '../firebase.js';
import { ensureUserProfile } from './user-store.js';

let session = null;

const accountFrom = (user, profile) => user && profile ? {
  uid: user.uid,
  name: profile.displayName || user.displayName || user.email || 'Thành viên',
  email: profile.email || user.email || '',
  photoURL: profile.photoURL || user.photoURL || '',
  role: profile.role,
  status: profile.status
} : null;

export function getSession() {
  return session;
}

export function onSessionChanged(listener) {
  return onAuthStateChanged(auth, async user => {
    if (!user) {
      session = null;
      listener(null);
      return;
    }
    try {
      session = accountFrom(user, await ensureUserProfile(user));
      listener(session);
    } catch (error) {
      await signOut(auth);
      session = null;
      listener(null, error);
    }
  });
}

export async function authenticate() {
  const result = await signInWithPopup(auth, new GoogleAuthProvider());
  session = accountFrom(result.user, await ensureUserProfile(result.user));
  return session;
}

export async function endSession() {
  await signOut(auth);
  session = null;
}

export function renderLogin() {
  return `
    <main class="login-page">
      <section class="login-story" aria-label="Giới thiệu My Home">
        <a class="login-brand" href="#" aria-label="My Home">My Home</a>
        <div><span class="eyebrow">Chúng ta là một gia đình</span><h1>Chào mừng<br>trở về nhà.</h1></div>
      </section>
      <section class="login-panel"><div class="login-card">
        <button class="primary-btn login-submit" type="button" data-google-login>Tiếp tục với Google</button>
        <p id="login-message" class="login-message" role="status" aria-live="polite"></p>
        <p class="preview-note">Tài khoản mới sẽ chờ Quản trị viên phê duyệt trước khi vào nhà.</p>
      </div></section>
    </main>`;
}

export function renderAccountStatus(account) {
  const disabled = account?.status === 'disabled';
  return `<main class="access-status page"><section class="access-status-card"><span class="eyebrow">My Home</span><h1>${disabled ? 'Tài khoản đang tạm khóa' : 'Đang chờ phê duyệt'}</h1><p>${disabled ? 'Quản trị viên đã tạm khóa tài khoản này. Vui lòng liên hệ để được hỗ trợ.' : 'Tài khoản của bạn đã đăng nhập thành công và đang chờ Quản trị viên kích hoạt.'}</p><button class="primary-btn" data-logout>Rời nhà</button></section></main>`;
}

export function mountLogin() {
  const button = document.querySelector('[data-google-login]');
  const message = document.querySelector('#login-message');
  button?.addEventListener('click', async () => {
    button.disabled = true;
    message.textContent = '';
    try { await authenticate(); } catch (error) { message.textContent = error.message || 'Không thể đăng nhập bằng Google. Vui lòng thử lại.'; } finally { button.disabled = false; }
  });
}
