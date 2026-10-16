// Sao lưu / khôi phục dữ liệu chung (chỉ Admin gốc): link tài liệu, giảng viên, chương trình học,
// sự kiện lịch chung, danh sách buổi học, và lịch HIU + tên bài giảng của tài khoản Member thử nghiệm.
// Khôi phục = gộp vào dữ liệu đang có, không xoá gì.
import { doc, getDoc, runTransaction, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, firebaseProjectId } from '../firebase.js';
import { updateDriveLinks, updateLecturerProfiles } from './cloud-store.js';
import { findAdminMemberUid } from './lesson-plans.js';
import { findOrCreateTestChild } from './managed-accounts.js';
import { testAccountName } from './account-display.js';
import { isValidCurriculum } from './curriculum-store.js';
import { CURRENT_VERSION } from '../data/changelog.js';
import { BACKUP_FORMAT, BACKUP_KIND, mergeEvents, mergeLessons, mergeLinks, mergePlans, mergeProfiles, mergeTitles, summarizeBackup, validateBackup } from './backup-merge.js';

const ref = (...path) => doc(db, ...path);
const read = async (...path) => { const snapshot = await getDoc(ref(...path)); return snapshot.exists() ? snapshot.data() : null; };

export async function exportBackup(rootAccount) {
  const [privatePart, memberPart, curriculum, events, publicPlans, adminPlans] = await Promise.all([
    read('shared', 'libraryPrivate'), read('shared', 'libraryMember'), read('shared', 'curriculum'),
    read('shared', 'calendarEvents'), read('shared', 'lessonPlans'), read('shared', 'lessonPlansAdmin')
  ]);
  const memberUid = rootAccount?.uid ? await findAdminMemberUid(rootAccount.uid, testAccountName(rootAccount, 'member')) : '';
  const [timetable, titles] = memberUid ? await Promise.all([read('users', memberUid, 'timetable', 'hiu'), read('users', memberUid, 'timetable', 'lessonTitles')]) : [null, null];
  return {
    kind: BACKUP_KIND,
    format: BACKUP_FORMAT,
    appVersion: CURRENT_VERSION,
    sourceProject: firebaseProjectId,
    exportedAt: new Date().toISOString(),
    data: {
      library: {
        driveLinks: { ...(privatePart?.driveLinks || {}), ...(memberPart?.driveLinks || {}) },
        lecturerProfiles: privatePart?.lecturerProfiles || {}
      },
      curriculum: curriculum?.semesters ? { semesters: curriculum.semesters, version: curriculum.version || 1 } : null,
      calendarEvents: events?.events || [],
      lessonPlans: publicPlans?.plans || {},
      lessonPlansAdmin: adminPlans?.plans || {},
      member: { lessons: timetable?.lessons || [], scrapedAt: timetable?.scrapedAt || '', titles: titles?.titles || {} }
    }
  };
}

export async function importBackup(rawBackup, rootAccount) {
  const backup = validateBackup(rawBackup);
  const data = backup.data;
  const steps = [];
  if (data.library?.driveLinks) { await updateDriveLinks(links => mergeLinks(links, data.library.driveLinks)); steps.push('Link tài liệu'); }
  if (data.library?.lecturerProfiles) { await updateLecturerProfiles(profiles => mergeProfiles(profiles, data.library.lecturerProfiles)); steps.push('Thông tin giảng viên'); }
  if (data.curriculum && isValidCurriculum(data.curriculum.semesters)) {
    await runTransaction(db, async transaction => {
      const snapshot = await transaction.get(ref('shared', 'curriculum'));
      if (!snapshot.exists()) transaction.set(ref('shared', 'curriculum'), { semesters: data.curriculum.semesters, version: data.curriculum.version || 1, updatedAt: serverTimestamp(), updatedBy: rootAccount?.uid || '' });
    });
    steps.push('Chương trình học (chỉ khi chưa có)');
  }
  if (data.calendarEvents?.length) {
    await runTransaction(db, async transaction => {
      const snapshot = await transaction.get(ref('shared', 'calendarEvents'));
      transaction.set(ref('shared', 'calendarEvents'), { events: mergeEvents(snapshot.data()?.events, data.calendarEvents), updatedAt: serverTimestamp() });
    });
    steps.push('Sự kiện lịch chung');
  }
  for (const [docId, incoming] of [['lessonPlansAdmin', data.lessonPlansAdmin], ['lessonPlans', data.lessonPlans]]) {
    if (!incoming || !Object.keys(incoming).length) continue;
    await runTransaction(db, async transaction => {
      const snapshot = await transaction.get(ref('shared', docId));
      transaction.set(ref('shared', docId), { plans: mergePlans(snapshot.data()?.plans, incoming), updatedAt: serverTimestamp() });
    });
    steps.push(docId === 'lessonPlans' ? 'Danh sách buổi học đã đăng' : 'Danh sách buổi học (bản Admin)');
  }
  const member = data.member;
  if (rootAccount?.uid && (member?.lessons?.length || Object.keys(member?.titles || {}).length)) {
    let memberUid = '';
    try { memberUid = await findOrCreateTestChild(rootAccount.uid, 'member', testAccountName(rootAccount, 'member')); } catch { memberUid = ''; }
    if (!memberUid) steps.push('Bỏ qua lịch HIU và tên bài riêng: bản này chưa tạo được tài khoản Member thử nghiệm');
    if (memberUid && member.lessons?.length) {
      const current = await read('users', memberUid, 'timetable', 'hiu');
      await setDoc(ref('users', memberUid, 'timetable', 'hiu'), { lessons: mergeLessons(current?.lessons, member.lessons), scrapedAt: String(current?.scrapedAt || member.scrapedAt || ''), source: 'student.hiu.vn', updatedAt: serverTimestamp() });
      steps.push('Lịch HIU của Member thử nghiệm');
    }
    if (memberUid && Object.keys(member.titles || {}).length) {
      const current = await read('users', memberUid, 'timetable', 'lessonTitles');
      await setDoc(ref('users', memberUid, 'timetable', 'lessonTitles'), { titles: mergeTitles(current?.titles, member.titles), updatedAt: serverTimestamp() });
      steps.push('Tên bài giảng của Member thử nghiệm');
    }
  }
  return { steps, summary: summarizeBackup(backup) };
}

export { summarizeBackup, validateBackup };
