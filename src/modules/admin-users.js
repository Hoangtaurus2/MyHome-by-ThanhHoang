import {
  canChangeUserRoleOrStatus,
  escapeHtml,
  normalizeProfile,
  PERMISSIONS,
  ROLES,
  SCOPE_TYPES,
  STATUSES,
  TITLE_OPTIONS
} from './access-policy.js';
import { formatDuration } from './account-menu.js';
import { dayOf, studyTotals } from './study-time.js';
import { GIFTS, GIFT_KEYS, activeGifts, giftUntil } from './study-fire.js';
import { adminReadsMarkup, adminReadsTotals, buildReadRows, sortReadRows } from './read-usage-view.js';

const ALL = 'all';
const titleLabels = {
  student: 'Sinh viên', lecturer: 'Giảng viên', contributor: 'Cộng tác viên học liệu',
  moderator: 'Kiểm duyệt viên', administrator: 'Quản trị viên', class_leader: 'Lớp trưởng',
  club_member: 'Thành viên CLB', custom: 'Khác'
};

// Chức danh đang hiện của một tài khoản: chữ đã lưu, rồi tới nhãn của mã; chưa có thì rỗng.
export function accountTitle(user) {
  return user.title || (user.titleCode && user.titleCode !== 'custom' ? labelValue(user.titleCode) : '');
}
// Mã lưu kèm chức danh; chức danh ngoài danh sách (giữ nguyên, không đổi) thì giữ mã cũ.
export function titleCodeFor(title, current) {
  return TITLE_OPTIONS[title] || (title && title === accountTitle(current) ? current.titleCode : 'custom');
}
// Danh sách chọn, đầu tiên là "Chưa chọn"; chức danh đang có mà ngoài danh sách (vd Quản trị viên, Người dùng) vẫn là một lựa chọn để không bị mất.
export function titleChoices(title) {
  const options = ['', ...Object.keys(TITLE_OPTIONS)];
  return options.includes(title) ? options : [...options, title];
}

export function summarizeAdminUsers(users = []) {
  const roles = Object.fromEntries(ROLES.map(role => [role, 0]));
  const statuses = Object.fromEntries(STATUSES.map(status => [status, 0]));
  users.forEach(user => { if (roles[user.role] !== undefined) roles[user.role] += 1; if (statuses[user.status] !== undefined) statuses[user.status] += 1; });
  return { total: users.length, roles, statuses };
}

export function filterAdminUsers(users = [], filters = {}) {
  const query = String(filters.query || '').trim().toLocaleLowerCase('vi');
  return users.filter(user => {
    const profile = normalizeProfile(user);
    const matchesQuery = !query || [profile.displayName, profile.email, accountTitle(profile)].some(value => String(value || '').toLocaleLowerCase('vi').includes(query));
    return matchesQuery
      && (!filters.role || filters.role === ALL || profile.role === filters.role)
      && (!filters.status || filters.status === ALL || profile.status === filters.status)
      && (!filters.accountType || filters.accountType === ALL || profile.accountType === filters.accountType);
  });
}

// Giờ học của một tài khoản: hôm nay và tháng này.
export function studyTimeLine(days, now = new Date()) {
  const totals = studyTotals(days, now);
  return `Hôm nay ${formatDuration(totals.today)} · Tháng này ${formatDuration(totals.month)}`;
}

export function buildAdminUserUpdate(current, next, actorUid, timestamp = () => null) {
  const update = {
    role: next.role,
    status: next.status,
    accountType: next.accountType,
    titleCode: next.titleCode,
    title: String(next.title || '').trim(),
    approvedAt: current.approvedAt ?? null,
    approvedBy: current.approvedBy ?? null,
    lastLoginAt: current.lastLoginAt ?? null,
    lastActiveAt: current.lastActiveAt ?? null,
    schemaVersion: 2,
    updatedAt: timestamp()
  };
  if (current.status === 'pending' && next.status === 'active') {
    update.approvedAt = timestamp();
    update.approvedBy = actorUid;
  }
  return update;
}

// Tài khoản con: chỉ lưu chức danh (firestore.rules từ chối các trường khác).
export function buildManagedTitleUpdate(next, timestamp = () => null) {
  return { titleCode: next.titleCode, title: String(next.title || '').trim(), updatedAt: timestamp() };
}

export function buildGrantId(uid, permission, scopeType, scopeId) {
  return `${uid}_${permission}_${scopeType}_${scopeId}`;
}

export function buildGrantRecord(values, actorUid, timestamp = () => null) {
  return {
    uid: values.uid,
    permission: values.permission,
    scopeType: values.scopeType,
    scopeId: String(values.scopeId || '').trim(),
    status: 'active',
    reason: String(values.reason || '').trim(),
    grantedBy: actorUid,
    grantedAt: timestamp(),
    expiresAt: values.expiresAt || null,
    revokedBy: null,
    revokedAt: null
  };
}

export function buildRevokedGrant(grant, actorUid, reason, timestamp = () => null) {
  return { status: 'revoked', revokedBy: actorUid, revokedAt: timestamp(), reason: String(reason || '').trim() };
}

export function renderAdminUsers() {
  return `<section class="page admin-users">
    <span class="eyebrow admin-eyebrow">Quản trị</span>
    <p class="admin-overview" data-admin-summary aria-live="polite">Đang tải…</p>
    <details class="admin-read-details" open><summary>Thống kê chi tiết</summary>
      <div class="admin-filter-bar">
        <label>Tìm kiếm<input type="search" data-admin-filter="query" placeholder="Tên, email, chức danh"></label>
        ${selectFilter('role', 'Vai trò', ROLES)}
      </div>
      <section class="admin-read-usage" data-admin-reads aria-live="polite">Đang tải người dùng…</section>
    </details>
    <div class="admin-dialog-root" data-admin-dialog-root></div>
  </section>`;
}

export function mountAdminUsers(root) {
  let active = true;
  let users = [];
  let grants = [];
  let readsByUid = {};
  let openReadUid = '';
  let sortKey = 'month';
  const readsRoot = root.querySelector('[data-admin-reads]');
  const studyCache = new Map(); // uid → { at, text }: giờ học, đọc khi bấm vào tài khoản (nhớ 1 phút)
  const giftCache = new Map(); // uid → { bee, owl, books }: quà, đọc 1 lần khi bấm vào tài khoản
  const giftLoading = new Set();
  const filters = { query: '', role: ALL, status: ALL, accountType: ALL };
  let actor = null;
  let firestore = null;
  let database = null;
  const summary = root.querySelector('[data-admin-summary]');
  const dialogRoot = root.querySelector('[data-admin-dialog-root]');

  const render = () => {
    if (!active) return;
    const visible = filterAdminUsers(users, filters);
    const counts = summarizeAdminUsers(users);
    const readRows = buildReadRows(readsByUid, users);
    summary.innerHTML = summaryMarkup(counts, adminReadsTotals(readRows));
    const readByUid = Object.fromEntries(readRows.map(row => [row.uid, row]));
    const rows = sortReadRows(visible.map(user => {
      const name = user.displayName || user.email || user.uid;
      return readByUid[user.uid] ? { ...readByUid[user.uid], name, role: user.role || '' } : { uid: user.uid, name, email: user.email || '', role: user.role || '', today: 0, month: 0, lastMonth: 0, summary: null };
    }), sortKey);
    const userFor = uid => users.find(user => user.uid === uid);
    readsRoot.innerHTML = adminReadsMarkup(rows, { openUid: openReadUid, sortKey, detail: row => detailMarkup(userFor(row.uid), grants.filter(grant => grant.uid === row.uid), studyCache.get(row.uid)?.text, giftCache.get(row.uid) || null) });
    if (openReadUid && userFor(openReadUid)) { loadStudyTime(openReadUid); loadGifts(openReadUid); }
  };
  const loadGifts = async uid => {
    if (!firestore || giftCache.has(uid) || giftLoading.has(uid)) return;
    giftLoading.add(uid);
    try { giftCache.set(uid, (await firestore.getDoc(firestore.doc(database, 'users', uid, 'gifts', 'current'))).data() || {}); }
    catch { giftCache.set(uid, {}); }
    finally { giftLoading.delete(uid); }
    if (active && openReadUid === uid) render();
  };
  const giveGift = async (uid, key, days, revoke = false) => {
    if (!firestore || !GIFTS[key]) return;
    const current = giftCache.get(uid) || {};
    const value = revoke ? firestore.deleteField() : giftUntil(current[key], dayOf(Date.now()), days);
    try {
      await firestore.setDoc(firestore.doc(database, 'users', uid, 'gifts', 'current'), { [key]: value, updatedAt: firestore.serverTimestamp(), by: actor?.uid || '' }, { merge: true });
      const next = { ...current };
      if (revoke) delete next[key]; else next[key] = value;
      giftCache.set(uid, next);
    } catch { /* mạng lỗi hoặc không có quyền: giữ nguyên, Admin bấm lại */ }
    render();
  };
  const loadStudyTime = async uid => {
    if (!firestore || Date.now() - (studyCache.get(uid)?.at || 0) < 60_000) return;
    studyCache.set(uid, { at: Date.now(), text: studyCache.get(uid)?.text });
    let text = 'Chưa tải được';
    try { text = studyTimeLine((await firestore.getDoc(firestore.doc(database, 'users', uid, 'ankiActivity', String(new Date().getFullYear())))).data()?.days); } catch { /* giữ dòng báo lỗi */ }
    studyCache.set(uid, { at: Date.now(), text });
    if (active && openReadUid === uid) { const cell = readsRoot.querySelector('[data-admin-study]'); if (cell) cell.textContent = text; }
  };

  const unsubs = [];
  Promise.all([import('./firestore-metered.js'), import('../firebase.js'), import('./auth.js'), import('./live-listeners.js')]).then(([api, firebase, auth, live]) => {
    if (!active) return;
    firestore = api; database = firebase.db; actor = auth.getSession();
    unsubs.push(
      live.listenQuery('users', firestore.collection(database, 'users'), snapshot => { users = snapshot.docs.map(item => normalizeProfile(item.data())).sort((a, b) => (a.email || '').localeCompare(b.email || '')); render(); }, () => { if (active) readsRoot.textContent = 'Không thể tải danh sách người dùng.'; }),
      live.listenQuery('accessGrants', firestore.collection(database, 'accessGrants'), snapshot => { grants = snapshot.docs.map(item => ({ id: item.id, ...item.data() })); render(); }, () => { grants = []; render(); }),
      live.listenQuery('readUsage', firestore.collection(database, 'readUsage'), snapshot => { readsByUid = Object.fromEntries(snapshot.docs.map(item => [item.id, item.data()])); render(); }, () => { readsByUid = {}; render(); })
    );
  });

  root.addEventListener('input', event => { if (event.target.matches('[data-admin-filter="query"]')) { filters.query = event.target.value; render(); } });
  root.addEventListener('change', event => { if (event.target.matches('[data-admin-filter]')) { filters[event.target.dataset.adminFilter] = event.target.value; render(); } });
  root.addEventListener('click', event => {
    const sort = event.target.closest('[data-read-sort]');
    if (sort) { sortKey = sort.dataset.readSort; render(); return; }
    const readRow = event.target.closest('[data-read-user]');
    if (readRow) { openReadUid = openReadUid === readRow.dataset.readUser ? '' : readRow.dataset.readUser; render(); return; }
    const gift = event.target.closest('[data-admin-gift]');
    if (gift) { giveGift(gift.dataset.uid, gift.dataset.adminGift, 1); return; }
    const giftRevoke = event.target.closest('[data-admin-gift-revoke]');
    if (giftRevoke) { giveGift(giftRevoke.dataset.uid, giftRevoke.dataset.adminGiftRevoke, 0, true); return; }
    const edit = event.target.closest('[data-admin-edit-user]');
    if (edit) openEditor(users.find(user => user.uid === edit.dataset.adminEditUser));
    const addGrant = event.target.closest('[data-admin-add-grant]');
    if (addGrant) openGrantEditor(users.find(user => user.uid === addGrant.dataset.adminAddGrant));
    const revokeGrant = event.target.closest('[data-admin-revoke-grant]');
    if (revokeGrant) openGrantRevoke(grants.find(grant => grant.id === revokeGrant.dataset.adminRevokeGrant));
    if (event.target.closest('[data-admin-close-dialog]')) dialogRoot.innerHTML = '';
  });

  function openEditor(current) {
    if (!current) return;
    const editable = canChangeUserRoleOrStatus(actor, current, current);
    if (!editable) { dialogRoot.innerHTML = '<div class="admin-dialog-backdrop"><section class="admin-dialog" role="alertdialog"><h2>Không thể chỉnh sửa</h2><p>Chính sách bootstrap bảo vệ tài khoản Admin gốc khỏi tự khóa hoặc tự hạ quyền.</p><button type="button" class="primary-btn" data-admin-close-dialog>Đóng</button></section></div>'; return; }
    dialogRoot.innerHTML = editorMarkup(current);
    const form = dialogRoot.querySelector('[data-admin-user-form]');
    form.addEventListener('submit', event => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(form));
      // 0.5.79: chỉ sửa Vai trò, Trạng thái, Chức danh; Loại tài khoản giữ nguyên.
      // Ô bị khoá (tài khoản con) không có trong FormData → giữ vai trò, trạng thái đang có.
      const next = { role: values.role || current.role, status: values.status || current.status, accountType: current.accountType, titleCode: titleCodeFor(values.title, current), title: values.title };
      if (!canChangeUserRoleOrStatus(actor, current, { ...current, ...next })) return;
      const save = async button => {
        button.disabled = true;
        try {
          await firestore.updateDoc(firestore.doc(database, 'users', current.uid), current.isManaged ? buildManagedTitleUpdate(next, firestore.serverTimestamp) : buildAdminUserUpdate(current, next, actor.uid, firestore.serverTimestamp));
          dialogRoot.innerHTML = '';
        } catch { button.disabled = false; dialogRoot.querySelector('[data-admin-dialog-error]').textContent = 'Không thể cập nhật hồ sơ. Vui lòng thử lại.'; }
      };
      // Chỉ hỏi xác nhận khi đổi vai hoặc trạng thái; đổi chức danh thì lưu luôn.
      if (!needsConfirmation(current, next)) { save(form.querySelector('[type="submit"]')); return; }
      dialogRoot.innerHTML = confirmationMarkup(current, next);
      const confirm = dialogRoot.querySelector('[data-admin-confirm-update]');
      confirm.addEventListener('click', () => save(confirm));
    });
  }

  function openGrantEditor(user) {
    if (!user || !actor) return;
    dialogRoot.innerHTML = grantEditorMarkup(user);
    const form = dialogRoot.querySelector('[data-admin-grant-form]');
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(form));
      const scopeId = values.scopeType === 'global' ? 'all' : String(values.scopeId || '').trim();
      const reason = String(values.reason || '').trim();
      if (!scopeId || !reason) return;
      const expiresAt = values.expiresAt ? firestore.Timestamp.fromDate(new Date(values.expiresAt)) : null;
      const record = buildGrantRecord({ ...values, uid: user.uid, scopeId, expiresAt }, actor.uid, firestore.serverTimestamp);
      const id = buildGrantId(user.uid, record.permission, record.scopeType, record.scopeId);
      const submit = form.querySelector('[type="submit"]');
      submit.disabled = true;
      try {
        await firestore.setDoc(firestore.doc(database, 'accessGrants', id), record);
        dialogRoot.innerHTML = '';
      } catch { submit.disabled = false; form.querySelector('[data-admin-dialog-error]').textContent = 'Không thể cấp grant. Vui lòng thử lại.'; }
    });
  }

  function openGrantRevoke(grant) {
    if (!grant || grant.status !== 'active' || !actor) return;
    dialogRoot.innerHTML = revokeGrantMarkup(grant);
    const form = dialogRoot.querySelector('[data-admin-revoke-form]');
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const reason = String(new FormData(form).get('reason') || '').trim();
      if (!reason) return;
      const submit = form.querySelector('[type="submit"]');
      submit.disabled = true;
      try {
        await firestore.updateDoc(firestore.doc(database, 'accessGrants', grant.id), buildRevokedGrant(grant, actor.uid, reason, firestore.serverTimestamp));
        dialogRoot.innerHTML = '';
      } catch { submit.disabled = false; form.querySelector('[data-admin-dialog-error]').textContent = 'Không thể thu hồi grant. Vui lòng thử lại.'; }
    });
  }

  return () => { active = false; unsubs.forEach(unsubscribe => unsubscribe()); };
}

function selectFilter(key, label, values) { return `<label>${label}<select data-admin-filter="${key}"><option value="all">Tất cả</option>${values.map(value => `<option value="${value}">${escapeHtml(labelValue(value))}</option>`).join('')}</select></label>`; }
function labelValue(value) { return titleLabels[value] || ({ admin: 'Admin', mod: 'Mod', member: 'Member', user: 'User', pending: 'Chờ duyệt', active: 'Đang hoạt động', suspended: 'Tạm đình chỉ', disabled: 'Vô hiệu hóa', personal: 'Cá nhân', contributor: 'Đóng góp', staff: 'Nhân sự' }[value] || value); }
// Một dòng tổng quan (0.5.79): số tài khoản theo vai, trạng thái khác "Đang hoạt động" chỉ hiện khi có, và lượt đọc toàn app.
export function summaryMarkup(counts, reads = null) {
  const fmt = value => Number(value || 0).toLocaleString('vi-VN');
  const parts = [`<b>${fmt(counts.total)}</b> tài khoản`, ...ROLES.map(role => `${labelValue(role)} <b>${fmt(counts.roles[role])}</b>`),
    ...STATUSES.filter(status => status !== 'active' && counts.statuses[status]).map(status => `<span class="admin-overview-alert">${labelValue(status)} <b>${fmt(counts.statuses[status])}</b></span>`)];
  if (reads) parts.push(`Hôm nay <b>${fmt(reads.today)}</b> / ${fmt(reads.limit)} lượt đọc · Tháng này <b>${fmt(reads.month)}</b>`);
  return parts.join(' · ');
}
export const needsConfirmation = (current, next) => current.role !== next.role || current.status !== next.status;
// Quà Admin tặng (0.5.86): 🐝 Chăm chỉ +100, 🦉 Cú đêm +200, 📚 Chồng sách +300 thẻ/ngày cho User; mỗi lần bấm nút quà tặng thêm 1 ngày.
export function giftsMarkup(user, gifts, today = dayOf(Date.now())) {
  if (!user || !['user', 'member'].includes(user.role)) return '';
  if (!gifts) return '<section class="admin-detail-section admin-gifts"><h3>Quà</h3><p class="admin-empty">Đang tải…</p></section>';
  const active = activeGifts(gifts, today);
  const label = day => `${day.slice(8, 10)}/${day.slice(5, 7)}`;
  const current = active.length
    ? `<ul class="admin-gift-list">${active.map(gift => `<li><span>${gift.emoji} ${escapeHtml(gift.name)} đến hết ${label(gift.until)}</span><button type="button" class="text-btn" data-admin-gift-revoke="${gift.key}" data-uid="${escapeHtml(user.uid)}">Thu lại</button></li>`).join('')}</ul>`
    : '<p class="admin-empty">Chưa có quà.</p>';
  const buttons = GIFT_KEYS.map(key => `<button type="button" class="outline-btn" data-admin-gift="${key}" data-uid="${escapeHtml(user.uid)}">${GIFTS[key].emoji} ${escapeHtml(GIFTS[key].name)} (+${GIFTS[key].bonus})</button>`).join('');
  return `<section class="admin-detail-section admin-gifts"><h3>Quà</h3>${current}<div class="admin-gift-row">${buttons}</div><p class="admin-empty">Mỗi lần bấm tặng thêm 1 ngày.</p></section>`;
}

function detailMarkup(user, grants, study = '', gifts = null) { const title = accountTitle(user); const grantList = grants; if (!user) return ''; return `<section class="admin-detail-section"><div class="admin-row-actions"><button class="outline-btn" type="button" data-admin-edit-user="${escapeHtml(user.uid)}">Chỉnh sửa</button></div><dl><dt>Vai trò</dt><dd>${escapeHtml(labelValue(user.role))}</dd><dt>Trạng thái</dt><dd>${escapeHtml(labelValue(user.status))}</dd>${title ? `<dt>Chức danh</dt><dd>${escapeHtml(title)}</dd>` : ''}<dt>Giờ học</dt><dd data-admin-study>${escapeHtml(study || 'Đang tải…')}</dd></dl></section>${giftsMarkup(user, gifts)}${grantList.length ? `<section class="admin-detail-section"><div class="admin-section-heading"><h3>Quyền theo phạm vi</h3><button type="button" class="outline-btn" data-admin-add-grant="${escapeHtml(user.uid)}">Cấp quyền</button></div><ul class="admin-grants">${grantList.map(grant => `<li><span><strong>${escapeHtml(grant.permission || '')}</strong><small>${escapeHtml(grant.scopeType || '')}: ${escapeHtml(grant.scopeId || '')} · ${escapeHtml(grant.status || '')}</small></span>${grant.status === 'active' ? `<button type="button" data-admin-revoke-grant="${escapeHtml(grant.id)}">Thu hồi</button>` : ''}</li>`).join('')}</ul></section>` : `<button type="button" class="admin-grant-link" data-admin-add-grant="${escapeHtml(user.uid)}">+ Cấp quyền</button>`}`; }
function editorMarkup(user) { return `<div class="admin-dialog-backdrop"><section class="admin-dialog" role="dialog" aria-modal="true" aria-labelledby="admin-edit-title"><header><div><h2 id="admin-edit-title">${escapeHtml(user.email)}</h2></div><button type="button" data-admin-close-dialog aria-label="Đóng">×</button></header><form data-admin-user-form><div class="admin-form-grid">${selectField('role', 'Vai trò', ROLES, user.role, user.isManaged)}${selectField('status', 'Trạng thái', STATUSES, user.status, user.isManaged)}<label>Chức danh<select name="title">${titleChoices(accountTitle(user)).map(title => `<option value="${escapeHtml(title)}" ${title === accountTitle(user) ? 'selected' : ''}>${escapeHtml(title || '— Chưa chọn —')}</option>`).join('')}</select></label></div>${user.isManaged ? '<p class="admin-dialog-note">Tài khoản con: ở đây chỉ đổi được chức danh.</p>' : ''}<p class="admin-dialog-error" data-admin-dialog-error></p><footer><button type="button" class="outline-btn" data-admin-close-dialog>Hủy</button><button type="submit" class="primary-btn">Lưu</button></footer></form></section></div>`; }
function selectField(name, label, values, selected, locked = false) { return `<label>${label}<select name="${name}"${locked ? ' disabled' : ''}>${values.map(value => `<option value="${value}" ${value === selected ? 'selected' : ''}>${escapeHtml(labelValue(value))}</option>`).join('')}</select></label>`; }
function confirmationMarkup(current, next) { const rows = [['Vai trò', current.role, next.role], ['Trạng thái', current.status, next.status]].filter(([, before, after]) => before !== after); return `<div class="admin-dialog-backdrop"><section class="admin-dialog" role="dialog" aria-modal="true"><header><div><h2>Xác nhận thay đổi</h2><p>${escapeHtml(current.email)}</p></div><button type="button" data-admin-close-dialog aria-label="Đóng">×</button></header><dl class="admin-change-list">${rows.map(([key, before, after]) => `<dt>${key}</dt><dd>${escapeHtml(labelValue(before))} → <strong>${escapeHtml(labelValue(after))}</strong></dd>`).join('')}</dl><p class="admin-dialog-error" data-admin-dialog-error></p><footer><button type="button" class="outline-btn" data-admin-close-dialog>Quay lại</button><button type="button" class="primary-btn" data-admin-confirm-update>Xác nhận</button></footer></section></div>`; }
function grantEditorMarkup(user) { return `<div class="admin-dialog-backdrop"><section class="admin-dialog" role="dialog" aria-modal="true"><header><div><span class="eyebrow">Cấp quyền</span><h2>${escapeHtml(user.email)}</h2></div><button type="button" data-admin-close-dialog aria-label="Đóng">×</button></header><form data-admin-grant-form><div class="admin-form-grid">${selectField('permission', 'Quyền', PERMISSIONS, 'contribute_resources')}${selectField('scopeType', 'Phạm vi', SCOPE_TYPES, 'course')}<label>Mã phạm vi<input name="scopeId" required placeholder="Ví dụ: rh3002"></label><label>Hết hạn<input name="expiresAt" type="datetime-local"></label></div><label>Lý do bắt buộc<textarea name="reason" required></textarea></label><p class="admin-dialog-error" data-admin-dialog-error></p><footer><button type="button" class="outline-btn" data-admin-close-dialog>Hủy</button><button type="submit" class="primary-btn">Cấp grant</button></footer></form></section></div>`; }
function revokeGrantMarkup(grant) { return `<div class="admin-dialog-backdrop"><section class="admin-dialog" role="dialog" aria-modal="true"><header><div><span class="eyebrow">Thu hồi quyền</span><h2>${escapeHtml(grant.permission)}</h2></div><button type="button" data-admin-close-dialog aria-label="Đóng">×</button></header><form data-admin-revoke-form><p>${escapeHtml(grant.scopeType)}: ${escapeHtml(grant.scopeId)}</p><label>Lý do bắt buộc<textarea name="reason" required></textarea></label><p class="admin-dialog-error" data-admin-dialog-error></p><footer><button type="button" class="outline-btn" data-admin-close-dialog>Hủy</button><button type="submit" class="primary-btn">Thu hồi grant</button></footer></form></section></div>`; }
