import './styles.css';
import { icon } from './components/icons.js';
import { renderLivingRoom, mountLivingRoom } from './modules/living-room.js';
import { renderLibrary, mountLibrary } from './modules/library.js';
import { renderStudyRoom, mountStudyRoom } from './modules/study-room.js';
import { endSession, getSession, mountLogin, onSessionChanged, renderLogin } from './modules/auth.js';

const routes = {
  'living-room': { label: 'Phòng khách', icon: 'home', render: renderLivingRoom, mount: mountLivingRoom },
  library: { label: 'Thư viện', icon: 'book', render: renderLibrary, mount: mountLibrary },
  'study-room': { label: 'Phòng học', icon: 'school', render: renderStudyRoom, mount: mountStudyRoom }
};

const app = document.querySelector('#app');
let account = getSession();
let activeRouteCleanup = null;

function renderApp() {
  activeRouteCleanup?.();
  activeRouteCleanup = null;
  document.body.classList.toggle('auth-view', !account);
  if (!account) {
    app.innerHTML = renderLogin();
    mountLogin();
    return;
  }

  app.innerHTML = `
    <header class="app-header">
      <a class="brand" href="#living-room" aria-label="My Home — Trang chủ"><span class="brand-mark">M</span><span>My Home</span></a>
      <nav aria-label="Điều hướng chính">
        ${Object.entries(routes).map(([key, route]) => `<button data-route="${key}">${icon(route.icon, 19)}<span>${route.label}</span></button>`).join('')}
      </nav>
      <div class="header-actions">
        <button class="icon-btn" aria-label="Tìm kiếm">${icon('search')}</button>
        <button class="avatar" data-account-toggle aria-label="Mở tài khoản ${account.name}" aria-expanded="false">${account.name.charAt(0)}</button>
        <div class="account-popover" data-account-popover hidden>
          <div class="account-heading"><span>${account.name.charAt(0)}</span><div><strong>${account.name}</strong><small>${account.email}</small></div></div>
          <div class="account-meta"><span>Quản trị viên</span></div>
          <button type="button" data-logout>Rời nhà</button>
        </div>
      </div>
    </header>
    <main id="page-root"></main>
    <nav class="mobile-nav" aria-label="Điều hướng di động">
      ${Object.entries(routes).map(([key, route]) => `<button data-route="${key}">${icon(route.icon, 20)}<span>${route.label}</span></button>`).join('')}
    </nav>`;

  const pageRoot = document.querySelector('#page-root');
  function navigate(routeKey, updateHash = true) {
    const key = routes[routeKey] ? routeKey : 'living-room';
    const route = routes[key];
    document.querySelectorAll('[data-route]').forEach(button => {
      const active = button.dataset.route === key;
      button.classList.toggle('active', active);
      button.setAttribute('aria-current', active ? 'page' : 'false');
    });
    activeRouteCleanup?.();
    activeRouteCleanup = null;
    pageRoot.innerHTML = route.render();
    const cleanup = route.mount(pageRoot);
    if (typeof cleanup === 'function') activeRouteCleanup = cleanup;
    if (updateHash) history.replaceState(null, '', `#${key}`);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  document.querySelectorAll('[data-route]').forEach(button => button.addEventListener('click', () => navigate(button.dataset.route)));
  window.onhashchange = () => navigate(location.hash.slice(1), false);

  const toggle = document.querySelector('[data-account-toggle]');
  const popover = document.querySelector('[data-account-popover]');
  toggle.addEventListener('click', () => {
    popover.hidden = !popover.hidden;
    toggle.setAttribute('aria-expanded', String(!popover.hidden));
  });
  document.querySelector('[data-logout]').addEventListener('click', async () => {
    try {
      await endSession();
      history.replaceState(null, '', location.pathname);
    } catch {
      popover.hidden = true;
    }
  });
  document.addEventListener('click', event => {
    if (!popover.hidden && !event.target.closest('.header-actions')) {
      popover.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
    }
  }, { once: true });

  navigate(location.hash.slice(1), false);
}

onSessionChanged(nextAccount => {
  account = nextAccount;
  renderApp();
});
