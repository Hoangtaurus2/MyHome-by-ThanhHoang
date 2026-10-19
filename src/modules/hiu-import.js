// Nhận lịch HIU do nút "Lấy lịch HIU" gửi sang (window.postMessage) — chỉ chấp nhận từ student.hiu.vn.
// Lịch được giữ tạm trong tab (sessionStorage) cho tới khi tài khoản Member bấm "Lưu vào lịch".
import { isLocalEmulator } from '../firebase.js';
import { hiuScanEnd, hiuScanStart, parseHiuTimetable } from './calendar-data.js';

export const HIU_ORIGIN = 'https://student.hiu.vn';
const PENDING_KEY = 'myhome-pending-hiu';
export const PENDING_EVENT = 'myhome-hiu-pending';
export const PROGRESS_EVENT = 'myhome-hiu-progress';

const trustedOrigin = origin => origin === HIU_ORIGIN || (isLocalEmulator && origin === location.origin);

export function readPendingHiuImport() {
  try {
    const value = JSON.parse(sessionStorage.getItem(PENDING_KEY) || 'null');
    return value && Array.isArray(value.lessons) && value.lessons.length ? value : null;
  } catch {
    return null;
  }
}

export function clearPendingHiuImport() {
  try { sessionStorage.removeItem(PENDING_KEY); } catch { /* bỏ qua */ }
  window.dispatchEvent(new Event(PENDING_EVENT));
}

export function startHiuImportListener() {
  window.addEventListener('message', event => {
    if (!trustedOrigin(event.origin)) return;
    if (event.data?.type === 'myhome-hiu-progress') {
      window.dispatchEvent(new CustomEvent(PROGRESS_EVENT, { detail: String(event.data.text || '').slice(0, 200) }));
      return;
    }
    if (event.data?.type !== 'myhome-hiu-timetable') return;
    const lessons = parseHiuTimetable(event.data.data);
    if (!lessons.length) return;
    try {
      sessionStorage.setItem(PENDING_KEY, JSON.stringify({ lessons, rangeStart: hiuScanStart(event.data.data), rangeEnd: hiuScanEnd(event.data.data), weekCount: Array.isArray(event.data.data?.weeks) ? event.data.data.weeks.length : 0, scrapedAt: String(event.data.data?.scrapedAt || ''), receivedAt: new Date().toISOString() }));
    } catch { return; }
    event.source?.postMessage({ type: 'myhome-hiu-received', count: lessons.length }, event.origin);
    window.dispatchEvent(new Event(PENDING_EVENT));
  });
  // Tab này được mở từ trang HIU: báo cho trang HIU biết My Home đã sẵn sàng nhận lịch.
  if (window.opener) {
    try { window.opener.postMessage({ type: 'myhome-hiu-ready' }, '*'); } catch { /* opener đã đóng */ }
  }
}
