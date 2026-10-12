import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth } from '../firebase.js';

export const ADMIN_EMAIL = 'your-admin@gmail.com';

let session = null;

const accountFromUser = user => {
  if (!user || user.email?.toLowerCase() !== ADMIN_EMAIL) return null;
  return {
    id: user.uid,
    name: user.displayName || ADMIN_EMAIL,
    email: ADMIN_EMAIL,
    role: 'admin'
  };
};

export function getSession() {
  return session;
}

export function onSessionChanged(listener) {
  return onAuthStateChanged(auth, async user => {
    session = accountFromUser(user);
    if (user && !session) await signOut(auth);
    listener(session, user);
  });
}

export async function authenticate() {
  const provider = new GoogleAuthProvider();
  const result = await signInWithPopup(auth, provider);
  session = accountFromUser(result.user);
  if (!session) {
    await signOut(auth);
    throw new Error('Chỉ tài khoản your-admin@gmail.com được phép sử dụng My Home.');
  }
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
        <div>
          <span class="eyebrow">Chúng ta là một gia đình</span>
          <h1>Chào mừng<br>trở về nhà.</h1>
        </div>
      </section>
      <section class="login-panel">
        <div class="login-card">
          <button class="primary-btn login-submit" type="button" data-google-login>Tiếp tục với Google</button>
          <p id="login-message" class="login-message" role="status" aria-live="polite"></p>
          <p class="preview-note">Chỉ tài khoản được cấp quyền mới có thể sử dụng My Home.</p>
        </div>
      </section>
    </main>`;
}

export function mountLogin() {
  const button = document.querySelector('[data-google-login]');
  const message = document.querySelector('#login-message');
  button?.addEventListener('click', async () => {
    button.disabled = true;
    message.textContent = '';
    try {
      await authenticate();
    } catch (error) {
      message.textContent = error.message || 'Không thể đăng nhập bằng Google. Vui lòng thử lại.';
    } finally {
      button.disabled = false;
    }
  });
}
