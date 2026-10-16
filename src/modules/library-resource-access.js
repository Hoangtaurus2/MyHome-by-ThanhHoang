// Quyền dùng tài nguyên trong Thư viện.
//   Giảng viên: Drive (sources) — thư mục chung của giảng viên.
//   Từng buổi học: Slide, Photo, Audio, Doc, Anki.
//   Guest           : thấy đủ biểu tượng, không dùng được loại nào.
//   User            : chỉ Drive, Slide, Photo.
//   Member/Mod/Admin: dùng tất cả.
// Dữ liệu link được tách tương ứng để Firestore Rules chặn được ở tầng database:
//   shared/libraryPublic  → chỉ link thư mục chung/học phần (không có link giảng viên)  — ai cũng đọc
//   shared/libraryPrivate → mọi link trừ Audio/Docs/Anki                                 — tài khoản active
//   shared/libraryMember  → link Audio/Docs/Anki                                         — Member/Mod/Admin

const RESOURCE_KEY = ':resource:';
const LECTURER_KEY = ':lecturer:';
export const LIBRARY_RESOURCES = ['sources', 'audio', 'docs', 'anki'];
export const SESSION_RESOURCES = ['slide', 'photo', 'audio', 'docs', 'anki'];
export const SESSION_RESOURCE_LABELS = { slide: 'Slide', photo: 'Photo', audio: 'Audio', docs: 'Doc', anki: 'Anki' };
const USER_RESOURCES = ['sources', 'slide', 'photo'];
// Link tài nguyên của một buổi: khoá theo ngày + giờ bắt đầu của buổi (ví dụ 20260922-0730).
export const sessionSlug = item => `${String(item?.date || '').replace(/-/g, '')}-${String(item?.start || '').replace(/\D/g, '')}`;
export const sessionResourceKey = (courseId, lecturerId, item, resource) => `course:${courseId}:lecturer:${lecturerId}:session:${sessionSlug(item)}:resource:${resource}`;
const MEMBER_RESOURCES = ['audio', 'docs', 'anki'];
const FULL_ACCESS_ROLES = ['admin', 'mod', 'member'];

export function isMemberResourceKey(key) {
  const value = String(key || '');
  return value.includes(RESOURCE_KEY) && MEMBER_RESOURCES.some(resource => value.endsWith(`${RESOURCE_KEY}${resource}`));
}

export function isPublicDriveLinkKey(key) {
  const value = String(key || '');
  if (value === 'root:library') return true;
  return value.startsWith('course:') && !value.includes(LECTURER_KEY);
}

export function filterPublicDriveLinks(links = {}) {
  return Object.fromEntries(Object.entries(links).filter(([key]) => isPublicDriveLinkKey(key)));
}

export function splitLibraryLinks(links = {}) {
  const entries = Object.entries(links || {});
  return {
    privateLinks: Object.fromEntries(entries.filter(([key]) => !isMemberResourceKey(key))),
    memberLinks: Object.fromEntries(entries.filter(([key]) => isMemberResourceKey(key)))
  };
}

export function visibleLibraryResources() {
  return [...LIBRARY_RESOURCES];
}

export function canUseLibraryResource(role, resource) {
  if (FULL_ACCESS_ROLES.includes(role)) return true;
  if (role === 'user') return USER_RESOURCES.includes(resource);
  return false;
}

export function resourceDeniedMessage() {
  // Cùng một câu cho mọi loại tài khoản bị chặn (Guest, User).
  return 'Tài nguyên này chỉ hỗ trợ cho Member';
}
