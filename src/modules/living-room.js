// Phòng khách: lịch tháng, thẻ buổi học, Sự kiện và phiếu ĐRL, Deadline, Ghi chú.
import { icon } from '../components/icons.js';
import { currentEffectiveRole, isReadOnlyRole } from './role-preview.js';
import { escapeHtml } from './access-policy.js';
import { formatFullVietnameseDate, formatShortVietnameseDate, formatVietnameseDate } from './greeting.js';
import { weekSemesterText } from './semester-calendar.js';

// Ngày ở lề trái, "Tuần …, Học kỳ …" ở lề phải.
const dateRow = (date, iso) => `<span class="date-row-day">${formatFullVietnameseDate(date)}</span><span class="date-row-week">${weekSemesterText(iso)}</span>`;
import {
  LESSON_TYPE_LABELS,
  applyLessonEdits,
  lessonEditKey,
  pickLesson,
  WEEKDAY_HEADERS,
  eventsOn,
  fromIsoDate,
  daySessionMarks,
  dayCourseNames,
  lessonKind,
  mergeTimetable,
  lessonOrdinals,
  lessonsOn,
  monthGrid,
  scanAgoText,
  toIsoDate,
  upcomingDeadlines,
  vnHolidays
} from './calendar-data.js';
import { isLocalEmulator } from '../firebase.js';
import { addCommonEvent, removeCommonEvent, removeCustomItem, saveCustomItem, saveDeadlineEdit, saveLessonEdit, saveLessonTitle, savePersonalTimetable, setLessonStarred, subscribeCommonEvents, subscribeCustomItems, subscribeDeadlineEdits, subscribeLessonEdits, subscribeLessonTitles, subscribePersonalTimetable, subscribeStarredLessons } from './calendar-store.js';
import { findAdminMemberUid, subscribePublicPlans } from './lesson-plans.js';
import { testAccountName } from './account-display.js';
import { findLibraryCourse, isSameLecturer, lessonLines, lessonTitleKey, periodCount } from './library-link.js';
import { libraryData } from './curriculum-store.js';
import { SESSION_RESOURCES, SESSION_RESOURCE_LABELS, lessonSlug, sessionResourceKey } from './library-resource-access.js';
import { SESSION_ICONS, chipToast } from './session-icons.js';
import { PENDING_EVENT, PROGRESS_EVENT, clearPendingHiuImport, readPendingHiuImport } from './hiu-import.js';
import { removeNote, saveNote, subscribeNotes } from './notes-store.js';
import { requestLibraryCourse } from './library-link.js';
import { debugMark } from './debug-timing.js';
import { DRL_MARKS, hiddenByMark, currentSemesterLabel, drlNeedsReload, drlScore, drlEventDays, drlEventSections, drlEventsForDay, drlEventsOn, drlNeedsFilling, drlTracking, loadDrlEvents, markSnapshot, plainLetters, pointsLabel, readDrlCache, upcomingDrlEvents } from './drl-events.js';
import { markDrlScan, readDrlScan, saveDrlExtra, saveDrlMark, subscribeDrlMarks } from './drl-marks-store.js';
import { deleteDrlScore, drlRankingHtml, drlRankingRows, loadDrlRankingMembers, loadDrlScores, loadOwnDrlScore, loadPublicDrlRanking, mergePublicOwn, sameScore, saveDrlScore, scoreEntry } from './drl-ranking.js';
import { drlBookRead, drlBookWrite, drlCloseScanner, drlCollectDownloads, drlFix, drlOpenScanner, drlPreflight, drlScanFiles, drlScanRead, isTauriApp, lessonClaude } from './tauri-app.js';
import { leaderboardHtml, loadLeaderboard } from './leaderboard.js';
import { closeTranslatedBooks, openTranslatedBooks } from './translated-books.js';
import { closeAnatomyBooks, openAnatomyBooks } from './anatomy-books.js';

const previewRole = () => currentEffectiveRole();
// Lịch riêng (lịch học/thi HIU) dành cho tài khoản Member và Mod (Admin dùng lịch chung).
const PERSONAL_TIMETABLE_ROLES = ['member', 'mod'];
export const hasPersonalTimetable = account => PERSONAL_TIMETABLE_ROLES.includes(account?.role) && Boolean(account.uid);
// Ô check sự kiện ĐRL + Theo dõi điểm rèn luyện: Member trở lên.
// Từ 0.6.72: User cũng lưu được ô check + điểm phiếu ĐRL (dữ liệu riêng users/{uid}/timetable/drlMarks). Guest chỉ thử.
const DRL_MARK_ROLES = ['user', 'member', 'mod', 'admin'];
export const canMarkDrl = account => DRL_MARK_ROLES.includes(account?.role) && Boolean(account?.uid);
const MONTH_NAMES = Array.from({ length: 12 }, (_, index) => `Tháng ${index + 1}`);
const SHORT_MONTHS = Array.from({ length: 12 }, (_, index) => `THG ${index + 1}`);

export function renderLivingRoom(account = null, now = new Date()) {
  const member = hasPersonalTimetable(account);
  const admin = account?.role === 'admin';
  return `
    <section class="page living-room" aria-label="Phòng khách">
      <div class="overview-heading calendar-mode-bar">
        <div class="calendar-mode" role="tablist" aria-label="Chọn lịch">
          <button type="button" role="tab" data-calendar-mode="common">Sự kiện</button>
          <button type="button" role="tab" data-calendar-mode="personal">Lịch học</button>
        </div>
        <div class="calendar-mode books-open-bar"><button type="button" data-open-books="anatomy">Sách giải phẫu</button></div>
        <div class="calendar-mode books-open-bar"><button type="button" data-open-books="translated">Bản Việt hóa</button></div>
      </div>

      <div class="overview-grid">
        <article class="panel calendar-panel">
          <header class="panel-header calendar-header"><h3 data-month-label></h3>
            <div class="calendar-toolbar"><div class="calendar-nav"><button type="button" class="icon-btn" data-month-step="-1" aria-label="Tháng trước">‹</button><button type="button" class="text-btn" data-month-today>Hôm nay</button><button type="button" class="icon-btn" data-month-step="1" aria-label="Tháng sau">›</button></div><div class="calendar-scan-row"><div class="calendar-scan-buttons">${member ? '<button type="button" class="text-btn timetable-upload" data-hiu-update>Cập nhật</button>' : ''}${admin ? '<button type="button" class="text-btn timetable-upload" data-drl-clubs title="Danh sách CLB quét ĐRL (sổ DiemRenLuyen.json, app Mac)">Danh sách CLB</button><button type="button" class="text-btn timetable-upload" data-drl-update title="Quét fanpage CLB lấy sự kiện ĐRL mới (app Mac): sổ MyHome/Điểm rèn luyện + tiện ích MyHome trong Cốc Cốc">Cập nhật</button>' : ''}</div><span class="calendar-scan" data-last-scan title="Lần quét thời khoá biểu HIU gần nhất"></span></div></div>
          </header>
          <p class="calendar-status" data-timetable-status role="status"></p>
          <div class="hiu-pending" data-hiu-pending hidden></div>
          ${member ? '<div class="hiu-pending lesson-conflicts" data-lesson-conflicts hidden></div>' : ''}
          <div class="calendar-grid" data-calendar-grid></div>
          <div class="calendar-day-detail"><strong class="date-row" data-agenda-date></strong><div data-agenda></div></div>
          <section class="drl-section" data-drl-section aria-label="Sự kiện điểm rèn luyện"><div class="drl-list" data-drl-list></div></section>
          ${admin ? `<form class="calendar-add" data-calendar-add><input type="date" name="date" required aria-label="Ngày"><input name="title" maxlength="120" required placeholder="Thêm sự kiện lịch chung"><button type="submit" class="primary-btn">Thêm</button></form>` : ''}
        </article>

        <article class="panel deadline-panel">
          <header class="panel-header"><div><span class="panel-kicker" data-side-kicker>${icon('calendar', 17)} Sắp tới</span><h3 data-side-title>Deadline</h3></div></header>
          <div class="deadline-list" data-deadlines></div>
          <!-- Member, tab Lịch học: Bảng xếp hạng chung nằm ở đây (chỗ Bảng xếp hạng ĐRL của tab Sự kiện), 0.7.18 -->
          <div class="side-leaderboard" data-side-leaderboard hidden></div>
        </article>

        <article class="panel note-panel">
          <header class="panel-header"><h3>Ghi chú</h3></header>
          <div class="note-list" data-note-list></div>
        </article>
      </div>

      <!-- Bảng xếp hạng (0.6.53): chỉ ở tab Sự kiện, leaderboard.js -->
      <article class="panel leaderboard-panel" data-leaderboard hidden></article>
    </section>`;
}

// Lịch HIU chỉ lấy bằng tiện ích MyHome trong Cốc Cốc (anh chốt 2026-12-25: bỏ nút dấu trang và chọn file timetable.json).
function hiuDialogHtml() {
  return `<div class="drive-editor" role="dialog" aria-modal="true" aria-labelledby="hiu-dialog-title" data-hiu-dialog>
    <section class="drive-editor-panel hiu-dialog">
      <header><div><h2 id="hiu-dialog-title">Cập nhật lịch HIU</h2></div><button type="button" data-close-hiu aria-label="Đóng">×</button></header>
      <ol class="hiu-steps">
        <li><span>Trong Cốc Cốc, bấm biểu tượng <b>MyHome</b> trên thanh công cụ → <b>Cập nhật TKB</b> → <b>Cập nhật ngay</b>.</span></li>
        <li><span>Tiện ích tự mở trang <a href="https://student.hiu.vn" target="_blank" rel="noopener noreferrer">student.hiu.vn</a>, đọc lịch rồi gửi sang đây; tài khoản Member tự lưu.</span>
          <small>Chưa đăng nhập HIU thì đăng nhập rồi bấm lại Cập nhật TKB.</small></li>
      </ol>
    </section>
  </div>`;
}

// Hộp Danh sách CLB quét ĐRL (Admin, app Mac). Anh chốt 2026-12-25: ngoài cùng chỉ tick Quét, Tổng (bài có ĐRL, trừ recap và HTTT)
// và Xem (bài của CLB, mới → cũ); sửa tên / link, thêm, xoá nằm trong Cài đặt. STT không sửa (bài cũ trong sổ gắn theo STT).
const drlClubViewRowHtml = (club, total) => `<tr data-club-row="${escapeHtml(club.stt)}"><td>${escapeHtml(club.stt)}</td><td class="drl-club-name" title="${escapeHtml(club.url)}">${escapeHtml(club.name || '(chưa đặt tên)')}</td><td class="pick"><input type="checkbox" name="active"${club.active ? ' checked' : ''} aria-label="Quét CLB ${escapeHtml(club.stt)}"></td><td class="num">${total || 0}</td><td class="pick"><button type="button" class="text-btn" data-club-posts="${escapeHtml(club.stt)}">Xem</button></td></tr>`;
const drlClubEditRowHtml = club => `<tr data-club-row="${escapeHtml(club.stt)}"><td>${escapeHtml(club.stt)}</td><td><input name="name" value="${escapeHtml(club.name)}" placeholder="Tên trang" aria-label="Tên CLB ${escapeHtml(club.stt)}"></td><td><input name="url" value="${escapeHtml(club.url)}" placeholder="https://www.facebook.com/…" aria-label="Link CLB ${escapeHtml(club.stt)}"></td><td class="pick"><input type="checkbox" name="active"${club.active ? ' checked' : ''} aria-label="Quét CLB ${escapeHtml(club.stt)}"></td><td><button type="button" class="text-btn" data-club-remove="${escapeHtml(club.stt)}" aria-label="Xoá CLB ${escapeHtml(club.stt)}">Xoá</button></td></tr>`;
const DRL_CLUB_HEAD = {
  view: '<tr><th>STT</th><th>Tên trang</th><th class="pick">Quét</th><th class="num" title="Bài có điểm rèn luyện, không tính recap và hỗ trợ truyền thông (HTTT)">Tổng</th><th class="pick"></th></tr>',
  edit: '<tr><th>STT</th><th>Tên trang</th><th>Link Facebook</th><th class="pick">Quét</th><th></th></tr>'
};
// Một bài trong danh sách Xem (anh bỏ thẻ lọc 2026-12-25): giờ đăng, dòng đầu, thẻ ĐRL của sự kiện (điểm, tiêu chí, học kì) + link bài.
// Bài cũ chép từ database bản trước không có link: mã số (n…) thì mở facebook.com/<mã>, không thì mở trang CLB.
function drlClubPostHtml(post, { vnTimeText, headline, event, clubUrl }) {
  const points = pointsLabel(event?.points);
  const own = safeLink(post.link) || (/^n\d{6,}$/.test(post.id || '') ? `https://www.facebook.com/${post.id.slice(1)}` : '') || safeLink(event?.link);
  const link = own || safeLink(clubUrl);
  const chips = [
    points.text ? `<span class="drl-chip is-points${points.negative ? ' is-negative' : ''}">${escapeHtml(points.text)}</span>` : '',
    event?.criterion ? `<span class="drl-chip">${escapeHtml(event.criterion)}</span>` : '',
    event?.semester ? `<span class="drl-chip">${escapeHtml(event.semester)}</span>` : ''
  ].join('');
  // Bấm tên bài là mở bài (bài cũ không có link thì mở trang CLB).
  const title = escapeHtml(plainLetters(headline(post)));
  const name = link ? `<a class="drl-club-post-title" href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer" title="${own ? 'Mở bài trên Facebook' : 'Bài cũ không có link: mở trang CLB'}">${title}</a>` : title;
  return `<li><span class="drl-club-post-time">${escapeHtml(vnTimeText(post.t) || 'Chưa rõ giờ')}</span><p>${name}</p>${chips ? `<div class="drl-chips">${chips}</div>` : ''}</li>`;
}
// Kết quả kiểm tra trước khi Cập nhật ĐRL: ✓/✗ từng mục; ổn hết thì "Huỷ cập nhật / Cập nhật ngay", chưa ổn chỉ có "Đóng".
function drlCheckDialogHtml({ ok, checks }) {
  const rows = checks.map(check => `<li class="${check.ok ? 'is-ok' : 'is-bad'}"><span aria-hidden="true">${check.ok ? '✓' : '✗'}</span><p>${check.ok || !check.fix ? `<b>${escapeHtml(check.name)}</b>` : `<button type="button" class="drl-check-fix" data-drl-fix="${escapeHtml(check.fix)}" title="Bấm để sửa">${escapeHtml(check.name)}</button>`} ${escapeHtml(check.text)}</p></li>`).join('');
  const buttons = ok ? '<button type="button" class="outline-btn" data-close-dialog>Huỷ cập nhật</button><button type="submit" class="primary-btn">Cập nhật ngay</button>' : '<button type="submit" class="primary-btn">Đóng</button>';
  return `<div class="drive-editor" role="dialog" aria-modal="true" aria-labelledby="drl-check-title">
    <form class="drive-editor-panel drl-check-dialog">
      <header><div><h2 id="drl-check-title">Cập nhật sự kiện ĐRL</h2><p>${ok ? 'Đã kiểm tra, mọi thứ sẵn sàng.' : 'Còn chỗ chưa ổn: bấm chữ đậm của mục ✗ để sửa, app kiểm tra lại ngay.'}</p></div><button type="button" data-close-dialog aria-label="Đóng">×</button></header>
      <ul class="drl-check-list">${rows}</ul>
      <p class="drive-editor-error" data-dialog-error role="alert"></p>
      <footer><span></span><div>${buttons}</div></footer>
    </form>
  </div>`;
}
function drlClubsDialogHtml() {
  return `<div class="drive-editor" role="dialog" aria-modal="true" aria-labelledby="drl-clubs-title" data-drl-clubs-dialog>
    <form class="drive-editor-panel drl-clubs-dialog">
      <header><div><h2 id="drl-clubs-title">Danh sách CLB</h2><p data-club-total></p></div><button type="button" data-close-dialog aria-label="Đóng">×</button></header>
      <p class="custom-hint" data-club-hint></p>
      <div class="drl-clubs-table" data-club-main></div>
      <p class="drive-editor-error" data-dialog-error role="alert"></p>
      <footer><div data-club-left></div><div><button type="button" class="outline-btn" data-close-dialog>Huỷ</button><button type="submit" class="primary-btn">Lưu</button></div></footer>
    </form>
  </div>`;
}

const minutesOf = time => { const [h, m] = String(time || '').split(':').map(Number); return Number.isFinite(h) ? h * 60 + (m || 0) : null; };

const STAR_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.6l2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8z"/></svg>';

// Thẻ buổi học (anh vẽ 2026-12-20): trái Tiết · giờ · phòng, phải học phần · hình thức + tên bài · giảng viên, dưới là 5 icon.
//   Chuột trái (chạm) = mở, chuột phải (nhấn giữ 0,6 giây trên điện thoại) = sửa chi tiết đó.
// Tiết bắt đầu: lịch HIU mới có sẵn (periodStart); lịch cũ ước theo giờ (07:30 = tiết 1, 13:50 = tiết 7).
const periodStartOf = item => {
  if (Number(item.periodStart) > 0) return Number(item.periodStart);
  const start = minutesOf(item.start);
  if (start === null) return 0;
  return start < 12 * 60 ? Math.max(1, 1 + Math.round((start - 450) / 54)) : Math.max(6, 7 + Math.round((start - 830) / 55));
};
const periodText = item => {
  const first = periodStartOf(item);
  const count = periodCount(item.start, item.end, item.periods);
  if (!first) return '';
  return count > 1 ? `Tiết: ${first} - ${first + count - 1}` : `Tiết: ${first}`;
};
const shortRoom = room => String(room || '').replace(/c[ơo]\s*s[ởo]\s*(\d+)/giu, 'CS$1');
// Học phần + giảng viên trong Thư viện → khoá link tài nguyên của buổi (bài đầu tiên của buổi).
function lessonResources(item, { links = {}, ankiIndex = {} } = {}) {
  const found = findLibraryCourse(libraryData, item.subject);
  const lecturer = found?.course.lecturers?.find(entry => isSameLecturer(entry.name, item.teacher));
  if (!found || !lecturer) return { courseId: found?.course.id || '', lecturerId: '', urls: {}, deckId: '', ankiReady: false };
  const courseId = found.course.id;
  const urls = Object.fromEntries(SESSION_RESOURCES.filter(resource => resource !== 'anki').map(resource => [resource, links[sessionResourceKey(courseId, lecturer.id, item, resource)] || '']));
  const deckId = `${courseId}__${lecturer.id}__${lessonSlug(item)}`;
  const meta = ankiIndex[deckId];
  return { courseId, lecturerId: lecturer.id, urls, deckId, ankiReady: Boolean(meta?.cards) && meta.status === 'published' };
}
function resourceStripHtml(item, res, star = '') {
  // Ngôi sao ngày quan trọng đứng đầu dãy, cách 1 ô icon rồi tới Slide · Photo · Audio · Doc · Anki.
  return `<span class="session-resource-strip lr-resources">${star ? `${star}<span class="lr-gap" aria-hidden="true"></span>` : ''}${SESSION_RESOURCES.map(resource => {
    const name = SESSION_RESOURCE_LABELS[resource];
    const tone = `session-resource is-${resource}`;
    if (resource === 'anki') return `<button type="button" class="${tone} ${res.ankiReady ? 'is-active' : 'is-empty'}" data-lr="anki" data-lr-deck="${escapeHtml(res.deckId)}" title="Anki" aria-label="Anki ${escapeHtml(item.subject)}">${SESSION_ICONS.anki}</button>`;
    const url = res.urls[resource];
    if (url) return `<a class="${tone} is-active" data-lr="${resource}" href="${escapeHtml(url)}"${resource === 'slide' ? ' data-local-file' : ''} target="_blank" rel="noopener noreferrer" title="${name}" aria-label="Mở ${name} ${escapeHtml(item.subject)}">${SESSION_ICONS[resource]}</a>`;
    return `<button type="button" class="${tone} is-empty" data-lr="${resource}" title="${name}" aria-label="${name}: chưa có">${SESSION_ICONS[resource]}</button>`;
  }).join('')}</span>`;
}

function agendaHtml({ iso, todayIso, now, lessons, extras = [], hiddenLessons = [], events, member, admin, titles = {}, starred = {}, stars = true, eventsMode = false, resources = {} }) {
  const dayEvents = events.filter(item => item.date === iso);
  const eventRows = dayEvents.map(item => `<div class="agenda-event ${item.kind || 'custom'}"><span>${escapeHtml(item.title)}</span>${admin && item.id ? `<button type="button" class="agenda-remove" data-remove-event="${escapeHtml(item.id)}" aria-label="Xóa sự kiện ${escapeHtml(item.title)}">×</button>` : ''}</div>`).join('');
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  // extras = nội dung tự thêm; không tính vào số thứ tự buổi học.
  const dayLessons = member ? [...lessonsOn(lessons, iso), ...lessonsOn(extras, iso), ...lessonsOn(hiddenLessons, iso)].sort((a, b) => String(a.start).localeCompare(String(b.start))) : [];
  const ordinals = dayLessons.length ? lessonOrdinals(lessons) : null;
  const count = value => value ? ` <span class="lesson-count">(${value})</span>` : '';
  const lessonRows = dayLessons.map(item => {
    const start = minutesOf(item.start); const end = minutesOf(item.end);
    const current = iso === todayIso && start !== null && end !== null && nowMinutes >= start && nowMinutes < end;
    const periods = periodCount(item.start, item.end, item.periods);
    const time = `${[item.start, item.end].filter(Boolean).join('–') || '--:--'}${periods ? ` (${periods}t)` : ''}`;
    const order = ordinals.get(item);
    if (item.custom) {
      const meta = [LESSON_TYPE_LABELS[item.type], item.room, item.teacher].filter(Boolean).map(value => `<span>${escapeHtml(value)}</span>`).join('');
      const editButton = `<button type="button" class="lesson-edit" data-edit-custom="${escapeHtml(item.id)}" aria-label="Sửa ${escapeHtml(item.subject)}" title="Sửa / xoá">${icon('wrench', 15)}</button>`;
      return `<div class="day-lesson ${lessonKind(item)} ${current ? 'is-current' : ''}" data-lr-custom="${escapeHtml(item.id)}"><div class="day-lesson-side"><span class="day-lesson-time">${escapeHtml(time)}</span></div><div><h4>${escapeHtml(item.subject)}</h4><p class="day-lesson-meta">${meta}</p>${item.note ? `<p class="day-lesson-title">${escapeHtml(item.note)}</p>` : ''}</div>${editButton}</div>`;
    }
    const key = item.titleKey || lessonTitleKey(item);
    const title = titles[key] || '';
    const mark = item.conflict ? '<span class="lesson-flag is-conflict">HIU đã đổi, xem thông báo phía trên</span>' : item.hidden ? '<span class="lesson-flag">Đã ẩn</span>' : item.edited ? '<span class="lesson-flag">Đã sửa</span>' : '';
    const on = Boolean(starred[key]);
    const star = `<button type="button" class="lesson-star${on ? ' is-on' : ''}" data-star-lesson="${escapeHtml(key)}" aria-pressed="${on}" aria-label="${on ? 'Bỏ đánh dấu ngày quan trọng' : 'Đánh dấu ngày quan trọng'}" title="${on ? 'Bỏ đánh dấu' : 'Đánh dấu ngày quan trọng'}">${STAR_ICON}</button>`;
    const res = lessonResources(item, resources);
    const docsUrl = res.urls.docs || '';
    const link = (field, text, tip, extra = '') => `<button type="button" class="lesson-link lr-item${extra}" data-lr="${field}" title="${tip}">${text}</button>`;
    const periodsLabel = periodText(item);
    const side = [
      periodsLabel ? link('periods', escapeHtml(periodsLabel), 'Bấm: mở buổi trong Thư viện · Chuột phải: sửa giờ', ' lr-strong') : '',
      link('time', escapeHtml([item.start, item.end].filter(Boolean).join(' - ') || '--:--'), 'Bấm: mở buổi trong Thư viện · Chuột phải: sửa giờ'),
      item.room ? link('room', `Phòng: ${escapeHtml(shortRoom(item.room))}`, 'Bấm: mở buổi trong Thư viện · Chuột phải: sửa phòng') : ''
    ].join('');
    const titleText = lessonLines(title).filter(Boolean).join('\n');
    const titleHtml = titleText
      ? (docsUrl ? `<a class="lesson-link lr-item lr-title" data-lr="title" href="${escapeHtml(docsUrl)}" target="_blank" rel="noopener noreferrer" title="Bấm: mở Docs bài học · Chuột phải: sửa tên bài">${escapeHtml(titleText)}</a>` : link('title', escapeHtml(titleText), 'Bấm: mở bài trong Thư viện · Chuột phải: sửa tên bài', ' lr-title'))
      : stars ? link('title', 'Tên bài học', 'Chuột phải: thêm tên bài', ' lr-title is-placeholder') : '';
    const typeLabel = item.cancelled ? 'Tạm ngưng' : LESSON_TYPE_LABELS[item.type];
    const main = `<h4>${link('course', `${escapeHtml(item.subject)}${count(order?.course)}`, 'Bấm: mở học phần trong Thư viện · Chuột phải: sửa')}</h4>`
      + `<p class="lr-line">${link('type', escapeHtml(typeLabel), 'Bấm: mở buổi trong Thư viện · Chuột phải: sửa hình thức')}${titleHtml}</p>`
      + `<p class="lr-line">${item.teacher ? `<span>${link('teacher', `${escapeHtml(item.teacher)}${count(order?.teacher)}`, 'Bấm: mở giảng viên trong Thư viện · Chuột phải: sửa')}</span>` : ''}${mark}</p>`;
    const data = `data-lr-edit="${escapeHtml(item.editKey || lessonEditKey(item))}" data-lr-title-key="${escapeHtml(key)}" data-lr-subject="${escapeHtml(item.subject)}" data-lr-teacher="${escapeHtml(item.teacher || '')}" data-lr-date="${escapeHtml(item.date || '')}"${item.conflict ? ' data-lr-locked' : ''}`;
    return `<div class="day-lesson lr-card ${lessonKind(item)} ${current ? 'is-current' : ''} ${item.cancelled ? 'is-cancelled' : ''} ${item.hidden ? 'is-hidden' : ''}" ${data}><div class="lr-side">${side}</div><div class="lr-main">${main}</div>${resourceStripHtml(item, res, stars ? star : '')}</div>`;
  }).join('');
  const empty = eventsMode ? 'Không có sự kiện trong ngày này.' : 'Không có lịch học trong ngày này.';
  const hint = member && stars && !lessons.length && !dayLessons.length ? '<p class="agenda-empty">Chưa có lịch HIU. Bấm “Cập nhật lịch HIU” để tải file timetable.json.</p>' : '';
  // Tab Sự kiện: sự kiện ĐRL nằm ở danh sách ngay dưới (data-drl-list), dòng "không có sự kiện" cũng do danh sách đó ghi.
  return `${eventRows ? `<div class="agenda-events">${eventRows}</div>` : ''}${lessonRows || (eventRows || eventsMode ? '' : `<p class="agenda-empty">${empty}</p>`)}${hint}`;
}

// Sự kiện ĐRL (database drlEvents): ngày, tên ngắn, CLB, nhãn điểm + tiêu chí, học kì, link bài.
const WEEKDAY_NAMES = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const dayMonth = iso => { const date = fromIsoDate(iso); return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`; };
const safeLink = url => /^https?:\/\//i.test(url || '') ? url : '';
// Sự kiện ĐRL: tên + các thẻ riêng (điểm, tiêu chí, học kì, khoảng ngày nếu nhiều ngày, link bài gốc); điểm âm tô đỏ.
function drlItemHtml(item, { canMark = false, admin = false, leaving = null } = {}) {
  const tileIso = item.ongoing ? item.end : item.start;
  const points = pointsLabel(item.points);
  const range = item.start !== item.end ? `${dayMonth(item.start)} – ${dayMonth(item.end)}` : '';
  const link = safeLink(item.link);
  const chips = [
    points.text ? `<span class="drl-chip is-points${points.negative ? ' is-negative' : ''}"${points.negative ? ' title="Cảnh báo trừ điểm"' : ''}>${escapeHtml(points.text)}${item.rule === 'absent' ? ' nếu không tham gia' : ''}</span>` : '',
    item.criterion ? `<span class="drl-chip">${escapeHtml(item.criterion)}</span>` : '',
    item.semester ? `<span class="drl-chip">${escapeHtml(item.semester)}</span>` : '',
    range ? `<span class="drl-chip">${escapeHtml(range)}</span>` : '',
    link ? `<a class="drl-chip is-link" href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer">Xem bài gốc ↗</a>` : ''
  ].join('');
  // Ô check của Member: Đã đăng kí vẫn hiện; ba ô còn lại tick thì sự kiện ẩn khỏi lịch.
  // Guest vẫn thấy 4 ô, bấm vào thì báo cần đăng nhập (không lưu).
  // Hiệu ứng tính theo thời điểm tick (animation-delay âm) để vẽ lại giữa chừng không bị giật.
  const now = Date.now();
  const fadeOf = field => {
    const at = leaving?.fields.get(field);
    if (at === undefined) return '';
    const elapsed = now - at;
    return elapsed >= 2000 ? ' class="is-gone"' : ` class="is-fading" style="animation-delay:-${elapsed}ms"`;
  };
  const checks = item.key ? `<div class="drl-checks" data-drl-key="${escapeHtml(item.key)}"${canMark ? '' : ' data-drl-locked'}>${DRL_MARKS.map(({ field, label }) => `<label${fadeOf(field)}><input type="checkbox" data-drl-mark="${field}"${canMark && item.mark?.[field] ? ' checked' : ''}><span>${label}</span></label>`).join('')}</div>` : '';
  // Admin: bánh răng dưới ô ngày để chỉnh sự kiện (điểm, tiêu chí, cách tính…).
  const gear = admin && item.key ? `<button type="button" class="drl-gear" data-drl-edit="${escapeHtml(item.key)}" title="Chỉnh sự kiện" aria-label="Chỉnh sự kiện ${escapeHtml(item.title)}">${icon('cog', 20)}</button>` : '';
  // Nhãn trạng thái Đang diễn ra / Sắp bắt đầu (trong 3 ngày tới): nằm trong cột ngày, dưới thứ (anh chốt 0.7.18, trước nằm dưới tiêu đề).
  const soonText = item.soon === 1 ? 'ngày mai' : `còn ${item.soon} ngày`;
  // Tag "Cập nhật": sự kiện tạo từ bài nhắc lại có đổi ngày / điểm (drl-import.js).
  const tags = [item.updateOf ? '<span class="drl-live is-update" title="Bài cập nhật của một sự kiện đã đăng (đổi ngày hoặc điểm)">Cập nhật</span>' : '',
    item.ongoing ? '<span class="drl-live">Đang diễn ra</span>' : item.soon ? `<span class="drl-live is-soon">Sắp bắt đầu<br>${soonText}</span>` : ''].filter(Boolean);
  const status = tags.length ? `<div class="drl-status">${tags.join('')}</div>` : '';
  const tile = `<div class="drl-date"><small>${item.ongoing ? 'Đến' : '&nbsp;'}</small><strong>${dayMonth(tileIso)}</strong><span>${WEEKDAY_NAMES[fromIsoDate(tileIso).getDay()]}</span>${status}${gear}</div>`;
  const classes = ['drl-item', item.ongoing ? 'is-ongoing' : '', item.mark?.registered ? 'is-registered' : '', item.muted && !leaving ? 'is-muted' : '', leaving ? 'is-leaving' : ''].filter(Boolean).join(' ');
  const leaveStyle = leaving ? ` style="animation-delay:${2000 - (now - leaving.start)}ms"` : '';
  const name = admin && item.key ? `<button type="button" class="drl-title-edit" data-drl-edit="${escapeHtml(item.key)}" title="Bấm để chỉnh sự kiện">${escapeHtml(item.title)}</button>` : escapeHtml(item.title);
  return `<div class="${classes}"${leaveStyle}>${tile}<div class="drl-body"><h4>${name}</h4><div class="drl-chips">${chips}</div>${checks}</div></div>`;
}
// leaving: khoá → { start, fields: Map(ô → lúc tick) } — thẻ vừa tick ô làm ẩn, còn đang chạy hiệu ứng 4 giây.
// Trạng thái đóng/mở 3 nhóm Sắp diễn ra / Đang diễn ra / Đã kết thúc trong phiên (tải lại trang về mặc định).
const drlGroupOpen = new Map();
function drlListHtml(drl, todayIso, { iso = todayIso, hasDayEvents = false, marks = null, canMark = false, showHidden = false, admin = false, leaving = new Map() } = {}) {
  if (!drl.fetchedAt) return `<p class="agenda-empty">${drl.error ? 'Chưa tải được sự kiện.' : 'Đang tải sự kiện…'}</p>`;
  const shown = list => (showHidden ? list : list.filter(item => !item.muted || leaving.has(item.key)));
  const card = item => drlItemHtml(item, { canMark, admin, leaving: showHidden ? null : leaving.get(item.key) });
  if (iso !== todayIso) {
    const all = drlEventsForDay(drl.items, iso, todayIso, { marks, showHidden: true });
    const hiddenCount = all.filter(item => item.muted).length;
    const toggle = hiddenCount ? `<button type="button" class="text-btn drl-show-hidden" data-drl-show-hidden>${showHidden ? 'Ẩn lại' : `Hiện ${hiddenCount} sự kiện đã ẩn`}</button>` : '';
    const items = shown(all);
    return (items.length ? items.map(card).join('') : hasDayEvents ? '' : '<p class="agenda-empty">Không có sự kiện trong ngày này.</p>') + toggle;
  }
  // Hôm nay: danh sách Sự kiện chia 3 nhóm; Admin thấy thêm danh sách "Cần điền" (Haiku chưa điền đủ) ở trên cùng.
  const sections = drlEventSections(drl.items, todayIso, { marks, showHidden: true });
  const hiddenCount = [...sections.upcoming, ...sections.ongoing, ...sections.ended].filter(item => item.muted).length;
  const toggle = hiddenCount ? `<button type="button" class="text-btn drl-show-hidden" data-drl-show-hidden>${showHidden ? 'Ẩn lại' : `Hiện ${hiddenCount} sự kiện đã ẩn`}</button>` : '';
  const review = admin ? drlNeedsFilling(drl.items) : [];
  // Ghi chú "Nghi trùng:" có link bài nghi trùng: chữ trong nút bỏ link, link hiện riêng bên dưới (mở tab mới) kèm link bài này để so.
  const reviewLinks = item => {
    const links = String(item.note || '').match(/https?:\/\/\S+/g) || [];
    if (!links.length) return '';
    const own = safeLink(item.link) ? `<a href="${escapeHtml(safeLink(item.link))}" target="_blank" rel="noopener noreferrer">Bài này ↗</a>` : '';
    return `<span class="drl-review-links">${own}${links.map((link, i) => `<a href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer">Bài nghi trùng${links.length > 1 ? ` ${i + 1}` : ''} ↗</a>`).join('')}</span>`;
  };
  const reviewNote = item => String(item.note || '').replace(/\s*https?:\/\/\S+/g, '').trim() || 'thiếu thông tin';
  const reviewHtml = review.length ? `<details class="drl-review" open><summary>Cần điền <small>${review.length}</small></summary><ul>${review.map(item => `<li><button type="button" class="drl-review-item" data-drl-fill="${escapeHtml(item.key)}"><b>${escapeHtml(item.title || 'Bài chưa có tên')}</b><span>${escapeHtml([item.club, item.postedAt ? dayMonth(item.postedAt) : '', reviewNote(item)].filter(Boolean).join(', '))}</span></button>${reviewLinks(item)}</li>`).join('')}</ul></details>` : '';
  // Nhóm đã thu gọn/mở ra giữ nguyên khi danh sách vẽ lại (vd sau khi tick ô).
  const group = (title, list, defaultOpen = true) => {
    const items = shown(list);
    const body = items.length ? items.map(card).join('') : '<p class="agenda-empty">Không có sự kiện.</p>';
    const open = drlGroupOpen.get(title) ?? defaultOpen;
    return `<details class="drl-group" data-drl-group="${title}"${open ? ' open' : ''}><summary>${title} <small>${items.length}</small></summary><div class="drl-list">${body}</div></details>`;
  };
  return reviewHtml + group('Sắp diễn ra', sections.upcoming) + group('Đang diễn ra', sections.ongoing) + group('Đã kết thúc', sections.ended, false) + toggle;
}
const signed = value => (value > 0 ? `+${value}` : String(value));
// Theo dõi điểm rèn luyện theo phiếu ĐRL (src/data/drl-criteria.js): mỗi học kì = các hàng tiêu chí "Tiêu chí 1 (Ý thức học tập) 13/40".
// Bấm hàng tiêu chí → các mục con; bấm mục con → mức điểm (chọn/tick/nhập), sự kiện "Đã tham gia" tự cộng vào mục của tiêu chí đó.
// Trạng thái mở/đóng nhớ trong localStorage.
const DRL_OPEN_KEY = 'myhome.drlOpen';
const readDrlOpen = () => { try { return new Set(JSON.parse(localStorage.getItem(DRL_OPEN_KEY) || '[]')); } catch { return new Set(); } };
function rememberDrlOpen(key, isOpen) {
  const open = readDrlOpen();
  if (isOpen) open.add(key); else open.delete(key);
  try { localStorage.setItem(DRL_OPEN_KEY, JSON.stringify([...open].slice(-200))); } catch { /* bỏ qua */ }
}
const pointsWord = value => `${value > 0 ? '+' : ''}${value} điểm`;
// Đạt tối đa: số to hơn, màu xanh lá.
const drlScoreText = (score, max) => `<b${max && Number(score) >= max ? ' class="is-full"' : ''}>${escapeHtml(String(score))}${max ? `<small> /${max}</small>` : ''}</b>`;
function drlEventList(items) {
  if (!items.length) return '<p class="drl-part-empty">Chưa có sự kiện nào được tick “Đã tham gia”.</p>';
  return `<ul>${items.map(item => {
    const link = safeLink(item.link);
    const name = link ? `<a href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.title || 'Sự kiện')} ↗</a>` : `<span>${escapeHtml(item.title || 'Sự kiện')}</span>`;
    // Sự kiện "trừ nếu không tham gia": chưa tick → trừ (chưa tham gia); đã tick → 0.
    const value = item.missed ? `${pointsLabel(item.points).text} · chưa tham gia` : item.excused ? '0 · đã tham gia' : pointsLabel(item.points).text || '0';
    const remove = item.missed ? '<span></span>' : `<button type="button" class="drl-track-remove" data-drl-unjoin="${escapeHtml(item.key)}" title="Bỏ “Đã tham gia”" aria-label="Bỏ đã tham gia ${escapeHtml(item.title || '')}">×</button>`;
    return `<li${item.missed ? ' class="is-missed"' : ''}>${name}<span class="drl-track-meta">${escapeHtml(value)}${item.start && !item.missed ? ` · ${dayMonth(item.start)}` : ''}</span>${remove}</li>`;
  }).join('')}</ul>`;
}
function drlPartHtml(part, { semester, group, events }) {
  const data = `data-drl-part="${escapeHtml(part.id)}" data-drl-kind="${part.kind}" data-drl-semester="${escapeHtml(semester)}"`;
  const has = part.value !== undefined && part.value !== null && part.value !== '';
  switch (part.kind) {
    case 'fixed': return `<p class="drl-part-line">${escapeHtml(part.label)}: <b>${part.points} điểm</b></p>`;
    case 'events': return `<div class="drl-part-events"><p class="drl-part-line">Sự kiện (tự cộng/trừ): <b>${escapeHtml(signed(part.score))}</b></p>${drlEventList(events)}</div>`;
    case 'check': return `<label class="drl-part-check"><input type="checkbox" ${data}${part.value ? ' checked' : ''}><span>${escapeHtml(part.label)} (${pointsWord(part.points)})</span></label>`;
    case 'choice': return `<fieldset class="drl-part-choice"><legend>${escapeHtml(part.label)}</legend>${part.options.map(([text, points]) => `<label><input type="radio" name="drl-${group}-${escapeHtml(part.id)}" value="${points}" ${data}${has && Number(part.value) === points ? ' checked' : ''}><span>${escapeHtml(text)} (${points} điểm)</span></label>`).join('')}${has ? `<button type="button" class="text-btn drl-part-clear" data-drl-clear="${escapeHtml(part.id)}" data-drl-semester="${escapeHtml(semester)}">Bỏ chọn</button>` : ''}</fieldset>`;
    default: {
      const unit = part.kind === 'count' ? ` (${pointsWord(part.points)}/lần)` : part.kind === 'deduct' ? ' (điểm)' : '';
      const suffix = part.kind === 'count' ? '<small>lần</small>' : '';
      const min = part.kind === 'number' ? '' : ' min="0"';
      return `<label class="drl-part-number"><span>${escapeHtml(part.label)}${unit}</span><input type="number" step="1"${min} inputmode="numeric" class="drl-extra-input" ${data} value="${has ? escapeHtml(String(part.value)) : ''}" placeholder="0">${suffix}</label>`;
    }
  }
}
// ranking (Admin): chỉ khung học kì hiện tại, bên dưới là Bảng xếp hạng ĐRL của các Member (anh chốt 2026-12-24).
// Hướng dẫn (anh chốt 2026-12-25): các mục ĐRL người dùng tự thêm để tổng điểm chính xác hơn.
const DRL_SELF_ITEMS = [
  ['Tiêu chí 1', ['Kết quả học tập', 'Điểm học tập tăng so với học kỳ trước']],
  ['Tiêu chí 2', ['ĐRL học kì liền trước từ khá trở lên']],
  ['Tiêu chí 5', ['Học bổng', 'Danh hiệu']],
  ['Điểm thưởng', ['Ban cán sự', 'Đảng viên']]
];
const DRL_SELF_ITEMS_NOTE = `<li>Các mục ĐRL người dùng tự thêm để hiển thị tổng điểm chính xác hơn<ul>${DRL_SELF_ITEMS.map(([group, items]) => `<li>${group}<ul>${items.map(item => `<li>${item}</li>`).join('')}</ul></li>`).join('')}</ul></li>`;
function drlTrackingHtml(marks, extra = {}, todayIso = '', { events = [], ranking = null } = {}) {
  const open = readDrlOpen();
  const current = currentSemesterLabel(todayIso);
  const all = drlTracking(marks, { ensure: current, events });
  const semesters = ranking ? all.filter(semester => semester.label === current) : all;
  return semesters.map((semester, index) => {
    const score = drlScore(semester.criteria, extra?.[semester.label] || {});
    const sections = score.sections.map(section => {
      const key = `${semester.label}|${section.code}`;
      const label = /^TC\d$/.test(section.code) ? `Tiêu chí ${section.code.slice(2)} (${section.short})` : section.short;
      const items = section.items.map(item => {
        // Hàng "Khác": ô nhập hiện luôn, không cần bấm mở.
        if (item.inline) return `<div class="drl-other">${item.parts.map(part => drlPartHtml(part, { semester: semester.label, group: index, events: section.events })).join('')}<b>${escapeHtml(signed(item.score))}</b></div>`;
        const itemKey = `${key}|${item.id}`;
        const notes = item.notes?.length ? `<ul class="drl-rubric-notes">${item.notes.map(note => `<li>${escapeHtml(note)}</li>`).join('')}</ul>` : '';
        const parts = item.parts.map(part => drlPartHtml(part, { semester: semester.label, group: index, events: section.events })).join('');
        return `<details class="drl-rubric" data-drl-open="${escapeHtml(itemKey)}"${open.has(itemKey) ? ' open' : ''}><summary><span>${escapeHtml(item.name)}</span>${drlScoreText(item.max ? item.shown : signed(item.score), item.max)}</summary><div class="drl-rubric-body">${notes}${parts}</div></details>`;
      }).join('');
      return `<details class="drl-crit" data-drl-open="${escapeHtml(key)}"${open.has(key) ? ' open' : ''}><summary class="drl-track-head" title="${escapeHtml(`${section.roman}. ${section.name}`)}"><span>${escapeHtml(label)}</span>${drlScoreText(section.max ? section.shown : signed(section.score), section.max)}</summary><div class="drl-crit-body"><p class="drl-crit-name">${escapeHtml(`${section.roman}. ${section.name}`)}</p>${items}</div></details>`;
    }).join('');
    // Sự kiện có tiêu chí lạ (không phải TC1–TC5): vẫn liệt kê để anh thấy, nhưng không tính điểm.
    const unknown = semester.criteria.filter(entry => !/^TC[1-5]$/.test(entry.criterion) && entry.items.length).flatMap(entry => entry.items);
    const other = unknown.length ? `<div class="drl-track-criterion"><p class="drl-part-line">Sự kiện chưa rõ tiêu chí (không tính điểm)</p>${drlEventList(unknown)}</div>` : '';
    return `<section class="drl-track-semester"><header><h4>${escapeHtml(semester.label)}</h4><strong>${escapeHtml(String(score.shownTotal))}/100 · ${escapeHtml(score.rank)}</strong></header>${sections}${other}</section>`;
  }).join('') + (ranking ? drlRankingHtml(ranking.rows, { semester: current, loading: ranking.loading, error: ranking.error, open: open.has('ranking-all') }) : '') + '<ul class="drl-track-note"><li>Bấm vào từng tiêu chí để xem chi tiết</li><li>Sự kiện “Đã tham gia” tự động cộng vào mục phù hợp</li><li>Mục “Khác” để tự nhập điểm</li><li>Đăng nhập tài khoản để lưu thông tin</li>' + DRL_SELF_ITEMS_NOTE + '</ul>';
}

// Tên học phần trong ô lịch: mỗi tên 1 dòng; dài quá thì co chữ dần (nhỏ nhất 5.5px).
// Vẫn không vừa: thấy được ≥ 85% tên thì cắt bằng …, ít hơn (ô điện thoại hẹp) thì dùng tên viết tắt (VĐTL).
const MIN_COURSE_FONT = 5.5;
const MIN_DRL_FONT = 5;
// Co chữ tên học phần / sự kiện cho vừa ô lịch. Ghi và đọc kích thước theo từng lượt cho CẢ lịch (không xen kẽ
// từng ô, từng bước 0,25px): mỗi lần đọc sau khi ghi buộc trình duyệt tính lại bố cục cả trang. Cách cũ làm ~700 lần
// như vậy mỗi lần vẽ lịch, trên iPhone mất ~20 giây và làm trang đứng. Giờ chỉ vài lần.
const fitFontSizes = spans => {
  spans.forEach(span => { span.style.fontSize = ''; });
  const items = spans.map(span => ({
    span,
    size: parseFloat(getComputedStyle(span).fontSize) || 9,
    scroll: span.scrollWidth,
    client: span.clientWidth,
    min: span.closest('.calendar-drl') ? MIN_DRL_FONT : MIN_COURSE_FONT
  }));
  // Chiều rộng chữ tỉ lệ với cỡ chữ: tính thẳng cỡ vừa ô (làm tròn xuống 0,25px, không nhỏ hơn mức tối thiểu).
  let pending = items.filter(item => item.scroll > item.client + 0.5);
  pending.forEach(item => {
    item.size = Math.max(item.min, Math.floor((item.size * item.client) / item.scroll * 4) / 4);
    item.span.style.fontSize = `${item.size}px`;
  });
  // Bù sai số làm tròn: ô nào vẫn tràn thì bớt thêm 0,25px (tối đa 3 lượt).
  for (let round = 0; round < 3 && pending.length; round += 1) {
    pending = pending.filter(item => item.size > item.min && item.span.scrollWidth > item.span.clientWidth + 0.5);
    pending.forEach(item => { item.size = Math.max(item.min, item.size - 0.25); item.span.style.fontSize = `${item.size}px`; });
  }
};

export function fitCourseNames(container) {
  const spans = [...container.querySelectorAll('.calendar-courses span')];
  spans.forEach(span => { if (span.dataset.full) span.textContent = span.dataset.full; });
  fitFontSizes(spans);
  // Co tới mức tối thiểu mà vẫn thiếu nhiều chữ: đổi sang tên ngắn (nếu có) rồi co lại.
  const shorten = spans.filter(span => span.dataset.short && span.clientWidth / span.scrollWidth < 0.85);
  shorten.forEach(span => { span.dataset.full = span.textContent; span.textContent = span.dataset.short; });
  if (shorten.length) fitFontSizes(shorten);
}

const KIND_LABELS = { theory: 'Lý thuyết', practical: 'Thực hành', online: 'Trực tuyến', exam: 'Thi', cancelled: 'Tạm ngưng', custom: 'Học thêm' };
const SESSION_LABELS = { morning: 'sáng', afternoon: 'chiều', evening: 'tối' };

// Mỗi ô ngày: số ngày ở giữa, cột chấm bên phải (trên = sáng, giữa = chiều, dưới = tối), màu theo loại buổi.
function calendarHtml({ year, month, selectedIso, todayIso, events, lessons, member, starredDays = new Set(), drlDays = new Set() }) {
  const eventDays = new Set(events.map(item => item.date));
  const holidayDays = new Set(events.filter(item => item.kind === 'holiday').map(item => item.date));
  const head = WEEKDAY_HEADERS.map(label => `<span class="calendar-weekday">${label}</span>`).join('');
  const cells = monthGrid(year, month).flat().map(cell => {
    const classes = ['calendar-day', cell.inMonth ? '' : 'is-outside', cell.iso === todayIso ? 'is-today' : '', cell.iso === selectedIso ? 'is-selected' : '', holidayDays.has(cell.iso) ? 'is-holiday' : '', starredDays.has(cell.iso) ? 'is-starred' : ''].filter(Boolean).join(' ');
    const marks = member ? daySessionMarks(lessons, cell.iso) : null;
    const dots = marks ? `<span class="session-dots">${['morning', 'afternoon', 'evening'].map(session => `<i class="session-dot ${marks[session] || 'none'}"${marks[session] ? ` title="Buổi ${SESSION_LABELS[session]}: ${KIND_LABELS[marks[session]]}"` : ''}></i>`).join('')}</span>` : '';
    // Tab Sự kiện có chữ "Sự kiện": giữ chỗ cột chấm (ẩn) để số ngày cùng độ cao với tab Lịch học.
    const dotSlots = !marks && drlDays.size ? '<span class="session-dots" aria-hidden="true"><i class="session-dot none"></i><i class="session-dot none"></i><i class="session-dot none"></i></span>' : '';
    // Tên học phần đầy đủ ngay dưới cột chấm, căn giữa, mỗi học phần 1 dòng (tối đa 2 học phần).
    const courses = member ? dayCourseNames(lessons, cell.iso) : [];
    const drlDay = drlDays.has(cell.iso);
    // Tab Sự kiện: 6 chữ đầu tên từng sự kiện ĐRL của ngày, mỗi sự kiện một dòng.
    const drlNames = drlDay ? drlDays.get(cell.iso) : [];
    const courseHtml = drlDay ? `<span class="calendar-courses calendar-drl" title="${escapeHtml(drlNames.map(entry => entry.full).join('\n'))}">${drlNames.map(entry => `<span>${escapeHtml(entry.short)}</span>`).join('')}</span>` : courses.length ? `<span class="calendar-courses" title="${escapeHtml(courses.map(entry => entry.full).join(', '))}">${courses.slice(0, 2).map(entry => `<span data-short="${escapeHtml(entry.short)}">${escapeHtml(entry.name)}</span>`).join('')}</span>` : '';
    const label = [cell.iso, ...courses.map(entry => entry.full), ...(marks ? Object.entries(marks).filter(([, kind]) => kind).map(([session, kind]) => `buổi ${SESSION_LABELS[session]} ${KIND_LABELS[kind]}`) : []), eventDays.has(cell.iso) || drlDay ? 'có sự kiện' : ''].filter(Boolean).join(', ');
    return `<button type="button" class="${classes}" data-calendar-day="${cell.iso}" aria-label="${escapeHtml(label)}"${cell.iso === selectedIso ? ' aria-pressed="true"' : ''}><span class="calendar-day-number">${cell.day}${eventDays.has(cell.iso) ? '<i class="event-mark"></i>' : ''}</span>${courseHtml}${dots}${dotSlots}</button>`;
  }).join('');
  const legend = member ? `<div class="calendar-legend">${Object.entries(KIND_LABELS).map(([kind, text]) => `<span><i class="session-dot ${kind}"></i>${text}</span>`).join('')}</div>` : '';
  return `<div class="calendar-head">${head}</div><div class="calendar-days${member || drlDays.size ? ' with-courses' : ''}">${cells}</div>${legend}`;
}

// Deadline = buổi thi + buổi có sao; nút cờ lê để sửa tên, thông báo hoặc xoá khỏi danh sách.
const deadlineMeta = item => item.note ? [item.note] : [item.starred ? `★ ${LESSON_TYPE_LABELS[item.type] || 'Buổi học'}${item.start ? ` lúc ${item.start}` : ''}` : (item.start ? `Thi lúc ${item.start}` : 'Thi'), item.room].filter(Boolean);
// Đếm ngược tính tại máy, không đọc thêm Firestore.
function countdownHtml(iso, todayIso, soonLimit) {
  const days = Math.round((fromIsoDate(iso) - fromIsoDate(todayIso)) / 86_400_000);
  const label = days <= 0 ? 'Hôm nay' : days === 1 ? 'Ngày mai' : `Còn ${days} ngày`;
  return `<p class="deadline-countdown${iso <= soonLimit ? ' soon' : ''}">${label}</p>`;
}
function deadlinesHtml({ member, lessons, todayIso, starred = {}, edits = {} }) {
  if (!member) return '<p class="agenda-empty">Chưa có lịch thi.</p>';
  const items = upcomingDeadlines(lessons, todayIso, { starred, edits });
  if (!items.length) return `<p class="agenda-empty">${lessons.length ? 'Chưa có lịch thi hay buổi đánh dấu sao sắp tới.' : 'Chưa có lịch HIU.'}</p>`;
  const soonLimit = toIsoDate(new Date(fromIsoDate(todayIso).getTime() + 7 * 86_400_000));
  return items.map(item => {
    const date = fromIsoDate(item.date);
    const tool = `<button type="button" class="deadline-edit" data-edit-deadline="${escapeHtml(item.key)}" aria-label="Sửa deadline ${escapeHtml(item.title)}" title="Sửa / xoá">${icon('wrench', 17)}</button>`;
    return `<div class="deadline-item${item.starred ? ' is-starred' : ''}"><div class="date-tile ${item.date <= soonLimit ? 'soon' : ''}"><strong>${date.getDate()}</strong><span>${SHORT_MONTHS[date.getMonth()]}</span></div><div><h4>${escapeHtml(item.title)}</h4><p class="day-lesson-meta">${deadlineMeta(item).map(value => `<span>${escapeHtml(value)}</span>`).join('')}</p>${countdownHtml(item.date, todayIso, soonLimit)}</div>${tool}</div>`;
  }).join('');
}

const TYPE_OPTIONS = ['extra', 'makeup', 'event', 'theory', 'practical', 'online', 'exam'];
// Bảng thêm/sửa nội dung tự thêm: bố cục giống thẻ buổi học bên dưới lịch.
// lesson = sửa một buổi HIU (có Tạm ngưng, Ẩn buổi, Về lịch HIU; không có ghi chú).
function customDialogHtml(item, dateLabel, { lesson = false, edited = false } = {}) {
  const value = key => escapeHtml(item?.[key] || '');
  const heading = lesson ? 'Sửa buổi học' : item?.id ? 'Sửa nội dung' : 'Thêm vào lịch';
  const extra = lesson
    ? `<label class="custom-check"><input type="checkbox" name="cancelled"${item?.cancelled ? ' checked' : ''}> Tạm ngưng</label>`
    : `<textarea name="note" maxlength="600" rows="2" placeholder="Ghi chú" aria-label="Ghi chú">${value('note')}</textarea>`;
  const left = lesson
    ? `<div class="dialog-left"><button type="button" class="text-btn" data-delete-item>Ẩn buổi này</button>${edited ? '<button type="button" class="text-btn" data-reset-item>Về lịch HIU</button>' : ''}</div>`
    : item?.id ? '<button type="button" class="text-btn" data-delete-item>Xoá</button>' : '<span></span>';
  return `<div class="drive-editor" role="dialog" aria-modal="true" aria-labelledby="custom-dialog-title" data-custom-dialog>
    <form class="drive-editor-panel custom-dialog" data-custom-form>
      <header><div><h2 id="custom-dialog-title">${heading}</h2><p>${escapeHtml(dateLabel)}</p></div><button type="button" data-close-dialog aria-label="Đóng">×</button></header>
      ${lesson ? '<p class="custom-hint">Phần anh sửa được giữ khi cập nhật TKB. Nếu HIU thay đổi buổi này, web sẽ báo để anh chọn giữ bản nào.</p>' : ''}
      <div class="day-lesson custom-form-card">
        <div class="day-lesson-side custom-times"><input type="time" name="start" value="${value('start')}" aria-label="Giờ bắt đầu"><input type="time" name="end" value="${value('end')}" aria-label="Giờ kết thúc"></div>
        <div class="custom-fields">
          <input name="subject" maxlength="120" required placeholder="Nội dung, ví dụ: Học thêm Giải phẫu" value="${value('subject')}" aria-label="Nội dung">
          <div class="custom-meta"><select name="type" aria-label="Loại">${TYPE_OPTIONS.map(type => `<option value="${type}"${(item?.type || 'extra') === type ? ' selected' : ''}>${LESSON_TYPE_LABELS[type]}</option>`).join('')}</select><input name="room" maxlength="80" placeholder="Phòng / địa điểm" value="${value('room')}" aria-label="Phòng"><input name="teacher" maxlength="80" placeholder="Giảng viên" value="${value('teacher')}" aria-label="Giảng viên"></div>
          ${extra}
        </div>
      </div>
      <p class="drive-editor-error" data-dialog-error role="alert"></p>
      <footer>${left}<div><button type="button" class="outline-btn" data-close-dialog>Huỷ</button><button type="submit" class="primary-btn">Lưu</button></div></footer>
    </form>
  </div>`;
}

// Thông báo khi TKB mới khác với buổi anh đã sửa: anh chọn giữ bản sửa hay dùng lịch HIU.
const conflictValue = (field, value) => field === 'cancelled' ? (value ? 'có' : 'không') : field === 'type' ? (LESSON_TYPE_LABELS[value] || value) : field === 'date' && value ? formatShortVietnameseDate(fromIsoDate(value)) : (value || 'trống');
function lessonConflictsHtml(conflicts) {
  if (!conflicts.length) return '';
  const rows = conflicts.map(item => {
    const base = item.edit.base;
    const what = `${escapeHtml(base.subject)} · ${escapeHtml(formatShortVietnameseDate(fromIsoDate(base.date)))}${base.start ? ` lúc ${escapeHtml(base.start)}` : ''}`;
    const detail = item.kind === 'missing'
      ? 'Lịch HIU mới không còn buổi này (hoặc đã đổi ngày/giờ).'
      : `Lịch HIU mới đổi ${item.changes.map(change => `${change.label}: ${escapeHtml(conflictValue(change.field, change.from))} → ${escapeHtml(conflictValue(change.field, change.to))}`).join('; ')}.`;
    return `<li><div><strong>${what}</strong><span>${detail}</span></div><div><button type="button" class="text-btn" data-conflict-keep="${escapeHtml(item.key)}">Giữ bản anh sửa</button><button type="button" class="text-btn" data-conflict-drop="${escapeHtml(item.key)}">${item.kind === 'missing' ? 'Bỏ bản sửa' : 'Dùng lịch HIU mới'}</button></div></li>`;
  }).join('');
  return `<p><strong>Lịch HIU đã thay đổi ở ${conflicts.length} buổi anh từng sửa.</strong> Anh chọn giữ bản nào:</p><ul>${rows}</ul>`;
}

// Ghi chú: mỗi ghi chú một thẻ, bấm để sửa/xoá; thẻ cuối để thêm mới.
const noteDate = value => { const date = new Date(value); return Number.isNaN(date.getTime()) ? '' : formatShortVietnameseDate(date); };
function notesHtml(notes, readOnly) {
  const cards = notes.map(note => `<button type="button" class="note-card" data-edit-note="${escapeHtml(note.id)}"${readOnly ? ' disabled' : ''}><span class="note-text">${escapeHtml(note.text)}</span><small>${escapeHtml(noteDate(note.updatedAt))}</small></button>`).join('');
  const add = readOnly ? '' : `<button type="button" class="note-card note-add" data-add-note>${icon('plus', 16)} Nhấp để thêm ghi chú</button>`;
  return cards + add || '<p class="agenda-empty">Chưa có ghi chú.</p>';
}
function noteDialogHtml(note) {
  return `<div class="drive-editor" role="dialog" aria-modal="true" aria-labelledby="note-dialog-title" data-note-dialog>
    <form class="drive-editor-panel" data-note-form>
      <header><div><h2 id="note-dialog-title">${note ? 'Sửa ghi chú' : 'Ghi chú mới'}</h2></div><button type="button" data-close-dialog aria-label="Đóng">×</button></header>
      <textarea class="note-editor" name="text" rows="7" maxlength="2000" required placeholder="Viết điều anh cần nhớ…" aria-label="Ghi chú">${escapeHtml(note?.text || '')}</textarea>
      <p class="drive-editor-error" data-dialog-error role="alert"></p>
      <footer>${note ? '<button type="button" class="text-btn" data-delete-item>Xoá</button>' : '<span></span>'}<div><button type="button" class="outline-btn" data-close-dialog>Huỷ</button><button type="submit" class="primary-btn">Lưu</button></div></footer>
    </form>
  </div>`;
}

// Hộp thoại Admin chỉnh một sự kiện ĐRL.
function drlEventDialogHtml(item) {
  const value = field => escapeHtml(item[field] || '');
  const option = (current, list) => list.map(([code, label]) => `<option value="${code}"${current === code ? ' selected' : ''}>${label}</option>`).join('');
  const criteria = [['', 'Chưa rõ'], ['TC1', 'TC1'], ['TC2', 'TC2'], ['TC3', 'TC3'], ['TC4', 'TC4'], ['TC5', 'TC5'], ['Thưởng', 'Thưởng']];
  if (item.criterion && !criteria.some(([code]) => code === item.criterion)) criteria.push([item.criterion, item.criterion]);
  const absent = item.rule === 'absent';
  return `<div class="drive-editor" role="dialog" aria-modal="true" aria-labelledby="drl-event-dialog-title" data-drl-event-dialog>
    <form class="drive-editor-panel drl-event-form" data-drl-event-form>
      <header><div><h2 id="drl-event-dialog-title">Chỉnh sự kiện</h2><p>${item.needsReview ? `Cần điền: ${escapeHtml(item.note || 'thiếu thông tin')}` : 'Lưu vào cơ sở dữ liệu sự kiện'}</p></div><button type="button" data-close-dialog aria-label="Đóng">×</button></header>
      <label for="drl-ev-title">Tên</label><input id="drl-ev-title" name="title" maxlength="200" value="${value('title')}">
      <div class="drl-event-grid">
        <label>Số điểm<input name="points" inputmode="decimal" value="${value('points')}" placeholder="3 hoặc -5"></label>
        <label>Tiêu chí<select name="criterion">${option(item.criterion || '', criteria)}</select></label>
        <label>Học kì<select name="semester">${option(item.semester || '', [['', 'Chưa rõ'], ['HKI', 'HKI'], ['HKII', 'HKII'], ['HKIII', 'HKIII']])}</select></label>
        <label>Bắt đầu<input type="date" name="start" value="${value('start')}"></label>
        <label>Kết thúc<input type="date" name="end" value="${value('end')}"></label>
      </div>
      <div class="drl-ev-link-row"><label for="drl-ev-link">Link</label>${safeLink(item.link) ? `<a class="drl-ev-open" href="${escapeHtml(safeLink(item.link))}" target="_blank" rel="noopener noreferrer">Mở bài gốc ↗</a>` : ''}</div><input id="drl-ev-link" name="link" type="url" value="${value('link')}">
      <fieldset class="drl-event-rule drl-event-show"><legend>Bài không ghi rõ (đã xem, không bổ sung được)</legend>
        <label><input type="checkbox" name="skipped" data-drl-one${item.skipped && !item.duplicate ? ' checked' : ''}> Vẫn hiện ở lịch sự kiện</label>
        <label><input type="checkbox" name="duplicate" data-drl-one${item.duplicate ? ' checked' : ''}> Không hiện, sự kiện trùng</label>
      </fieldset>
      <fieldset class="drl-event-rule"><legend>Cách tính</legend>
        <label><input type="radio" name="rule" value="join"${absent ? '' : ' checked'}> Cộng điểm khi tham gia</label>
        <label><input type="radio" name="rule" value="absent"${absent ? ' checked' : ''}> Trừ điểm nếu KHÔNG tham gia</label>
      </fieldset>
      <p class="drive-editor-error" data-dialog-error role="alert"></p>
      <footer><span></span><div><button type="button" class="outline-btn" data-close-dialog>Huỷ</button><button type="submit" class="primary-btn">Lưu</button></div></footer>
    </form>
  </div>`;
}
function deadlineDialogHtml(item) {
  return `<div class="drive-editor" role="dialog" aria-modal="true" aria-labelledby="deadline-dialog-title" data-deadline-dialog>
    <form class="drive-editor-panel" data-deadline-form>
      <header><div><h2 id="deadline-dialog-title">Sửa deadline</h2><p>${escapeHtml(formatFullVietnameseDate(fromIsoDate(item.date)))}</p></div><button type="button" data-close-dialog aria-label="Đóng">×</button></header>
      <label for="deadline-title">Tên</label><input id="deadline-title" name="title" maxlength="120" value="${escapeHtml(item.title)}" placeholder="${escapeHtml(item.subject)}">
      <label for="deadline-note">Thông báo</label><input id="deadline-note" name="note" maxlength="200" value="${escapeHtml(item.note)}" placeholder="${escapeHtml(deadlineMeta({ ...item, note: '' }).join(', '))}">
      <p class="drive-editor-error" data-dialog-error role="alert"></p>
      <footer><button type="button" class="text-btn" data-delete-item>Xoá khỏi Deadline</button><div><button type="button" class="outline-btn" data-close-dialog>Huỷ</button><button type="submit" class="primary-btn">Lưu</button></div></footer>
    </form>
  </div>`;
}

export function mountLivingRoom(root, account = null) {
  const readOnly = isReadOnlyRole(previewRole());
  const member = hasPersonalTimetable(account);
  const admin = account?.role === 'admin';
  const drlMember = canMarkDrl(account);

  const now = new Date();
  const todayIso = toIsoDate(now);
  const view = { drlMarks: {}, drlExtra: {}, drlScanAt: '', drlShowHidden: false, drlUpdating: false, selectedIso: todayIso, year: now.getFullYear(), month: now.getMonth(), lessons: [], custom: [], deadlineEdits: {}, lessonEdits: {}, scannedAt: '', customEvents: [], personalTitles: {}, publicPlans: {}, libLinks: {}, ankiIndex: {}, starred: {}, drl: { items: [], fetchedAt: '', error: '' } };
  // Tên bài: tên riêng Member đã gõ, nếu chưa có thì lấy tên Admin đã đăng.
  const lessonTitles = () => {
    const titles = {};
    for (const plan of Object.values(view.publicPlans)) for (const item of plan?.sessions || []) if (item?.key && item.title) titles[item.key] = item.title;
    for (const [key, title] of Object.entries(view.personalTitles)) if (title) titles[key] = title;
    return titles;
  };
  // Lịch HIU sau khi áp phần anh tự sửa; view.lessons giữ nguyên bản HIU để gộp khi cập nhật TKB.
  const effective = () => applyLessonEdits(view.lessons, view.lessonEdits);
  const starredDays = lessons => new Set(lessons.filter(item => view.starred[item.titleKey || lessonTitleKey(item)]).map(item => item.date));
  const status = root.querySelector('[data-timetable-status]');
  const addForm = root.querySelector('[data-calendar-add]');

  // Sự kiện = ngày lễ lớn + sự kiện Admin thêm; Lịch học = lịch học HIU của chính tài khoản (+ nội dung học thêm).
  const MODE_KEY = 'myhome-calendar-mode';
  const readMode = () => { try { return localStorage.getItem(MODE_KEY) === 'common' ? 'common' : 'personal'; } catch { return 'personal'; } };
  view.mode = member ? readMode() : 'common';
  const personal = () => view.mode === 'personal';
  const NO_TIMETABLE = 'Lịch học chỉ hỗ trợ tài khoản Member';
  // Bản Việt hóa, Sách giải phẫu (0.7.57): chuyển từ Thư viện ra cạnh Sự kiện / Lịch học, bấm là mở tủ sách.
  root.querySelector('[data-open-books="translated"]')?.addEventListener('click', openTranslatedBooks);
  root.querySelector('[data-open-books="anatomy"]')?.addEventListener('click', openAnatomyBooks);
  root.querySelectorAll('[data-calendar-mode]').forEach(button => button.addEventListener('click', () => {
    // Mọi tài khoản đều chuyển được hai tab; User/Guest ở Lịch học thấy lịch trống + dòng nhắc (không nhớ lựa chọn, không đọc dữ liệu riêng).
    view.mode = button.dataset.calendarMode;
    if (member) try { localStorage.setItem(MODE_KEY, view.mode); } catch { /* chỉ là ghi nhớ lựa chọn */ }
    draw();
  }));
  // Bảng xếp hạng: lần đầu mở tab Sự kiện mới đọc (1 lượt). Công khai, Khách cũng xem (anh dặn 2026-12-10).
  // Member (0.7.18): tab Sự kiện có Bảng xếp hạng ĐRL, nên Bảng xếp hạng chung chuyển sang tab Lịch học, trong khung bên phải.
  // 0.7.25: User và Khách cũng thấy cả hai bảng, bố trí như Member (anh chốt 2026-12-25).
  const memberRole = ['member', 'user', 'guest'].includes(account?.role);
  const bottomBoard = root.querySelector('[data-leaderboard]');
  const boardBox = memberRole ? root.querySelector('[data-side-leaderboard]') : bottomBoard;
  if (memberRole && bottomBoard) bottomBoard.hidden = true;
  let boardAsked = false;
  const showLeaderboard = on => {
    if (!boardBox) return;
    boardBox.hidden = !on;
    if (!on || boardAsked) return;
    boardAsked = true;
    boardBox.innerHTML = leaderboardHtml(null).replace(/<p class="leaderboard-empty">.*<\/p>/, '<p class="leaderboard-empty">Đang tải…</p>');
    loadLeaderboard().then(board => { if (boardBox.isConnected) boardBox.innerHTML = leaderboardHtml(board); }, () => { if (boardBox.isConnected) boardBox.innerHTML = leaderboardHtml(null, { error: true }); });
  };
  // Bảng xếp hạng ĐRL (tab Sự kiện, Admin + Member). Đọc 1 lượt khi mở tab, điểm tính lại theo sự kiện mới nhất mỗi lần vẽ.
  // Admin: đọc thẳng ô check của từng Member (chính xác nhất) rồi ghi bù drlScores. Member: đọc drlScores (drl-ranking.js),
  // riêng dòng của mình dùng điểm đang tính và tự ghi lại khi đổi.
  let rankingMembers = null;
  let rankingStored = [];
  let rankingState = 'idle';
  let rankingBackfilled = false;
  let ownSaved = null;
  let ownSavedAtLoad = null; // dòng của mình trong bảng chung lúc tải (để thay bằng điểm đang tính)
  const drlRanking = (todayIso, events) => {
    const semester = currentSemesterLabel(todayIso);
    if (rankingState === 'idle') {
      rankingState = 'loading';
      const loading = admin
        ? Promise.all([loadDrlRankingMembers(), loadDrlScores(semester).catch(() => [])])
        // 0.7.26: Member/User/Khách đọc chung bảng có sẵn shared/drlRanking (1 lượt đọc); User/Member đọc thêm điểm đã lưu của mình.
        // 0.7.27: bảng chưa có (chưa ai đổi điểm từ khi bật, hoặc học kì mới) thì User/Member đọc thẳng sổ điểm drlScores.
        : Promise.all([loadPublicDrlRanking(semester).then(rows => rows.length || !account?.uid ? rows : loadDrlScores(semester).then(list => list.map(({ name, total, rank }) => ({ name, total, rank })))), account?.uid ? loadOwnDrlScore(account.uid).catch(() => null) : null]).then(([stored, saved]) => [null, stored, saved]);
      loading.then(([members, stored, saved]) => {
        rankingMembers = members; rankingStored = stored; rankingState = 'done';
        ownSaved = admin ? null : saved?.semester === semester ? saved : null;
        ownSavedAtLoad = ownSaved;
      }, () => { rankingState = 'error'; }).then(() => { if (!unmounted) draw(); });
    }
    const eventsReady = Boolean(view.drl.fetchedAt);
    if (admin) {
      const rows = rankingMembers ? drlRankingRows(rankingMembers, { semester, events }) : [];
      if (rankingMembers && eventsReady && !rankingBackfilled) {
        rankingBackfilled = true;
        const stored = new Map(rankingStored.map(row => [row.uid, row]));
        rows.forEach(row => { const entry = scoreEntry(row, semester); if (!sameScore(stored.get(row.uid), entry)) saveDrlScore(row.uid, entry).catch(() => {}); });
        // Bỏ điểm cũ của người không còn trong danh sách (không còn là User/Member, bị khoá).
        const kept = new Set(rows.map(row => row.uid));
        rankingStored.filter(row => !kept.has(row.uid)).forEach(row => deleteDrlScore(row.uid).catch(() => {}));
      }
      return { loading: rankingState === 'loading', error: rankingState === 'error', rows };
    }
    const own = view.drlMarksReady && account?.uid ? drlRankingRows([{ uid: account.uid, name: account.name, marks: view.drlMarks, extra: view.drlExtra }], { semester, events })[0] : null;
    if (own && eventsReady && rankingState === 'done') {
      const entry = scoreEntry(own, semester);
      if (!sameScore(ownSaved, entry)) { ownSaved = entry; saveDrlScore(account.uid, entry).catch(() => {}); }
    }
    return { loading: rankingState === 'loading', error: rankingState === 'error', rows: rankingState === 'done' ? mergePublicOwn(rankingStored, ownSavedAtLoad, own) : [] };
  };
  const draw = () => {
    const showPersonal = personal();
    if (!member) { if (showPersonal) showStatus(NO_TIMETABLE, false); else if (status.textContent === NO_TIMETABLE) showStatus(''); }
    root.querySelectorAll('[data-calendar-mode]').forEach(button => { const on = button.dataset.calendarMode === view.mode; button.classList.toggle('is-active', on); button.setAttribute('aria-selected', String(on)); });
    root.querySelector('[data-hiu-update]')?.toggleAttribute('hidden', !showPersonal);
    root.querySelector('[data-drl-update]')?.toggleAttribute('hidden', showPersonal);
    root.querySelector('[data-drl-clubs]')?.toggleAttribute('hidden', showPersonal || !isTauriApp());
    root.querySelector('.calendar-panel')?.classList.toggle('is-events-mode', !showPersonal);
    // Guest cũng tick được (chỉ giữ trên màn hình, không lưu) — xem updateDrlMark.
    const drlMarks = view.drlMarks;
    // Sự kiện Admin đánh dấu trùng: không hiện ở lịch, không tính điểm; riêng danh sách của Admin vẫn có (ẩn sẵn) để bỏ đánh dấu.
    const drlItems = view.drl.items.filter(item => !item.duplicate);
    if (addForm) addForm.hidden = showPersonal;
    // Sự kiện: ngày lễ lớn + sự kiện Admin thêm; Lịch học: chỉ buổi học (TKB + học thêm), không có sự kiện.
    const events = showPersonal ? [] : [...vnHolidays(view.year - 1), ...vnHolidays(view.year), ...vnHolidays(view.year + 1), ...view.customEvents.map(item => ({ ...item, kind: 'custom' }))];
    // Buổi học chỉ hiện ở tab Lịch học; tab Sự kiện chỉ có sự kiện.
    const { lessons: allMine, conflicts } = effective();
    const myLessons = allMine.filter(item => !item.hidden);
    const shownLessons = showPersonal ? myLessons : [];
    const conflictBox = root.querySelector('[data-lesson-conflicts]');
    if (conflictBox) { conflictBox.innerHTML = lessonConflictsHtml(conflicts); conflictBox.hidden = !conflicts.length; }
    const hasLessons = showPersonal && member; // User/Guest ở tab Lịch học: lịch trống, không gợi ý cập nhật HIU.
    // "Cập nhật vào lúc …" khi có nút Cập nhật; nơi khác ghi "TKB quét lúc …".
    const scan = root.querySelector('[data-last-scan]');
    // Tab Sự kiện: giờ Admin cập nhật sự kiện ĐRL xong gần nhất (shared/drlScan).
    const scanText = scanAgoText(showPersonal ? view.scannedAt : view.drlScanAt, new Date());
    if (scan) {
      scan.textContent = showPersonal ? (scanText ? `vào lúc ${scanText}` : '') : scanText ? `Sự kiện cập nhật lúc ${scanText}` : view.drl.error ? 'Chưa tải được sự kiện' : '';
      scan.title = showPersonal ? 'Lần quét thời khoá biểu HIU gần nhất' : 'Lần cập nhật sự kiện gần nhất';
    }
    const drlSection = root.querySelector('[data-drl-section]');
    drlSection.hidden = showPersonal;
    showLeaderboard(memberRole ? showPersonal : !showPersonal);
    if (!showPersonal) root.querySelector('[data-drl-list]').innerHTML = drlListHtml({ ...view.drl, items: admin ? view.drl.items : drlItems }, todayIso, { iso: view.selectedIso, hasDayEvents: events.some(item => item.date === view.selectedIso), marks: drlMarks, canMark: true, showHidden: view.drlShowHidden, admin, leaving: drlLeaving });
    root.querySelector('[data-agenda-date]').innerHTML = dateRow(fromIsoDate(view.selectedIso), view.selectedIso);
    root.querySelector('[data-agenda]').innerHTML = agendaHtml({ iso: view.selectedIso, todayIso, now, lessons: shownLessons, extras: showPersonal ? view.custom : [], hiddenLessons: showPersonal ? allMine.filter(item => item.hidden) : [], events, member: hasLessons, admin, titles: lessonTitles(), starred: view.starred, stars: showPersonal, eventsMode: !showPersonal, resources: { links: view.libLinks, ankiIndex: view.ankiIndex } });
    root.querySelector('[data-month-label]').textContent = `${MONTH_NAMES[view.month]}, ${view.year}`;
    const grid = root.querySelector('[data-calendar-grid]');
    grid.innerHTML = calendarHtml({ year: view.year, month: view.month, selectedIso: view.selectedIso, todayIso, events, lessons: showPersonal ? [...shownLessons, ...view.custom] : shownLessons, member: hasLessons, starredDays: showPersonal ? starredDays(myLessons) : new Set(), drlDays: showPersonal ? new Set() : drlEventDays(drlItems, { marks: drlMarks }) });
    fitCourseNames(grid);
    // Tab Lịch học: khung Deadline (của riêng tài khoản Member). Tab Sự kiện: khung "Sự kiện đã tham gia".
    // Tab Sự kiện: khung bên phải (chỗ Deadline) là Theo dõi Điểm rèn luyện (Member trở lên).
    root.querySelector('[data-side-kicker]').innerHTML = showPersonal ? `${icon('calendar', 17)} Sắp tới` : `${icon('calendar', 17)} Điểm rèn luyện`;
    // Tab Sự kiện: chỉ dòng nhỏ "Điểm rèn luyện", không lặp tiêu đề to.
    const sideTitle = root.querySelector('[data-side-title]');
    sideTitle.textContent = 'Deadline';
    sideTitle.hidden = !showPersonal;
    root.querySelector('[data-deadlines]').innerHTML = showPersonal ? deadlinesHtml({ member, lessons: [...myLessons, ...view.custom], todayIso, starred: view.starred, edits: view.deadlineEdits }) : `<div class="drl-tracking">${drlTrackingHtml(view.drlMarks, view.drlExtra, todayIso, { events: drlItems, ranking: admin || memberRole ? drlRanking(todayIso, drlItems) : null })}</div>`;
    if (addForm && !addForm.elements.date.value) addForm.elements.date.value = view.selectedIso;
    root.querySelector('[data-drl-show-hidden]')?.addEventListener('click', () => { view.drlShowHidden = !view.drlShowHidden; draw(); });
    // Tick ô check: Member lưu ngay (kèm ảnh chụp thông tin sự kiện để Theo dõi ĐRL vẫn đủ khi sự kiện bị sửa / xoá).
    const drlSections = drlEventSections(drlItems, todayIso, { marks: drlMarks, showHidden: true });
    const drlGroups = new Map([...drlSections.upcoming, ...drlSections.ongoing, ...drlSections.ended, ...drlEventsOn(drlItems, view.selectedIso, { marks: drlMarks, showHidden: true })].map(item => [item.key, item]));
    root.querySelectorAll('[data-drl-key] input[data-drl-mark]').forEach(input => input.addEventListener('change', () => {
      const key = input.closest('[data-drl-key]').dataset.drlKey;
      const group = drlGroups.get(key);
      if (!group) return;
      // Lưu ngay. Tick ô làm ẩn thẻ (Đã tham gia/Trùng/Ẩn): ô tick xanh, mờ dần 2 giây rồi biến mất, sau đó cả thẻ mờ dần 2 giây rồi ẩn
      // (drlLeaving giữ thẻ trên màn hình suốt 4 giây kể cả khi dữ liệu lưu xong và danh sách vẽ lại).
      const field = input.dataset.drlMark;
      const mark = { ...markSnapshot(group), ...(view.drlMarks[key] || {}), ...(group.mark || {}), [field]: input.checked };
      const entry = drlLeaving.get(key) || { start: 0, fields: new Map(), timers: [] };
      if (field !== 'registered') { if (input.checked) entry.fields.set(field, Date.now()); else entry.fields.delete(field); }
      entry.timers.forEach(clearTimeout);
      if (hiddenByMark(mark) && entry.fields.size && !view.drlShowHidden) {
        entry.start = Math.max(...entry.fields.values());
        entry.timers = [setTimeout(draw, entry.start + 2000 - Date.now()), setTimeout(() => { drlLeaving.delete(key); draw(); }, entry.start + 4000 - Date.now())];
        drlLeaving.set(key, entry);
      } else drlLeaving.delete(key);
      updateDrlMark(key, mark);
    }));
    // Phiếu ĐRL: mọi tài khoản xem và chọn thử được; chỉ Member lưu (lưu ngay khi chọn/tick, ô số lưu khi rời ô / Enter; ô trống hoặc 0 thì xoá).
    const saveDrlPart = async (semester, id, value) => {
      const before = view.drlExtra;
      const own = { ...(view.drlExtra[semester] || {}) };
      if (value === null) delete own[id]; else own[id] = value;
      view.drlExtra = { ...view.drlExtra, [semester]: own };
      draw();
      if (!drlMember) return; // Guest: chỉ tính thử trên màn hình, không lưu.
      try { await saveDrlExtra(account.uid, semester, id, value); } catch { view.drlExtra = before; draw(); showStatus('Không lưu được điểm rèn luyện, anh thử lại nhé.'); }
    };
    root.querySelectorAll('[data-drl-part]').forEach(input => input.addEventListener('change', () => {
      const kind = input.dataset.drlKind;
      let value;
      if (kind === 'check') value = input.checked ? true : null;
      else if (kind === 'choice') value = Number(input.value);
      else {
        const text = input.value.trim();
        value = text === '' ? null : Math.round(Number(text));
        if (value !== null && !Number.isFinite(value)) return;
        if (value !== null && kind !== 'number') value = Math.abs(value);
        if (value === 0) value = null;
      }
      saveDrlPart(input.dataset.drlSemester, input.dataset.drlPart, value);
    }));
    root.querySelectorAll('[data-drl-clear]').forEach(button => button.addEventListener('click', () => saveDrlPart(button.dataset.drlSemester, button.dataset.drlClear, null)));
    root.querySelectorAll('details[data-drl-group]').forEach(details => details.addEventListener('toggle', () => drlGroupOpen.set(details.dataset.drlGroup, details.open)));
    root.querySelectorAll('details[data-drl-open]').forEach(details => details.addEventListener('toggle', () => rememberDrlOpen(details.dataset.drlOpen, details.open)));
    root.querySelectorAll('[data-drl-edit]').forEach(button => button.addEventListener('click', () => {
      const group = drlGroups.get(button.dataset.drlEdit);
      if (group) openDrlEventDialog(group);
    }));
    // Danh sách Cần điền: bấm bài → bảng Chỉnh sự kiện để điền tay.
    root.querySelectorAll('[data-drl-fill]').forEach(button => button.addEventListener('click', () => {
      const item = drlItems.find(entry => entry.key === button.dataset.drlFill);
      if (item) openDrlEventDialog({ ...item, others: [] });
    }));
    root.querySelectorAll('[data-drl-unjoin]').forEach(button => button.addEventListener('click', () => {
      const key = button.dataset.drlUnjoin;
      if (view.drlMarks[key]) updateDrlMark(key, { ...view.drlMarks[key], joined: false });
    }));
    root.querySelectorAll('[data-calendar-day]').forEach(button => button.addEventListener('click', () => {
      // Nhấp đôi (2 lần trong 450ms trên cùng một ngày) ở tab Lịch học: mở bảng thêm nội dung.
      const iso = button.dataset.calendarDay;
      const double = lastDayClick.iso === iso && Date.now() - lastDayClick.at < 450;
      lastDayClick = double ? { iso: '', at: 0 } : { iso, at: Date.now() };
      if (double && showPersonal) { openCustomDialog({ date: iso }); return; }
      view.selectedIso = iso;
      const picked = fromIsoDate(view.selectedIso);
      view.year = picked.getFullYear(); view.month = picked.getMonth();
      if (addForm) addForm.elements.date.value = view.selectedIso;
      draw();
    }));
    root.querySelectorAll('[data-open-course]').forEach(button => button.addEventListener('click', () => {
      requestLibraryCourse({ subject: button.dataset.openCourse, teacher: button.dataset.openTeacher || '' });
      document.querySelector('[data-route="library"]')?.click();
    }));
    root.querySelectorAll('[data-star-lesson]').forEach(button => button.addEventListener('click', async () => {
      const key = button.dataset.starLesson;
      const next = !view.starred[key];
      view.starred = { ...view.starred, [key]: next };
      if (!next) delete view.starred[key];
      draw();
      try { await setLessonStarred(account.uid, key, next); } catch { view.starred = { ...view.starred, [key]: !next }; if (next) delete view.starred[key]; draw(); }
    }));
    root.querySelectorAll('[data-edit-lesson]').forEach(button => button.addEventListener('click', () => openLessonDialog(button.dataset.editLesson)));
    root.querySelectorAll('[data-conflict-keep]').forEach(button => button.addEventListener('click', () => resolveConflict(button.dataset.conflictKeep, true)));
    root.querySelectorAll('[data-conflict-drop]').forEach(button => button.addEventListener('click', () => resolveConflict(button.dataset.conflictDrop, false)));
    root.querySelectorAll('[data-edit-custom]').forEach(button => button.addEventListener('click', () => {
      const item = view.custom.find(entry => entry.id === button.dataset.editCustom);
      if (item) openCustomDialog(item);
    }));
    root.querySelectorAll('[data-edit-deadline]').forEach(button => button.addEventListener('click', () => {
      const item = upcomingDeadlines([...effective().lessons.filter(entry => !entry.hidden), ...view.custom], todayIso, { starred: view.starred, edits: view.deadlineEdits }).find(entry => entry.key === button.dataset.editDeadline);
      if (item) openDeadlineDialog(item);
    }));
    root.querySelectorAll('[data-remove-event]').forEach(button => button.addEventListener('click', async () => {
      button.disabled = true;
      try { await removeCommonEvent(button.dataset.removeEvent); } catch { button.disabled = false; }
    }));
  };

  const drlLeaving = new Map(); // khoá sự kiện → { start, fields, timers }: thẻ đang chạy hiệu ứng ẩn
  let lastDayClick = { iso: '', at: 0 };
  const updateDrlMark = async (key, input) => {
    const previous = view.drlMarks[key];
    // Lưu giờ tick "Đã tham gia" để Theo dõi ĐRL xếp theo thứ tự làm (tick sau nằm dưới); bỏ tick thì xoá giờ.
    const mark = { ...input };
    if (!mark.joined) delete mark.joinedAt;
    else if (!previous?.joined || !mark.joinedAt) mark.joinedAt = previous?.joined && previous.joinedAt ? previous.joinedAt : new Date().toISOString();
    const used = mark.registered || mark.joined || mark.duplicate || mark.hidden;
    const next = { ...view.drlMarks };
    if (used) next[key] = mark; else delete next[key];
    view.drlMarks = next;
    draw();
    if (!drlMember) return; // Guest: chỉ thử trên màn hình, tải lại trang là mất.
    try { await saveDrlMark(account.uid, key, mark); } catch {
      const back = { ...view.drlMarks };
      if (previous) back[key] = previous; else delete back[key];
      view.drlMarks = back; draw(); showStatus('Không lưu được ô check, anh thử lại nhé.');
    }
  };

  let unmounted = false;
  // Bảng sửa (nội dung tự thêm / deadline): dùng chung khung hộp thoại.
  let editor = null;
  const closeEditor = () => { editor?.remove(); editor = null; document.body.classList.remove('modal-open'); };
  const openEditor = (html, onSave, onDelete, onReset) => {
    closeEditor();
    document.body.insertAdjacentHTML('beforeend', html);
    editor = document.body.lastElementChild;
    document.body.classList.add('modal-open');
    const form = editor.querySelector('form');
    const error = editor.querySelector('[data-dialog-error]');
    const run = async action => {
      form.querySelectorAll('button').forEach(button => { button.disabled = true; });
      try { await action(); closeEditor(); } catch (failure) { error.textContent = failure?.message || 'Không lưu được.'; form.querySelectorAll('button').forEach(button => { button.disabled = false; }); }
    };
    editor.addEventListener('click', event => { if (event.target === editor) closeEditor(); });
    // Nhóm ô tick chọn một (vd Vẫn hiện / Không hiện ở hộp Chỉnh sự kiện): tick ô này thì bỏ ô kia.
    form.addEventListener('change', event => { if (event.target.matches?.('[data-drl-one]') && event.target.checked) form.querySelectorAll('[data-drl-one]').forEach(box => { if (box !== event.target) box.checked = false; }); });
    editor.querySelectorAll('[data-close-dialog]').forEach(button => button.addEventListener('click', closeEditor));
    form.addEventListener('submit', event => { event.preventDefault(); run(() => onSave(Object.fromEntries(new FormData(form)))); });
    editor.querySelector('[data-delete-item]')?.addEventListener('click', () => run(onDelete));
    editor.querySelector('[data-reset-item]')?.addEventListener('click', () => run(onReset));
    form.querySelector('input[name="subject"], input[name="title"], textarea[name="text"]')?.focus();
  };
  // Admin chỉnh sự kiện ĐRL (web hoặc app): ghi vào cơ sở dữ liệu drlEvents, cả các bài trùng gộp chung. Đủ điểm, tiêu chí, ngày thì bỏ cờ "cần điền".
  const openDrlEventDialog = group => openEditor(
    drlEventDialogHtml(group),
    async values => {
      const points = String(values.points || '').trim().replace(',', '.');
      if (points && !Number.isFinite(Number(points))) throw new Error('Số điểm phải là số, ví dụ 3 hoặc -5.');
      if (values.start && values.end && values.end < values.start) throw new Error('Ngày kết thúc phải sau ngày bắt đầu.');
      const keys = [group, ...(group.others || [])].map(item => item.key).filter(Boolean);
      if (!keys.length) throw new Error('Không tìm thấy sự kiện để lưu.');
      const title = String(values.title || '').trim().slice(0, 200) || group.title;
      const shared = { points, criterion: values.criterion || '', semester: values.semester || '', start: values.start || '', end: values.end || values.start || '', rule: values.rule === 'absent' ? 'absent' : '' };
      // Hai ô (anh chốt 2026-12-25): "Vẫn hiện, ở lịch sự kiện" = skipped; "Không hiện, sự kiện trùng" = duplicate (ẩn với mọi người,
      // Admin vẫn thấy khi bấm "Hiện … sự kiện đã ẩn" để bỏ tick).
      const duplicate = values.duplicate === 'on';
      const skipped = values.skipped === 'on' && !duplicate;
      const needsReview = !skipped && !duplicate && !(shared.points && shared.criterion && shared.start);
      const status = { needsReview, skipped, duplicate, note: needsReview ? 'thiếu thông tin' : '' };
      const own = { title, link: String(values.link || '').trim() || group.link };
      const { updateDrlEvent } = await import('./drl-events-store.js');
      try {
        await Promise.all(keys.map((key, index) => updateDrlEvent(key, index ? { ...shared, ...status } : { ...shared, ...status, ...own })));
      } catch (error) { throw new Error(error?.code === 'permission-denied' ? 'Chỉ Admin lưu được.' : 'Không lưu được, anh thử lại nhé.'); }
      view.drl = { ...view.drl, items: view.drl.items.map(item => { if (!keys.includes(item.key)) return item; const next = { ...item, ...shared, ...status, ...(item.key === keys[0] ? own : {}) }; if (next.skipped && !next.start) { next.start = item.postedAt || ''; next.end = next.start; } return next; }) };
      draw();
      markDrlScan().then(at => { if (!unmounted) { view.drlScanAt = at; draw(); } }).catch(() => {});
    }
  );
  const openCustomDialog = item => openEditor(
    customDialogHtml(item, formatFullVietnameseDate(fromIsoDate(item.date))),
    values => saveCustomItem(account.uid, { ...values, id: item.id, date: item.date }),
    () => removeCustomItem(account.uid, item.id)
  );
  // Sửa một buổi HIU: lưu base (buổi HIU lúc sửa) + value (bản anh sửa).
  const openLessonDialog = (key, focus = '') => {
    const saved = view.lessonEdits[key];
    const base = saved?.base || pickLesson(view.lessons.find(item => lessonEditKey(item) === key));
    if (!base?.date) return;
    const shown = saved ? { ...base, ...saved.value } : base;
    const keep = changes => saveLessonEdit(account.uid, key, { base, value: changes, hidden: false, detached: Boolean(saved?.detached) });
    openEditor(
      customDialogHtml(shown, formatFullVietnameseDate(fromIsoDate(base.date)), { lesson: true, edited: Boolean(saved) }),
      values => keep(pickLesson({ ...values, date: base.date, cancelled: values.cancelled === 'on' })),
      () => saveLessonEdit(account.uid, key, { base, value: pickLesson(shown), hidden: true, detached: Boolean(saved?.detached) }),
      () => saveLessonEdit(account.uid, key, null)
    );
    if (focus) editor?.querySelector(`[name="${focus}"]`)?.focus();
  };
  // Tên bài của buổi (Phòng khách, chuột phải): lưu vào tên bài riêng của tài khoản, mỗi dòng một bài.
  const openTitleDialog = card => {
    const key = card.dataset.lrTitleKey;
    const current = lessonTitles()[key] || '';
    const dateLabel = card.dataset.lrDate ? formatFullVietnameseDate(fromIsoDate(card.dataset.lrDate)) : '';
    openEditor(`<div class="drive-editor" role="dialog" aria-modal="true" aria-labelledby="title-dialog-title" data-title-dialog>
    <form class="drive-editor-panel" data-title-form>
      <header><div><h2 id="title-dialog-title">Tên bài học</h2><p>${escapeHtml([card.dataset.lrSubject, dateLabel].filter(Boolean).join(', '))}</p></div><button type="button" data-close-dialog aria-label="Đóng">×</button></header>
      <textarea class="note-editor" name="text" rows="4" maxlength="600" placeholder="Mỗi dòng một bài" aria-label="Tên bài học">${escapeHtml(current)}</textarea>
      <p class="drive-editor-error" data-dialog-error role="alert"></p>
      <footer><span></span><div><button type="button" class="outline-btn" data-close-dialog>Huỷ</button><button type="submit" class="primary-btn">Lưu</button></div></footer>
    </form></div>`, async values => {
      const saved = await saveLessonTitle(account.uid, key, values.text || '');
      view.personalTitles = { ...view.personalTitles, [key]: saved };
      draw();
    });
  };
  // Bấm trái / phải vào từng chi tiết của thẻ buổi học (gắn một lần vào khung agenda, khung chỉ thay nội dung khi vẽ lại).
  const agendaBox = root.querySelector('[data-agenda]');
  const EDIT_FIELD = { periods: 'start', time: 'start', room: 'room', type: 'type', course: 'subject', teacher: 'teacher' };
  const openInLibrary = (card, field) => {
    requestLibraryCourse({ subject: card.dataset.lrSubject, teacher: field === 'course' ? '' : card.dataset.lrTeacher || '' });
    document.querySelector('[data-route="library"]')?.click();
  };
  const accessItem = (target, event) => {
    const card = target.closest('[data-lr-edit]');
    const field = target.dataset.lr;
    if (!card) return;
    if (field === 'anki') {
      if (!target.classList.contains('is-active')) { chipToast(event, 'Buổi này chưa có bộ thẻ'); return; }
      import('./study-room.js').then(({ requestStudyNode, studyNodeForDeck }) => { requestStudyNode(studyNodeForDeck(target.dataset.lrDeck)); location.hash = '#study-room'; });
      return;
    }
    if (SESSION_RESOURCES.includes(field)) { chipToast(event, `Buổi này chưa có ${SESSION_RESOURCE_LABELS[field]}`); return; }
    openInLibrary(card, field);
  };
  const editItem = (target, event) => {
    const custom = target.closest('[data-lr-custom]');
    if (custom) { const item = view.custom.find(entry => entry.id === custom.dataset.lrCustom); if (item) openCustomDialog(item); return; }
    const card = target.closest('[data-lr-edit]');
    if (!card) return;
    const field = target.closest('[data-lr]')?.dataset.lr || '';
    if (!personal() || !member) { chipToast(event, 'Chỉ tài khoản Member sửa được'); return; }
    if ('lrLocked' in card.dataset) { chipToast(event, 'HIU đã đổi buổi này, anh chọn ở thông báo phía trên trước'); return; }
    if (field === 'title') { openTitleDialog(card); return; }
    if (SESSION_RESOURCES.includes(field)) { chipToast(event, `Link ${SESSION_RESOURCE_LABELS[field]} do Admin sửa trong Thư viện`); return; }
    openLessonDialog(card.dataset.lrEdit, EDIT_FIELD[field] || '');
  };
  let suppressClick = false;
  agendaBox?.addEventListener('click', event => {
    if (suppressClick) { suppressClick = false; event.preventDefault(); event.stopPropagation(); return; }
    const target = event.target.closest('[data-lr]');
    if (!target || target.tagName === 'A') return; // link thật (Slide, Docs…): để trình duyệt/app mở
    event.preventDefault();
    accessItem(target, event);
  }, true);
  agendaBox?.addEventListener('contextmenu', event => {
    if (!event.target.closest('[data-lr], [data-lr-custom]')) return;
    if (event.target.closest('.lesson-star')) return;
    event.preventDefault();
    editItem(event.target, event);
  });
  // Điện thoại: nhấn giữ 0,6 giây = chuột phải.
  let holdTimer = 0;
  const cancelHold = () => clearTimeout(holdTimer);
  agendaBox?.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse' || !event.target.closest('[data-lr], [data-lr-custom]') || event.target.closest('.lesson-star')) return;
    cancelHold();
    const { target, clientX, clientY } = event;
    holdTimer = setTimeout(() => { suppressClick = true; setTimeout(() => { suppressClick = false; }, 800); editItem(target, { clientX, clientY }); }, 600);
  });
  ['pointerup', 'pointercancel', 'pointerleave', 'pointermove'].forEach(type => agendaBox?.addEventListener(type, event => { if (type !== 'pointermove' || Math.abs(event.movementX) + Math.abs(event.movementY) > 6) cancelHold(); }));
  // Giữ bản anh sửa: HIU đổi → lấy buổi HIU mới làm base; HIU bỏ buổi → giữ bản sửa như một buổi riêng (detached).
  const resolveConflict = async (key, keepMine) => {
    const conflict = effective().conflicts.find(item => item.key === key);
    if (!conflict) return;
    try {
      if (!keepMine) await saveLessonEdit(account.uid, key, null);
      else if (conflict.kind === 'missing') await saveLessonEdit(account.uid, key, { ...conflict.edit, detached: true });
      else await saveLessonEdit(account.uid, key, { ...conflict.edit, base: pickLesson(conflict.current) });
    } catch (error) { showStatus(error?.message || 'Không lưu được lựa chọn.', false); }
  };
  // Ghi chú
  const noteList = root.querySelector('[data-note-list]');
  let notes = [];
  const drawNotes = () => {
    noteList.innerHTML = notesHtml(notes, readOnly);
    noteList.querySelector('[data-add-note]')?.addEventListener('click', () => openEditor(noteDialogHtml(null), values => saveNote(account?.uid, { text: values.text }).then(refreshLocalNotes)));
    noteList.querySelectorAll('[data-edit-note]').forEach(button => button.addEventListener('click', () => {
      const note = notes.find(item => item.id === button.dataset.editNote);
      if (note) openEditor(noteDialogHtml(note), values => saveNote(account?.uid, { id: note.id, text: values.text }).then(refreshLocalNotes), () => removeNote(account?.uid, note.id).then(refreshLocalNotes));
    }));
  };
  // Guest không có tài khoản: ghi chú trong trình duyệt, vẽ lại ngay sau khi lưu.
  const refreshLocalNotes = next => { if (!account?.uid) { notes = next; drawNotes(); } };
  const openDeadlineDialog = item => openEditor(
    deadlineDialogHtml(item),
    values => saveDeadlineEdit(account.uid, item.key, values.title.trim() || values.note.trim() ? { title: values.title, note: values.note } : null),
    () => saveDeadlineEdit(account.uid, item.key, { hidden: true })
  );

  root.querySelectorAll('[data-month-step]').forEach(button => button.addEventListener('click', () => {
    const next = new Date(view.year, view.month + Number(button.dataset.monthStep), 1);
    view.year = next.getFullYear(); view.month = next.getMonth();
    draw();
  }));
  root.querySelector('[data-month-today]')?.addEventListener('click', () => {
    view.selectedIso = todayIso; view.year = now.getFullYear(); view.month = now.getMonth();
    draw();
  });
  addForm?.addEventListener('submit', async event => {
    event.preventDefault();
    const submit = addForm.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      await addCommonEvent({ date: addForm.elements.date.value, title: addForm.elements.title.value }, account?.uid);
      addForm.elements.title.value = '';
    } catch (error) {
      addForm.elements.title.setCustomValidity(error.message || 'Không thể thêm sự kiện.');
      addForm.elements.title.reportValidity();
      addForm.elements.title.setCustomValidity('');
    } finally { submit.disabled = false; }
  });
  const showStatus = (message, autoHide = true) => {
    status.textContent = message;
    clearTimeout(status.hideTimer);
    if (autoHide) status.hideTimer = setTimeout(() => { status.textContent = ''; }, 4000);
  };
  // Lịch đã lưu phải tải xong trước khi gộp, nếu không sẽ ghi đè mất các tuần cũ.
  let markTimetableLoaded = () => {};
  const timetableLoaded = new Promise(resolve => { markTimetableLoaded = resolve; });
  const saveLessons = async (lessons, scrapedAt, rangeStart = '', rangeEnd = '') => {
    await timetableLoaded;
    const merged = mergeTimetable(view.lessons, lessons, rangeStart, rangeEnd);
    await savePersonalTimetable(account.uid, merged, scrapedAt);
    const from = rangeStart ? ` (từ ${formatShortVietnameseDate(fromIsoDate(rangeStart))})` : '';
    showStatus(`Xong ✓ Đã cập nhật ${lessons.length} buổi học HIU${from}.`, false);
    clearTimeout(status.hideTimer);
    status.hideTimer = setTimeout(() => { status.textContent = ''; }, 8000);
  };
  let dialog = null;
  const closeDialog = () => { dialog?.remove(); dialog = null; document.body.classList.remove('modal-open'); };
  root.querySelector('[data-hiu-update]')?.addEventListener('click', () => {
    closeDialog();
    document.body.insertAdjacentHTML('beforeend', hiuDialogHtml());
    dialog = document.body.lastElementChild;
    document.body.classList.add('modal-open');
    dialog.addEventListener('click', event => { if (event.target === dialog) closeDialog(); });
    dialog.querySelector('[data-close-hiu]').addEventListener('click', closeDialog);
  });

  // Lịch HIU do tiện ích MyHome gửi sang, chờ xác nhận lưu.
  const pendingBox = root.querySelector('[data-hiu-pending]');
  const drawPending = () => {
    const pending = account?.uid ? readPendingHiuImport() : null;
    pendingBox.hidden = !pending;
    if (!pending) { pendingBox.innerHTML = ''; return; }
    const when = pending.scrapedAt ? ` (đọc lúc ${new Date(pending.scrapedAt).toLocaleString('vi-VN')})` : '';
    if (member) {
      // Member: tự lưu ngay, không cần bấm thêm.
      pendingBox.hidden = true;
      pendingBox.innerHTML = '';
      clearPendingHiuImport();
      showStatus(`Đã đọc xong ${pending.lessons.length} buổi học. Đang lưu…`, false);
      saveLessons(pending.lessons, pending.scrapedAt, pending.rangeStart, pending.rangeEnd).catch(error => showStatus(error.message || 'Không thể lưu lịch HIU.', false));
      return;
    }
    showStatus(`Xong ✓ Đã đọc ${pending.lessons.length} buổi học từ HIU.`, false);
    pendingBox.innerHTML = `<span>Lịch HIU vừa lấy (${pending.lessons.length} buổi${escapeHtml(when)}) đang chờ. Chuyển sang tài khoản <strong>Member</strong> để tự lưu.</span><div><button type="button" class="text-btn" data-hiu-discard>Bỏ qua</button></div>`;
    pendingBox.querySelector('[data-hiu-discard]')?.addEventListener('click', () => clearPendingHiuImport());
  };
  const onProgress = event => { if (event.detail) showStatus(event.detail, false); };
  window.addEventListener(PENDING_EVENT, drawPending);
  window.addEventListener(PROGRESS_EVENT, onProgress);
  drawPending();

  // Sự kiện ĐRL: dùng bản lưu trong máy; chỉ tải lại khi chưa có bản lưu hoặc Admin đã cập nhật sau lần tải đó.
  const drlCache = readDrlCache();
  if (drlCache) view.drl = { items: drlCache.items, fetchedAt: drlCache.fetchedAt, error: '' };
  const applyDrl = loading => loading
    .then(data => { debugMark('sự kiện ĐRL về'); if (!unmounted) { view.drl = { items: data.items, fetchedAt: data.fetchedAt, error: '' }; draw(); } })
    .catch(() => { if (!unmounted) { view.drl = { ...view.drl, error: 'Chưa tải được sự kiện' }; draw(); } });
  // Chưa có bản lưu (khách mở lần đầu): tải sự kiện ngay, song song với mốc cập nhật, không chờ nhau.
  if (!drlCache) applyDrl(loadDrlEvents({ force: true }));
  readDrlScan().catch(() => '').then(scannedAt => {
    debugMark('Firestore trả lời lần đầu');
    if (unmounted) return;
    view.drlScanAt = scannedAt; draw();
    if (drlCache && drlNeedsReload(drlCache, scannedAt)) return applyDrl(loadDrlEvents({ force: true }));
  });

  const stopDrlMarks = drlMember ? subscribeDrlMarks(account.uid, (marks, extra) => { view.drlMarks = marks; view.drlExtra = extra; view.drlMarksReady = true; draw(); }, () => {}) : () => {};
  // Admin: nút Cập nhật sự kiện ĐRL (app Mac), quy trình anh chốt 2026-12-25 ở drl-book.js:
  // sổ ~/MyHome/Điểm rèn luyện/DiemRenLuyen.json → tiện ích MyHome quét → file vào Lần quét/ → bài có key ĐRL gửi Haiku → drlEvents.
  // Bản Local dùng thư mục "Điểm rèn luyện (Local)": thử không làm sổ thật tưởng bài đã nhập.
  const drlApp = { readBook: () => drlBookRead(isLocalEmulator), writeBook: text => drlBookWrite(text, isLocalEmulator), collect: () => drlCollectDownloads(isLocalEmulator), scanFiles: () => drlScanFiles(isLocalEmulator), readScan: name => drlScanRead(name, isLocalEmulator), openScanner: drlOpenScanner, closeScanner: drlCloseScanner, preflight: drlPreflight };
  // Bấm Cập nhật: kiểm tra trước Cốc Cốc, tiện ích, Haiku, Tải về, sổ (anh chốt 2026-12-25); ổn hết mới hỏi "Cập nhật ngay / Huỷ cập nhật".
  root.querySelector('[data-drl-update]')?.addEventListener('click', async event => {
    const button = event.currentTarget;
    // Đang chạy: nút thành "Dừng" (dừng chờ file kết quả).
    if (view.drlUpdating) { view.drlStop = true; button.disabled = true; return; }
    if (!isTauriApp()) { showStatus('Cập nhật sự kiện chạy trong app Mac MyHome (sổ ĐRL nằm trong thư mục MyHome/Điểm rèn luyện của máy).', false); return; }
    if (view.drlChecking) return;
    view.drlChecking = true; button.disabled = true;
    try { await openDrlCheck(button); } finally { view.drlChecking = false; button.disabled = false; }
  });
  // Hộp kiểm tra; bấm chữ đậm mục ✗ → app làm bước sửa (drl_fix) rồi kiểm tra lại, mở lại hộp với kết quả mới.
  const openDrlCheck = async button => {
    const check = await (await import('./drl-book.js')).checkDrl({ app: drlApp });
    if (unmounted) return;
    openEditor(drlCheckDialogHtml(check), async () => { if (check.ok) setTimeout(() => runDrlUpdate(button)); });
    editor.querySelectorAll('[data-drl-fix]').forEach(fix => fix.addEventListener('click', async () => {
      const kind = fix.dataset.drlFix;
      if (kind === 'clubs') { closeEditor(); root.querySelector('[data-drl-clubs]')?.click(); return; }
      const name = fix.textContent; fix.disabled = true; fix.textContent = 'Đang sửa…';
      try { await drlFix(kind, isLocalEmulator); } catch (error) { fix.disabled = false; fix.textContent = name; editor.querySelector('[data-dialog-error]').textContent = error?.message || String(error); return; }
      await openDrlCheck(button);
    }));
  };
  const runDrlUpdate = async button => {
    if (view.drlUpdating || unmounted) return;
    view.drlUpdating = true; view.drlStop = false; button.textContent = 'Dừng';
    try {
      const [{ updateDrl }, { HAIKU }, { drlRemoteStore }] = await Promise.all([import('./drl-book.js'), import('./drl-import.js'), import('./drl-events-store.js')]);
      const result = await updateDrl({
        app: drlApp,
        remote: drlRemoteStore(),
        ask: prompt => lessonClaude(prompt, HAIKU),
        onProgress: text => showStatus(text, false),
        stopped: () => view.drlStop
      });
      const data = await loadDrlEvents({ force: true });
      const scannedAt = await markDrlScan();
      if (!unmounted) { view.drl = { items: data.items, fetchedAt: data.fetchedAt, error: '' }; view.drlScanAt = scannedAt; draw(); }
      showStatus(result.message, false);
    } catch (error) {
      showStatus(error?.message || 'Không cập nhật được sự kiện.', false);
    } finally { view.drlUpdating = false; button.disabled = false; button.textContent = 'Cập nhật'; }
  };
  // Admin: Danh sách CLB quét ĐRL (trong sổ, anh chốt 2026-12-25 bỏ trang Danh sách CLB của Google Sheet).
  // Tải sẵn phần sổ ĐRL khi Admin mở Phòng khách trong app, để bấm Danh sách CLB mở ngay.
  if (root.querySelector('[data-drl-clubs]') && isTauriApp()) { import('./drl-book.js').catch(() => {}); import('./drl-events-store.js').catch(() => {}); }
  root.querySelector('[data-drl-clubs]')?.addEventListener('click', async () => {
    if (!isTauriApp()) return;
    try {
      const [book, { drlRemoteStore }] = await Promise.all([import('./drl-book.js'), import('./drl-events-store.js')]);
      const list = await book.openClubList({ app: drlApp, remote: drlRemoteStore() });
      closeDialog();
      let clubs = list.book.clubs.map(club => ({ ...club }));
      const totals = book.clubDrlTotals(list.book);
      // Sự kiện ĐRL (database) theo khoá, để bài đã thành sự kiện hiện thẻ điểm / tiêu chí và link bài gốc.
      // Đọc ngầm sau khi hộp đã hiện (không bắt anh chờ database); đọc xong thì vẽ lại nếu đang xem bài.
      let eventsByKey = new Map(); let shownStt = '';
      let mode = 'view'; // view | edit | posts
      document.body.insertAdjacentHTML('beforeend', drlClubsDialogHtml());
      dialog = document.body.lastElementChild;
      document.body.classList.add('modal-open');
      const main = dialog.querySelector('[data-club-main]');
      const error = dialog.querySelector('[data-dialog-error]');
      // Đọc lại ô nhập / ô tick vào clubs trước khi vẽ lại / lưu.
      const read = () => {
        main.querySelectorAll('[data-club-row]').forEach(row => {
          const club = clubs.find(item => item.stt === row.dataset.clubRow); if (!club) return;
          club.active = row.querySelector('[name="active"]').checked;
          if (row.querySelector('[name="name"]')) { club.name = row.querySelector('[name="name"]').value; club.url = row.querySelector('[name="url"]').value; }
        });
      };
      const paint = (stt = '') => {
        dialog.querySelector('[data-club-total]').textContent = `${clubs.filter(club => club.active).length}/${clubs.length} CLB đang quét`;
        const hint = dialog.querySelector('[data-club-hint]'); const left = dialog.querySelector('[data-club-left]');
        if (mode === 'posts') {
          const club = clubs.find(item => item.stt === stt) || { stt, name: '' };
          const all = book.clubPostsView(list.book, stt);
          const posts = all;
          hint.textContent = `${club.stt}. ${club.name} · ${all.length} bài đã quét, mới nhất ở trên · ${totals[stt] || 0} bài có điểm rèn luyện`;
          main.innerHTML = (posts.length ? `<ol class="drl-club-posts">${posts.map(post => drlClubPostHtml(post, { vnTimeText: book.vnTimeText, headline: book.postHeadline, event: eventsByKey.get(post.ev), clubUrl: club.url })).join('')}</ol>` : `<p class="drl-part-empty">CLB này chưa có bài nào trong sổ.</p>`);
          left.innerHTML = '<button type="button" class="text-btn" data-club-back>‹ Quay lại</button>';
          return;
        }
        hint.textContent = mode === 'edit' ? 'Cài đặt: sửa tên, link, thêm hoặc xoá CLB. Muốn tạm ngưng thì bỏ tick Quét, đừng xoá.' : 'Bỏ tick Quét để tạm không quét CLB đó. Tổng = bài có điểm rèn luyện (không tính recap và hỗ trợ truyền thông). Lưu trong sổ MyHome/Điểm rèn luyện.';
        main.innerHTML = `<table><thead>${DRL_CLUB_HEAD[mode]}</thead><tbody>${clubs.map(club => mode === 'edit' ? drlClubEditRowHtml(club) : drlClubViewRowHtml(club, totals[club.stt])).join('')}</tbody></table>`;
        left.innerHTML = mode === 'edit' ? '<button type="button" class="text-btn" data-club-add>+ Thêm CLB</button><button type="button" class="text-btn" data-club-back>‹ Xong</button>' : '<button type="button" class="text-btn" data-club-settings>Cài đặt</button>';
      };
      paint();
      const shownDialog = dialog;
      drlRemoteStore().events().then(items => { eventsByKey = new Map(items.map(item => [item.key, item])); if (dialog === shownDialog && mode === 'posts') paint(shownStt); }).catch(() => {});
      dialog.addEventListener('click', event => {
        if (event.target === dialog || event.target.closest('[data-close-dialog]')) { closeDialog(); return; }
        if (event.target.closest('[data-club-settings]')) { read(); mode = 'edit'; paint(); return; }
        if (event.target.closest('[data-club-back]')) { if (mode === 'edit') read(); mode = 'view'; paint(); return; }
        const show = event.target.closest('[data-club-posts]');
        if (show) { read(); mode = 'posts'; shownStt = show.dataset.clubPosts; paint(shownStt); main.scrollTop = 0; return; }
        if (event.target.closest('[data-club-add]')) { read(); clubs.push({ stt: book.nextStt(clubs, list.usedStt), name: '', url: '', active: true, note: '' }); paint(); main.querySelector('tr:last-child [name="name"]')?.focus(); return; }
        const remove = event.target.closest('[data-club-remove]');
        if (remove) { read(); clubs = clubs.filter(club => club.stt !== remove.dataset.clubRemove); paint(); }
      });
      dialog.querySelector('form').addEventListener('submit', async event => {
        event.preventDefault(); read(); error.textContent = '';
        try { await list.save(clubs); closeDialog(); showStatus(`Xong ✓ Sổ ĐRL giờ có ${clubs.length} CLB.`); } catch (problem) { error.textContent = problem?.message || 'Không lưu được.'; }
      });
    } catch (error) { showStatus(error?.message || 'Không mở được sổ ĐRL.', false); }
  });

  let fitTimer = 0;
  const onResize = () => { clearTimeout(fitTimer); fitTimer = setTimeout(() => fitCourseNames(root.querySelector('[data-calendar-grid]')), 120); };
  window.addEventListener('resize', onResize);
  draw();
  const stopEvents = subscribeCommonEvents(events => { view.customEvents = events; draw(); }, () => {});
  const stopTimetable = member ? subscribePersonalTimetable(account.uid, data => {
    view.lessons = Array.isArray(data?.lessons) ? data.lessons : [];
    view.scannedAt = data?.scrapedAt || data?.updatedAt?.toDate?.() || '';
    markTimetableLoaded();
    draw();
  }, () => { status.textContent = 'Không thể tải lịch riêng.'; }) : (markTimetableLoaded(), () => {});
  const stopTitles = member ? subscribeLessonTitles(account.uid, titles => { view.personalTitles = titles; draw(); }, () => {}) : () => {};
  const stopCustom = member ? subscribeCustomItems(account.uid, items => { view.custom = items; draw(); }, () => {}) : () => {};
  const stopNotes = subscribeNotes(account?.uid, items => { notes = items; drawNotes(); }, () => {});
  const stopLessonEdits = member ? subscribeLessonEdits(account.uid, edits => { view.lessonEdits = edits; draw(); }, () => {}) : () => {};
  const stopDeadlineEdits = member ? subscribeDeadlineEdits(account.uid, edits => { view.deadlineEdits = edits; draw(); }, () => {}) : () => {};
  const stopStarred = member ? subscribeStarredLessons(account.uid, keys => { view.starred = keys; draw(); }, () => {}) : () => {};
  const stopPlans = subscribePublicPlans(plans => { view.publicPlans = plans; draw(); }, () => {});
  // Link Slide/Photo/Audio/Doc + mục lục bộ thẻ Anki cho 5 icon của thẻ buổi học (kênh nghe chung với Thư viện/Phòng học, không đọc thêm khi đã mở).
  const linkStops = [];
  const stopLinks = () => linkStops.splice(0).forEach(stop => stop());
  if (member) {
    import('./cloud-store.js').then(({ subscribeSharedLibrary }) => { if (!unmounted) linkStops.push(subscribeSharedLibrary(previewRole(), library => { view.libLinks = library?.driveLinks || {}; draw(); }, () => {})); });
    import('./anki-store.js').then(({ subscribeAnkiIndex }) => { if (!unmounted) linkStops.push(subscribeAnkiIndex(index => { view.ankiIndex = index; draw(); }, () => {})); });
  }
  // Admin: giờ quét lấy từ lịch HIU của tài khoản Member thử nghiệm.
  let stopMemberScan = () => {};
  if (admin) findAdminMemberUid(account.uid, testAccountName(account, 'member')).then(uid => {
    if (!uid || unmounted) return;
    stopMemberScan = subscribePersonalTimetable(uid, data => { view.scannedAt = data?.scrapedAt || data?.updatedAt?.toDate?.() || ''; draw(); }, () => {});
  }).catch(() => {});
  return () => { drlLeaving.forEach(entry => entry.timers.forEach(clearTimeout)); stopLinks(); cancelHold(); stopDrlMarks(); stopEvents(); stopTimetable(); stopTitles(); stopStarred(); stopPlans(); stopCustom(); stopDeadlineEdits(); stopLessonEdits(); stopNotes(); unmounted = true; stopMemberScan(); closeDialog(); closeEditor(); window.removeEventListener(PENDING_EVENT, drawPending); window.removeEventListener(PROGRESS_EVENT, onProgress); window.removeEventListener('resize', onResize); clearTimeout(fitTimer); closeTranslatedBooks(); closeAnatomyBooks(); };
}
