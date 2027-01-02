// Lớp học (0.7.57): phần bấm của Thư viện và nút Học ngay của Phòng học chỉ mở cho User/Member được Admin tick thuộc lớp (mặc định K25-KP2).
// Tên lớp ở shared/classInfo (Admin bấm vào tên để đổi), danh sách lớp ở classMembers/{uid}. Guest luôn bị chặn; Admin, Mod không bị chặn.
import { escapeHtml } from './access-policy.js';

export const DEFAULT_CLASS_NAME = 'K25-KP2';
// Thư viện (0.7.65), Phòng học (0.7.65): ai cũng vào xem được; người ngoài lớp bị khoá phần bấm (library.js) / không học được (study-room.js).
export const CLASS_ROUTES = [];
export const needsClass = role => ['user', 'member'].includes(role);
export const isGuestRole = role => role === 'guest';
export const classNameOf = info => String(info?.name || '').trim().slice(0, 40) || DEFAULT_CLASS_NAME;
// member: true (thuộc lớp) / false (chưa) / null (đang tải).
export const classBlocked = (route, role, member) => CLASS_ROUTES.includes(route) && (isGuestRole(role) || (needsClass(role) && member !== true));

export const libraryLocked = (role, member) => isGuestRole(role) || (needsClass(role) && member !== true);
export const classLockedMessage = name => `Khu vực nội bộ của lớp ${name}, vui lòng liên hệ Admin nếu bạn có nhu cầu truy cập.`;

export function classLockedPageHtml(name) {
  return `<section class="page guard-locked" role="alert"><div class="panel guard-locked-card"><span class="eyebrow">Lớp ${escapeHtml(name)}</span><h1>Khu vực nội bộ</h1><p>${classLockedMessage(escapeHtml(name))}</p></div></section>`;
}

let state = { uid: '', member: null, name: DEFAULT_CLASS_NAME };
let pending = null;
// Đổi tài khoản: quên kết quả cũ để lần sau đọc lại (Admin vừa tick thì đổi qua lại là thấy).
export const resetClassAccess = () => { state = { uid: '', member: null, name: state.name }; pending = null; };
export const classState = uid => (uid && uid === state.uid ? state : { uid, member: null, name: state.name });

// Đọc 2 tài liệu một lần mỗi phiên: mình có trong lớp không, và tên lớp.
// Đang đổi tài khoản thì lần đọc có thể treo (kết nối cũ đã đóng): chờ tối đa 6 giây, thử lại 1 lần, vẫn không được thì coi như chưa thuộc lớp và không nhớ kết quả.
const TIMEOUT = Symbol('timeout');
const withTimeout = (promise, ms) => Promise.race([promise, new Promise(resolve => setTimeout(() => resolve(TIMEOUT), ms))]);
async function readClass(uid) {
  const [api, firebase] = await Promise.all([import('./firestore-metered.js'), import('../firebase.js')]);
  const read = path => api.getDoc(api.doc(firebase.db, ...path)).catch(() => null);
  return withTimeout(Promise.all([read(['classMembers', uid]), read(['shared', 'classInfo'])]), 6000);
}

export function loadClassAccess(uid) {
  if (!uid) return Promise.resolve(classState(''));
  if (state.uid === uid && state.member !== null) return Promise.resolve(state);
  if (pending?.uid === uid) return pending.promise;
  const promise = (async () => {
    let result = await readClass(uid);
    if (result === TIMEOUT) result = await readClass(uid);
    if (result === TIMEOUT) return { uid, member: false, name: state.name };
    const [mine, info] = result;
    state = { uid, member: Boolean(mine?.exists()), name: classNameOf(info?.exists() ? info.data() : null) };
    return state;
  })().finally(() => { if (pending?.uid === uid) pending = null; });
  pending = { uid, promise };
  return promise;
}
