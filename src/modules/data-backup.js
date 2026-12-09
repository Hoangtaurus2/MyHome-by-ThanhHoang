// Sao lưu / khôi phục dữ liệu chung (chỉ Admin gốc): link tài liệu, giảng viên, chương trình học,
// sự kiện lịch chung, danh sách buổi học, bộ thẻ Anki (kèm ảnh), và của tài khoản Member thử nghiệm: lịch HIU, tên bài giảng,
// buổi có sao, nội dung tự thêm, deadline đã sửa, buổi học đã sửa, ghi chú, tiến độ và lịch học Anki; ghi chú của Admin.
// Khôi phục = gộp vào dữ liệu đang có, không xoá gì.
import { collection, doc, getDoc, getDocs, runTransaction, serverTimestamp, setDoc } from './firestore-metered.js';
import { db, firebaseProjectId } from '../firebase.js';
import { updateDriveLinks, updateLecturerProfiles } from './cloud-store.js';
import { findAdminMemberUid } from './lesson-plans.js';
import { findOrCreateTestChild } from './managed-accounts.js';
import { testAccountName } from './account-display.js';
import { isValidCurriculum } from './curriculum-store.js';
import { CURRENT_VERSION } from '../data/changelog.js';
import { deckItemIds, normalizeCard } from './anki-cards.js';
import { mergeNotes } from './notes-data.js';
import { BACKUP_FORMAT, BACKUP_KIND, mergeAnkiActivity, mergeAnkiDecks, mergeAnkiProgress, mergeCustomItems, mergeDeadlineEdits, mergeEvents, mergeFlags, mergeLessonEdits, mergeLessons, mergeLinks, mergePlans, mergeProfiles, mergeTitles, summarizeBackup, validateBackup } from './backup-merge.js';

const ref = (...path) => doc(db, ...path);
const read = async (...path) => { const snapshot = await getDoc(ref(...path)); return snapshot.exists() ? snapshot.data() : null; };

export async function exportBackup(rootAccount) {
  const [privatePart, memberPart, curriculum, events, publicPlans, adminPlans] = await Promise.all([
    read('shared', 'libraryPrivate'), read('shared', 'libraryMember'), read('shared', 'curriculum'),
    read('shared', 'calendarEvents'), read('shared', 'lessonPlans'), read('shared', 'lessonPlansAdmin')
  ]);
  const memberUid = rootAccount?.uid ? await findAdminMemberUid(rootAccount.uid, testAccountName(rootAccount, 'member')) : '';
  const [timetable, titles, starred, custom, deadlines, lessonEdits] = memberUid ? await Promise.all(['hiu', 'lessonTitles', 'starred', 'custom', 'deadlines', 'lessonEdits'].map(id => read('users', memberUid, 'timetable', id))) : [];
  const [adminNotes, memberNotes] = await Promise.all([rootAccount?.uid ? read('users', rootAccount.uid, 'notes', 'list') : null, memberUid ? read('users', memberUid, 'notes', 'list') : null]);
  const docsOf = async name => memberUid ? Object.fromEntries((await getDocs(collection(db, 'users', memberUid, name))).docs.map(item => [item.id, item.data()])) : {};
  const [progressDocs, activityDocs, cardEditDocs] = await Promise.all([docsOf('ankiProgress'), docsOf('ankiActivity'), docsOf('ankiCardEdits')]);
  const [deckDocs, imageDocs, practiceDocs] = await Promise.all([getDocs(collection(db, 'ankiDecks')), getDocs(collection(db, 'ankiImages')), getDocs(collection(db, 'practiceQuestions'))]);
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
      adminNotes: adminNotes?.items || [],
      curriculum: curriculum?.semesters ? { semesters: curriculum.semesters, version: curriculum.version || 1 } : null,
      calendarEvents: events?.events || [],
      lessonPlans: publicPlans?.plans || {},
      lessonPlansAdmin: adminPlans?.plans || {},
      member: {
        lessons: timetable?.lessons || [], scrapedAt: timetable?.scrapedAt || '', titles: titles?.titles || {},
        starred: starred?.keys || {}, customItems: custom?.items || [], deadlineEdits: deadlines?.edits || {}, lessonEdits: lessonEdits?.edits || {}, notes: memberNotes?.items || [],
        ankiProgress: Object.fromEntries(Object.entries(progressDocs).map(([group, value]) => [group, value.decks || {}])),
        ankiActivity: Object.fromEntries(Object.entries(activityDocs).map(([year, value]) => [year, value.days || {}])),
        ankiCardEdits: Object.fromEntries(Object.entries(cardEditDocs).map(([deckId, value]) => [deckId, value.cards || {}]))
      },
      ankiDecks,
      ankiImages,
      practiceQuestions: Object.fromEntries(practiceDocs.docs.map(item => [item.id, { topic: item.data().topic, card: item.data().card, ...(item.data().title ? { title: item.data().title } : {}), ...(item.data().hidden === true ? { hidden: true } : {}) }]))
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
  // Câu hỏi Phòng tập: chỉ thêm câu chưa có (ảnh của câu đã nhập ở bước Ảnh Anki bên trên).
  const practice = Object.entries(data.practiceQuestions || {}).filter(([id, item]) => /^pq_[A-Za-z0-9]+$/.test(id) && typeof item?.topic === 'string' && item?.card);
  const added = [];
  for (const [id, item] of practice) {
    if (await read('practiceQuestions', id)) continue;
    const value = { topic: item.topic.slice(0, 40), card: normalizeCard(item.card), ...(typeof item.title === 'string' && item.title ? { title: item.title.slice(0, 120) } : {}), ...(item.hidden === true ? { hidden: true } : {}) };
    await setDoc(ref('practiceQuestions', id), { ...value, createdBy: rootAccount?.uid || '', createdAt: serverTimestamp() });
    added.push({ id, ...value });
  }
  if (practice.length) steps.push('Câu hỏi Phòng tập');
  // 0.6.51: câu mới vào gói theo chương, ảnh của câu Phòng tập lên Storage (học không tốn lượt đọc ảnh).
  if (added.length) {
    const { addToPracticePacks, storePracticeImages } = await import('./practice-store.js');
    const used = new Set(added.map(item => (item.card.type === 'mcq' ? item.card.image : item.card.frontImage)).filter(Boolean));
    await storePracticeImages(images.filter(([id]) => used.has(id)).map(([id, image]) => [id, image.data]));
    await addToPracticePacks(added);
    steps.push('Gói câu hỏi Phòng tập');
  }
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
  if (rootAccount?.uid && data.adminNotes?.length) {
    const current = await read('users', rootAccount.uid, 'notes', 'list');
    await setDoc(ref('users', rootAccount.uid, 'notes', 'list'), { items: mergeNotes(current?.items, data.adminNotes), updatedAt: serverTimestamp() });
    steps.push('Ghi chú của Admin');
  }
  const hasMemberData = ['titles', 'starred', 'deadlineEdits', 'lessonEdits', 'ankiProgress', 'ankiActivity', 'ankiCardEdits'].some(key => Object.keys(member?.[key] || {}).length) || member?.lessons?.length || member?.customItems?.length || member?.notes?.length;
  if (rootAccount?.uid && hasMemberData) {
    let memberUid = '';
    try { memberUid = await findOrCreateTestChild(rootAccount.uid, 'member', testAccountName(rootAccount, 'member')); } catch { memberUid = ''; }
    if (!memberUid) steps.push('Bỏ qua dữ liệu của Member: bản này chưa tạo được tài khoản Member thử nghiệm');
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
    if (memberUid && Object.keys(member.starred || {}).length) {
      const current = await read('users', memberUid, 'timetable', 'starred');
      await setDoc(ref('users', memberUid, 'timetable', 'starred'), { keys: mergeFlags(current?.keys, member.starred), updatedAt: serverTimestamp() });
      steps.push('Buổi có sao');
    }
    if (memberUid && member.customItems?.length) {
      const current = await read('users', memberUid, 'timetable', 'custom');
      await setDoc(ref('users', memberUid, 'timetable', 'custom'), { items: mergeCustomItems(current?.items, member.customItems), updatedAt: serverTimestamp() });
      steps.push('Nội dung tự thêm vào lịch');
    }
    if (memberUid && Object.keys(member.deadlineEdits || {}).length) {
      const current = await read('users', memberUid, 'timetable', 'deadlines');
      await setDoc(ref('users', memberUid, 'timetable', 'deadlines'), { edits: mergeDeadlineEdits(current?.edits, member.deadlineEdits), updatedAt: serverTimestamp() });
      steps.push('Deadline đã sửa');
    }
    if (memberUid && Object.keys(member.lessonEdits || {}).length) {
      const current = await read('users', memberUid, 'timetable', 'lessonEdits');
      await setDoc(ref('users', memberUid, 'timetable', 'lessonEdits'), { edits: mergeLessonEdits(current?.edits, member.lessonEdits), updatedAt: serverTimestamp() });
      steps.push('Buổi học đã sửa');
    }
    if (memberUid && member.notes?.length) {
      const current = await read('users', memberUid, 'notes', 'list');
      await setDoc(ref('users', memberUid, 'notes', 'list'), { items: mergeNotes(current?.items, member.notes), updatedAt: serverTimestamp() });
      steps.push('Ghi chú của Member');
    }
    // Thẻ Member tự sửa: gộp theo bộ thẻ, bản trong file thay bản cùng thẻ.
    for (const [deckId, cards] of Object.entries(member.ankiCardEdits || {})) {
      if (!memberUid || !/^[^/]{1,300}$/.test(deckId) || !cards || typeof cards !== 'object') continue;
      await setDoc(ref('users', memberUid, 'ankiCardEdits', deckId), { cards, updatedAt: serverTimestamp() }, { merge: true });
    }
    if (memberUid && Object.keys(member.ankiCardEdits || {}).length) steps.push('Thẻ Anki Member tự sửa');
    // Tiến độ Anki: chỉ ghi các câu trong file đã học nhiều hơn bản đang có (gộp, không xoá).
    for (const [name, field, merge] of [['ankiProgress', 'decks', mergeAnkiProgress], ['ankiActivity', 'days', mergeAnkiActivity]]) {
      const incoming = member[name] || {};
      if (!memberUid || !Object.keys(incoming).length) continue;
      const current = Object.fromEntries(await Promise.all(Object.keys(incoming).map(async id => [id, (await read('users', memberUid, name, id))?.[field] || {}])));
      for (const [id, changes] of Object.entries(merge(current, incoming))) await setDoc(ref('users', memberUid, name, id), { [field]: changes, updatedAt: serverTimestamp() }, { merge: true });
      steps.push(name === 'ankiProgress' ? 'Tiến độ học Anki' : 'Lịch học Anki theo ngày');
    }
  }
  return { steps, summary: summarizeBackup(backup) };
}

export { summarizeBackup, validateBackup };
