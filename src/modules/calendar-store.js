// Lưu trữ lịch trên Firestore.
//   shared/calendarEvents          — sự kiện lịch chung do Admin thêm (ai cũng đọc được).
//   users/{uid}/timetable/hiu      — lịch riêng HIU của chính tài khoản (chỉ chủ tài khoản và Admin đọc).
//   users/{uid}/timetable/lessonTitles — tên bài giảng từng buổi do chính tài khoản ghi (tách riêng để cập nhật lịch không xoá mất).
import { deleteField, doc, getDoc, onSnapshot, runTransaction, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase.js';
import { cleanLessonTitle } from './library-link.js';

const commonEventsRef = () => doc(db, 'shared', 'calendarEvents');
const personalTimetableRef = uid => doc(db, 'users', uid, 'timetable', 'hiu');
const lessonTitlesRef = uid => doc(db, 'users', uid, 'timetable', 'lessonTitles');
const starredRef = uid => doc(db, 'users', uid, 'timetable', 'starred');
const commonTimetableRef = () => doc(db, 'shared', 'commonTimetable');
const MAX_COMMON_EVENTS = 500;

const cleanEvents = value => (Array.isArray(value) ? value : []).filter(item => item && /^\d{4}-\d{2}-\d{2}$/.test(item.date) && item.title);

export function subscribeCommonEvents(onChange, onError) {
  return onSnapshot(commonEventsRef(), snapshot => onChange(cleanEvents(snapshot.data()?.events)), onError);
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
  return onSnapshot(personalTimetableRef(uid), snapshot => onChange(snapshot.exists() ? snapshot.data() : null), onError);
}

export async function savePersonalTimetable(uid, lessons, scrapedAt = '') {
  await setDoc(personalTimetableRef(uid), { lessons, scrapedAt: String(scrapedAt || ''), source: 'student.hiu.vn', updatedAt: serverTimestamp() });
}

export function subscribeLessonTitles(uid, onChange, onError) {
  return onSnapshot(lessonTitlesRef(uid), snapshot => onChange({ ...(snapshot.data()?.titles || {}) }), onError);
}

export async function saveLessonTitle(uid, key, title) {
  const value = cleanLessonTitle(title);
  await setDoc(lessonTitlesRef(uid), { titles: { [key]: value || deleteField() }, updatedAt: serverTimestamp() }, { merge: true });
  return value;
}

// Buổi học được đánh dấu sao (ngày quan trọng) của chính tài khoản.
export function subscribeStarredLessons(uid, onChange, onError) {
  return onSnapshot(starredRef(uid), snapshot => onChange({ ...(snapshot.data()?.keys || {}) }), onError);
}

export async function setLessonStarred(uid, key, starred) {
  await setDoc(starredRef(uid), { keys: { [key]: starred ? true : deleteField() }, updatedAt: serverTimestamp() }, { merge: true });
}

// Lịch học chung: Admin chép lịch HIU của tài khoản Member thử nghiệm lên để ai cũng xem ở lịch Admin.
export function subscribeCommonTimetable(onChange, onError) {
  return onSnapshot(commonTimetableRef(), snapshot => onChange(Array.isArray(snapshot.data()?.lessons) ? snapshot.data().lessons : []), onError);
}

export async function saveCommonTimetable(lessons, actorUid = '') {
  await setDoc(commonTimetableRef(), { lessons: Array.isArray(lessons) ? lessons : [], updatedBy: actorUid, updatedAt: serverTimestamp() });
}

export async function readTimetable(uid) {
  const snapshot = await getDoc(personalTimetableRef(uid));
  return Array.isArray(snapshot.data()?.lessons) ? snapshot.data().lessons : [];
}
