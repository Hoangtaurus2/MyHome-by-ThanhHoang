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
    if (isObject(current.tags) || isObject(plan.tags)) next[key].tags = { ...(current.tags || {}), ...(plan.tags || {}) };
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
    ankiCards: Object.values(data.ankiDecks || {}).reduce((total, deck) => total + (Array.isArray(deck?.cards) ? deck.cards.length : 0), 0),
    practiceQuestions: Object.keys(data.practiceQuestions || {}).length,
    starred: Object.values(data.member?.starred || {}).filter(on => on === true).length,
    customItems: (data.member?.customItems || []).length,
    deadlineEdits: Object.keys(data.member?.deadlineEdits || {}).length,
    lessonEdits: Object.keys(data.member?.lessonEdits || {}).length,
    notes: (data.adminNotes || []).length + (data.member?.notes || []).length,
    ankiProgress: Object.values(data.member?.ankiProgress || {}).reduce((total, decks) => total + Object.values(decks || {}).reduce((sum, items) => sum + Object.keys(items || {}).length, 0), 0)
  };
}

// Buổi có sao: gộp, giữ cả sao cũ lẫn sao trong file.
export function mergeFlags(existing = {}, incoming = {}) {
  const next = { ...(isObject(existing) ? existing : {}) };
  for (const [key, on] of Object.entries(isObject(incoming) ? incoming : {})) if (on === true) next[key] = true;
  return next;
}

// Nội dung tự thêm: gộp theo id, bản trong file thay bản cùng id.
export function mergeCustomItems(existing = [], incoming = []) {
  const byId = new Map((Array.isArray(existing) ? existing : []).filter(item => item?.id).map(item => [item.id, item]));
  for (const item of Array.isArray(incoming) ? incoming : []) if (item?.id && /^\d{4}-\d{2}-\d{2}$/.test(item.date) && item.subject) byId.set(item.id, item);
  return [...byId.values()].sort((a, b) => `${a.date} ${a.start || ''}`.localeCompare(`${b.date} ${b.start || ''}`));
}

// Deadline đã sửa: gộp theo khoá, bản trong file thay bản cùng khoá.
export function mergeDeadlineEdits(existing = {}, incoming = {}) {
  const next = { ...(isObject(existing) ? existing : {}) };
  for (const [key, edit] of Object.entries(isObject(incoming) ? incoming : {})) if (isObject(edit)) next[key] = { title: String(edit.title || ''), note: String(edit.note || ''), hidden: Boolean(edit.hidden) };
  return next;
}

// Buổi học đã sửa: gộp theo khoá, bản trong file thay bản cùng khoá.
export function mergeLessonEdits(existing = {}, incoming = {}) {
  const next = { ...(isObject(existing) ? existing : {}) };
  for (const [key, edit] of Object.entries(isObject(incoming) ? incoming : {})) if (isObject(edit) && isObject(edit.base) && isObject(edit.value)) next[key] = edit;
  return next;
}

// Tiến độ Anki { group: { slug: { itemId: state } } }: mỗi câu giữ bản đã trả lời nhiều lần hơn (n lớn hơn).
export function mergeAnkiProgress(existing = {}, incoming = {}) {
  const next = {};
  for (const [group, decks] of Object.entries(isObject(incoming) ? incoming : {})) {
    if (!/^[^/]{1,300}$/.test(group) || !isObject(decks)) continue;
    const current = isObject(existing?.[group]) ? existing[group] : {};
    const changes = {};
    for (const [slug, items] of Object.entries(decks)) {
      if (!isObject(items)) continue;
      for (const [itemId, state] of Object.entries(items)) {
        if (!isObject(state)) continue;
        const old = current[slug]?.[itemId];
        if (!old || (Number(state.n) || 0) > (Number(old.n) || 0)) (changes[slug] ||= {})[itemId] = state;
      }
    }
    if (Object.keys(changes).length) next[group] = changes;
  }
  return next;
}

// Lịch học Anki theo ngày { year: { date: { cards, seconds } } }: mỗi ngày lấy số lớn hơn (khôi phục nhiều lần không bị cộng dồn).
export function mergeAnkiActivity(existing = {}, incoming = {}) {
  const next = {};
  for (const [year, days] of Object.entries(isObject(incoming) ? incoming : {})) {
    if (!/^\d{4}$/.test(year) || !isObject(days)) continue;
    const current = isObject(existing?.[year]) ? existing[year] : {};
    const merged = {};
    for (const [date, entry] of Object.entries(days)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !isObject(entry)) continue;
      const old = current[date] || {};
      merged[date] = { cards: Math.max(Number(old.cards) || 0, Number(entry.cards) || 0), seconds: Math.max(Number(old.seconds) || 0, Number(entry.seconds) || 0) };
      const decks = [...new Set([...(Array.isArray(old.decks) ? old.decks : []), ...(Array.isArray(entry.decks) ? entry.decks : [])].filter(item => typeof item === 'string'))];
      if (decks.length) merged[date].decks = decks;
      // Giờ ngồi học theo từng máy: cũng lấy số lớn hơn.
      const room = {};
      for (const source of [old.room, entry.room]) if (isObject(source)) for (const [device, value] of Object.entries(source)) if (/^d[a-z0-9]{1,16}$/.test(device)) room[device] = Math.max(room[device] || 0, Number(value) || 0);
      if (Object.keys(room).length) merged[date].room = room;
    }
    if (Object.keys(merged).length) next[year] = merged;
  }
  return next;
}
