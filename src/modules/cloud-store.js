import { doc, onSnapshot, runTransaction } from 'firebase/firestore';
import { db } from '../firebase.js';

const libraryRef = doc(db, 'shared', 'library');
const DRIVE_LINKS_KEY = 'myhome-drive-links';
const LECTURER_PROFILES_KEY = 'myhome-lecturer-profiles';
const MIGRATION_VERSION = 1;

const emptyLibrary = () => ({ driveLinks: {}, lecturerProfiles: {}, migrationVersion: 0 });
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
  migrationVersion: Number(value?.migrationVersion) || 0
});

export function subscribeSharedLibrary(onChange, onError) {
  return onSnapshot(libraryRef, snapshot => onChange(snapshot.exists() ? normalizeLibrary(snapshot.data()) : emptyLibrary()), onError);
}

async function updateField(field, transform) {
  return runTransaction(db, async transaction => {
    const snapshot = await transaction.get(libraryRef);
    const current = snapshot.exists() ? normalizeLibrary(snapshot.data()) : emptyLibrary();
    const next = { ...current, [field]: transform({ ...current[field] }) };
    transaction.set(libraryRef, next);
    return next;
  });
}

export const updateDriveLinks = transform => updateField('driveLinks', transform);
export const updateLecturerProfiles = transform => updateField('lecturerProfiles', transform);

export async function migrateLocalLibraryIfEmpty(isAdmin = false) {
  if (!isAdmin) return emptyLibrary();
  return runTransaction(db, async transaction => {
    const snapshot = await transaction.get(libraryRef);
    const cloud = snapshot.exists() ? normalizeLibrary(snapshot.data()) : emptyLibrary();
    if (cloud.migrationVersion >= MIGRATION_VERSION) return cloud;
    const migrated = {
      driveLinks: snapshot.exists() ? cloud.driveLinks : readLocalObject(DRIVE_LINKS_KEY),
      lecturerProfiles: snapshot.exists() ? cloud.lecturerProfiles : readLocalObject(LECTURER_PROFILES_KEY),
      migrationVersion: MIGRATION_VERSION
    };
    transaction.set(libraryRef, migrated);
    return migrated;
  });
}
