// Khung app: thanh đầu trang, chuyển trang, menu Tài khoản, mục Thông tin, thông báo lỗi chung.
import 'katex/dist/katex.min.css';
import './styles.css';
import { icon } from './components/icons.js';
import { db as rootDb, isLocalEmulator, onAppCheckFailure } from './firebase.js';
import { renderLivingRoom, mountLivingRoom } from './modules/living-room.js';
import { closeAllListeners } from './modules/live-listeners.js';
import { READ_EVENT, flushReads, ownUsage, watchOwnUsage } from './modules/read-meter.js';
import { updateReadMeter } from './modules/read-usage-view.js';
import { accountInfoMarkup, accountSection, presenceLine, studyHistoryMarkup, todayLine, todayStudy } from './modules/account-menu.js';
import { loadPresenceCounts, startPresence } from './modules/presence.js';
import { studyActivityFor } from './modules/study-today.js';
import { withLocalTime } from './modules/study-time.js';
import { ensureFire, showsFire } from './modules/study-fire.js';
import { guardLocked, guardLockedUntil, loadGuard, lockedPageHtml } from './modules/study-guard.js';
import { classBlocked, classLockedPageHtml, classState, loadClassAccess, resetClassAccess } from './modules/class-roster.js';
import { syncCritters } from './modules/critters.js';
import {
  endSession,
  getRootAccount,
  getSession,
  hasParentSession,
  onSessionChanged,
  renderAccountStatus,
  returnToParentAccount,
  switchManagedAccount,
  switchToAccountType,
  takeLoginNotice
} from './modules/auth.js';
import { closeGuestLogin, openGuestLogin } from './modules/guest-login.js';
import { escapeHtml } from './modules/access-policy.js';
import { debugMark } from './modules/debug-timing.js';
import { buildLabel, renderLatestInfo } from './modules/app-info.js';
import { isTauriApp, routeExternalLinks } from './modules/tauri-app.js';
import { startHoverText } from './modules/hover-text.js';
import { siteFooterHtml } from './modules/site-footer.js';
const zaloQrUrl = ''; // bản công khai không kèm mã QR Zalo
if (isTauriApp()) routeExternalLinks();
startHoverText();

// ⌘K / Ctrl+K mở ô Tra cứu khi đã có thanh tab (không chạy ở màn hình đăng nhập).
const toggleSearch = () => import('./modules/search-palette.js').then(({ toggleSearchPalette }) => toggleSearchPalette());
document.addEventListener('keydown', event => {
  if (!(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== 'k') return;
  if (!document.querySelector('[data-vault-search]')) return;
  event.preventDefault();
  toggleSearch();
});

const accountSwitchErrorText = error => {
  const code = String(error?.code || '');
  if (code.startsWith('functions/')) return `Máy chủ chưa chuyển được tài khoản thử nghiệm (${code.replace('functions/', '')}). Thử lại sau ít phút.`;
  return error?.message || 'Không thể chuyển tài khoản.';
};
import { startHiuImportListener } from './modules/hiu-import.js';
import { CURRICULUM_EVENT, ensureCurriculumSeeded, startCourseOrderSync, startCurriculumSync, watchPersonalCourseOrder } from './modules/curriculum-store.js';
import { ACCOUNT_TYPE_LABELS, ACCOUNT_TYPE_ORDER, accountInitial, testAccountName } from './modules/account-display.js';
import {
  createManagedChild,
  renderManagedAccounts,
  subscribeManagedChildren
} from './modules/managed-accounts.js';

// Phòng khách tải sẵn; các trang khác chỉ tải code khi mở lần đầu để trang đầu nhẹ hơn.
const baseRoutes = {
  'living-room': { label: 'Phòng khách', icon: 'home', render: renderLivingRoom, mount: mountLivingRoom },
  library: { label: 'Thư viện', icon: 'book', load: () => import('./modules/library.js').then(({ renderLibrary, mountLibrary }) => ({ render: renderLibrary, mount: mountLibrary })) },
  'study-room': { label: 'Phòng học', icon: 'school', load: () => import('./modules/study-room.js').then(({ renderStudyRoom, mountStudyRoom }) => ({ render: renderStudyRoom, mount: mountStudyRoom })) },
  // Phòng tập: game tính nhẩm, chạy hoàn toàn trên máy (không đọc ghi database).
  practice: { label: 'Phòng tập', icon: 'dumbbell', load: () => import('./modules/practice-room.js').then(({ renderPracticeRoom, mountPracticeRoom }) => ({ render: renderPracticeRoom, mount: mountPracticeRoom })) }
};
const submissionsRoute = { label: 'Đóng góp', icon: 'book', load: () => import('./modules/resource-submissions.js').then(({ renderResourceSubmissions, mountResourceSubmissions }) => ({ render: renderResourceSubmissions, mount: mountResourceSubmissions })) };
const adminRoute = { label: 'Quản trị', icon: 'users', load: () => import('./modules/admin-users.js').then(({ renderAdminUsers, mountAdminUsers }) => ({ render: renderAdminUsers, mount: mountAdminUsers })) };
let navigationTicket = 0;
const app = document.querySelector('#app');
if (isLocalEmulator) document.body.insertAdjacentHTML('afterbegin', '<span class="environment-badge environment-badge-fixed">LOCAL</span>');
let account = getSession();
let managedChildren = [];
let managedOwnerUid = null;
let activeRouteCleanup = null;
let managedCleanup = null;
let accountMenuOpen = false;
// Menu Tài khoản thu gọn: đã bấm dòng tên để hiện các mục chưa, và mục nào đang mở (giữ khi giao diện vẽ lại).
let accountExpanded = false; // bấm dòng tên: hiện phần chuyển loại / thông tin tài khoản
const openAccountSections = new Set();
// Lịch học của tài khoản đang xem (đọc 1 lượt khi mở mục, nhớ 1 phút).
let studyDaysCache = { uid: '', at: 0, days: null };
let historyUid = '';
let closeAccountMenuOutside = null;
let managedNotice = '';
let accountTypeError = '';

function watchManagedChildren() {
  if (!account || managedOwnerUid === account.uid) return;
  managedCleanup?.();
  managedOwnerUid = account.uid;
  managedChildren = [];
  managedCleanup = subscribeManagedChildren(account, children => {
    const before = JSON.stringify(managedChildren);
    managedChildren = children.sort((left, right) => String(left.displayName).localeCompare(String(right.displayName), 'vi'));
    if (JSON.stringify(managedChildren) !== before) renderApp();
  }, () => {});
}

function resetManagedWatch() {
  managedCleanup?.();
  managedCleanup = null;
  managedOwnerUid = null;
  managedChildren = [];
}

// Nhật ký phiên bản tải sau khi trang đã hiện (không nằm trong code lúc mở trang), xong thì điền vào mục Thông tin.
let changelog = null;
function loadChangelog() {
  import('./data/changelog.js').then(({ CHANGELOG }) => {
    changelog = CHANGELOG;
    document.querySelectorAll('[data-build-label]').forEach(node => { node.textContent = buildLabel(changelog); });
    document.querySelectorAll('[data-latest-info]').forEach(node => { node.innerHTML = renderLatestInfo(changelog); });
  }).catch(() => {});
}
const whenIdle = callback => (self.requestIdleCallback ? requestIdleCallback(callback, { timeout: 3000 }) : setTimeout(callback, 1500));

// Mục Thông tin trong hộp đăng nhập của Guest (giống mục Thông tin trong menu tài khoản).
const guestInfoHtml = () => `<p class="account-muted">My Home <span data-build-label>${escapeHtml(buildLabel(changelog || []))}</span></p><div data-latest-info>${changelog ? renderLatestInfo(changelog) : ''}</div>`;
let authChecked = false;

function renderApp() {
  activeRouteCleanup?.(); activeRouteCleanup = null;
  // Thi đấu Phòng tập: người quét QR vào thẳng trang chơi, không cần đăng nhập (practice-battle.js).
  const battleRoom = location.hash.match(/^#battle\/([A-Z0-9]{6})$/)?.[1];
  if (battleRoom) {
    window.onhashchange = renderApp;
    import('./modules/practice-battle.js').then(({ mountBattleJoin }) => mountBattleJoin(app, battleRoom));
    return;
  }
  // 0.7.9 (anh chốt): chưa đăng nhập thì vào thẳng Phòng khách với vai Guest, không còn màn đăng nhập. Chờ Firebase báo phiên xong mới vẽ
  //   (authChecked), để người đã đăng nhập không nháy qua giao diện Guest. Bấm nút Guest trên thanh đầu trang mới hiện hộp đăng nhập.
  if (!authChecked) return;
  const guestVisit = !account;
  if (guestVisit) resetManagedWatch(); else closeGuestLogin();
  if (account && account.status !== 'active') {
    resetManagedWatch();
    app.innerHTML = renderAccountStatus(account);
    document.querySelector('[data-logout]')?.addEventListener('click', endSession);
    return;
  }
  const guestSession = Boolean(account?.isGuestSession);
  if (account && !guestSession) watchManagedChildren();
  const viewingAccount = account || { name: 'Khách', email: '', role: 'guest', status: 'active' };
  const role = guestVisit ? 'guest' : viewingAccount.role;
  document.documentElement.dataset.effectiveRole = role;
  const routes = {
    ...baseRoutes,
    ...(account && !guestSession ? { submissions: submissionsRoute } : {}),
    ...(role === 'admin' ? { admin: adminRoute } : {})
  };
  const safeName = escapeHtml(viewingAccount.name);
  // Loại tài khoản ghi trên nút thanh đầu trang; dưới tên trong menu ghi chức danh, chưa có chức danh thì ghi loại (anh dặn 2026-11-25).
  const typeLabel = escapeHtml(ACCOUNT_TYPE_LABELS[role] || role);
  const safeSubtitle = escapeHtml(String(viewingAccount.title || '').trim()) || typeLabel;
  const initial = escapeHtml(accountInitial(viewingAccount));
  // Admin gốc: danh sách đủ các loại tài khoản để chuyển nhanh (mỗi loại là tài khoản độc lập; Guest là phiên không đăng nhập).
  const rootAccount = getRootAccount();
  const canSwitchTypes = Boolean(account) && rootAccount?.role === 'admin' && rootAccount.status === 'active';
  const typeHint = type => type === 'admin' ? (rootAccount?.name || 'Tài khoản chính') : type === 'guest' ? 'Chỉ xem, không đăng nhập' : testAccountName(rootAccount, type);
  // 2026-11-25 anh dặn: vai trò là một dãy chữ ngang ngay dưới tên (Admin · Mod · Member · User · Guest); rê chuột phóng nhẹ + đổi màu, vai đang ở thì chữ sáng lên.
  const accountTypeSwitcher = canSwitchTypes ? `<div class="role-row" role="group" aria-label="Chuyển loại tài khoản">${ACCOUNT_TYPE_ORDER.map(type => `<button type="button" class="role-row-item${type === role ? ' is-current' : ''}" data-account-type="${type}" title="${escapeHtml(typeHint(type))}"${type === role ? ' aria-current="true"' : ''}>${ACCOUNT_TYPE_LABELS[type]}</button>`).join('')}</div><small class="role-row-message" data-account-type-message role="status"></small>` : '';
  // Admin gốc: tên trên đầu menu là tên anh (vd "Thanh Hoàng"), không theo tài khoản thử đang xem.
  const rootShortName = String(rootAccount?.name || '').replace(/\s*\(.*?\)\s*/g, ' ').trim().split(/\s+/).slice(-2).join(' ');
  const headingName = canSwitchTypes && rootShortName ? escapeHtml(rootShortName) : safeName;
  const managedAccounts = account && !guestSession && !canSwitchTypes ? renderManagedAccounts(account, managedChildren) : '';
  const parentAction = hasParentSession() && !canSwitchTypes ? '<button type="button" class="admin-entry" data-return-parent>Trở về tài khoản cha</button>' : '';
  const submissionAction = guestSession ? '' : '<button type="button" class="admin-entry" data-submission-area>Đóng góp tài liệu</button>';
  const adminAction = role === 'admin' ? '<button type="button" class="admin-entry" data-admin-area>Quản lý người dùng</button>' : '';
  const backupAction = role === 'admin' && canSwitchTypes ? '<button type="button" class="admin-entry" data-backup-area>Sao lưu dữ liệu</button>' : '';
  // Cài đặt Phòng tập ngay trong menu Admin (anh dặn 2026-12-23): mở thẳng danh sách câu đã lưu để sửa / xoá.
  const practiceAction = role === 'admin' ? '<button type="button" class="admin-entry" data-practice-settings-area>Cài đặt Phòng tập</button>' : '';
  // Theo tài khoản Admin gốc, không theo loại tài khoản đang xem (đang ở Member vẫn thấy).
  const obsidianAction = canSwitchTypes && isTauriApp() ? '<button type="button" class="admin-entry" data-obsidian-area>Kho Obsidian</button>' : '';
  // Thanh đầu trang chỉ còn 4 tab, luôn nằm trên cùng (cả máy tính lẫn điện thoại); tab Tài khoản mở cài đặt tài khoản.
  const accountTab = guestVisit
    ? `<button type="button" data-guest-login aria-label="Guest: đăng kí hoặc đăng nhập" aria-haspopup="dialog">${icon('user', 19)}<span>${ACCOUNT_TYPE_LABELS.guest}</span></button>`
    : `<button type="button" data-account-toggle aria-label="Tài khoản ${safeName}" aria-expanded="false">${icon('user', 19)}<span>${typeLabel}</span></button>${account && !guestSession ? (showsFire(role) ? '<span class="study-fire-slot" data-study-fire hidden></span>' : '<span class="read-meter" data-read-meter title="Dữ liệu hôm nay" hidden></span>') : ''}`;
  // Mở menu chỉ thấy tên + loại tài khoản; bấm vào đó mới hiện 3 mục Tài khoản · Lịch sử · Thông tin.
  const hasHistory = Boolean(account && !guestSession && account.uid);
  historyUid = hasHistory ? account.uid : '';
  const accountBody = `${canSwitchTypes ? '' : accountInfoMarkup(viewingAccount)}${managedAccounts}${parentAction}${adminAction}${practiceAction}${backupAction}${obsidianAction}${submissionAction}`;
  const sections = [
    hasHistory ? accountSection('history', 'Lịch sử', 'Đang tải…', '<p class="account-muted">Đang tải…</p>', openAccountSections.has('history')) : '',
    accountSection('info', 'Thông tin', `My Home <span data-build-label>${escapeHtml(buildLabel(changelog || []))}</span><br><span class="presence-lines" data-presence-line>${presenceLine(null)}</span>`, `<div data-latest-info>${changelog ? renderLatestInfo(changelog) : ''}</div>`, openAccountSections.has('info'))
  ].join('');
  const accountPopover = guestVisit ? '' : `<div class="account-popover${accountExpanded ? ' is-expanded' : ''}" data-account-popover hidden><button type="button" class="account-heading" data-account-expand aria-expanded="${accountExpanded}"><span>${initial}</span><div><strong>${headingName}</strong>${canSwitchTypes ? '<small class="role-row-spacer" aria-hidden="true"></small>' : `<small>${safeSubtitle}</small>`}</div><i class="version-chevron" aria-hidden="true">›</i></button>${accountTypeSwitcher}<div class="account-details" data-account-details${accountExpanded ? '' : ' hidden'}>${accountBody}</div><div class="account-sections" data-account-sections>${sections}<button type="button" class="account-logout" data-logout>Rời nhà</button></div></div>`;
  const searchHint = /Mac|iPhone|iPad/.test(navigator.platform) ? 'Tra cứu (⌘K)' : 'Tra cứu (Ctrl+K)';
  const searchTab = `<button type="button" data-vault-search title="${searchHint}" aria-label="${searchHint}">${icon('search', 19)}<span>Tra cứu</span></button>`;
  app.innerHTML = `<header class="app-header">
    <nav aria-label="Điều hướng chính">${Object.entries(baseRoutes).map(([key, route]) => `<button data-route="${key}">${icon(route.icon, 19)}<span>${route.label}</span></button>`).join('')}${searchTab}${accountTab}</nav>${accountPopover}
  </header><main id="page-root"></main>${siteFooterHtml(zaloQrUrl)}`;
  watchOwnUsage(account && !guestSession ? account.uid : '');
  updateReadMeter();
  // Giữ lửa (User, Member): 🔥 kèm số ngày ở chỗ số token. Token vẫn đếm ngầm cho Admin xem ở Quản trị.
  if (account && !guestSession && showsFire(role)) ensureFire(account.uid, role);
  const pageRoot = document.querySelector('#page-root');
  const navigate = async (routeKey, updateHash = true) => {
    const key = routes[routeKey] ? routeKey : 'living-room'; const route = routes[key];
    const ticket = ++navigationTicket;
    document.querySelectorAll('[data-route]').forEach(button => { const active = button.dataset.route === key; button.classList.toggle('active', active); button.setAttribute('aria-current', active ? 'page' : 'false'); });
    activeRouteCleanup?.(); activeRouteCleanup = null;
    // Vi phạm học thẻ lần 4 trong tuần (study-guard.js): khoá 24 giờ, chỉ còn menu tài khoản để đăng xuất.
    if (account && !guestSession && guardLocked(account.uid)) { pageRoot.innerHTML = lockedPageHtml(guardLockedUntil()); return; }
    // Thư viện, Phòng học: User/Member phải được Admin tick thuộc lớp (class-roster.js).
    if ((guestVisit || guestSession) && classBlocked(key, 'guest', false)) {
      pageRoot.innerHTML = classLockedPageHtml(classState('').name);
      if (updateHash) history.replaceState(null, '', `#${key}`);
      return;
    }
    if (account && !guestSession && classBlocked(key, role, classState(account.uid).member)) {
      const cls = classState(account.uid);
      pageRoot.innerHTML = cls.member === null ? '<p class="page route-loading" role="status">Đang mở…</p>' : classLockedPageHtml(cls.name);
      if (cls.member === null) loadClassAccess(account.uid).then(result => { if (ticket !== navigationTicket) return; if (result.member) navigate(key, false); else pageRoot.innerHTML = classLockedPageHtml(result.name); });
      if (updateHash) history.replaceState(null, '', `#${key}`);
      return;
    }
    if (!route.render) {
      pageRoot.innerHTML = '<p class="page route-loading" role="status">Đang mở…</p>';
      try { Object.assign(route, await route.load()); } catch {
        // Thường do vừa phát hành bản mới (file code cũ không còn): tải lại trang để lấy bản mới.
        if (ticket === navigationTicket) pageRoot.innerHTML = '<p class="page route-loading" role="alert">Không mở được trang. <button type="button" class="text-btn" data-reload-page>Tải lại</button></p>';
        return;
      }
      if (ticket !== navigationTicket || !pageRoot.isConnected) return;
    }
    pageRoot.innerHTML = route.render(viewingAccount);
    const cleanup = route.mount(pageRoot, viewingAccount); if (typeof cleanup === 'function') activeRouteCleanup = cleanup;
    if (updateHash) history.replaceState(null, '', `#${key}`); window.scrollTo({ top: 0, behavior: 'instant' });
    // Quà còn hạn: 🐝 bay quanh nút Phòng học, 🦉 quanh nút Thư viện.
    syncCritters(Boolean(account && !guestSession && showsFire(role)));
  };
  document.querySelectorAll('[data-route]').forEach(button => button.addEventListener('click', () => navigate(button.dataset.route)));
  window.onhashchange = () => navigate(location.hash.slice(1), false);
  const toggle = document.querySelector('[data-account-toggle]'); const popover = document.querySelector('[data-account-popover]');
  // Giữ menu tài khoản mở (và thông báo) khi giao diện vẽ lại do danh sách tài khoản con cập nhật.
  const setAccountMenu = open => {
    accountMenuOpen = open;
    if (!open) { managedNotice = ''; accountTypeError = ''; }
    if (!popover) return;
    popover.hidden = !accountMenuOpen;
    toggle?.setAttribute('aria-expanded', String(accountMenuOpen));
    toggle?.classList.toggle('active', accountMenuOpen);
  };
  setAccountMenu(accountMenuOpen);
  const expandButton = document.querySelector('[data-account-expand]');
  const setExpanded = expanded => {
    accountExpanded = expanded;
    popover?.classList.toggle('is-expanded', expanded);
    expandButton?.setAttribute('aria-expanded', String(expanded));
    const details = document.querySelector('[data-account-details]');
    if (details) details.hidden = !expanded;
  };
  expandButton?.addEventListener('click', () => setExpanded(!accountExpanded));
  document.querySelectorAll('[data-account-section]').forEach(section => section.addEventListener('toggle', () => {
    if (section.open) openAccountSections.add(section.dataset.accountSection); else openAccountSections.delete(section.dataset.accountSection);
  }));
  if (accountMenuOpen) { paintHistory(); refreshStudyDays(); paintPresence(); }
  const noticeTarget = document.querySelector('[data-managed-message]');
  if (noticeTarget) noticeTarget.textContent = managedNotice;
  const accountTypeMessage = document.querySelector('[data-account-type-message]');
  if (accountTypeMessage) accountTypeMessage.textContent = accountTypeError;
  toggle?.addEventListener('click', () => { setAccountMenu(!accountMenuOpen); if (accountMenuOpen) { paintHistory(); refreshStudyDays(); paintPresence(); } });
  // Bấm ra ngoài menu tài khoản (hoặc Esc) để đóng.
  if (closeAccountMenuOutside) document.removeEventListener('pointerdown', closeAccountMenuOutside);
  closeAccountMenuOutside = event => { if (accountMenuOpen && popover && !popover.contains(event.target) && !toggle?.contains(event.target)) setAccountMenu(false); };
  document.addEventListener('pointerdown', closeAccountMenuOutside);
  popover?.addEventListener('keydown', event => { if (event.key === 'Escape') { setAccountMenu(false); toggle?.focus(); } });
  document.querySelectorAll('[data-managed-account]').forEach(button => button.addEventListener('click', async () => {
    button.disabled = true;
    try { accountMenuOpen = false; managedNotice = ''; resetManagedWatch(); await switchManagedAccount(button.dataset.managedAccount); history.replaceState(null, '', '#living-room'); } catch (error) { button.disabled = false; button.title = error.message; }
  }));
  document.querySelector('[data-managed-create]')?.addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const message = form.querySelector('[data-managed-message]');
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true; message.textContent = '';
    try {
      const data = new FormData(form);
      await createManagedChild({ role: data.get('role'), displayName: data.get('displayName'), reason: 'Tạo từ My Home' });
      form.reset();
      managedNotice = `Đã tạo tài khoản con “${data.get('displayName')}”.`;
      const liveMessage = document.querySelector('[data-managed-message]');
      if (liveMessage) liveMessage.textContent = managedNotice;
    } catch (error) {
      managedNotice = error.message || 'Không thể tạo tài khoản.';
      const liveMessage = document.querySelector('[data-managed-message]');
      if (liveMessage) liveMessage.textContent = managedNotice;
    }
    finally { submit.disabled = false; }
  });
  document.querySelectorAll('[data-account-type]').forEach(button => button.addEventListener('click', async () => {
    if (button.dataset.accountType === role) return;
    const message = document.querySelector('[data-account-type-message]');
    document.querySelectorAll('[data-account-type]').forEach(item => { item.disabled = true; });
    if (message) message.textContent = `Đang chuyển sang ${ACCOUNT_TYPE_LABELS[button.dataset.accountType]}…`;
    try {
      accountMenuOpen = false; managedNotice = ''; accountTypeError = ''; resetManagedWatch();
      await switchToAccountType(button.dataset.accountType);
      history.replaceState(null, '', `#${location.hash.slice(1) || 'living-room'}`);
    } catch (error) {
      // Giao diện có thể vừa vẽ lại (đóng menu) — mở lại menu và hiện lỗi để Admin biết vì sao chưa chuyển được.
      // Lỗi lưu vào biến vì phiên đăng nhập quay lại Admin có thể vẽ lại giao diện thêm lần nữa.
      accountMenuOpen = true;
      accountTypeError = accountSwitchErrorText(error);
      const popover = document.querySelector('[data-account-popover]');
      if (popover) popover.hidden = false;
      document.querySelector('[data-account-toggle]')?.setAttribute('aria-expanded', 'true');
      document.querySelectorAll('[data-account-type]').forEach(item => { item.disabled = false; });
      const live = document.querySelector('[data-account-type-message]');
      if (live) live.textContent = accountTypeError;
    }
  }));
  document.querySelector('[data-return-parent]')?.addEventListener('click', async event => {
    event.currentTarget.disabled = true;
    try { accountMenuOpen = false; managedNotice = ''; resetManagedWatch(); await returnToParentAccount(); history.replaceState(null, '', '#living-room'); } catch { event.currentTarget.disabled = false; }
  });
  document.querySelector('[data-admin-area]')?.addEventListener('click', () => { setAccountMenu(false); navigate('admin'); });
  document.querySelector('[data-vault-search]')?.addEventListener('click', toggleSearch);
  document.querySelector('[data-obsidian-area]')?.addEventListener('click', () => { setAccountMenu(false); import('./modules/obsidian-dialog.js').then(({ openObsidianDialog }) => openObsidianDialog()); });
  document.querySelector('[data-practice-settings-area]')?.addEventListener('click', () => { setAccountMenu(false); import('./modules/practice-admin.js').then(({ openPracticeAdmin }) => openPracticeAdmin({ topic: 'anatomy', uid: account?.uid || '', openSaved: true })); });
  document.querySelector('[data-backup-area]')?.addEventListener('click', () => { setAccountMenu(false); import('./modules/backup-dialog.js').then(({ openBackupDialog }) => openBackupDialog(getRootAccount())); });
  document.querySelector('[data-submission-area]')?.addEventListener('click', () => { setAccountMenu(false); navigate('submissions'); });
  document.querySelector('[data-guest-login]')?.addEventListener('click', () => openGuestLogin({ infoHtml: guestInfoHtml() }));
  // Vừa bị đăng xuất vì email không phải Gmail (kể cả quay về từ đăng nhập chuyển trang trên iPhone): hiện lại hộp đăng nhập kèm câu báo.
  const notice = guestVisit ? takeLoginNotice() : '';
  if (notice && !document.querySelector('[data-guest-login-dialog]')) openGuestLogin({ notice, infoHtml: guestInfoHtml() });
  // Rời nhà: về thẳng Phòng khách với vai Guest (đặt trang trước khi đăng xuất để lần vẽ lại mở đúng Phòng khách).
  document.querySelector('[data-logout]')?.addEventListener('click', async () => { try { setAccountMenu(false); resetManagedWatch(); history.replaceState(null, '', `${location.pathname}#living-room`); await endSession(); } catch { popover.hidden = true; } });
  navigate(location.hash.slice(1), false);
  if (account && !guestSession && showsFire(role)) loadGuard(account.uid).then(() => { if (guardLocked(account.uid)) navigate(location.hash.slice(1), false); });
}

// ---------- Menu Tài khoản › Lịch sử và Thông tin ----------
function historyActivity(uid) {
  return studyActivityFor(uid) || (studyDaysCache.uid === uid ? withLocalTime(uid, studyDaysCache.days) : null);
}
function paintHistory() {
  const uid = historyUid;
  const summary = document.querySelector('[data-account-section-summary="history"]');
  const body = document.querySelector('[data-account-section-body="history"]');
  if (!uid || !summary || !body) return;
  const activity = historyActivity(uid);
  if (!activity) return;
  const usage = ownUsage();
  summary.textContent = todayLine(todayStudy(activity, usage));
  body.innerHTML = studyHistoryMarkup(activity, usage);
}
async function refreshStudyDays() {
  const uid = historyUid;
  if (!uid || studyActivityFor(uid) || (studyDaysCache.uid === uid && Date.now() - studyDaysCache.at < 60000)) return;
  try {
    const { loadActivity } = await import('./modules/anki-store.js');
    const days = await loadActivity(uid, new Date().getFullYear());
    studyDaysCache = { uid, at: Date.now(), days };
    if (uid === historyUid) paintHistory();
  } catch {
    const summary = document.querySelector('[data-account-section-summary="history"]');
    if (summary && summary.textContent === 'Đang tải…') summary.textContent = 'Chưa tải được lịch sử, mở lại menu để thử lại';
  }
}
async function paintPresence() {
  try {
    const counts = await loadPresenceCounts();
    document.querySelectorAll('[data-presence-line]').forEach(element => { element.textContent = presenceLine(counts); });
  } catch {
    document.querySelectorAll('[data-presence-line]').forEach(element => { element.textContent = 'chưa đếm được người online'; });
  }
}
// Token tăng trong lúc menu đang mở: vẽ lại dòng Lịch sử (không đọc thêm database).
if (typeof window !== 'undefined') window.addEventListener(READ_EVENT, () => { if (accountMenuOpen) paintHistory(); });
// Đếm người online không cần cho lần vẽ đầu: lùi lại sau khi trang đã hiện.
whenIdle(() => setTimeout(startPresence, 3000));

// Font Google tải xong (index.html để media="print" cho khỏi chặn trang) thì áp dụng.
const webFont = document.querySelector('link[data-web-font]');
if (webFont) { const show = () => { webFont.media = 'all'; }; if (webFont.sheet) show(); else webFont.addEventListener('load', show, { once: true }); }
// Nút "Tải lại" trong các thông báo lỗi.
document.addEventListener('click', event => { if (event.target.closest?.('[data-reload-page]')) location.reload(); });

onAppCheckFailure(() => {
  if (document.querySelector('.app-check-notice')) return;
  document.body.insertAdjacentHTML('beforeend', '<p class="app-check-notice" role="alert">Không xác minh được trình duyệt nên chưa tải được dữ liệu. Anh/chị kiểm tra mạng, tắt tiện ích chặn quảng cáo hoặc chặn theo dõi cho trang này rồi <button type="button" class="text-btn" data-reload-page>Tải lại</button></p>');
});
startHiuImportListener();
// Đọc chương trình đào tạo bằng kết nối gốc (luôn tồn tại); vẽ lại Thư viện/Phòng học khi database thay đổi.
// Chạy sau khi trang đã hiện: code có sẵn dữ liệu dựng sẵn nên Phòng khách vẫn hiện bình thường.
whenIdle(() => startCurriculumSync(rootDb));
// Thứ tự học phần: chung (Admin/Mod kéo) cho mọi người; Member thêm thứ tự riêng của mình.
whenIdle(() => startCourseOrderSync(rootDb));
window.addEventListener(CURRICULUM_EVENT, () => {
  const route = location.hash.slice(1);
  if (route === 'library' || route === 'study-room') renderApp();
});
let curriculumSeedChecked = false;
let listenerOwner = account?.uid || '';
onSessionChanged(nextAccount => {
  debugMark('Firebase kiểm tra đăng nhập xong');
  // Đổi tài khoản / đăng xuất: đóng các kênh dữ liệu của tài khoản cũ (kênh giữ suốt phiên, xem live-listeners.js).
  if ((nextAccount?.uid || '') !== listenerOwner) { flushReads(); closeAllListeners(); resetClassAccess(); listenerOwner = nextAccount?.uid || ''; }
  account = nextAccount;
  authChecked = true;
  watchPersonalCourseOrder(rootDb, account?.status === 'active' && account?.role === 'member' ? account.uid : '');
  renderApp();
  // Bảng xếp hạng / lửa (studyProof, 0.7.4): lúc mở app gửi bù phần học còn thiếu (máy rời trang đột ngột, mất mạng).
  if (account?.status === 'active' && ['user', 'member'].includes(account.role)) {
    const uid = account.uid;
    whenIdle(() => import('./modules/study-proof.js').then(module => module.syncStudyProof(uid, { touch: true })).catch(() => {}));
  }
  if (!curriculumSeedChecked && account?.role === 'admin' && account.status === 'active' && !hasParentSession()) {
    curriculumSeedChecked = true;
    ensureCurriculumSeeded(rootDb, account.uid).catch(() => { curriculumSeedChecked = false; });
  }
});
whenIdle(loadChangelog);
