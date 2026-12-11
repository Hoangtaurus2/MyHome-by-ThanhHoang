// Quyền dùng tài nguyên trong Thư viện.
//   Giảng viên: Drive (sources) — thư mục chung của giảng viên.
//   Từng buổi học: Slide, Photo, Audio, Doc, Anki.
//   Guest           : thấy đủ biểu tượng, không dùng được loại nào (bấm thì báo "Chỉ dành cho Member").
//   User            : chỉ mở Slide, và học Anki (200 thẻ/ngày ở Phòng học); Photo, Drive giảng viên, Audio, Doc báo "chỉ dành cho Member".
//   Member/Mod/Admin: dùng tất cả, không giới hạn.
//   Xem docs/PHAN-QUYEN.md.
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
// Mục của thẻ "Tài liệu:" không có ngày giờ: dùng khoá riêng của mục (muc-1, muc-2, …).
export const sessionSlug = item => item?.slug || `${String(item?.date || '').replace(/-/g, '')}-${String(item?.start || '').replace(/\D/g, '')}`;
// Một buổi có thể có nhiều bài giảng (mỗi dòng tên bài là một bài), mỗi bài một bộ tài nguyên riêng.
//   Bài đầu tiên (lessonIndex = 0) dùng đúng khoá cũ → link và bộ thẻ đã có vẫn giữ nguyên.
//   Bài thứ 2 trở đi thêm ":lesson:N" (N = 2, 3, …) trước ":resource:" nên phân quyền Audio/Docs/Anki không đổi.
export const lessonSlug = (item, lessonIndex = 0) => lessonIndex > 0 ? `${sessionSlug(item)}-b${lessonIndex + 1}` : sessionSlug(item);
export const sessionResourceKey = (courseId, lecturerId, item, resource, lessonIndex = 0) => `course:${courseId}:lecturer:${lecturerId}:session:${sessionSlug(item)}${lessonIndex > 0 ? `:lesson:${lessonIndex + 1}` : ''}:resource:${resource}`;
const MEMBER_RESOURCES = ['audio', 'docs', 'anki'];
const FULL_ACCESS_ROLES = ['admin', 'mod', 'member'];
// User: Slide mở link; Anki chỉ là nút học ở Phòng học (link Anki cũ thì không mở được).
const USER_RESOURCES = ['slide', 'anki'];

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
  return FULL_ACCESS_ROLES.includes(role) || (role === 'user' && USER_RESOURCES.includes(resource));
}

// Mở link Drive (không phải nút học Anki): User chỉ mở được Slide.
export function canOpenLibraryLink(role, resource) {
  return FULL_ACCESS_ROLES.includes(role) || (role === 'user' && resource === 'slide');
}

export function resourceDeniedMessage(role = 'guest') {
  // Guest bấm bất kỳ tài nguyên nào cũng báo "Chỉ dành cho Member" (anh chốt 2026-12-10).
  return role === 'guest' ? 'Chỉ dành cho Member.' : 'Tài nguyên này chỉ dành cho tài khoản Member.';
}
