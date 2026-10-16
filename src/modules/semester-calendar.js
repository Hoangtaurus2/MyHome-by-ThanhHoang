// Học kỳ theo ngày: học kỳ nào đang diễn ra, tuần thứ mấy, và trạng thái Đã xong / Đang học / Sắp tới.
import { SEMESTER_STARTS } from '../data/semester-calendar.js';

const DAY = 86_400_000;
const toDate = iso => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const mondayOf = iso => { const t = toDate(iso); const weekday = (new Date(t).getUTCDay() + 6) % 7; return t - weekday * DAY; };
const ordered = (starts = SEMESTER_STARTS) => Object.entries(starts).sort((a, b) => a[1].localeCompare(b[1]));
const numberOf = id => Number(String(id).match(/(\d+)$/)?.[1]) || 0;

// Học kỳ chứa ngày iso (học kỳ có ngày bắt đầu gần nhất ≤ iso). Tuần 1 = tuần (thứ 2–CN) chứa ngày bắt đầu.
export function semesterOn(iso, starts = SEMESTER_STARTS) {
  const found = ordered(starts).filter(([, start]) => start <= iso).at(-1);
  if (!found) return null;
  const [id, start] = found;
  return { id, number: numberOf(id), start, week: Math.floor((mondayOf(iso) - mondayOf(start)) / (7 * DAY)) + 1 };
}

export function semesterStatus(id, iso, fallback = 'upcoming', starts = SEMESTER_STARTS) {
  const list = ordered(starts);
  const index = list.findIndex(([key]) => key === id);
  if (index < 0) {
    // Học kỳ chưa có ngày: sau học kỳ đang học thì là Sắp tới.
    const current = semesterOn(iso, starts);
    return current && numberOf(id) > current.number ? 'upcoming' : fallback;
  }
  if (iso < list[index][1]) return 'upcoming';
  const next = list[index + 1];
  return next && iso >= next[1] ? 'done' : 'current';
}

// Gắn trạng thái theo ngày cho danh sách học kỳ (trả về bản sao).
export const withDatedStatus = (semesters, iso, starts = SEMESTER_STARTS) => (semesters || []).map(semester => ({ ...semester, status: semesterStatus(semester.id, iso, semester.status, starts) }));

// Số tuần trong năm theo POSIX %W: tuần bắt đầu thứ Hai, tuần 1 bắt đầu từ thứ Hai đầu tiên của năm,
// các ngày trước đó là tuần 0. Ví dụ 05/01/2026 → tuần 1, 14/10/2026 → tuần 41.
export function yearWeek(iso) {
  const [y] = iso.split('-').map(Number);
  const dayOfYear = Math.round((toDate(iso) - Date.UTC(y, 0, 1)) / DAY);
  const weekdayFromMonday = (new Date(toDate(iso)).getUTCDay() + 6) % 7;
  return Math.floor((dayOfYear + 7 - weekdayFromMonday) / 7);
}

// "(Tuần 41, Học kỳ 4)" — trước HK1 chỉ ghi tuần.
export function weekSemesterLabel(iso) {
  const semester = semesterOn(iso);
  return `(Tuần ${yearWeek(iso)}${semester ? `, Học kỳ ${semester.number}` : ''})`;
}
