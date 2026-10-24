// Quyền dùng tài nguyên trong Thư viện.
//   Giảng viên: Drive (sources) — thư mục chung của giảng viên.
//   Từng buổi học: Slide, Photo, Audio, Doc, Anki.
//   Guest           : thấy đủ biểu tượng, không dùng được loại nào.
//   User            : dùng tất cả nhưng chỉ mở thử được 10 link (trial-usage.js).
//   Member/Mod/Admin: dùng tất cả, không giới hạn.
// Dữ liệu link được tách tương ứng để Firestore Rules chặn được ở tầng database:
//   shared/libraryPublic  → chỉ link thư mục chung/học phần (không có link giảng viên)  — ai cũng đọc
//   shared/libraryPrivate → mọi link trừ Audio/Docs/Anki                                 — tài khoản active
//   shared/libraryMember  → link Audio/Docs/Anki                                         — tài khoản active

const RESOURCE_KEY = ':resource:';
const LECTURER_KEY = ':lecturer:';
export const LIBRARY_RESOURCES = ['sources', 'audio', 'docs', 'anki'];
export const SESSION_RESOURCES = ['slide', 'photo', 'audio', 'docs', 'anki'];
export const SESSION_RESOURCE_LABELS = { slide: 'Slide', photo: 'Photo', audio: 'Audio', docs: 'Doc', anki: 'Anki' };
// Link tài nguyên của một buổi: khoá theo ngày + giờ bắt đầu của buổi (ví dụ 20260922-0730).
export const sessionSlug = item => `${String(item?.date || '').replace(/-/g, '')}-${String(item?.start || '').replace(/\D/g, '')}`;
// Một buổi có thể có nhiều bài giảng (mỗi dòng tên bài là một bài), mỗi bài một bộ tài nguyên riêng.
//   Bài đầu tiên (lessonIndex = 0) dùng đúng khoá cũ → link và bộ thẻ đã có vẫn giữ nguyên.
//   Bài thứ 2 trở đi thêm ":lesson:N" (N = 2, 3, …) trước ":resource:" nên phân quyền Audio/Docs/Anki không đổi.
export const lessonSlug = (item, lessonIndex = 0) => lessonIndex > 0 ? `${sessionSlug(item)}-b${lessonIndex + 1}` : sessionSlug(item);
export const sessionResourceKey = (courseId, lecturerId, item, resource, lessonIndex = 0) => `course:${courseId}:lecturer:${lecturerId}:session:${sessionSlug(item)}${lessonIndex > 0 ? `:lesson:${lessonIndex + 1}` : ''}:resource:${resource}`;
const MEMBER_RESOURCES = ['audio', 'docs', 'anki'];
const FULL_ACCESS_ROLES = ['admin', 'mod', 'member', 'user'];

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
  return FULL_ACCESS_ROLES.includes(role);
}

export function resourceDeniedMessage() {
  // Chỉ Guest bị chặn.
  return 'Chức năng này chỉ hỗ trợ tài khoản User, Member';
}
