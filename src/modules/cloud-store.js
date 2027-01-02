import { doc, runTransaction } from './firestore-metered.js';
import { listenDoc } from './live-listeners.js';
import { db } from '../firebase.js';
import { canUseLibraryResource, filterPublicDriveLinks, splitLibraryLinks } from './library-resource-access.js';

// Tạo ref mỗi lần dùng để luôn đi theo phiên đang hoạt động (tài khoản con / Guest có database riêng).
// Link được chia ba tài liệu theo quyền (xem library-resource-access.js):
//   libraryPublic  — Guest;  libraryPrivate, libraryMember — mọi tài khoản active (User mở thử giới hạn số link).
const legacyLibraryRef = () => doc(db, 'shared', 'library');
const publicLibraryRef = () => doc(db, 'shared', 'libraryPublic');
const privateLibraryRef = () => doc(db, 'shared', 'libraryPrivate');
const memberLibraryRef = () => doc(db, 'shared', 'libraryMember');
const DRIVE_LINKS_KEY = 'myhome-drive-links';
const LECTURER_PROFILES_KEY = 'myhome-lecturer-profiles';
// v3: tách link Audio/Docs/Anki sang libraryMember.
// v4: thêm linkedKeys (chỉ tên khoá, không có URL) để mọi tài khoản biết tài nguyên nào đã có link.
// v5: libraryPublic có tên giảng viên/tài liệu (không số điện thoại, email) để người ngoài lớp thấy đúng tên.
const MIGRATION_VERSION = 5;

const emptyLibrary = () => ({ driveLinks: {}, lecturerProfiles: {}, linkedKeys: [], migrationVersion: 0 });
const linkedKeysOf = links => Object.keys(links || {}).filter(key => links[key]).sort();
const readLocalObject = key => {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
};
const normalizeLibrary = value => ({
  driveLinks: value?.driveLinks && typeof value.driveLinks === 'object' ? value.driveLinks : {},
  lecturerProfiles: value?.lecturerProfiles && typeof value.lecturerProfiles === 'object' ? value.lecturerProfiles : {},
  linkedKeys: Array.isArray(value?.linkedKeys) ? value.linkedKeys.filter(key => typeof key === 'string') : [],
  migrationVersion: Number(value?.migrationVersion) || 0
});
const readLibrary = snapshot => (snapshot.exists() ? normalizeLibrary(snapshot.data()) : emptyLibrary());
const mergeLibraries = (privatePart, memberPart) => ({
  driveLinks: { ...privatePart.driveLinks, ...memberPart.driveLinks },
  lecturerProfiles: privatePart.lecturerProfiles,
  linkedKeys: privatePart.linkedKeys,
  migrationVersion: privatePart.migrationVersion
});
// Chỉ giữ tên (và dấu giảng viên tự thêm) của từng giảng viên, bỏ số điện thoại, email.
export const publicLecturerNames = profiles => Object.fromEntries(Object.entries(profiles || {}).map(([courseId, lecturers]) => [
  courseId,
  Object.fromEntries(Object.entries(lecturers || {}).filter(([, item]) => item?.name).map(([id, item]) => [id, { id, name: item.name, ...(item.custom ? { custom: true } : {}) }]))
]));
const publicLibrary = value => ({
  driveLinks: filterPublicDriveLinks(value.driveLinks),
  lecturerProfiles: publicLecturerNames(value.lecturerProfiles),
  linkedKeys: linkedKeysOf(value.driveLinks),
  migrationVersion: MIGRATION_VERSION
});

function writeSplitLibrary(transaction, full) {
  const { privateLinks, memberLinks } = splitLibraryLinks(full.driveLinks);
  transaction.set(privateLibraryRef(), { driveLinks: privateLinks, lecturerProfiles: full.lecturerProfiles, linkedKeys: linkedKeysOf(full.driveLinks), migrationVersion: MIGRATION_VERSION });
  transaction.set(memberLibraryRef(), { driveLinks: memberLinks, migrationVersion: MIGRATION_VERSION });
  transaction.set(publicLibraryRef(), publicLibrary(full));
}

export function subscribeSharedLibrary(role, onChange, onError) {
  if (role === 'guest') return listenDoc(publicLibraryRef(), snapshot => onChange(readLibrary(snapshot)), onError);
  if (!canUseLibraryResource(role, 'audio')) return listenDoc(privateLibraryRef(), snapshot => onChange(readLibrary(snapshot)), onError);
  let privatePart = null;
  let memberPart = null;
  // Chỉ báo khi đã có đủ cả hai phần, để không hiện thiếu link Audio/Docs/Anki trong chốc lát.
  const emit = () => { if (privatePart && memberPart) onChange(mergeLibraries(privatePart, memberPart)); };
  const stopPrivate = listenDoc(privateLibraryRef(), snapshot => { privatePart = readLibrary(snapshot); emit(); }, onError);
  const stopMember = listenDoc(memberLibraryRef(), snapshot => { memberPart = readLibrary(snapshot); emit(); }, onError);
  return () => { stopPrivate(); stopMember(); };
}

// Chỉ thông tin giảng viên (Phòng học dùng để đặt tên + vị trí bộ thẻ giống Thư viện).
// Người ngoài lớp không đọc được libraryPrivate: chuyển sang tên giảng viên trong libraryPublic.
export function subscribeLecturerProfiles(onChange, onError, { guest = false } = {}) {
  if (guest) return listenDoc(publicLibraryRef(), snapshot => onChange(readLibrary(snapshot).lecturerProfiles), onError);
  let stopPublic = null;
  const stopPrivate = listenDoc(privateLibraryRef(), snapshot => onChange(readLibrary(snapshot).lecturerProfiles), error => {
    if (stopPublic) return;
    stopPublic = listenDoc(publicLibraryRef(), snapshot => onChange(readLibrary(snapshot).lecturerProfiles), onError);
    if (error?.code !== 'permission-denied') onError?.(error);
  });
  return () => { stopPrivate(); stopPublic?.(); };
}

async function updateField(field, transform) {
  return runTransaction(db, async transaction => {
    const [privateSnapshot, memberSnapshot] = await Promise.all([transaction.get(privateLibraryRef()), transaction.get(memberLibraryRef())]);
    const current = mergeLibraries(readLibrary(privateSnapshot), readLibrary(memberSnapshot));
    const next = { ...current, [field]: transform({ ...current[field] }), migrationVersion: MIGRATION_VERSION };
    next.linkedKeys = linkedKeysOf(next.driveLinks);
    writeSplitLibrary(transaction, next);
    return next;
  });
}

export const updateDriveLinks = transform => updateField('driveLinks', transform);
export const updateLecturerProfiles = transform => updateField('lecturerProfiles', transform);

export async function migrateLocalLibraryIfEmpty(isAdmin = false) {
  if (!isAdmin) return emptyLibrary();
  return runTransaction(db, async transaction => {
    const [privateSnapshot, memberSnapshot, legacySnapshot] = await Promise.all([
      transaction.get(privateLibraryRef()),
      transaction.get(memberLibraryRef()),
      transaction.get(legacyLibraryRef())
    ]);
    const currentPrivate = readLibrary(privateSnapshot);
    const currentMember = readLibrary(memberSnapshot);
    if (currentPrivate.migrationVersion >= MIGRATION_VERSION) return mergeLibraries(currentPrivate, currentMember);
    const legacy = readLibrary(legacySnapshot);
    // v2 → v3: libraryPrivate đang chứa đủ mọi link; tách Audio/Docs/Anki sang libraryMember.
    const fromV2 = privateSnapshot.exists() && currentPrivate.migrationVersion >= 2;
    const migrated = {
      driveLinks: fromV2 ? { ...currentPrivate.driveLinks, ...currentMember.driveLinks } : legacySnapshot.exists() ? legacy.driveLinks : readLocalObject(DRIVE_LINKS_KEY),
      lecturerProfiles: fromV2 ? currentPrivate.lecturerProfiles : legacySnapshot.exists() ? legacy.lecturerProfiles : readLocalObject(LECTURER_PROFILES_KEY),
      migrationVersion: MIGRATION_VERSION
    };
    migrated.linkedKeys = linkedKeysOf(migrated.driveLinks);
    writeSplitLibrary(transaction, migrated);
    return migrated;
  });
}
