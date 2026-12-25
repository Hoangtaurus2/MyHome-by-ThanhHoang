// Trang Quản trị người dùng (Admin): danh sách tài khoản, đổi vai / trạng thái / chức danh, tặng quà, thống kê từng người.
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
import { GIFTS, GIFT_KEYS, activeGifts, giftCells, giftDaysLeft, giftUntil } from './study-fire.js';
import { shown } from './read-meter.js';
import { currentSemesterLabel } from './drl-events.js';
import { adminReadsMarkup, adminReadsTotals, buildReadRows, clockTime, nextPeriod, sortReadRows } from './read-usage-view.js';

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

// Giờ học của một tài khoản, mỗi mốc một dòng: "Hôm nay: 03:18" / "Tháng này: 06:18" / "Tổng: 06:18" (days gộp mọi năm).
export function studyTimeLine(days, now = new Date()) {
  const totals = studyTotals(days, now);
  return `Hôm nay: ${clockTime(totals.today, 2)}\nTháng này: ${clockTime(totals.month, 2)}\nTổng: ${clockTime(totals.total, 2)}`;
}

// Gộp lịch học mọi năm của một tài khoản: { '2026': { days } } → { ngày: entry }.
export const mergeStudyYears = years => Object.assign({}, ...Object.values(years || {}).map(value => value?.days || {}));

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
    <div class="admin-read-details">
      <div class="admin-filter-bar">
        <label>Tìm kiếm<input type="search" data-admin-filter="query" placeholder="Tên, email, chức danh"></label>
        ${selectFilter('role', 'Vai trò', ROLES)}
      </div>
      <section class="admin-read-usage" data-admin-reads aria-live="polite">Đang tải người dùng…</section>
    </div>
    <div class="admin-dialog-root" data-admin-dialog-root></div>
  </section>`;
}

export function mountAdminUsers(root) {
  let active = true;
  let users = [];
  let grants = [];
  let readsByUid = {};
  let drlByUid = {}; // uid → tổng ĐRL học kì hiện tại (drlScores)
  let openReadUid = '';
  let sortKey = 'time';
  const periods = { time: 'today', data: 'today' }; // mốc đang hiện của cột Thời gian / Dữ liệu
  const readsRoot = root.querySelector('[data-admin-reads]');
  const studyYears = new Map(); // uid → { năm: { days } }: lịch học (giờ ngồi học), nghe trực tiếp nên tự cập nhật
  const giftCache = new Map(); // uid → { bee, owl, books, grad, gold }: quà, đọc 1 lần khi bấm vào tài khoản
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
    const studyToday = users.reduce((sum, user) => sum + studyTotals(mergeStudyYears(studyYears.get(user.uid))).today, 0);
    summary.innerHTML = summaryMarkup(counts, adminReadsTotals(readRows), studyToday);
    const readByUid = Object.fromEntries(readRows.map(row => [row.uid, row]));
    const today = dayOf(Date.now());
    const rows = sortReadRows(visible.map(user => {
      const name = user.displayName || user.email || user.uid;
      // Quà chỉ dành cho User và Member: các vai trò khác để trống cột Quà.
      const gifts = ['user', 'member'].includes(user.role) ? giftCells(giftCache.get(user.uid), today) : [];
      const studyDays = mergeStudyYears(studyYears.get(user.uid));
      const study = studyTotals(studyDays);
      const joined = user.createdAt || null;
      const drl = ['user', 'member'].includes(user.role) ? drlByUid[user.uid] ?? null : null;
      return readByUid[user.uid] ? { ...readByUid[user.uid], name, gifts, study, studyDays, joined, drl, role: user.role || '' } : { uid: user.uid, name, gifts, study, studyDays, joined, drl, email: user.email || '', role: user.role || '', today: 0, month: 0, lastMonth: 0, total: 0, summary: null };
    }), sortKey, periods);
    const userFor = uid => users.find(user => user.uid === uid);
    readsRoot.innerHTML = adminReadsMarkup(rows, { openUid: openReadUid, sortKey, periods, detail: row => { const user = userFor(row.uid); return detailMarkup(user, grants.filter(grant => grant.uid === row.uid), studyYears.has(row.uid) ? studyTimeLine(mergeStudyYears(studyYears.get(row.uid))) : 'Chưa học', readsLine(row),  Boolean(user && actor && canChangeUserRoleOrStatus(actor, user, user))); } });
  };
  // Bấm nút quà: cộng 1 ngày ngay trên màn hình (bấm 1 lần hiện 1, 2 lần hiện 2), rồi mới ghi Firestore; lỗi thì trả lại như cũ.
  const giveGift = async (uid, key, days, revoke = false) => {
    if (!firestore || !GIFTS[key]) return;
    const before = giftCache.get(uid) || {};
    const next = { ...before };
    const value = revoke ? firestore.deleteField() : giftUntil(before[key], dayOf(Date.now()), days);
    if (revoke) delete next[key]; else next[key] = value;
    giftCache.set(uid, next);
    render();
    try {
      await firestore.setDoc(firestore.doc(database, 'users', uid, 'gifts', 'current'), { [key]: value, updatedAt: firestore.serverTimestamp(), by: actor?.uid || '' }, { merge: true });
    } catch {
      if (giftCache.get(uid) === next) { giftCache.set(uid, before); render(); }
    }
  };
  // Cục tẩy: thu hết quà (xoá mọi ngày cuối trong users/{uid}/gifts/current); lỗi thì trả lại như cũ.
  const clearGifts = async uid => {
    if (!firestore) return;
    const before = giftCache.get(uid) || {};
    giftCache.set(uid, {});
    render();
    try {
      await firestore.setDoc(firestore.doc(database, 'users', uid, 'gifts', 'current'), { ...Object.fromEntries(GIFT_KEYS.map(key => [key, firestore.deleteField()])), updatedAt: firestore.serverTimestamp(), by: actor?.uid || '' }, { merge: true });
    } catch { giftCache.set(uid, before); render(); }
  };
  const unsubs = [];
  Promise.all([import('./firestore-metered.js'), import('../firebase.js'), import('./auth.js'), import('./live-listeners.js')]).then(([api, firebase, auth, live]) => {
    if (!active) return;
    firestore = api; database = firebase.db; actor = auth.getSession();
    unsubs.push(
      live.listenQuery('users', firestore.collection(database, 'users'), snapshot => { users = snapshot.docs.map(item => normalizeProfile(item.data())).sort((a, b) => (a.email || '').localeCompare(b.email || '')); render(); }, () => { if (active) readsRoot.textContent = 'Không thể tải danh sách người dùng.'; }),
      live.listenQuery('accessGrants', firestore.collection(database, 'accessGrants'), snapshot => { grants = snapshot.docs.map(item => ({ id: item.id, ...item.data() })); render(); }, () => { grants = []; render(); }),
      // Quà của mọi tài khoản (users/{uid}/gifts/current): 1 lượt đọc mỗi tài khoản có quà, để hiện "🦉 Cú đêm (2)" cạnh tên.
      live.listenQuery('adminGifts', firestore.collectionGroup(database, 'gifts'), snapshot => { snapshot.docs.forEach(item => { const uid = item.ref.parent.parent?.id; if (uid && item.id === 'current') giftCache.set(uid, item.data() || {}); }); render(); }, () => {}),
      // Giờ ngồi học mọi tài khoản (users/{uid}/ankiActivity/{năm}): mở trang đọc 1 lượt mỗi tài khoản·năm, sau đó chỉ đọc lại tài liệu vừa đổi (mỗi bạn ghi ~10 phút/lần khi đang học).
      live.listenQuery('adminStudyTime', firestore.collectionGroup(database, 'ankiActivity'), snapshot => { studyYears.clear(); snapshot.docs.forEach(item => { const uid = item.ref.parent.parent?.id; if (!uid) return; studyYears.set(uid, { ...(studyYears.get(uid) || {}), [item.id]: { days: item.data()?.days || {} } }); }); render(); }, () => {}),
      // ĐRL học kì hiện tại (drlScores, Admin cập nhật khi mở bảng xếp hạng ĐRL ở Sự kiện).
      live.listenQuery('adminDrlScores', firestore.query(firestore.collection(database, 'drlScores'), firestore.where('semester', '==', currentSemesterLabel(dayOf(Date.now())))), snapshot => { drlByUid = Object.fromEntries(snapshot.docs.map(item => [item.id, Number(item.data()?.total) || 0])); render(); }, () => {}),
      live.listenQuery('readUsage', firestore.collection(database, 'readUsage'), snapshot => { readsByUid = Object.fromEntries(snapshot.docs.map(item => [item.id, item.data()])); render(); }, () => { readsByUid = {}; render(); })
    );
  });

  root.addEventListener('input', event => { if (event.target.matches('[data-admin-filter="query"]')) { filters.query = event.target.value; render(); } });
  root.addEventListener('change', event => {
    const inline = event.target.closest('[data-admin-inline]');
    if (inline) { changeUserField(users.find(user => user.uid === inline.dataset.uid), inline.dataset.adminInline, inline.value); return; }
    if (event.target.matches('[data-admin-filter]')) { filters[event.target.dataset.adminFilter] = event.target.value; render(); } });
  root.addEventListener('click', event => {
    const sort = event.target.closest('[data-read-sort]');
    // Bấm Thời gian / Dữ liệu: chuyển mốc Hôm nay → Tháng này → Tổng và sắp theo cột đó.
    if (sort) { sortKey = sort.dataset.readSort; if (periods[sortKey]) periods[sortKey] = nextPeriod(periods[sortKey]); render(); return; }
    // Bấm ô quà (cột Quà hoặc nút trong phần chi tiết): tặng thêm 1 ngày, không mở/đóng hàng.
    const gift = event.target.closest('[data-admin-gift]');
    if (gift) { giveGift(gift.dataset.uid, gift.dataset.adminGift, 1); return; }
    const giftClear = event.target.closest('[data-admin-gift-clear]');
    if (giftClear) { clearGifts(giftClear.dataset.uid); return; }
    const readRow = event.target.closest('[data-read-user]');
    if (readRow) { openReadUid = openReadUid === readRow.dataset.readUser ? '' : readRow.dataset.readUser; render(); return; }
    const addGrant = event.target.closest('[data-admin-add-grant]');
    if (addGrant) openGrantEditor(users.find(user => user.uid === addGrant.dataset.adminAddGrant));
    const revokeGrant = event.target.closest('[data-admin-revoke-grant]');
    if (revokeGrant) openGrantRevoke(grants.find(grant => grant.id === revokeGrant.dataset.adminRevokeGrant));
    if (event.target.closest('[data-admin-close-dialog]')) { dialogRoot.innerHTML = ''; render(); }
  });

  // Đổi một ô (vai trò / trạng thái / chức danh) ngay trong phần chi tiết. Đổi vai trò hoặc trạng thái thì hỏi xác nhận; đổi chức danh lưu luôn.
  function changeUserField(current, field, value) {
    if (!current || !actor) return;
    const next = { role: current.role, status: current.status, accountType: current.accountType, title: accountTitle(current), titleCode: current.titleCode };
    if (field === 'role' && !current.isManaged) next.role = value;
    else if (field === 'status' && !current.isManaged) next.status = value;
    else if (field === 'title') next.title = value;
    next.titleCode = titleCodeFor(next.title, current);
    if (!canChangeUserRoleOrStatus(actor, current, { ...current, ...next })) {
      dialogRoot.innerHTML = '<div class="admin-dialog-backdrop"><section class="admin-dialog" role="alertdialog"><h2>Không thể chỉnh sửa</h2><p>Chính sách bootstrap bảo vệ tài khoản Admin gốc khỏi tự khóa hoặc tự hạ quyền.</p><button type="button" class="primary-btn" data-admin-close-dialog>Đóng</button></section></div>';
      return;
    }
    const failed = () => { dialogRoot.innerHTML = '<div class="admin-dialog-backdrop"><section class="admin-dialog" role="alertdialog"><h2>Chưa lưu được</h2><p>Không thể cập nhật hồ sơ. Vui lòng thử lại.</p><button type="button" class="primary-btn" data-admin-close-dialog>Đóng</button></section></div>'; };
    const save = async button => {
      if (button) button.disabled = true;
      try {
        await firestore.updateDoc(firestore.doc(database, 'users', current.uid), current.isManaged ? buildManagedTitleUpdate(next, firestore.serverTimestamp) : buildAdminUserUpdate(current, next, actor.uid, firestore.serverTimestamp));
        // Hạ khỏi Member hoặc khoá: bỏ luôn khỏi Bảng xếp hạng ĐRL (drlScores), khỏi chờ Admin mở bảng.
        if (leavesDrlRanking(current, next)) firestore.deleteDoc(firestore.doc(database, 'drlScores', current.uid)).catch(() => {});
        dialogRoot.innerHTML = '';
      } catch { failed(); render(); }
    };
    if (!needsConfirmation(current, next)) { save(null); return; }
    dialogRoot.innerHTML = confirmationMarkup(current, next);
    const confirm = dialogRoot.querySelector('[data-admin-confirm-update]');
    confirm.addEventListener('click', () => save(confirm));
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
export function summaryMarkup(counts, reads = null, studyToday = null) {
  const fmt = value => Number(value || 0).toLocaleString('vi-VN');
  const parts = [`<b>${fmt(counts.total)}</b> tài khoản`, ...ROLES.map(role => `${labelValue(role)} <b>${fmt(counts.roles[role])}</b>`),
    ...STATUSES.filter(status => status !== 'active' && counts.statuses[status]).map(status => `<span class="admin-overview-alert">${labelValue(status)} <b>${fmt(counts.statuses[status])}</b></span>`)];
  // 0.5.91: hôm nay cả app học bao lâu (tổng Thời gian) và đọc bao nhiêu (tổng Dữ liệu).
  if (reads) parts.push(`Hôm nay: Thời gian <b>${studyToday ? formatDuration(studyToday) : '—'}</b> · Dữ liệu <b>${fmt(reads.today)}</b> / ${fmt(reads.limit)}`);
  return parts.join(' · ');
}
const inDrlRanking = user => ['user', 'member'].includes(user.role) && user.status === 'active';
export const leavesDrlRanking = (current, next) => inDrlRanking(current) && !inDrlRanking(next);
export const needsConfirmation = (current, next) => current.role !== next.role || current.status !== next.status;
// Bấm thẳng vào Vai trò / Trạng thái / Chức danh để chọn giá trị mới (anh bỏ nút Chỉnh sửa, 2026-11-24). Tài khoản con chỉ đổi chức danh; tài khoản không sửa được thì chỉ hiện chữ.
function inlineSelect(user, field, values, selected, editable, label = labelValue) { if (!editable) return escapeHtml(label(selected) || '—'); return `<select class="admin-inline-select" data-admin-inline="${field}" data-uid="${escapeHtml(user.uid)}" aria-label="${field === 'role' ? 'Vai trò' : field === 'status' ? 'Trạng thái' : 'Chức danh'}">${values.map(value => `<option value="${escapeHtml(value)}" ${value === selected ? 'selected' : ''}>${escapeHtml(label(value) || '— Chưa chọn —')}</option>`).join('')}</select>`; }
// Lượt đọc (đã cộng 20%) của một tài khoản: hôm nay, tháng này, tổng.
export const readsLine = row => { const n = value => shown(value || 0).toLocaleString('vi-VN'); return `Hôm nay: ${n(row?.today)}\nTháng này: ${n(row?.month)}\nTổng: ${n(row?.total)}`; };
function detailMarkup(user, grants, study = '', reads = '', editable = false) { const title = accountTitle(user); const grantList = grants; if (!user) return ''; const lockedRole = !editable || user.isManaged; return `<section class="admin-detail-section"><dl><dt>Vai trò</dt><dd>${inlineSelect(user, 'role', ROLES, user.role, !lockedRole)}</dd><dt>Trạng thái</dt><dd>${inlineSelect(user, 'status', STATUSES, user.status, !lockedRole)}</dd><dt>Chức danh</dt><dd>${inlineSelect(user, 'title', titleChoices(title), title, editable, value => value)}</dd><dt>Thời gian</dt><dd class="admin-lines" data-admin-study>${escapeHtml(study || 'Đang tải…')}</dd><dt>Dữ liệu</dt><dd class="admin-lines">${escapeHtml(reads)}</dd></dl></section>${grantList.length ? `<section class="admin-detail-section"><div class="admin-section-heading"><h3>Quyền theo phạm vi</h3><button type="button" class="outline-btn" data-admin-add-grant="${escapeHtml(user.uid)}">Cấp quyền</button></div><ul class="admin-grants">${grantList.map(grant => `<li><span><strong>${escapeHtml(grant.permission || '')}</strong><small>${escapeHtml(grant.scopeType || '')}: ${escapeHtml(grant.scopeId || '')} · ${escapeHtml(grant.status || '')}</small></span>${grant.status === 'active' ? `<button type="button" data-admin-revoke-grant="${escapeHtml(grant.id)}">Thu hồi</button>` : ''}</li>`).join('')}</ul></section>` : `<button type="button" class="admin-grant-link" data-admin-add-grant="${escapeHtml(user.uid)}">+ Cấp quyền</button>`}`; }
function selectField(name, label, values, selected, locked = false) { return `<label>${label}<select name="${name}"${locked ? ' disabled' : ''}>${values.map(value => `<option value="${value}" ${value === selected ? 'selected' : ''}>${escapeHtml(labelValue(value))}</option>`).join('')}</select></label>`; }
function confirmationMarkup(current, next) { const rows = [['Vai trò', current.role, next.role], ['Trạng thái', current.status, next.status]].filter(([, before, after]) => before !== after); return `<div class="admin-dialog-backdrop"><section class="admin-dialog" role="dialog" aria-modal="true"><header><div><h2>Xác nhận thay đổi</h2><p>${escapeHtml(current.email)}</p></div><button type="button" data-admin-close-dialog aria-label="Đóng">×</button></header><dl class="admin-change-list">${rows.map(([key, before, after]) => `<dt>${key}</dt><dd>${escapeHtml(labelValue(before))} → <strong>${escapeHtml(labelValue(after))}</strong></dd>`).join('')}</dl><p class="admin-dialog-error" data-admin-dialog-error></p><footer><button type="button" class="outline-btn" data-admin-close-dialog>Quay lại</button><button type="button" class="primary-btn" data-admin-confirm-update>Xác nhận</button></footer></section></div>`; }
function grantEditorMarkup(user) { return `<div class="admin-dialog-backdrop"><section class="admin-dialog" role="dialog" aria-modal="true"><header><div><span class="eyebrow">Cấp quyền</span><h2>${escapeHtml(user.email)}</h2></div><button type="button" data-admin-close-dialog aria-label="Đóng">×</button></header><form data-admin-grant-form><div class="admin-form-grid">${selectField('permission', 'Quyền', PERMISSIONS, 'contribute_resources')}${selectField('scopeType', 'Phạm vi', SCOPE_TYPES, 'course')}<label>Mã phạm vi<input name="scopeId" required placeholder="Ví dụ: rh3002"></label><label>Hết hạn<input name="expiresAt" type="datetime-local"></label></div><label>Lý do bắt buộc<textarea name="reason" required></textarea></label><p class="admin-dialog-error" data-admin-dialog-error></p><footer><button type="button" class="outline-btn" data-admin-close-dialog>Hủy</button><button type="submit" class="primary-btn">Cấp grant</button></footer></form></section></div>`; }
function revokeGrantMarkup(grant) { return `<div class="admin-dialog-backdrop"><section class="admin-dialog" role="dialog" aria-modal="true"><header><div><span class="eyebrow">Thu hồi quyền</span><h2>${escapeHtml(grant.permission)}</h2></div><button type="button" data-admin-close-dialog aria-label="Đóng">×</button></header><form data-admin-revoke-form><p>${escapeHtml(grant.scopeType)}: ${escapeHtml(grant.scopeId)}</p><label>Lý do bắt buộc<textarea name="reason" required></textarea></label><p class="admin-dialog-error" data-admin-dialog-error></p><footer><button type="button" class="outline-btn" data-admin-close-dialog>Hủy</button><button type="submit" class="primary-btn">Thu hồi grant</button></footer></form></section></div>`; }
