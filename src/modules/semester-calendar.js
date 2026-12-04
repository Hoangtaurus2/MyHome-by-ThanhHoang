// Học kỳ theo ngày: học kỳ nào đang diễn ra, tuần thứ mấy, và trạng thái Đã xong / Đang học / Sắp tới.
import { SEMESTER_DATES } from '../data/semester-calendar.js';

const DAY = 86_400_000;
const toDate = iso => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const mondayOf = iso => { const t = toDate(iso); const weekday = (new Date(t).getUTCDay() + 6) % 7; return t - weekday * DAY; };
const ordered = (dates = SEMESTER_DATES) => Object.entries(dates).sort((a, b) => a[1].start.localeCompare(b[1].start));
const numberOf = id => Number(String(id).match(/(\d+)$/)?.[1]) || 0;

// Học kỳ chứa ngày iso: học kỳ đầu tiên chưa kết thúc. Ngày nghỉ giữa hai học kỳ thuộc học kỳ kế tiếp;
// trước học kỳ đầu (trước from/start) thì chưa có học kỳ. Tuần 1 = tuần (thứ 2–CN) chứa ngày bắt đầu chính thức.
export function semesterOn(iso, dates = SEMESTER_DATES) {
  const list = ordered(dates);
  if (!list.length || iso < (list[0][1].from || list[0][1].start)) return null;
  const found = list.find(([, item]) => !item.end || iso <= item.end);
  if (!found) return null;
  const [id, { start, end = null, estimated = false }] = found;
  return { id, number: numberOf(id), start, end, estimated, week: Math.floor((mondayOf(iso) - mondayOf(start)) / (7 * DAY)) + 1 };
}

export function semesterStatus(id, iso, fallback = 'upcoming', dates = SEMESTER_DATES) {
  const item = dates[id];
  if (!item) {
    // Học kỳ chưa có ngày: sau học kỳ đang học thì là Sắp tới.
    const current = semesterOn(iso, dates);
    return current && numberOf(id) > current.number ? 'upcoming' : fallback;
  }
  if (iso < item.start) return 'upcoming';
  return item.end && iso > item.end ? 'done' : 'current';
}

// "15/09/2025 – 13/12/2025", "25/08/2026 – 03/12/2026 (dự kiến)", "Từ 04/12/2026 (dự kiến)"; chưa có ngày → ''.
const vnDate = iso => iso.split('-').reverse().join('/');
export function semesterDateText(id, dates = SEMESTER_DATES) {
  const item = dates[id];
  if (!item) return '';
  const range = item.end ? `${vnDate(item.start)} – ${vnDate(item.end)}` : `Từ ${vnDate(item.start)}`;
  return item.estimated ? `${range} (dự kiến)` : range;
}

// Gắn trạng thái theo ngày cho danh sách học kỳ (trả về bản sao).
export const withDatedStatus = (semesters, iso, dates = SEMESTER_DATES) => (semesters || []).map(semester => ({ ...semester, status: semesterStatus(semester.id, iso, semester.status, dates) }));

// Số tuần trong năm theo POSIX %W: tuần bắt đầu thứ Hai, tuần 1 bắt đầu từ thứ Hai đầu tiên của năm,
// các ngày trước đó là tuần 0. Ví dụ 05/01/2026 → tuần 1, 14/10/2026 → tuần 41.
export function yearWeek(iso) {
  const [y] = iso.split('-').map(Number);
  const dayOfYear = Math.round((toDate(iso) - Date.UTC(y, 0, 1)) / DAY);
  const weekdayFromMonday = (new Date(toDate(iso)).getUTCDay() + 6) % 7;
  return Math.floor((dayOfYear + 7 - weekdayFromMonday) / 7);
}

// "Tuần 41, Học kỳ 4" — trước HK1 chỉ ghi tuần.
export function weekSemesterText(iso) {
  const semester = semesterOn(iso);
  return `Tuần ${yearWeek(iso)}${semester ? `, Học kỳ ${semester.number}` : ''}`;
}
