import { homeData } from '../data/mock-data.js';
import { icon } from '../components/icons.js';
import { currentEffectiveRole, isReadOnlyRole } from './role-preview.js';
import { escapeHtml } from './access-policy.js';
import { formatFullVietnameseDate, formatShortVietnameseDate, formatVietnameseDate, greetingFor } from './greeting.js';
import { weekSemesterText } from './semester-calendar.js';

// Ngày ở lề trái, "Tuần …, Học kỳ …" ở lề phải.
const dateRow = (date, iso) => `<span class="date-row-day">${formatFullVietnameseDate(date)}</span><span class="date-row-week">${weekSemesterText(iso)}</span>`;
import {
  LESSON_TYPE_LABELS,
  WEEKDAY_HEADERS,
  eventsOn,
  fromIsoDate,
  daySessionMarks,
  hiuScanStart,
  lessonKind,
  mergeTimetable,
  lessonOrdinals,
  lessonsOn,
  monthGrid,
  parseHiuTimetable,
  toIsoDate,
  upcomingExams,
  vnHolidays
} from './calendar-data.js';
import { addCommonEvent, readTimetable, removeCommonEvent, saveCommonTimetable, savePersonalTimetable, setLessonStarred, subscribeCommonEvents, subscribeCommonTimetable, subscribeLessonTitles, subscribePersonalTimetable, subscribeStarredLessons } from './calendar-store.js';
import { findAdminMemberUid, subscribePublicPlans } from './lesson-plans.js';
import { testAccountName } from './account-display.js';
import { lessonTitleKey } from './library-link.js';
import { PENDING_EVENT, PROGRESS_EVENT, clearPendingHiuImport, readPendingHiuImport } from './hiu-import.js';
import { buildHiuBookmarklet } from '../hiu/bookmarklet.js';
import { requestLibraryCourse } from './library-link.js';
import hiuCollectorSource from '../hiu/collector.js?raw';

const previewRole = () => currentEffectiveRole();
// Lịch riêng (lịch học/thi HIU) chỉ dành cho tài khoản Member.
const hasPersonalTimetable = account => account?.role === 'member' && Boolean(account.uid);
const MONTH_NAMES = Array.from({ length: 12 }, (_, index) => `Tháng ${index + 1}`);
const SHORT_MONTHS = Array.from({ length: 12 }, (_, index) => `THG ${index + 1}`);

export function renderLivingRoom(account = null, now = new Date()) {
  const readOnly = isReadOnlyRole(previewRole());
  const member = hasPersonalTimetable(account);
  const admin = account?.role === 'admin';
  return `
    <section class="page living-room" aria-labelledby="living-title">
      <div class="hero" style="--hero-image:url('${homeData.heroImage}')">
        <div class="hero-shade"></div>
        <div class="hero-content">
          <span class="eyebrow date-row">${dateRow(now, toIsoDate(now))}</span>
          <h1 id="living-title">${escapeHtml(greetingFor(account, now))}</h1>
          <blockquote>“${homeData.quote}”</blockquote>
          <p>${homeData.quoteAuthor}</p>
        </div>
      </div>

      ${member ? `<div class="overview-heading calendar-mode-bar">
        <div class="calendar-mode" role="tablist" aria-label="Chọn lịch">
          <button type="button" role="tab" data-calendar-mode="common">Admin</button>
          <button type="button" role="tab" data-calendar-mode="personal">Personal</button>
        </div>
      </div>` : '<div class="overview-spacer"></div>'}

      <div class="overview-grid">
        <article class="panel calendar-panel">
          <header class="panel-header"><div><h3 data-month-label></h3></div>
            <div class="calendar-controls">
              <div class="calendar-nav"><button type="button" class="icon-btn" data-month-step="-1" aria-label="Tháng trước">‹</button><button type="button" class="text-btn" data-month-today>Hôm nay</button><button type="button" class="icon-btn" data-month-step="1" aria-label="Tháng sau">›</button></div>
              ${member ? '<button type="button" class="text-btn timetable-upload" data-hiu-update>Cập nhật</button>' : ''}
              ${admin ? '<button type="button" class="text-btn timetable-upload" data-push-common title="Chép lịch học của tài khoản Member thử nghiệm lên lịch chung">Lấy lịch Member</button>' : ''}
            </div>
          </header>
          <p class="calendar-status" data-timetable-status role="status"></p>
          <div class="hiu-pending" data-hiu-pending hidden></div>
          <div class="calendar-grid" data-calendar-grid></div>
          <div class="calendar-day-detail"><strong class="date-row" data-agenda-date></strong><div data-agenda></div></div>
          ${admin ? `<form class="calendar-add" data-calendar-add><input type="date" name="date" required aria-label="Ngày"><input name="title" maxlength="120" required placeholder="Thêm sự kiện lịch chung"><button type="submit" class="primary-btn">Thêm</button></form>` : ''}
        </article>

        <article class="panel deadline-panel">
          <header class="panel-header"><div><span class="panel-kicker">${icon('calendar', 17)} Sắp tới</span><h3>Deadline</h3></div></header>
          <div class="deadline-list" data-deadlines></div>
        </article>

        <article class="panel note-panel">
          <header class="panel-header"><div><span class="panel-kicker">${icon('note', 17)} Ghi nhanh</span><h3>Note hôm nay</h3></div><span class="saved-state" id="saved-state">${readOnly ? 'Chỉ đọc' : 'Tự động lưu'}</span></header>
          <textarea id="daily-note" aria-label="Ghi chú hôm nay" placeholder="Viết điều anh cần nhớ, một ý nghĩ, hoặc việc cần làm..." ${readOnly ? 'readonly aria-readonly="true"' : ''}></textarea>
          <div class="note-footer"><span>${formatShortVietnameseDate(now)}</span><button class="round-add" aria-label="Thêm ghi chú" ${readOnly ? 'disabled' : ''}>${icon('plus', 18)}</button></div>
        </article>
      </div>
    </section>`;
}

function hiuDialogHtml() {
  const bookmarklet = buildHiuBookmarklet(hiuCollectorSource, location.origin);
  return `<div class="drive-editor" role="dialog" aria-modal="true" aria-labelledby="hiu-dialog-title" data-hiu-dialog>
    <section class="drive-editor-panel hiu-dialog">
      <header><div><h2 id="hiu-dialog-title">Cập nhật lịch HIU</h2></div><button type="button" data-close-hiu aria-label="Đóng">×</button></header>
      <ol class="hiu-steps">
        <li><span>Đăng nhập <a href="https://student.hiu.vn" target="_blank" rel="noopener noreferrer">student.hiu.vn</a>.</span></li>
        <li><span>Ở trang HIU, bấm dấu trang <a class="hiu-bookmarklet" href="${escapeHtml(bookmarklet)}" data-hiu-bookmarklet draggable="true">Lấy lịch HIU</a> — lịch tự cập nhật vào đây.</span>
          <small>Lần đầu: kéo nút “Lấy lịch HIU” lên thanh dấu trang (Ctrl+Shift+B hoặc ⌘+Shift+B để hiện thanh này).</small></li>
      </ol>
      <p class="hiu-tip" data-hiu-tip role="status"></p>
      <p class="hiu-file"><label class="text-btn">Dùng file timetable.json<input type="file" accept="application/json,.json" data-timetable-file hidden></label></p>
    </section>
  </div>`;
}

const minutesOf = time => { const [h, m] = String(time || '').split(':').map(Number); return Number.isFinite(h) ? h * 60 + (m || 0) : null; };

const STAR_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.6l2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8z"/></svg>';

function agendaHtml({ iso, todayIso, now, lessons, events, member, admin, titles = {}, starred = {}, stars = true }) {
  const dayEvents = events.filter(item => item.date === iso);
  const eventRows = dayEvents.map(item => `<div class="agenda-event ${item.kind || 'custom'}"><span>${escapeHtml(item.title)}</span>${admin && item.id ? `<button type="button" class="agenda-remove" data-remove-event="${escapeHtml(item.id)}" aria-label="Xóa sự kiện ${escapeHtml(item.title)}">×</button>` : ''}</div>`).join('');
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const dayLessons = member ? lessonsOn(lessons, iso) : [];
  const ordinals = dayLessons.length ? lessonOrdinals(lessons) : null;
  const count = value => value ? ` <span class="lesson-count">(${value})</span>` : '';
  const lessonRows = dayLessons.map(item => {
    const start = minutesOf(item.start); const end = minutesOf(item.end);
    const current = iso === todayIso && start !== null && end !== null && nowMinutes >= start && nowMinutes < end;
    const time = [item.start, item.end].filter(Boolean).join('–') || '--:--';
    const order = ordinals.get(item);
    const meta = [
      `<span>${escapeHtml(item.cancelled ? 'Tạm ngưng' : LESSON_TYPE_LABELS[item.type])}</span>`,
      item.room ? `<span>${escapeHtml(item.room)}</span>` : '',
      item.teacher ? `<span><button type="button" class="lesson-link" data-open-course="${escapeHtml(item.subject)}" data-open-teacher="${escapeHtml(item.teacher)}" title="Mở giảng viên trong Thư viện">${escapeHtml(item.teacher)}</button>${count(order?.teacher)}</span>` : ''
    ].join('');
    const key = lessonTitleKey(item);
    const title = titles[key] || '';
    const on = Boolean(starred[key]);
    const star = `<button type="button" class="lesson-star${on ? ' is-on' : ''}" data-star-lesson="${escapeHtml(key)}" aria-pressed="${on}" aria-label="${on ? 'Bỏ đánh dấu ngày quan trọng' : 'Đánh dấu ngày quan trọng'}" title="${on ? 'Bỏ đánh dấu' : 'Đánh dấu ngày quan trọng'}">${STAR_ICON}</button>`;
    return `<div class="day-lesson ${lessonKind(item)} ${current ? 'is-current' : ''} ${item.cancelled ? 'is-cancelled' : ''}"><div class="day-lesson-side"><span class="day-lesson-time">${escapeHtml(time)}</span>${stars ? star : ''}</div><div><h4><button type="button" class="lesson-link" data-open-course="${escapeHtml(item.subject)}" title="Mở học phần trong Thư viện">${escapeHtml(item.subject)}</button>${count(order?.course)}</h4><p class="day-lesson-meta">${meta}</p>${title ? `<p class="day-lesson-title">${escapeHtml(title)}</p>` : ''}</div></div>`;
  }).join('');
  const empty = member ? 'Không có lịch học trong ngày này.' : 'Không có sự kiện trong ngày này.';
  const hint = member && stars && !lessons.length ? '<p class="agenda-empty">Chưa có lịch HIU. Bấm “Cập nhật lịch HIU” để tải file timetable.json.</p>' : '';
  return `${eventRows ? `<div class="agenda-events">${eventRows}</div>` : ''}${lessonRows || (eventRows ? '' : `<p class="agenda-empty">${empty}</p>`)}${hint}`;
}

const KIND_LABELS = { theory: 'Lý thuyết', practical: 'Thực hành', online: 'Trực tuyến', exam: 'Thi', cancelled: 'Tạm ngưng' };
const SESSION_LABELS = { morning: 'sáng', afternoon: 'chiều', evening: 'tối' };

// Mỗi ô ngày: số ngày ở giữa, cột chấm bên phải (trên = sáng, giữa = chiều, dưới = tối), màu theo loại buổi.
function calendarHtml({ year, month, selectedIso, todayIso, events, lessons, member, starredDays = new Set() }) {
  const eventDays = new Set(events.map(item => item.date));
  const holidayDays = new Set(events.filter(item => item.kind === 'holiday').map(item => item.date));
  const head = WEEKDAY_HEADERS.map(label => `<span class="calendar-weekday">${label}</span>`).join('');
  const cells = monthGrid(year, month).flat().map(cell => {
    const classes = ['calendar-day', cell.inMonth ? '' : 'is-outside', cell.iso === todayIso ? 'is-today' : '', cell.iso === selectedIso ? 'is-selected' : '', holidayDays.has(cell.iso) ? 'is-holiday' : '', starredDays.has(cell.iso) ? 'is-starred' : ''].filter(Boolean).join(' ');
    const marks = member ? daySessionMarks(lessons, cell.iso) : null;
    const dots = marks ? `<span class="session-dots">${['morning', 'afternoon', 'evening'].map(session => `<i class="session-dot ${marks[session] || 'none'}"${marks[session] ? ` title="Buổi ${SESSION_LABELS[session]}: ${KIND_LABELS[marks[session]]}"` : ''}></i>`).join('')}</span>` : '';
    const label = [cell.iso, ...(marks ? Object.entries(marks).filter(([, kind]) => kind).map(([session, kind]) => `buổi ${SESSION_LABELS[session]} ${KIND_LABELS[kind]}`) : []), eventDays.has(cell.iso) ? 'có sự kiện' : ''].filter(Boolean).join(', ');
    return `<button type="button" class="${classes}" data-calendar-day="${cell.iso}" aria-label="${escapeHtml(label)}"${cell.iso === selectedIso ? ' aria-pressed="true"' : ''}><span class="calendar-day-number">${cell.day}${eventDays.has(cell.iso) ? '<i class="event-mark"></i>' : ''}</span>${dots}</button>`;
  }).join('');
  const legend = member ? `<div class="calendar-legend">${Object.entries(KIND_LABELS).map(([kind, text]) => `<span><i class="session-dot ${kind}"></i>${text}</span>`).join('')}</div>` : '';
  return `<div class="calendar-head">${head}</div><div class="calendar-days">${cells}</div>${legend}`;
}

function deadlinesHtml({ member, lessons, todayIso }) {
  if (!member) return '<p class="agenda-empty">Chưa có lịch thi.</p>';
  const exams = upcomingExams(lessons, todayIso);
  if (!exams.length) return `<p class="agenda-empty">${lessons.length ? 'Chưa có lịch thi sắp tới.' : 'Chưa có lịch HIU.'}</p>`;
  const soonLimit = toIsoDate(new Date(fromIsoDate(todayIso).getTime() + 7 * 86_400_000));
  return exams.map(item => {
    const date = fromIsoDate(item.date);
    return `<div class="deadline-item"><div class="date-tile ${item.date <= soonLimit ? 'soon' : ''}"><strong>${date.getDate()}</strong><span>${SHORT_MONTHS[date.getMonth()]}</span></div><div><h4>${escapeHtml(item.subject)}</h4><p class="day-lesson-meta">${[item.start ? `Thi lúc ${item.start}` : 'Thi', item.room].filter(Boolean).map(value => `<span>${escapeHtml(value)}</span>`).join('')}</p></div>${icon('chevron', 18)}</div>`;
  }).join('');
}

export function mountLivingRoom(root, account = null) {
  const readOnly = isReadOnlyRole(previewRole());
  const member = hasPersonalTimetable(account);
  const admin = account?.role === 'admin';
  const textarea = root.querySelector('#daily-note');
  const state = root.querySelector('#saved-state');
  const saved = localStorage.getItem('myhome-daily-note');
  if (saved) textarea.value = saved;
  if (!readOnly) textarea.addEventListener('input', () => {
    state.textContent = 'Đang lưu…';
    localStorage.setItem('myhome-daily-note', textarea.value);
    clearTimeout(window.noteTimer);
    window.noteTimer = setTimeout(() => state.textContent = 'Đã lưu', 450);
  });

  const now = new Date();
  const todayIso = toIsoDate(now);
  const view = { selectedIso: todayIso, year: now.getFullYear(), month: now.getMonth(), lessons: [], commonLessons: [], customEvents: [], personalTitles: {}, publicPlans: {}, starred: {} };
  // Tên bài: tên riêng Member đã gõ, nếu chưa có thì lấy tên Admin đã đăng.
  const lessonTitles = () => {
    const titles = {};
    for (const plan of Object.values(view.publicPlans)) for (const item of plan?.sessions || []) if (item?.key && item.title) titles[item.key] = item.title;
    for (const [key, title] of Object.entries(view.personalTitles)) if (title) titles[key] = title;
    return titles;
  };
  const starredDays = () => new Set(view.lessons.filter(item => view.starred[lessonTitleKey(item)]).map(item => item.date));
  const allEvents = () => [...vnHolidays(view.year), ...vnHolidays(view.year - 1), ...vnHolidays(view.year + 1), ...view.customEvents.map(item => ({ ...item, kind: 'custom' }))];
  const status = root.querySelector('[data-timetable-status]');
  const addForm = root.querySelector('[data-calendar-add]');

  // Admin = lịch chung (ngày lễ + sự kiện Admin thêm); Personal = lịch riêng (lịch học HIU của chính tài khoản).
  const MODE_KEY = 'myhome-calendar-mode';
  const readMode = () => { try { return localStorage.getItem(MODE_KEY) === 'common' ? 'common' : 'personal'; } catch { return 'personal'; } };
  view.mode = member ? readMode() : 'common';
  const personal = () => member && view.mode === 'personal';
  root.querySelectorAll('[data-calendar-mode]').forEach(button => button.addEventListener('click', () => {
    view.mode = button.dataset.calendarMode;
    try { localStorage.setItem(MODE_KEY, view.mode); } catch { /* chỉ là ghi nhớ lựa chọn */ }
    draw();
  }));
  const draw = () => {
    const showPersonal = personal();
    root.querySelectorAll('[data-calendar-mode]').forEach(button => { const on = button.dataset.calendarMode === view.mode; button.classList.toggle('is-active', on); button.setAttribute('aria-selected', String(on)); });
    root.querySelector('[data-hiu-update]')?.toggleAttribute('hidden', !showPersonal);
    if (addForm) addForm.hidden = showPersonal;
    const events = allEvents().filter(item => showPersonal ? item.kind === 'holiday' : true);
    // Lịch đang xem: riêng (Personal) hoặc lịch học chung do Admin đăng (Admin).
    const shownLessons = showPersonal ? view.lessons : view.commonLessons;
    const hasLessons = showPersonal || view.commonLessons.length > 0;
    root.querySelector('[data-agenda-date]').innerHTML = dateRow(fromIsoDate(view.selectedIso), view.selectedIso);
    root.querySelector('[data-agenda]').innerHTML = agendaHtml({ iso: view.selectedIso, todayIso, now, lessons: shownLessons, events, member: hasLessons, admin, titles: lessonTitles(), starred: view.starred, stars: showPersonal });
    root.querySelector('[data-month-label]').textContent = `${MONTH_NAMES[view.month]}, ${view.year}`;
    root.querySelector('[data-calendar-grid]').innerHTML = calendarHtml({ year: view.year, month: view.month, selectedIso: view.selectedIso, todayIso, events, lessons: shownLessons, member: hasLessons, starredDays: showPersonal ? starredDays() : new Set() });
    root.querySelector('[data-deadlines]').innerHTML = deadlinesHtml({ member: hasLessons, lessons: shownLessons, todayIso });
    if (addForm && !addForm.elements.date.value) addForm.elements.date.value = view.selectedIso;
    root.querySelectorAll('[data-calendar-day]').forEach(button => button.addEventListener('click', () => {
      view.selectedIso = button.dataset.calendarDay;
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
    root.querySelectorAll('[data-remove-event]').forEach(button => button.addEventListener('click', async () => {
      button.disabled = true;
      try { await removeCommonEvent(button.dataset.removeEvent); } catch { button.disabled = false; }
    }));
  };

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
  const saveLessons = async (lessons, scrapedAt, rangeStart = '') => {
    await timetableLoaded;
    const merged = mergeTimetable(view.lessons, lessons, rangeStart);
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
    dialog.querySelector('[data-hiu-bookmarklet]').addEventListener('click', event => {
      event.preventDefault();
      dialog.querySelector('[data-hiu-tip]').textContent = 'Hãy kéo nút “Lấy lịch HIU” lên thanh dấu trang, rồi bấm nó khi đang ở trang student.hiu.vn.';
    });
    dialog.querySelector('[data-timetable-file]').addEventListener('change', async event => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;
      const tip = dialog.querySelector('[data-hiu-tip]');
      tip.textContent = 'Đang đọc file…';
      try {
        const data = JSON.parse(await file.text());
        const lessons = parseHiuTimetable(data);
        if (!lessons.length) throw new Error('File không có buổi học nào. Hãy chọn đúng file timetable.json lấy từ HIU.');
        await saveLessons(lessons, data.scrapedAt, hiuScanStart(data));
        closeDialog();
      } catch (error) {
        tip.textContent = error instanceof SyntaxError ? 'File không đúng định dạng JSON.' : (error.message || 'Không thể cập nhật lịch.');
      }
    });
  });

  // Lịch HIU do nút dấu trang gửi sang, chờ xác nhận lưu.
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
      saveLessons(pending.lessons, pending.scrapedAt, pending.rangeStart).catch(error => showStatus(error.message || 'Không thể lưu lịch HIU.', false));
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

  draw();
  const stopEvents = subscribeCommonEvents(events => { view.customEvents = events; draw(); }, () => {});
  const stopTimetable = member ? subscribePersonalTimetable(account.uid, data => {
    view.lessons = Array.isArray(data?.lessons) ? data.lessons : [];
    markTimetableLoaded();
    draw();
  }, () => { status.textContent = 'Không thể tải lịch riêng.'; }) : (markTimetableLoaded(), () => {});
  const stopTitles = member ? subscribeLessonTitles(account.uid, titles => { view.personalTitles = titles; draw(); }, () => {}) : () => {};
  const stopStarred = member ? subscribeStarredLessons(account.uid, keys => { view.starred = keys; draw(); }, () => {}) : () => {};
  const stopPlans = subscribePublicPlans(plans => { view.publicPlans = plans; draw(); }, () => {});
  const stopCommon = subscribeCommonTimetable(lessons => { view.commonLessons = lessons; draw(); }, () => {});
  // Admin: chép lịch học của tài khoản Member thử nghiệm lên lịch chung.
  root.querySelector('[data-push-common]')?.addEventListener('click', async event => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      const uid = await findAdminMemberUid(account.uid, testAccountName(account, 'member'));
      if (!uid) throw new Error('Chưa có tài khoản Member thử nghiệm.');
      const lessons = await readTimetable(uid);
      if (!lessons.length) throw new Error('Lịch của Member đang trống.');
      await saveCommonTimetable(lessons, account.uid);
      showStatus(`Đã đăng ${lessons.length} buổi học lên lịch chung.`);
    } catch (error) {
      showStatus(error?.message || 'Không lấy được lịch Member.', false);
    } finally { button.disabled = false; }
  });
  return () => { stopEvents(); stopTimetable(); stopTitles(); stopStarred(); stopPlans(); stopCommon(); closeDialog(); window.removeEventListener(PENDING_EVENT, drawPending); window.removeEventListener(PROGRESS_EVENT, onProgress); };
}
