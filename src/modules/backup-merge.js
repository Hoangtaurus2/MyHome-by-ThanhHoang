// Gộp dữ liệu sao lưu vào dữ liệu đang có — chỉ thêm/cập nhật, không bao giờ xoá.
// Không phụ thuộc Firebase để kiểm thử được.
export const BACKUP_KIND = 'my-home-backup';
export const BACKUP_FORMAT = 1;

const isObject = value => value && typeof value === 'object' && !Array.isArray(value);
const validUrl = value => typeof value === 'string' && /^https:\/\//.test(value.trim());

export function mergeLinks(existing = {}, incoming = {}) {
  const next = { ...(isObject(existing) ? existing : {}) };
  for (const [key, url] of Object.entries(isObject(incoming) ? incoming : {})) if (validUrl(url)) next[key] = url.trim();
  return next;
}

export function mergeProfiles(existing = {}, incoming = {}) {
  const next = { ...(isObject(existing) ? existing : {}) };
  for (const [courseId, lecturers] of Object.entries(isObject(incoming) ? incoming : {})) {
    if (!isObject(lecturers)) continue;
    next[courseId] = { ...(next[courseId] || {}) };
    for (const [id, profile] of Object.entries(lecturers)) if (isObject(profile)) next[courseId][id] = { ...(next[courseId][id] || {}), ...profile };
  }
  return next;
}

export function mergeEvents(existing = [], incoming = []) {
  const byId = new Map((Array.isArray(existing) ? existing : []).map(item => [item.id, item]));
  for (const item of Array.isArray(incoming) ? incoming : []) if (item?.id && /^\d{4}-\d{2}-\d{2}$/.test(item.date) && item.title) byId.set(item.id, item);
  return [...byId.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function mergePlans(existing = {}, incoming = {}) {
  const next = { ...(isObject(existing) ? existing : {}) };
  for (const [key, plan] of Object.entries(isObject(incoming) ? incoming : {})) {
    if (!isObject(plan)) continue;
    const current = isObject(next[key]) ? next[key] : {};
    next[key] = { ...current, ...plan };
    if (isObject(current.titles) || isObject(plan.titles)) next[key].titles = { ...(current.titles || {}), ...(plan.titles || {}) };
  }
  return next;
}

const lessonKey = item => `${item.date}|${item.start}|${item.subject}|${item.room}|${item.teacher}`;
export function mergeLessons(existing = [], incoming = []) {
  const byKey = new Map((Array.isArray(existing) ? existing : []).map(item => [lessonKey(item), item]));
  for (const item of Array.isArray(incoming) ? incoming : []) if (item?.date && item.start) byKey.set(lessonKey(item), item);
  return [...byKey.values()].sort((a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`));
}

export function mergeTitles(existing = {}, incoming = {}) {
  const next = { ...(isObject(existing) ? existing : {}) };
  for (const [key, title] of Object.entries(isObject(incoming) ? incoming : {})) if (typeof title === 'string' && title.trim()) next[key] = title;
  return next;
}

// Bộ thẻ Anki: chỉ lấy bộ chưa có hoặc có số phiên bản lớn hơn bản đang có. Trả về các bộ cần ghi.
export function mergeAnkiDecks(existing = {}, incoming = {}) {
  const result = {};
  for (const [deckId, deck] of Object.entries(isObject(incoming) ? incoming : {})) {
    if (!/^[A-Za-z0-9_-]+$/.test(deckId) || !isObject(deck) || !Array.isArray(deck.cards) || !deck.courseId || !deck.lecturerId || !deck.slug) continue;
    const current = isObject(existing) ? existing[deckId] : null;
    if (current && (Number(current.version) || 0) >= (Number(deck.version) || 0)) continue;
    result[deckId] = deck;
  }
  return result;
}

export function validateBackup(value) {
  if (!isObject(value) || value.kind !== BACKUP_KIND || !isObject(value.data)) throw new Error('File này không phải file sao lưu của My Home.');
  if (Number(value.format) > BACKUP_FORMAT) throw new Error('File sao lưu được tạo từ phiên bản mới hơn, hãy cập nhật web trước.');
  return value;
}

// Đếm nhanh để hiện trước khi nhập.
export function summarizeBackup(backup) {
  const data = backup?.data || {};
  const links = Object.values(data.library?.driveLinks || {}).filter(validUrl).length;
  const plans = Object.keys(data.lessonPlansAdmin || {}).length;
  const published = Object.keys(data.lessonPlans || {}).length;
  const planTitles = Object.values(data.lessonPlansAdmin || {}).reduce((total, plan) => total + Object.values(plan?.titles || {}).filter(Boolean).length, 0);
  return {
    links,
    lecturerProfiles: Object.values(data.library?.lecturerProfiles || {}).reduce((total, course) => total + Object.keys(course || {}).length, 0),
    semesters: Array.isArray(data.curriculum?.semesters) ? data.curriculum.semesters.length : 0,
    events: (data.calendarEvents || []).length,
    plans,
    published,
    planTitles,
    lessons: (data.member?.lessons || []).length,
    memberTitles: Object.keys(data.member?.titles || {}).length,
    ankiDecks: Object.keys(data.ankiDecks || {}).length,
    ankiCards: Object.values(data.ankiDecks || {}).reduce((total, deck) => total + (Array.isArray(deck?.cards) ? deck.cards.length : 0), 0)
  };
}
