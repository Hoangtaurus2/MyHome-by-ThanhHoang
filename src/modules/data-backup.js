// Sao lưu / khôi phục dữ liệu chung (chỉ Admin gốc): link tài liệu, giảng viên, chương trình học,
// sự kiện lịch chung, danh sách buổi học, bộ thẻ Anki (kèm ảnh), và lịch HIU + tên bài giảng của tài khoản Member thử nghiệm.
// Khôi phục = gộp vào dữ liệu đang có, không xoá gì.
import { collection, doc, getDoc, getDocs, runTransaction, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, firebaseProjectId } from '../firebase.js';
import { updateDriveLinks, updateLecturerProfiles } from './cloud-store.js';
import { findAdminMemberUid } from './lesson-plans.js';
import { findOrCreateTestChild } from './managed-accounts.js';
import { testAccountName } from './account-display.js';
import { isValidCurriculum } from './curriculum-store.js';
import { CURRENT_VERSION } from '../data/changelog.js';
import { deckItemIds, normalizeCard } from './anki-cards.js';
import { BACKUP_FORMAT, BACKUP_KIND, mergeAnkiDecks, mergeEvents, mergeLessons, mergeLinks, mergePlans, mergeProfiles, mergeTitles, summarizeBackup, validateBackup } from './backup-merge.js';

const ref = (...path) => doc(db, ...path);
const read = async (...path) => { const snapshot = await getDoc(ref(...path)); return snapshot.exists() ? snapshot.data() : null; };

export async function exportBackup(rootAccount) {
  const [privatePart, memberPart, curriculum, events, publicPlans, adminPlans] = await Promise.all([
    read('shared', 'libraryPrivate'), read('shared', 'libraryMember'), read('shared', 'curriculum'),
    read('shared', 'calendarEvents'), read('shared', 'lessonPlans'), read('shared', 'lessonPlansAdmin')
  ]);
  const memberUid = rootAccount?.uid ? await findAdminMemberUid(rootAccount.uid, testAccountName(rootAccount, 'member')) : '';
  const [timetable, titles] = memberUid ? await Promise.all([read('users', memberUid, 'timetable', 'hiu'), read('users', memberUid, 'timetable', 'lessonTitles')]) : [null, null];
  const [deckDocs, imageDocs] = await Promise.all([getDocs(collection(db, 'ankiDecks')), getDocs(collection(db, 'ankiImages'))]);
  const ankiDecks = Object.fromEntries(deckDocs.docs.map(item => { const { updatedAt, ...deck } = item.data(); return [item.id, deck]; }));
  const ankiImages = Object.fromEntries(imageDocs.docs.map(item => { const { data, width, height, deckId } = item.data(); return [item.id, { data, width, height, deckId: deckId || '' }]; }));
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
      member: { lessons: timetable?.lessons || [], scrapedAt: timetable?.scrapedAt || '', titles: titles?.titles || {} },
      ankiDecks,
      ankiImages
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
  // Anki: ảnh chỉ thêm khi chưa có; bộ thẻ chỉ ghi khi bản trong file mới hơn (hoặc chưa có).
  const images = Object.entries(data.ankiImages || {}).filter(([id, image]) => /^img_[A-Za-z0-9]+$/.test(id) && /^data:image\/(webp|jpeg|png);base64,/.test(image?.data || ''));
  for (const [id, image] of images) {
    if (await read('ankiImages', id)) continue;
    await setDoc(ref('ankiImages', id), { data: image.data, width: Number(image.width) || 0, height: Number(image.height) || 0, deckId: String(image.deckId || ''), createdBy: rootAccount?.uid || '', createdAt: serverTimestamp() });
  }
  if (images.length) steps.push('Ảnh Anki');
  const incomingDecks = Object.entries(data.ankiDecks || {});
  if (incomingDecks.length) {
    const currentDecks = Object.fromEntries((await getDocs(collection(db, 'ankiDecks'))).docs.map(item => [item.id, item.data()]));
    const toWrite = mergeAnkiDecks(currentDecks, Object.fromEntries(incomingDecks));
    for (const [deckId, deck] of Object.entries(toWrite)) {
      const cards = deck.cards.map(normalizeCard);
      const info = { courseId: deck.courseId, lecturerId: deck.lecturerId, slug: deck.slug, number: Number(deck.number) || 0, date: String(deck.date || ''), title: String(deck.title || ''), status: deck.status === 'published' ? 'published' : 'draft', version: Number(deck.version) || 1 };
      await setDoc(ref('ankiDecks', deckId), { ...info, cards, updatedAt: serverTimestamp(), updatedBy: rootAccount?.uid || '' });
      await setDoc(ref('shared', 'ankiIndex'), { decks: { [deckId]: { ...info, cards: cards.length, itemIds: deckItemIds(cards), updatedAt: new Date().toISOString() } }, updatedAt: serverTimestamp() }, { merge: true });
    }
    steps.push(`Bộ thẻ Anki (${Object.keys(toWrite).length} bộ mới hơn)`);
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
