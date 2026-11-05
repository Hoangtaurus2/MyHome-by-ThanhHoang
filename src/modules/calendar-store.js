// Lưu trữ lịch trên Firestore.
//   shared/calendarEvents          — sự kiện lịch chung do Admin thêm (ai cũng đọc được).
//   users/{uid}/timetable/hiu      — lịch riêng HIU của chính tài khoản (chỉ chủ tài khoản và Admin đọc).
//   users/{uid}/timetable/lessonTitles — tên bài giảng từng buổi do chính tài khoản ghi (tách riêng để cập nhật lịch không xoá mất).
//   users/{uid}/timetable/starred | custom | deadlines | lessonEdits — buổi có sao, nội dung tự thêm, deadline đã sửa, buổi học đã sửa.
import { deleteField, doc, runTransaction, serverTimestamp, setDoc } from './firestore-metered.js';
import { listenDoc } from './live-listeners.js';
import { db } from '../firebase.js';
import { cleanLessonTitle } from './library-link.js';

const commonEventsRef = () => doc(db, 'shared', 'calendarEvents');
const personalTimetableRef = uid => doc(db, 'users', uid, 'timetable', 'hiu');
const lessonTitlesRef = uid => doc(db, 'users', uid, 'timetable', 'lessonTitles');
const starredRef = uid => doc(db, 'users', uid, 'timetable', 'starred');
const customItemsRef = uid => doc(db, 'users', uid, 'timetable', 'custom');
const deadlineEditsRef = uid => doc(db, 'users', uid, 'timetable', 'deadlines');
const lessonEditsRef = uid => doc(db, 'users', uid, 'timetable', 'lessonEdits');
const MAX_CUSTOM_ITEMS = 500;
const MAX_COMMON_EVENTS = 500;

const cleanEvents = value => (Array.isArray(value) ? value : []).filter(item => item && /^\d{4}-\d{2}-\d{2}$/.test(item.date) && item.title);

export function subscribeCommonEvents(onChange, onError) {
  return listenDoc(commonEventsRef(), snapshot => onChange(cleanEvents(snapshot.data()?.events)), onError);
}

export async function addCommonEvent({ date, title }, actorUid) {
  const name = String(title || '').trim().slice(0, 120);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !name) throw new Error('Cần chọn ngày và nhập tên sự kiện.');
  return runTransaction(db, async transaction => {
    const snapshot = await transaction.get(commonEventsRef());
    const events = cleanEvents(snapshot.data()?.events);
    if (events.length >= MAX_COMMON_EVENTS) throw new Error('Lịch chung đã đủ số sự kiện tối đa.');
    const next = [...events, { id: crypto.randomUUID(), date, title: name, createdBy: actorUid || '' }]
      .sort((a, b) => a.date.localeCompare(b.date));
    transaction.set(commonEventsRef(), { events: next, updatedAt: serverTimestamp() });
    return next;
  });
}

export async function removeCommonEvent(eventId) {
  return runTransaction(db, async transaction => {
    const snapshot = await transaction.get(commonEventsRef());
    const next = cleanEvents(snapshot.data()?.events).filter(item => item.id !== eventId);
    transaction.set(commonEventsRef(), { events: next, updatedAt: serverTimestamp() });
    return next;
  });
}

export function subscribePersonalTimetable(uid, onChange, onError) {
  return listenDoc(personalTimetableRef(uid), snapshot => onChange(snapshot.exists() ? snapshot.data() : null), onError);
}

export async function savePersonalTimetable(uid, lessons, scrapedAt = '') {
  await setDoc(personalTimetableRef(uid), { lessons, scrapedAt: String(scrapedAt || ''), source: 'student.hiu.vn', updatedAt: serverTimestamp() });
}

export function subscribeLessonTitles(uid, onChange, onError) {
  return listenDoc(lessonTitlesRef(uid), snapshot => onChange({ ...(snapshot.data()?.titles || {}) }), onError);
}

export async function saveLessonTitle(uid, key, title) {
  const value = cleanLessonTitle(title);
  await setDoc(lessonTitlesRef(uid), { titles: { [key]: value || deleteField() }, updatedAt: serverTimestamp() }, { merge: true });
  return value;
}

// Buổi học được đánh dấu sao (ngày quan trọng) của chính tài khoản.
export function subscribeStarredLessons(uid, onChange, onError) {
  return listenDoc(starredRef(uid), snapshot => onChange({ ...(snapshot.data()?.keys || {}) }), onError);
}

export async function setLessonStarred(uid, key, starred) {
  await setDoc(starredRef(uid), { keys: { [key]: starred ? true : deleteField() }, updatedAt: serverTimestamp() }, { merge: true });
}

// Nội dung tự thêm vào lịch (học thêm, tăng tiết, sự kiện…) của chính tài khoản — tách riêng nên cập nhật TKB không xoá mất.
const cleanText = (value, max) => String(value || '').trim().slice(0, max);
const cleanCustomItem = item => ({
  id: cleanText(item.id, 60) || crypto.randomUUID(),
  date: /^\d{4}-\d{2}-\d{2}$/.test(item.date) ? item.date : '',
  start: /^\d{2}:\d{2}$/.test(item.start) ? item.start : '',
  end: /^\d{2}:\d{2}$/.test(item.end) ? item.end : '',
  subject: cleanText(item.subject, 120),
  type: ['extra', 'makeup', 'event', 'theory', 'practical', 'online', 'exam'].includes(item.type) ? item.type : 'extra',
  room: cleanText(item.room, 80),
  teacher: cleanText(item.teacher, 80),
  note: cleanText(item.note, 600)
});

export function subscribeCustomItems(uid, onChange, onError) {
  return listenDoc(customItemsRef(uid), snapshot => onChange((Array.isArray(snapshot.data()?.items) ? snapshot.data().items : []).map(item => ({ ...item, custom: true }))), onError);
}

export async function saveCustomItem(uid, item) {
  const value = cleanCustomItem(item);
  if (!value.date || !value.subject) throw new Error('Cần có ngày và nội dung.');
  return runTransaction(db, async transaction => {
    const snapshot = await transaction.get(customItemsRef(uid));
    const items = (Array.isArray(snapshot.data()?.items) ? snapshot.data().items : []).filter(entry => entry.id !== value.id);
    if (items.length >= MAX_CUSTOM_ITEMS) throw new Error('Đã đủ số nội dung tối đa.');
    transaction.set(customItemsRef(uid), { items: [...items, value].sort((a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`)), updatedAt: serverTimestamp() });
  });
}

export async function removeCustomItem(uid, id) {
  return runTransaction(db, async transaction => {
    const snapshot = await transaction.get(customItemsRef(uid));
    const items = (Array.isArray(snapshot.data()?.items) ? snapshot.data().items : []).filter(entry => entry.id !== id);
    transaction.set(customItemsRef(uid), { items, updatedAt: serverTimestamp() });
  });
}

// Deadline đã sửa/xoá: edits[key] = { title, note, hidden }.
export function subscribeDeadlineEdits(uid, onChange, onError) {
  return listenDoc(deadlineEditsRef(uid), snapshot => onChange({ ...(snapshot.data()?.edits || {}) }), onError);
}

export async function saveDeadlineEdit(uid, key, edit) {
  const value = edit ? { title: cleanText(edit.title, 120), note: cleanText(edit.note, 200), hidden: Boolean(edit.hidden) } : deleteField();
  await setDoc(deadlineEditsRef(uid), { edits: { [key]: value }, updatedAt: serverTimestamp() }, { merge: true });
}

// Buổi học anh tự sửa (xem applyLessonEdits): edits[key] = { base, value, hidden, detached }; null = bỏ bản sửa, về lịch HIU.
export function subscribeLessonEdits(uid, onChange, onError) {
  return listenDoc(lessonEditsRef(uid), snapshot => onChange({ ...(snapshot.data()?.edits || {}) }), onError);
}

export async function saveLessonEdit(uid, key, edit) {
  const value = edit ? { base: edit.base, value: edit.value, hidden: Boolean(edit.hidden), detached: Boolean(edit.detached), savedAt: new Date().toISOString() } : deleteField();
  await setDoc(lessonEditsRef(uid), { edits: { [key]: value }, updatedAt: serverTimestamp() }, { merge: true });
}
