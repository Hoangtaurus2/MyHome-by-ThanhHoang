import './styles.css';
import { icon } from './components/icons.js';
import { isDevelopment } from './firebase.js';
import { renderLivingRoom, mountLivingRoom } from './modules/living-room.js';
import { renderLibrary, mountLibrary } from './modules/library.js';
import { renderStudyRoom, mountStudyRoom } from './modules/study-room.js';
import { endSession, getSession, mountLogin, onSessionChanged, renderAccountStatus, renderLogin } from './modules/auth.js';
import { renderAdminUsers, mountAdminUsers } from './modules/admin-users.js';
import { renderPublicResources, mountPublicResources } from './modules/public-resources.js';
import { escapeHtml } from './modules/access-policy.js';

const baseRoutes = {
  'living-room': { label: 'Phòng khách', icon: 'home', render: renderLivingRoom, mount: mountLivingRoom },
  library: { label: 'Thư viện', icon: 'book', render: renderLibrary, mount: mountLibrary },
  'study-room': { label: 'Phòng học', icon: 'school', render: renderStudyRoom, mount: mountStudyRoom }
};
const app = document.querySelector('#app');
if (isDevelopment) document.body.insertAdjacentHTML('afterbegin', '<span class="environment-badge environment-badge-fixed">DEV</span>');
let account = getSession();
let activeRouteCleanup = null;

function renderGuest() {
  activeRouteCleanup?.();
  activeRouteCleanup = null;
  document.body.classList.add('auth-view');
  app.innerHTML = renderPublicResources();
  activeRouteCleanup = mountPublicResources(app);
  app.querySelector('[data-public-login]')?.addEventListener('click', () => {
    activeRouteCleanup?.();
    activeRouteCleanup = null;
    app.innerHTML = renderLogin();
    mountLogin();
  });
}

function renderApp() {
  activeRouteCleanup?.();
  activeRouteCleanup = null;
  document.body.classList.toggle('auth-view', !account);
  if (!account) { renderGuest(); return; }
  if (account.status !== 'active') {
    app.innerHTML = renderAccountStatus(account);
    document.querySelector('[data-logout]')?.addEventListener('click', endSession);
    return;
  }
  const routes = account.role === 'admin'
    ? { ...baseRoutes, users: { label: 'Người dùng', icon: 'users', render: renderAdminUsers, mount: mountAdminUsers } }
    : baseRoutes;
  const safeName = escapeHtml(account.name);
  const safeEmail = escapeHtml(account.email);
  const initial = escapeHtml(account.name?.charAt(0) || '?');
  app.innerHTML = `<header class="app-header">
    <a class="brand" href="#living-room" aria-label="My Home — Trang chủ"><span class="brand-mark">M</span><span>My Home</span></a>
    <nav aria-label="Điều hướng chính">${Object.entries(routes).map(([key, route]) => `<button data-route="${key}">${icon(route.icon, 19)}<span>${route.label}</span></button>`).join('')}</nav>
    <div class="header-actions"><button class="icon-btn" aria-label="Tìm kiếm">${icon('search')}</button><button class="avatar" data-account-toggle aria-label="Mở tài khoản ${safeName}" aria-expanded="false">${initial}</button><div class="account-popover" data-account-popover hidden><div class="account-heading"><span>${initial}</span><div><strong>${safeName}</strong><small>${safeEmail}</small></div></div><div class="account-meta"><span>${escapeHtml(account.role)}</span></div><button type="button" data-logout>Rời nhà</button></div></div>
  </header><main id="page-root"></main><nav class="mobile-nav" aria-label="Điều hướng di động">${Object.entries(routes).map(([key, route]) => `<button data-route="${key}">${icon(route.icon, 20)}<span>${route.label}</span></button>`).join('')}</nav>`;
  const pageRoot = document.querySelector('#page-root');
  const navigate = (routeKey, updateHash = true) => {
    const key = routes[routeKey] ? routeKey : 'living-room'; const route = routes[key];
    document.querySelectorAll('[data-route]').forEach(button => { const active = button.dataset.route === key; button.classList.toggle('active', active); button.setAttribute('aria-current', active ? 'page' : 'false'); });
    activeRouteCleanup?.(); activeRouteCleanup = null; pageRoot.innerHTML = route.render();
    const cleanup = route.mount(pageRoot); if (typeof cleanup === 'function') activeRouteCleanup = cleanup;
    if (updateHash) history.replaceState(null, '', `#${key}`); window.scrollTo({ top: 0, behavior: 'instant' });
  };
  document.querySelectorAll('[data-route]').forEach(button => button.addEventListener('click', () => navigate(button.dataset.route)));
  window.onhashchange = () => navigate(location.hash.slice(1), false);
  const toggle = document.querySelector('[data-account-toggle]'); const popover = document.querySelector('[data-account-popover]');
  toggle.addEventListener('click', () => { popover.hidden = !popover.hidden; toggle.setAttribute('aria-expanded', String(!popover.hidden)); });
  document.querySelector('[data-logout]').addEventListener('click', async () => { try { await endSession(); history.replaceState(null, '', location.pathname); } catch { popover.hidden = true; } });
  navigate(location.hash.slice(1), false);
}

onSessionChanged(nextAccount => { account = nextAccount; renderApp(); });
