import { applyCourseOrderLocally, clearPersonalCourseOrder, libraryData, saveCourseOrder, saveTimetableLecturers, withTimetableLecturers } from './curriculum-store.js';
import { canSortCourses, hasPersonalOrder, moveItem, sortsShared } from './course-order.js';
import { semesterDateText } from './semester-calendar.js';
import { db as firestoreDb } from '../firebase.js';
import { icon } from '../components/icons.js';
import { currentEffectiveRole } from './role-preview.js';
import { isTauriApp } from './tauri-app.js';
import { migrateLocalLibraryIfEmpty, subscribeSharedLibrary, updateDriveLinks, updateLecturerProfiles } from './cloud-store.js';
import { SESSION_RESOURCES, SESSION_RESOURCE_LABELS, canOpenLibraryLink, canUseLibraryResource, lessonSlug, resourceDeniedMessage, sessionResourceKey } from './library-resource-access.js';
import { MAX_LESSON_TITLE, PLAN_STATUS_LABELS, SESSION_TAGS, SESSION_TAG_ORDER, docSectionCount, docSections, findLibraryCourse, formatSessionDate, isDocumentLecturer, isSameLecturer, isSessionTag, lecturerSessions, lessonLines, periodCount, planStatus, sessionLoad, sessionLabel, takeLibraryCourseRequest, weekdayLabel, withTags, withTitles } from './library-link.js';
import { findAdminMemberUid, hidePlan, planKey, proposeSessionTag, publishPlan, resolveTagProposal, saveAdminPlanSections, saveAdminPlanTag, saveAdminPlanTitle, saveAdminPlanTitles, subscribeAdminPlans, subscribePublicPlans, subscribeTagProposals } from './lesson-plans.js';
import { testAccountName } from './account-display.js';
import { saveLessonTitle, subscribeLessonTitles, subscribePersonalTimetable } from './calendar-store.js';
import { toIsoDate } from './calendar-data.js';
import { deckIdFor } from './anki-cards.js';
import { lessonHeading } from './lesson-builder.js';
import { canEditAnki, canStudyAnki, moveDecks, renameDeck, saveDeck, subscribeAnkiIndex } from './anki-store.js';
import { openAnkiEditor } from './anki-editor.js';
import { requestStudyNode, studyNodeForDeck, studyNodeForLecturer } from './study-room.js';
import { copyToClipboard } from './card-tools.js';
import { lecturerPhotoFor } from './lecturer-photo.js';
import { closeTranslatedBooks, openTranslatedBooks } from './translated-books.js';

// Ảnh giảng viên trong src/assets/giang-vien/ (tên tệp không dấu, xem README ở đó).
const LECTURER_PHOTOS = import.meta.glob('../assets/giang-vien/*.{webp,jpg,jpeg,png}', { eager: true, import: 'default' });

const state = { semesterId: null, courseId: null, lecturerId: null, query: '' };
const expandedCollapsedSemesters = new Set();
const displayedSemesters = () => [...libraryData].sort((a, b) => Number(b.status === 'current') - Number(a.status === 'current'));
const LIBRARY_DRIVE_KEY = 'root:library';
const PENCIL_ICON = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
let sharedLibrary = { driveLinks: {}, lecturerProfiles: {} };
// Danh sách buổi học dưới mỗi giảng viên:
//   member — lịch HIU riêng + tên bài giảng riêng (chưa đặt thì dùng tên Admin đã đăng);
//   admin  — lịch HIU của Member thử nghiệm + bản làm việc, có Sửa / Đăng / Ẩn;
//   khác   — chỉ xem bản Admin đã đăng.
const emptySessions = () => ({ mode: 'public', loaded: false, lessons: [], titles: {}, adminPlans: {}, publicPlans: {}, tagProposals: {}, editing: new Set(), extraLessons: {}, menu: '', tagMenu: '' });
let sessionView = emptySessions();
// Mục lục bộ thẻ Anki (Member/Mod/Admin đọc được): nút Anki của buổi sáng khi buổi đã có thẻ.
let ankiIndex = {};
const ankiDeckReady = (meta, role) => Boolean(meta?.cards) && (meta.status === 'published' || canEditAnki(role));
const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLocaleLowerCase('vi');
const escapeAttribute = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const allDocuments = () => libraryData.flatMap(semester => semester.courses.flatMap(course =>
  course.lecturers.flatMap(lecturer => lecturer.documents.map(document => ({ semester, course, lecturer, document })))
));
const documentCount = semester => semester.courses.reduce((total, course) => total + course.lecturers.reduce((sum, lecturer) => sum + lecturer.documents.length, 0), 0);
const courseDocumentCount = course => course.lecturers.reduce((total, lecturer) => total + lecturer.documents.length, 0);
const courseCount = () => libraryData.reduce((total, semester) => total + semester.courses.length, 0);
const pinnedCourses = () => JSON.parse(localStorage.getItem('myhome-pinned-courses') || '[]');
const savePins = pins => localStorage.setItem('myhome-pinned-courses', JSON.stringify(pins));
const fileIcon = type => type === 'FOLDER' ? 'folder' : type === 'VIDEO' ? 'play' : 'note';
const semesterById = id => libraryData.find(item => item.id === id);
const courseById = (semester, id) => semester?.courses.find(item => item.id === id);
const lecturerById = (course, id) => effectiveLecturers(course || { lecturers: [], id: '' }).find(item => item.id === id);
const driveLinks = () => sharedLibrary.driveLinks;
// Tài nguyên đã có link (kể cả khi tài khoản này không được xem URL) — để hiện sáng.
const hasLink = key => Boolean(sharedLibrary.driveLinks[key]) || (sharedLibrary.linkedKeys || []).includes(key);
const lecturerProfiles = () => sharedLibrary.lecturerProfiles;
const saveShared = async (save, onError) => {
  try {
    sharedLibrary = await save();
    return true;
  } catch (error) {
    onError?.(error);
    return false;
  }
};
const formatLecturerPhone = phone => {
  return (phone || '').split(',').map(value => {
    const raw = value.trim();
    const digits = raw.replace(/\D/g, '');
    return digits.length === 10 ? `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}` : raw;
  }).filter(Boolean).join(', ');
};
const lecturerContact = lecturer => {
  const phone = formatLecturerPhone(lecturer.phone);
  if (!phone && !lecturer.email) return '<small class="lecturer-contact">—</small>';
  return `<small class="lecturer-contact">${phone ? `<span>${phone}</span>` : ''}${lecturer.email ? `<span>${lecturer.email}</span>` : ''}</small>`;
};
const effectiveLecturers = course => {
  const saved = lecturerProfiles()[course.id] || {};
  const originalIds = new Set(course.lecturers.map(lecturer => lecturer.id));
  return [
    ...course.lecturers.map(lecturer => ({ ...lecturer, ...saved[lecturer.id], phone: saved[lecturer.id]?.phone || lecturer.phone || '', email: saved[lecturer.id]?.email || lecturer.email || '' })),
    ...Object.values(saved).filter(lecturer => lecturer.custom && !originalIds.has(lecturer.id)).map(lecturer => ({ documents: [], phone: '', email: '', ...lecturer }))
  ];
};
const courseDriveKey = courseId => `course:${courseId}`;
const lecturerDriveKey = (courseId, lecturerId) => `course:${courseId}:lecturer:${lecturerId}`;
const lecturerResourceKey = (courseId, lecturerId, resource) => `${lecturerDriveKey(courseId, lecturerId)}:resource:${resource}`;
const previewRole = () => currentEffectiveRole();
const isAdmin = () => previewRole() === 'admin';
const validDriveUrl = value => {
  try {
    const url = new URL(value);
    const host = url.hostname;
    return url.protocol === 'https:' && (['drive.google.com', 'docs.google.com', 'photos.google.com', 'photos.app.goo.gl'].includes(host) || host.endsWith('.drive.google.com'));
  } catch { return false; }
};

function breadcrumb() {
  const semester = semesterById(state.semesterId);
  if (!semester) return '';
  const course = courseById(semester, state.courseId);
  const lecturer = lecturerById(course, state.lecturerId);
  return `<nav class="library-breadcrumb" aria-label="Đường dẫn thư viện">
    <button data-level="root">Thư viện</button>
    ${icon('chevron', 14)}<button data-level="semester">${semester.name}</button>
    ${course ? `${icon('chevron', 14)}<button data-level="course">${course.name}</button>` : ''}
    ${lecturer ? `${icon('chevron', 14)}<span>${lecturer.name}</span>` : ''}
  </nav>`;
}

const semesterStatusLabel = { done: 'Đã xong', current: 'Đang học', upcoming: 'Sắp tới' };

function libraryDriveCard() {
  const url = driveLinks()[LIBRARY_DRIVE_KEY];
  const content = `<span class="root-drive-icon">${icon('folder', 18)}</span><span class="root-drive-copy"><strong>Tài liệu</strong></span>${icon(url && !isAdmin() ? 'arrow' : 'chevron', 17)}`;
  if (isAdmin()) return `<button type="button" class="root-drive-card" data-root-drive>${content}</button>`;
  if (url) return `<a class="root-drive-card" href="${escapeAttribute(url)}" data-trial-link="${LIBRARY_DRIVE_KEY}" target="_blank" rel="noopener noreferrer">${content}</a>`;
  return `<button type="button" class="root-drive-card" data-root-drive-missing>${content}</button>`;
}

// Ô "Sách dịch" (0.6.66): mở tủ sách dịch HTML (translated-books.js), ai cũng bấm được, quyền đọc tính theo chương.
const translatedBooksCard = () => `<button type="button" class="root-drive-card" data-translated-books><span class="root-drive-icon">${icon('book', 18)}</span><span class="root-drive-copy"><strong>Sách dịch</strong></span>${icon('chevron', 17)}</button>`;

// Tài khoản đang mở Thư viện (để lưu thứ tự học phần riêng của Member).
let libraryAccount = null;

// Kéo thả thứ tự học phần (course-order.js): nhấp giữ ~0,3 giây rồi kéo lên/xuống trong cùng học kỳ.
const HOLD_MS = 300;
function bindCourseSorting(root, { onDrop }) {
  root.querySelectorAll('[data-sort-semester]').forEach(list => {
    // Điện thoại: đã giữ đủ lâu thì chặn cuộn trang để kéo được thẻ.
    let dragging = false;
    list.addEventListener('touchmove', event => { if (dragging) event.preventDefault(); }, { passive: false });
    list.addEventListener('contextmenu', event => { if (dragging) event.preventDefault(); });
    list.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      const item = event.target.closest('.semester-course-item');
      if (!item || item.parentElement !== list) return;
      const items = [...list.querySelectorAll(':scope > .semester-course-item')];
      const from = items.indexOf(item);
      const startX = event.clientX;
      const startY = event.clientY;
      let drag = null;
      const begin = () => {
        const rects = items.map(element => element.getBoundingClientRect());
        const gap = rects.length > 1 ? Math.max(0, rects[1].top - rects[0].bottom) : 10;
        drag = { rects, to: from, shift: rects[from].height + gap };
        dragging = true;
        list.classList.add('is-sorting');
        item.classList.add('is-dragging');
        try { navigator.vibrate?.(12); } catch {}
      };
      const timer = setTimeout(begin, HOLD_MS);
      const move = moveEvent => {
        if (!drag) {
          if (Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) > 6) finish(false);
          return;
        }
        moveEvent.preventDefault();
        const top = drag.rects[0].top - drag.rects[from].top;
        const bottom = drag.rects.at(-1).bottom - drag.rects[from].bottom;
        const dy = Math.min(Math.max(moveEvent.clientY - startY, top - 12), bottom + 12);
        item.style.transform = `translateY(${dy}px) scale(1.02)`;
        const center = drag.rects[from].top + drag.rects[from].height / 2 + dy;
        let to = from;
        drag.rects.forEach((rect, index) => {
          const middle = rect.top + rect.height / 2;
          if (index < from && center < middle) to = Math.min(to, index);
          if (index > from && center > middle) to = Math.max(to, index);
        });
        drag.to = to;
        items.forEach((element, index) => {
          if (element === item) return;
          const offset = from < to && index > from && index <= to ? -drag.shift : from > to && index >= to && index < from ? drag.shift : 0;
          element.style.transform = offset ? `translateY(${offset}px)` : '';
        });
      };
      const finish = drop => {
        clearTimeout(timer);
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', cancel);
        if (!drag) return;
        dragging = false;
        // Vừa kéo xong: bỏ lượt bấm (không mở danh sách giảng viên).
        const swallow = clickEvent => { clickEvent.stopPropagation(); clickEvent.preventDefault(); };
        window.addEventListener('click', swallow, { capture: true, once: true });
        setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0);
        const to = drop ? drag.to : from;
        // Thẻ trượt êm vào chỗ mới, xong mới đổi chỗ thật trong trang (không vẽ lại, không nháy).
        const finalY = to > from ? drag.rects[to].bottom - drag.rects[from].bottom : to < from ? drag.rects[to].top - drag.rects[from].top : 0;
        item.classList.add('is-settling');
        item.style.transform = `translateY(${finalY}px)`;
        const settle = () => {
          if (item.dataset.settled) return;
          item.dataset.settled = '1';
          list.classList.add('is-resetting');
          if (to !== from) list.insertBefore(item, to > from ? items[to].nextSibling : items[to]);
          items.forEach(element => { element.style.transform = ''; });
          item.classList.remove('is-dragging', 'is-settling');
          delete item.dataset.settled;
          list.classList.remove('is-sorting');
          requestAnimationFrame(() => requestAnimationFrame(() => list.classList.remove('is-resetting')));
          if (to !== from) onDrop(list.dataset.sortSemester, moveItem(items.map(element => element.dataset.courseId), from, to));
        };
        item.addEventListener('transitionend', settle, { once: true });
        setTimeout(settle, 260);
      };
      const up = () => finish(true);
      const cancel = () => finish(false);
      window.addEventListener('pointermove', move, { passive: false });
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', cancel);
    });
  });
}

// Admin sửa từng icon bài học: chuột phải (máy tính) hoặc nhấn giữ 0,6 giây (điện thoại). Chuột trái vẫn là mở.
//   Slide/Photo/Audio/Doc (có link hay còn trống): hộp sửa / xoá link. Soạn, Obsidian: soạn lại theo slide mới. Anki: trình soạn bộ thẻ.
//   Nhấn giữ xong thì bỏ cú bấm ngay sau đó (khỏi mở link) và huỷ việc giữ để kéo bài.
const LINK_HOLD_MS = 600;
export const ADMIN_EDIT_SELECTOR = '[data-admin-link], [data-session-link], [data-lesson-build], [data-obsidian-session], [data-anki-edit]';
export function bindAdminLinkEdit(root, open) {
  if (!root) return;
  root.adminLinkOpen = open;
  if (root.dataset.adminLinkBound) return;
  root.dataset.adminLinkBound = '1';
  let suppressClick = false;
  root.addEventListener('contextmenu', event => {
    const button = event.target.closest?.(ADMIN_EDIT_SELECTOR);
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    root.adminLinkOpen(button);
  });
  root.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse') return;
    const button = event.target.closest?.(ADMIN_EDIT_SELECTOR);
    if (!button) return;
    const startX = event.clientX;
    const startY = event.clientY;
    const stop = () => { clearTimeout(timer); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', stop); window.removeEventListener('pointercancel', stop); };
    const move = e => { if (Math.hypot(e.clientX - startX, e.clientY - startY) > 10) stop(); };
    const timer = setTimeout(() => {
      stop();
      suppressClick = true;
      setTimeout(() => { suppressClick = false; }, 800);
      window.dispatchEvent(new Event('pointercancel'));
      root.adminLinkOpen(button);
    }, LINK_HOLD_MS);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  });
  root.addEventListener('click', event => {
    if (!suppressClick || !event.target.closest?.(ADMIN_EDIT_SELECTOR)) return;
    suppressClick = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
}

// Kéo một bài (tên + dãy nút) sang buổi khác hoặc đổi chỗ trong buổi: Admin bấm giữ 2 giây (có vệt chạy báo giờ giữ) rồi kéo.
//   Thả ra chỉ xếp lại trên màn hình (bản nháp); bấm Lưu mới ghi tên bài, link, bộ thẻ một lượt.
const LESSON_HOLD_MS = 2000;
const LESSON_HOLD_SLOP = 12;
function bindLessonDrag(root, { onDrop, onEnd = () => {} }) {
  let dragging = false;
  root.addEventListener('touchmove', event => { if (dragging) event.preventDefault(); }, { passive: false });
  root.addEventListener('contextmenu', event => { if (dragging || event.target.closest?.('.session-lesson.is-holding')) event.preventDefault(); });
  root.addEventListener('dragstart', event => { if (event.target.closest?.('[data-drag-lesson]')) event.preventDefault(); });
  root.addEventListener('pointerdown', event => {
    if (event.button !== 0 || dragging) return;
    const row = event.target.closest('[data-drag-lesson]');
    const from = row?.closest('[data-drop-session]');
    if (!row || !from || event.target.closest('input, textarea')) return;
    // Chuột: chặn bôi đen chữ khi giữ/kéo (bôi đen làm trình duyệt kéo chữ thay vì kéo bài). Bấm nút vẫn chạy bình thường.
    if (event.pointerType === 'mouse') event.preventDefault();
    window.getSelection?.()?.removeAllRanges();
    root.classList.add('is-lesson-holding');
    const scroller = row.closest('.lecturer-drive-panel');
    const startX = event.clientX;
    const startY = event.clientY;
    let point = { x: startX, y: startY };
    let ghost = null;
    let target = null;
    let insertIndex;
    let scrollTimer = 0;
    row.classList.add('is-holding');
    const clearInsert = () => root.querySelectorAll('.is-insert-before, .is-insert-after').forEach(item => item.classList.remove('is-insert-before', 'is-insert-after'));
    // Chỗ chèn trong buổi đích: đếm các bài có giữa hàng nằm trên con trỏ; vạch xanh nằm giữa hai bài.
    const markInsert = () => {
      clearInsert();
      insertIndex = undefined;
      const rows = target ? [...target.querySelectorAll('.lecturer-session-lessons > .session-lesson[data-drag-lesson]')].filter(item => item !== row) : [];
      if (!rows.length) return;
      insertIndex = rows.filter(item => { const box = item.getBoundingClientRect(); return box.top + box.height / 2 < point.y; }).length;
      if (insertIndex < rows.length) rows[insertIndex].classList.add('is-insert-before');
      else rows.at(-1).classList.add('is-insert-after');
    };
    const pick = () => {
      const element = document.elementFromPoint(point.x, point.y)?.closest('[data-drop-session]');
      const next = element && element.dataset.dropPlan === from.dataset.dropPlan ? element : null;
      if (next !== target) {
        target?.classList.remove('is-drop-target');
        target = next;
        target?.classList.add('is-drop-target');
      }
      markInsert();
    };
    const begin = () => {
      row.classList.remove('is-holding');
      const rect = row.getBoundingClientRect();
      ghost = row.cloneNode(true);
      ghost.classList.add('session-lesson-ghost');
      Object.assign(ghost.style, { width: `${rect.width}px`, left: `${rect.left}px`, top: `${rect.top}px` });
      document.body.append(ghost);
      row.classList.add('is-drag-source');
      from.classList.add('is-drag-from');
      root.classList.add('is-lesson-dragging');
      dragging = true;
      try { navigator.vibrate?.(15); } catch {}
      // Kéo gần mép trên/dưới khung thì tự cuộn.
      scrollTimer = setInterval(() => {
        if (!scroller) return;
        const box = scroller.getBoundingClientRect();
        const step = point.y < box.top + 70 ? -14 : point.y > box.bottom - 70 ? 14 : 0;
        if (step) { scroller.scrollTop += step; pick(); }
      }, 16);
    };
    const timer = setTimeout(begin, LESSON_HOLD_MS);
    const move = moveEvent => {
      point = { x: moveEvent.clientX, y: moveEvent.clientY };
      if (!ghost) {
        if (Math.hypot(point.x - startX, point.y - startY) > LESSON_HOLD_SLOP) finish(false);
        return;
      }
      moveEvent.preventDefault();
      ghost.style.transform = `translate(${point.x - startX}px, ${point.y - startY}px) rotate(-.6deg)`;
      pick();
    };
    const finish = drop => {
      clearTimeout(timer);
      clearInterval(scrollTimer);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      row.classList.remove('is-holding');
      root.classList.remove('is-lesson-holding');
      if (!ghost) { onEnd(); return; }
      dragging = false;
      // Vừa kéo xong: bỏ lượt bấm (không mở nút đang nằm dưới chuột).
      const swallow = clickEvent => { clickEvent.stopPropagation(); clickEvent.preventDefault(); };
      window.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0);
      ghost.remove();
      row.classList.remove('is-drag-source');
      from.classList.remove('is-drag-from');
      root.classList.remove('is-lesson-dragging');
      target?.classList.remove('is-drop-target');
      clearInsert();
      if (!drop || !target) { onEnd(); return; }
      onEnd();
      onDrop({ row, from, target, insertIndex });
    };
    const up = () => finish(true);
    const cancel = () => finish(false);
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
  });
}

function semesterView() {
  return `<div class="curriculum-summary">
      <button data-picker="semesters" aria-haspopup="dialog"><span><strong>${libraryData.length}</strong> học kỳ</span>${icon('chevron', 18)}</button>
      <button data-picker="courses" aria-haspopup="dialog"><span><strong>${courseCount()}</strong> học phần</span>${icon('chevron', 18)}</button>
      ${libraryDriveCard()}
      ${translatedBooksCard()}
    </div>
    ${searchBox()}
    <div class="library-section-heading semester-heading"><div><span class="eyebrow ink">Chương trình đào tạo</span></div><span>120 tín chỉ</span></div>
    <div class="semester-grid semester-drive-grid">${displayedSemesters().map(semester => {
      const collapsible = semester.status === 'done' || semester.status === 'upcoming';
      const expanded = !collapsible || expandedCollapsedSemesters.has(semester.id);
      const credits = semester.courses.reduce((total, course) => total + course.credits, 0);
      const summary = `<div class="semester-summary-row"><span class="semester-name"${semesterDateText(semester.id) ? ` title="${semesterDateText(semester.id)}"` : ''}>${semester.name}</span><span class="semester-credit-total">${credits} tín chỉ</span><span class="semester-status ${semester.status}">${semesterStatusLabel[semester.status]}</span></div>`;
      const sortable = canSortCourses(previewRole()) && semester.courses.length > 1;
      const ownOrder = previewRole() === 'member' && hasPersonalOrder(semester.id);
      return `<article class="semester-card status-${semester.status}${expanded ? ' expanded' : ' collapsed'}">
        ${collapsible ? `<button type="button" class="semester-summary" data-toggle-semester="${semester.id}" aria-expanded="${expanded}" aria-controls="courses-${semester.id}" aria-label="${expanded ? 'Thu gọn' : 'Mở'} ${semester.name}">${summary}<span class="semester-toggle-icon" aria-hidden="true">${icon('chevron', 18)}</span></button>` : `<div class="semester-summary">${summary}</div>`}
        <div class="semester-course-list${sortable ? ' is-sortable' : ''}" id="courses-${semester.id}"${sortable ? ` data-sort-semester="${semester.id}" title="Nhấp giữ rồi kéo để đổi thứ tự học phần"` : ''}${expanded ? '' : ' hidden'}>${semester.courses.map(course => {
          const lecturers = effectiveLecturers(course);
          const lecturerList = lecturers.length ? lecturers : [{ name: 'Chưa cập nhật giảng viên' }];
          const ids = lecturer => `${semester.id}|${course.id}|${lecturer.id}`;
          const copyChip = (value, label, display = value) => value ? ` lecturer-chip" data-copy-chip="${escapeAttribute(value)}" data-copy-name="${label}" title="Bấm để chép ${label}">${escapeAttribute(display)}` : `">`;
          const lecturerRows = lecturerList.map((lecturer, index) => `<span class="semester-course-lecturer-row"><small${lecturer.id ? ` class="lecturer-chip" data-lecturer-photo="${escapeAttribute(ids(lecturer))}"` : ''}>${lecturer.name}</small><small class="lecturer-phone${copyChip((lecturer.phone || '').split(',')[0].replace(/\D/g, ''), 'số điện thoại', formatLecturerPhone(lecturer.phone))}</small><small class="lecturer-mail${copyChip(lecturer.email || '', 'email')}</small>${index === lecturerList.length - 1 ? `<span class="course-credit" aria-label="${course.credits} tín chỉ">${course.credits}TC</span>` : ''}</span>`).join('');
          const courseContent = `<strong>${course.name}</strong><span class="semester-course-lecturers">${lecturerRows}</span>`;
          return `<div class="semester-course-item" data-course-id="${course.id}"><button class="semester-course-link" data-course-lecturers="${semester.id}|${course.id}">${courseContent}</button></div>`;
        }).join('')}${ownOrder && expanded ? `<button type="button" class="course-order-reset" data-course-order-reset="${semester.id}">Về thứ tự chung</button>` : ''}</div>
      </article>`;
    }).join('')}</div>`;
}

// Bộ icon mềm, hai tông (nền nhạt + nét đậm) cho link nhanh từng buổi.
const SESSION_ICONS = {
  slide: '<svg class="session-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4.5" width="18" height="12.5" rx="3" fill="currentColor" opacity=".28"/><rect x="3" y="4.5" width="18" height="12.5" rx="3" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 17v2.6M8.6 20.2h6.8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M10.4 8.3v5.4l4.4-2.7z" fill="currentColor"/></svg>',
  photo: '<svg class="session-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="4" fill="currentColor" opacity=".25"/><circle cx="9" cy="9.5" r="2.1" fill="currentColor"/><path d="M4.5 18.2 9.6 13a1.4 1.4 0 0 1 2 0l1.7 1.7 2.1-2.2a1.4 1.4 0 0 1 2 0l2.6 2.7v1.3a2.5 2.5 0 0 1-2.5 2.5H6.5c-.8 0-1.5-.3-2-.8z" fill="currentColor"/></svg>',
  audio: '<svg class="session-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor" opacity=".22"/><path d="M7.5 10.5v3M10 8v8M12.5 9.5v5M15 7.5v9M17.3 10.8v2.4" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
  docs: '<svg class="session-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h6.6L19 8.4V19a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" fill="currentColor" opacity=".25"/><path d="M13.5 3v4a1.5 1.5 0 0 0 1.5 1.5h4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M8.7 12.5h6.6M8.7 16h4.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  build: '<svg class="session-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5" fill="currentColor" opacity=".22"/><path d="M7.2 16.8 14.6 9.4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M15.6 5.6l.5 1.4 1.4.5-1.4.5-.5 1.4-.5-1.4-1.4-.5 1.4-.5zM18 11l.35.9.9.35-.9.35L18 13.5l-.35-.9-.9-.35.9-.35zM10.4 5.8l.3.8.8.3-.8.3-.3.8-.3-.8-.8-.3.8-.3z" fill="currentColor"/></svg>',
  drive: '<svg class="session-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.4 3.5h7.2l6 10.4H14.4z" fill="currentColor" opacity=".3"/><path d="M8.4 3.5 2.4 13.9l3.6 6.2 6-10.4z" fill="currentColor" opacity=".55"/><path d="M6 20.1h12l3.6-6.2H9.6z" fill="currentColor"/></svg>',
  obsidian: '<svg class="session-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8 18.6 7.4 17.6 16.6 12 21.2 6.4 16.6 5.4 7.4z" fill="currentColor" opacity=".25"/><path d="M12 2.8 18.6 7.4 17.6 16.6 12 21.2 6.4 16.6 5.4 7.4z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 2.8 10.2 11.6 12 21.2M10.2 11.6 5.4 7.4M10.2 11.6 17.6 16.6" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><path d="M12 2.8 18.6 7.4 17.6 16.6 10.2 11.6z" fill="currentColor" opacity=".45"/></svg>',
  anki: '<svg class="session-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5" fill="currentColor" opacity=".22"/><path d="M12 6.8l1.55 3.15 3.45.5-2.5 2.44.6 3.44L12 14.7l-3.1 1.63.6-3.44L7 10.45l3.45-.5z" fill="currentColor" stroke="currentColor" stroke-width="1" stroke-linejoin="round"/></svg>'
};

// Hàng biểu tượng tài nguyên của một bài giảng trong buổi: Slide - Photo - Audio - Doc - Anki.
//   lessonIndex: thứ tự bài trong buổi (mỗi dòng tên bài là một bài, mỗi bài một hàng tài nguyên riêng).
function sessionResourceStrip(item, { courseId, lecturer, label, editing, publishedTitles = {} }, lessonIndex = 0, lessonTitle = '', lessonCount = 1) {
  const role = previewRole();
  const admin = isAdmin();
  const links = driveLinks();
  const where = `${sessionLabel(item)}${lessonCount > 1 ? ` · Bài ${lessonIndex + 1}` : ''}`;
  return `<span class="session-resource-strip">${admin ? lessonBuilderButton(item, { courseId, lecturer, label, where, lessonIndex, lessonTitle, slideUrl: links[sessionResourceKey(courseId, lecturer.id, item, 'slide', lessonIndex)] || '', docsKey: sessionResourceKey(courseId, lecturer.id, item, 'docs', lessonIndex) }) : ''}${SESSION_RESOURCES.map(resource => {
    if (resource === 'docs') return `${obsidianSessionButton(item, { courseId, lecturer, ready: Boolean(links[sessionResourceKey(courseId, lecturer.id, item, 'docs', lessonIndex)]) })}${resourceButton(resource)}`;
    return resourceButton(resource);
  }).join('')}</span>`;
  function resourceButton(resource) {
    const name = SESSION_RESOURCE_LABELS[resource];
    const iconMarkup = SESSION_ICONS[resource];
    const tone = `is-${resource}`;
    const tip = `${name} · ${where}`;
    const key = sessionResourceKey(courseId, lecturer.id, item, resource, lessonIndex);
    if (resource === 'anki' && canStudyAnki(role)) return ankiSessionButton({ ...item, title: lessonTitle || (lessonIndex === 0 ? item.title || publishedTitles[item.key] || '' : '') }, { courseId, lecturer, label, role, tone, tip, iconMarkup, legacyUrl: links[key] || '', key, lessonIndex });
    if (!canUseLibraryResource(role, resource)) return `<button type="button" class="session-resource ${tone} is-locked${hasLink(key) ? ' is-linked' : ''}" data-session-denied title="${name}" aria-label="${tip}: chỉ hỗ trợ cho Member">${iconMarkup}</button>`;
    const url = links[key] || '';
    // Admin: chuột phải / nhấn giữ vào icon đã có link (hoặc Ghi âm) là mở ngay hộp sửa link của icon đó.
    const editAttrs = admin ? ` data-admin-link="${escapeAttribute(key)}" data-admin-link-url="${escapeAttribute(url)}" data-admin-link-label="${escapeAttribute(`${label} · ${where}${lessonTitle ? ` · ${lessonTitle}` : ''} · ${name}`)}"` : '';
    // Audio: mở trình ghi âm bài giảng (Admin đang sửa thì vẫn là sửa link Drive).
    if (resource === 'audio' && !(admin && editing)) return `<button type="button" class="session-resource ${tone} ${url ? 'is-active' : 'is-empty'}"${editAttrs} data-lecture-record="${escapeAttribute(key)}" data-record-title="${escapeAttribute(`${label} · ${where}${lessonTitle ? ` · ${lessonTitle}` : ''}`)}" data-record-url="${escapeAttribute(url)}" title="Ghi âm" aria-label="Ghi âm ${tip}">${iconMarkup}</button>`;
    if (admin && (editing || !url)) return `<button type="button" class="session-resource ${tone} ${url ? 'is-active' : 'is-empty'}" data-session-link="${escapeAttribute(key)}" data-session-link-url="${escapeAttribute(url)}" data-resource-label="${escapeAttribute(`${label} · ${where}${lessonTitle ? ` · ${lessonTitle}` : ''} · ${name}`)}" title="${name}" aria-label="${url ? 'Sửa' : 'Thêm'} link ${tip}">${iconMarkup}</button>`;
    if (url) return `<a class="session-resource ${tone} is-active" href="${escapeAttribute(url)}"${editAttrs} data-trial-link="${escapeAttribute(key)}"${resource === 'slide' ? ' data-local-file' : ''} target="_blank" rel="noopener noreferrer" title="${name}" aria-label="Mở ${tip}">${iconMarkup}</a>`;
    return `<span class="session-resource ${tone} is-disabled" title="${name}" aria-label="${tip}: chưa có dữ liệu" aria-disabled="true">${iconMarkup}</span>`;
  }
}

// Soạn bài (chỉ Admin): slide → md → chuẩn hoá → thẻ lật. Chạy Claude nên chỉ dùng được trong app Mac.
function lessonBuilderButton(item, { courseId, lecturer, label, where, lessonIndex, lessonTitle, slideUrl, docsKey }) {
  const tip = `Soạn bài · ${where}`;
  const title = lessonTitle || (lessonIndex === 0 ? item.title || '' : '');
  const links = driveLinks();
  // Sáng khi bài đã soạn (có Google Docs của bài), chưa soạn thì viền đứt như nút trống.
  return `<button type="button" class="session-resource is-build ${links[docsKey] ? 'is-active' : 'is-empty'}" data-lesson-build data-course="${escapeAttribute(courseId)}" data-lecturer="${escapeAttribute(lecturer.name)}" data-lecturer-id="${escapeAttribute(lecturer.id)}" data-label="${escapeAttribute(sessionLabel(item))}" data-deck-label="${escapeAttribute(label)}" data-date="${escapeAttribute(item.date || '')}" data-number="${escapeAttribute(String(item.number || ''))}" data-tag="${escapeAttribute(item.tag || '')}" data-tag-number="${escapeAttribute(String(item.tagNumber || ''))}" data-start="${escapeAttribute(item.start || '')}" data-end="${escapeAttribute(item.end || '')}" data-periods="${escapeAttribute(String(item.periods || ''))}" data-title="${escapeAttribute(item.title || '')}" data-lesson-title="${escapeAttribute(title)}" data-slug="${escapeAttribute(lessonSlug(item, lessonIndex))}" data-slide="${escapeAttribute(slideUrl)}" data-docs-key="${escapeAttribute(docsKey)}" data-docs-url="${escapeAttribute(links[docsKey] || '')}" data-lesson-index="${lessonIndex}" data-drive="${escapeAttribute(links[lecturerResourceKey(courseId, lecturer.id, 'sources')] || links[lecturerDriveKey(courseId, lecturer.id)] || '')}" title="Soạn" aria-label="${escapeAttribute(tip)}">${SESSION_ICONS.build}</button>`;
}

// Nút Anki của một bài: Admin/Mod mở trình soạn bộ thẻ; Member mở Phòng học để học bộ thẻ đã đăng.
function ankiSessionButton(item, { courseId, lecturer, label, role, tone, tip, iconMarkup, legacyUrl, key, lessonIndex = 0 }) {
  const slug = lessonSlug(item, lessonIndex);
  const deckId = deckIdFor(courseId, lecturer.id, slug);
  const meta = ankiIndex[deckId];
  if (canEditAnki(role)) {
    const state = meta?.cards ? (meta.status === 'published' ? 'is-active' : 'is-active is-draft') : 'is-empty';
    const action = meta?.cards ? `Soạn bộ thẻ ${tip} (${meta.cards} thẻ${meta.status === 'published' ? '' : ', nháp'})` : `Tạo bộ thẻ ${tip}`;
    return `<button type="button" class="session-resource ${tone} ${state}" data-anki-edit="${escapeAttribute(deckId)}" data-anki-course="${escapeAttribute(courseId)}" data-anki-lecturer="${escapeAttribute(lecturer.id)}" data-anki-slug="${escapeAttribute(slug)}" data-anki-number="${escapeAttribute(String(item.number || ''))}" data-anki-date="${escapeAttribute(item.date || '')}" data-anki-title="${escapeAttribute(item.title || '')}" data-anki-label="${escapeAttribute(label)}" data-anki-legacy="${escapeAttribute(legacyUrl)}" title="Anki" aria-label="${escapeAttribute(action)}">${iconMarkup}</button>`;
  }
  if (ankiDeckReady(meta, role)) return `<button type="button" class="session-resource ${tone} is-active" data-anki-study="${escapeAttribute(studyNodeForDeck(deckId))}" title="Anki" aria-label="Học ${tip}">${iconMarkup}</button>`;
  if (legacyUrl && !canOpenLibraryLink(role, 'anki')) return `<button type="button" class="session-resource ${tone} is-locked is-linked" data-session-denied title="Anki" aria-label="${tip}: chỉ hỗ trợ cho Member">${iconMarkup}</button>`;
  if (legacyUrl) return `<a class="session-resource ${tone} is-active" href="${escapeAttribute(legacyUrl)}" data-trial-link="${escapeAttribute(key)}" target="_blank" rel="noopener noreferrer" title="Anki" aria-label="Mở ${tip}">${iconMarkup}</a>`;
  return `<span class="session-resource ${tone} is-disabled" title="Anki" aria-label="${tip}: chưa có thẻ" aria-disabled="true">${iconMarkup}</span>`;
}

// Chỉ Admin trong app Mac: mở (hoặc tạo) ghi chú của buổi trong kho Obsidian. Nằm trong dãy biểu tượng, bên trái Doc.
const obsidianSessionButton = (item, { courseId, lecturer, ready = false }) => isAdmin() && isTauriApp()
  ? `<button type="button" class="session-resource is-obsidian ${ready ? 'is-active' : 'is-empty'}" data-obsidian-session data-course="${escapeAttribute(courseId)}" data-lecturer="${escapeAttribute(lecturer.name)}" data-label="${escapeAttribute(sessionLabel(item))}" data-date="${escapeAttribute(item.date || '')}" data-title="${escapeAttribute(item.title || '')}" title="Obsidian" aria-label="Mở ${escapeAttribute(sessionLabel(item))} trong Obsidian">${SESSION_ICONS.obsidian}</button>`
  : '';

// Tag của một buổi. Admin/Mod bấm đôi vào tag để mở bảng chọn:
//   Admin: đổi tag (lưu và đăng ngay, luôn thắng tag tự động).
//   Mod  : đề xuất đổi tag, chờ Admin duyệt.
function sessionControls(item, context) {
  const tag = isSessionTag(item.tag) ? item.tag : 'theory';
  const mode = context?.mode || '';
  const plan = context?.plan || '';
  const chip = `<span class="session-tag is-${tag}">${SESSION_TAGS[tag]}</span>`;
  if (!mode) return chip;
  const attrs = `data-tag-plan="${escapeAttribute(plan)}" data-tag-session="${escapeAttribute(item.key)}"`;
  const proposal = context.proposals?.[item.key];
  const pending = proposal && isSessionTag(proposal.tag) && proposal.tag !== tag ? proposal : null;
  const open = sessionView.tagMenu === `${plan}::${item.key}`;
  const tagButtons = SESSION_TAG_ORDER.map(value => `<button type="button" role="menuitem" class="session-tag is-${value}${value === tag ? ' is-current' : ''}" data-tag-set="${value}" ${attrs}>${SESSION_TAGS[value]}</button>`).join('');
  const menu = open ? `<div class="session-tag-menu" role="menu">
    <span class="session-menu-label">${mode === 'admin' ? 'Đổi tag' : 'Đề xuất đổi tag (Admin duyệt)'}</span>
    <div class="session-tag-options">${tagButtons}</div>
    ${mode === 'admin' ? `<button type="button" role="menuitem" class="session-tag-auto" data-tag-set="" ${attrs}>Tag tự động theo lịch HIU</button>` : ''}
  </div>` : '';
  const trigger = `<span class="session-tag-wrap"><button type="button" class="session-tag is-${tag} is-editable${open ? ' is-open' : ''}" data-session-menu ${attrs} aria-haspopup="menu" aria-expanded="${open}" title="Bấm đôi để ${mode === 'admin' ? 'đổi' : 'đề xuất đổi'} tag" aria-label="Tag ${SESSION_TAGS[tag]} – ${sessionLabel(item)}, bấm đôi để ${mode === 'admin' ? 'đổi' : 'đề xuất đổi'}">${SESSION_TAGS[tag]}</button>${menu}</span>`;
  let note = '';
  if (pending && mode === 'admin') note = `<span class="session-tag-proposal">${escapeAttribute(pending.byName || 'Mod')} đề xuất: <b>${SESSION_TAGS[pending.tag]}</b><button type="button" class="is-approve" data-tag-approve="${pending.tag}" ${attrs} title="Duyệt">✓</button><button type="button" class="is-reject" data-tag-reject ${attrs} title="Từ chối">✕</button></span>`;
  else if (pending && mode === 'mod') note = `<span class="session-tag-proposal">Chờ duyệt: <b>${SESSION_TAGS[pending.tag]}</b></span>`;
  return `<span class="session-tag-line">${trigger}</span>${note}`;
}

// Mỗi bài giảng một ô riêng + hàng tài nguyên riêng. Đang sửa thì mỗi bài là một ô nhập:
//   Enter → sang ô bài tiếp theo (ô cuối thì mở thêm ô mới), Backspace ở ô trống mới mở → bỏ ô đó.
// Giờ học "13:50 - 17:30" (bỏ số 0 đầu giờ; thiếu giờ kết thúc thì chỉ ghi giờ bắt đầu).
const sessionClockPart = time => /^\d{1,2}:\d{2}$/.test(String(time || '')) ? time.replace(/^0(?=\d)/, '') : '';
const sessionClock = (start, end) => sessionClockPart(start) ? [sessionClockPart(start), sessionClockPart(end)].filter(Boolean).join(' - ') : '';
// Nút xoá trắng đang chờ bấm lần 2: nhớ theo buổi để danh sách có vẽ lại (dữ liệu mới về) vẫn giữ trạng thái chờ.
const clearArm = { key: '', until: 0 };
const clearArmed = key => clearArm.key === key && Date.now() < clearArm.until;
const clearSessionLabel = count => (count > 1 ? `Xoá toàn bộ nội dung buổi này (${count} bài)` : 'Xoá toàn bộ nội dung bài học này');
function sessionRows(sessions, { editable = false, planKeyValue = '', placeholders = {}, today = toIsoDate(new Date()), resources = null, controls = null } = {}) {
  return `<ol class="lecturer-session-list">${sessions.map(item => {
    const title = item.title || '';
    const fallback = placeholders[item.key] || '';
    const editingThis = editable || Boolean(controls?.editing?.has(item.key));
    const res = resources ? { ...resources, editing: editingThis && isAdmin() } : null;
    const extra = editingThis ? (sessionView.extraLessons[item.key] || 0) : 0;
    const allLines = [...lessonLines(title || fallback), ...Array(extra).fill('')];
    const fallbackLines = lessonLines(fallback);
    const strip = (index, line) => res ? sessionResourceStrip(item, res, index, line, allLines.length) : '';
    const lessons = allLines.map((line, index) => {
      const field = editingThis
        ? `<input type="text" class="lecturer-session-title lesson-input${fallback && !title ? ' has-fallback' : ''}" data-lesson-input data-lesson-index="${index}" data-session-title="${escapeAttribute(item.key)}"${planKeyValue ? ` data-plan-key="${escapeAttribute(planKeyValue)}"` : ''} value="${escapeAttribute(title ? line : '')}" placeholder="${escapeAttribute((!title && fallbackLines[index]) || (index ? `Bài ${index + 1}` : item.doc ? 'Tên chương/bài' : 'Tên bài giảng'))}" maxlength="200" aria-label="Tên bài ${index + 1} – ${sessionLabel(item)}">`
        : `<span class="lecturer-session-text${line ? '' : ' is-empty'}"${controls?.mode === 'admin' ? ` data-title-edit="${escapeAttribute(`${controls.plan}::${item.key}`)}" data-lesson-index="${index}" title="Bấm đôi để sửa tên bài"` : ''}>${escapeAttribute(line || (item.doc ? 'Chưa có tên chương/bài' : 'Chưa có tên bài giảng'))}</span>`;
      // Admin bấm giữ 2 giây vào bài (tên + dãy nút) để kéo sang buổi khác.
      const draggable = controls?.mode === 'admin' && !editingThis && line;
      return `<div class="session-lesson${editingThis ? ' is-editing' : ''}${draggable ? ' is-draggable' : ''}"${draggable ? ` data-drag-lesson="${index}" data-origin-session="${escapeAttribute(item.key)}"` : ''}>${field}${strip(index, line)}</div>`;
    }).join('');
    // Admin bấm đôi vào tên bài (đang sửa): nút xoá trắng cả buổi (tên bài, link, bộ thẻ). Bấm 2 lần mới xoá.
    const clear = editingThis && controls?.mode === 'admin' && !item.doc && (title || allLines.length > 1)
      ? `<button type="button" class="session-clear-btn${clearArmed(item.key) ? ' is-armed' : ''}" data-clear-session="${escapeAttribute(item.key)}" data-plan="${escapeAttribute(controls.plan)}" data-label="${escapeAttribute(clearSessionLabel(allLines.length))}">${clearArmed(item.key) ? (isTauriApp() ? 'Bấm lần nữa: xoá hết, cả file Soạn bài + Google Docs' : 'Bấm lần nữa để xác nhận xoá') : clearSessionLabel(allLines.length)}</button>` : '';
    const drop = controls?.mode === 'admin' ? ` data-drop-plan="${escapeAttribute(controls.plan)}" data-drop-session="${escapeAttribute(item.key)}"` : '';
    if (item.doc) return `<li class="lecturer-session is-doc-section"${drop}><div class="lecturer-session-meta"><span class="lecturer-session-number">Buổi ${item.number}.</span>${controls?.removable === item.key ? `<button type="button" class="session-plan-btn is-small" data-plan-action="remove-section" data-plan="${escapeAttribute(controls.plan)}" title="Bỏ buổi trống này">Bỏ buổi</button>` : ''}</div><div class="lecturer-session-lessons">${lessons}</div></li>`;
    // 4 dòng: "Buổi 1.  4 Tiết" / "Thứ 4.  23.12.2026" / "13:50 - 17:30" / tag.
    const number = item.number ? `Buổi ${item.number}.` : '';
    const periods = periodCount(item.start, item.end, item.periods);
    const head = number || periods ? `<span class="lecturer-session-head"><span class="lecturer-session-number">${number}</span>${periods ? `<span class="lecturer-session-periods">${periods} Tiết</span>` : ''}</span>` : '';
    const day = weekdayLabel(item.date);
    const date = formatSessionDate(item.date) ? `<span class="lecturer-session-date">${day ? `<span class="lecturer-session-weekday">${day}.</span>` : ''}${formatSessionDate(item.date)}</span>` : '';
    const time = sessionClock(item.start, item.end);
    return `<li class="lecturer-session is-tag-${escapeAttribute(item.tag || 'theory')}${item.date > today ? ' is-upcoming' : ''}"${drop}><div class="lecturer-session-meta">${head}${date}${time ? `<span class="lecturer-session-time">${time}</span>` : ''}${sessionControls(item, controls)}</div><div class="lecturer-session-lessons">${lessons}${clear}</div></li>`;
  }).join('')}</ol>`;
}

const adminBaseSessions = (derived, published) => derived.length ? derived : (published?.sessions || []).map(({ title, ...item }) => item);
// Danh sách buổi Admin đang soạn: lịch HIU + tên bài + tag Admin đã sửa.
const adminSessions = (derived, published, adminPlan) => withTags(withTitles(adminBaseSessions(derived, published), adminPlan?.titles || {}), adminPlan?.tags || {});
const publishedTagMap = published => Object.fromEntries((published?.sessions || []).filter(item => isSessionTag(item.tag)).map(item => [item.key, item.tag]));

const editingIn = (plan, view = sessionView) => new Set([...view.editing].filter(id => id.startsWith(`${plan}::`)).map(id => id.slice(plan.length + 2)));

// Danh sách buổi đang hiện của một giảng viên (theo vai trò), null khi chưa tải xong.
function lecturerSessionData(courseId, lecturer) {
  const view = sessionView;
  const key = planKey(courseId, lecturer.id);
  const published = view.publicPlans[key];
  if (isDocumentLecturer(lecturer.name)) return [];
  if (view.mode === 'public') return withTags(published?.sessions || []);
  if (!view.loaded) return null;
  const derived = lecturerSessions(view.lessons, libraryData, courseId, lecturer.name);
  if (view.mode === 'member') return derived.length ? withTags(derived) : withTags(published?.sessions || []);
  return adminSessions(derived, published, view.adminPlans[key]);
}

// "7 Buổi - 30 Tiết - 1:4 - 2:4 …" dưới email: số buổi (xanh) và số tiết (cam) khác màu, buổi đã học xong mờ đi.
function lecturerLoadLine(courseId, lecturer) {
  const sessions = lecturerSessionData(courseId, lecturer);
  if (!sessions?.length) return '';
  const load = sessionLoad(sessions);
  if (!load.count) return '';
  const sep = '<span class="load-sep">-</span>';
  const periods = load.periods ? `${sep}<span class="load-total is-periods">${load.periods} Tiết</span>` : '';
  const items = load.items.map(item => `${sep}<span class="load-item${item.done ? ' is-done' : ''}" title="Buổi ${item.number}${item.date ? ` · ${formatSessionDate(item.date)}` : ''}${item.periods ? ` · ${item.periods} tiết` : ''}${item.done ? ' · đã học' : ''}"><b class="is-sessions">${item.number}</b>${item.periods ? `:<b class="is-periods">${item.periods}</b>` : ''}</span>`).join('');
  return `<span class="load-total is-sessions">${load.count} Buổi</span>${periods}${items}`;
}

function lecturerSessionList(courseId, lecturer, courseLabel = '') {
  const view = sessionView;
  const key = planKey(courseId, lecturer.id);
  const published = view.publicPlans[key];
  const publishedTitles = Object.fromEntries((published?.sessions || []).map(item => [item.key, item.title]));
  const resources = { courseId, lecturer, label: `${courseLabel} · ${lecturer.name}`, editing: false, publishedTitles };
  const proposals = view.tagProposals[key] || {};
  if (isDocumentLecturer(lecturer.name)) return documentSectionList(key, published, resources);
  if (view.mode === 'public') {
    if (!published?.sessions?.length) return '';
    const controls = previewRole() === 'mod' ? { mode: 'mod', plan: key, proposals } : null;
    return sessionRows(withTags(published.sessions), { resources, controls });
  }
  if (!view.loaded) return '<p class="lecturer-sessions-empty">Đang tải buổi học…</p>';
  const derived = lecturerSessions(view.lessons, libraryData, courseId, lecturer.name);
  if (view.mode === 'member') {
    if (!derived.length) return published?.sessions?.length ? sessionRows(withTags(published.sessions), { resources }) : '<p class="lecturer-sessions-empty">Chưa có buổi học trong lịch HIU.</p>';
    // Tên bài Admin đã đăng luôn thắng; Member chỉ tự đặt tên cho bài Admin chưa đặt.
    const adminTitles = Object.fromEntries(Object.entries(publishedTitles).filter(([, title]) => title));
    return sessionRows(withTags(withTitles(derived, { ...view.titles, ...adminTitles }), publishedTagMap(published)), { editable: true, placeholders: publishedTitles, resources });
  }
  // admin — chưa có lịch HIU của Member thử nghiệm (ví dụ bản chưa có tài khoản thử nghiệm) thì dùng danh sách đã đăng.
  const adminPlan = view.adminPlans[key];
  const sessions = adminSessions(derived, published, adminPlan);
  const status = planStatus(adminPlan, published, sessions);
  const actions = `${status !== 'published' && sessions.length ? `<button type="button" class="session-plan-btn is-primary" data-plan-action="publish" data-plan="${escapeAttribute(key)}">${published ? 'Đăng lại bản mới' : 'Đăng công khai'}</button>` : ''}${published ? `<button type="button" class="session-plan-btn" data-plan-action="hide" data-plan="${escapeAttribute(key)}">Ẩn khỏi công khai</button>` : ''}`;
  const header = `<div class="lecturer-sessions-head"><span class="session-plan-status is-${status}">${PLAN_STATUS_LABELS[status]}</span><div class="session-plan-tools">${actions}</div></div>`;
  const body = sessions.length ? sessionRows(sessions, { planKeyValue: key, resources, controls: { mode: 'admin', plan: key, proposals, editing: editingIn(key, view) } }) : '<p class="lecturer-sessions-empty">Chưa có buổi học trong lịch HIU của tài khoản Member.</p>';
  return header + body;
}

// Thẻ "Tài liệu:": tài liệu chung của học phần, các mục 1., 2., … thay cho buổi học theo lịch HIU.
//   Admin thêm mục, bấm đôi tên để đặt tên chương/bài; lưu là đăng luôn như tên bài của giảng viên.
const adminDocSections = (published, adminPlan) => docSections(docSectionCount(adminPlan, published), adminPlan?.titles || {});
function documentSectionList(key, published, resources) {
  const view = sessionView;
  if (view.mode !== 'admin') return published?.sessions?.length ? sessionRows(published.sessions.map(item => ({ ...item, doc: true, slug: item.slug || item.key, label: item.label || `Buổi ${item.number}` })), { resources }) : '';
  if (!view.loaded) return '<p class="lecturer-sessions-empty">Đang tải…</p>';
  const adminPlan = view.adminPlans[key];
  const sessions = adminDocSections(published, adminPlan);
  const status = planStatus(adminPlan, published, sessions);
  const last = sessions.at(-1);
  const actions = `<button type="button" class="session-plan-btn" data-plan-action="add-section" data-plan="${escapeAttribute(key)}">+ Thêm buổi</button>${status !== 'published' ? `<button type="button" class="session-plan-btn is-primary" data-plan-action="publish" data-plan="${escapeAttribute(key)}">${published ? 'Đăng lại bản mới' : 'Đăng công khai'}</button>` : ''}${published ? `<button type="button" class="session-plan-btn" data-plan-action="hide" data-plan="${escapeAttribute(key)}">Ẩn khỏi công khai</button>` : ''}`;
  const header = `<div class="lecturer-sessions-head"><span class="session-plan-status is-${status}">${PLAN_STATUS_LABELS[status]}</span><div class="session-plan-tools">${actions}</div></div>`;
  const removable = sessions.length > 1 && !last.title ? last.key : '';
  return header + sessionRows(sessions, { planKeyValue: key, resources, controls: { mode: 'admin', plan: key, proposals: {}, editing: editingIn(key, view), removable } });
}

// Thông báo nhỏ cạnh con trỏ sau khi chép SĐT/email ở thẻ học phần.
function chipToast(event, message) {
  let toast = document.querySelector('[data-chip-toast]');
  if (!toast) {
    document.body.insertAdjacentHTML('beforeend', '<p class="lecturer-copy-toast" data-chip-toast role="status" aria-live="polite"></p>');
    toast = document.body.lastElementChild;
  }
  toast.style.left = `${event.clientX}px`;
  toast.style.top = `${event.clientY + 14}px`;
  toast.textContent = message;
  toast.classList.add('is-visible');
  clearTimeout(chipToast.timer);
  chipToast.timer = setTimeout(() => toast.classList.remove('is-visible'), 1400);
}

// Ảnh giảng viên: rê chuột vào tên ~0.5 giây thì hiện (rời tên thì ẩn), bấm tên thì hiện ngay và giữ đến khi bấm ra ngoài/vào ảnh hoặc Esc.
let lecturerPhotoView = null;
function closeLecturerPhoto() {
  if (!lecturerPhotoView) return;
  lecturerPhotoView.root.remove();
  document.body.classList.remove('modal-open');
  document.removeEventListener('keydown', lecturerPhotoView.onKey);
  lecturerPhotoView = null;
}
function openLecturerPhoto(lecturer, event, { hover = false } = {}) {
  const photo = lecturerPhotoFor(lecturer.name, LECTURER_PHOTOS);
  if (!photo) { if (!hover) chipToast(event, 'Chưa có ảnh'); return; }
  if (lecturerPhotoView?.photo === photo) { if (!hover) lecturerPhotoView.root.classList.remove('is-hover'); return; }
  closeLecturerPhoto();
  document.body.insertAdjacentHTML('beforeend', `<div class="lecturer-photo-view${hover ? ' is-hover' : ''}" data-lecturer-photo-dialog role="dialog" aria-modal="true" aria-label="Ảnh ${escapeAttribute(lecturer.name)}"><img class="lecturer-photo" src="${escapeAttribute(photo)}" alt="Ảnh ${escapeAttribute(lecturer.name)}"></div>`);
  const root = document.body.lastElementChild;
  const onKey = keyEvent => { if (keyEvent.key === 'Escape') closeLecturerPhoto(); };
  lecturerPhotoView = { root, photo, onKey };
  document.body.classList.add('modal-open');
  document.addEventListener('keydown', onKey);
  root.addEventListener('click', closeLecturerPhoto);
}

function lecturerDriveList(course) {
  const links = driveLinks();
  const admin = isAdmin();
  const role = previewRole();
  const lecturers = effectiveLecturers(course);
  const legacyKey = courseDriveKey(course.id);
  const legacyUrl = links[legacyKey];
  const driveLogo = '<svg class="drive-logo" viewBox="0 0 24 22" aria-hidden="true"><path fill="#00ac47" d="M8.2 0h7.6L24 14.2h-7.7z"/><path fill="#ffba00" d="M24 14.2 20.2 22H4.4l3.8-7.8z"/><path fill="#4285f4" d="M0 14.2 8.2 0l3.8 6.6L4.4 22z"/></svg>';

  const resourceItem = (name, iconMarkup, content = '') => content || `<span class="lecturer-resource-item is-disabled" aria-disabled="true" title="${name} chưa có dữ liệu">${iconMarkup}<span>${name}</span></span>`;
  const copyField = (kind, label, value, display = value) => value
    ? `<button type="button" class="lecturer-copy-field" data-copy-kind="${kind}" data-copy-label="${escapeAttribute(label)}" data-copy-value="${escapeAttribute(value)}" aria-label="Copy ${label}">${escapeAttribute(display)}</button>`
    : '';
  const lecturerRows = lecturers.map(lecturer => {
    const label = `${course.code} · ${course.name} · ${lecturer.name}`;
    const phone = lecturer.phone || '';
    const phoneCopy = phone.split(',').map(value => value.replace(/\D/g, '') || value.trim()).filter(Boolean).join(', ');
    const resourceControl = (resource, name, iconMarkup) => {
      const displayName = name === 'Sources' ? 'Drive' : name;
      // Loại tài khoản chưa được dùng tài nguyên này: vẫn hiện biểu tượng, bấm vào thì báo.
      const key = lecturerResourceKey(course.id, lecturer.id, resource);
      if (!canUseLibraryResource(role, resource)) {
        const linked = hasLink(key) || (resource === 'sources' && hasLink(lecturerDriveKey(course.id, lecturer.id)));
        return `<button type="button" class="lecturer-resource-item is-locked${linked ? ' is-linked' : ''}" data-resource-denied aria-label="${displayName}: chỉ hỗ trợ cho Member">${iconMarkup}<span>${displayName}</span></button>`;
      }
      // Anki: giảng viên đã có bộ thẻ thì mở Phòng học (học gộp mọi buổi); chưa có thì giữ link cũ như trước.
      if (resource === 'anki' && canStudyAnki(role) && Object.values(ankiIndex).some(meta => meta.courseId === course.id && meta.lecturerId === lecturer.id && ankiDeckReady(meta, role))) {
        return `<button type="button" class="lecturer-resource-item is-active" data-anki-study="${escapeAttribute(studyNodeForLecturer(course.id, lecturer.id))}" aria-label="Học Anki của ${escapeAttribute(lecturer.name)}">${iconMarkup}<span>Anki</span></button>`;
      }
      const legacyUrl = resource === 'sources' ? links[lecturerDriveKey(course.id, lecturer.id)] : '';
      const url = links[key] || legacyUrl;
      const resourceLabel = `${label} · ${displayName}`;
      if (url && !canOpenLibraryLink(role, resource)) return `<button type="button" class="lecturer-resource-item is-locked is-linked" data-resource-denied aria-label="${displayName}: chỉ hỗ trợ cho Member">${iconMarkup}<span>${displayName}</span></button>`;
      if (url) {
        const openLink = `<a class="lecturer-resource-item is-active" href="${escapeAttribute(url)}" data-trial-link="${escapeAttribute(key)}" target="_blank" rel="noopener noreferrer" aria-label="Mở ${name}">${iconMarkup}<span>${displayName}</span></a>`;
        if (!admin) return openLink;
        // Admin: nút bút chì nhỏ để sửa/thay/xóa link đã gắn (link cũ cấp giảng viên sẽ được chuyển sang khóa mới khi lưu).
        const legacyKey = !links[key] && legacyUrl ? lecturerDriveKey(course.id, lecturer.id) : '';
        return `<span class="lecturer-resource-linked">${openLink}<button type="button" class="lecturer-resource-edit" data-resource-link="${key}" data-resource-label="${escapeAttribute(resourceLabel)}"${legacyKey ? ` data-resource-legacy="${legacyKey}"` : ''} aria-label="Sửa link ${displayName}" title="Sửa link ${displayName}">${PENCIL_ICON}</button></span>`;
      }
      if (admin) return `<button type="button" class="lecturer-resource-item is-empty" data-resource-link="${key}" data-resource-label="${escapeAttribute(resourceLabel)}" aria-label="Thêm link ${name}">${iconMarkup}<span>${name === 'Sources' ? 'Drive' : name}</span></button>`;
      return resourceItem(name === 'Sources' ? 'Drive' : name, iconMarkup);
    };
    // Ngang tên giảng viên: chỉ thư mục Drive. Từng buổi bên dưới: link nhanh Slide/Photo/Audio/Doc/Anki.
    const resourceStrip = `<div class="lecturer-resource-strip">${resourceItem('Drive', driveLogo, resourceControl('sources', 'Sources', driveLogo))}</div>`;
    return `<article class="lecturer-drive-row"><span class="lecturer-avatar">${escapeAttribute(lecturer.name.split(' ').at(-1)?.[0] || '?')}</span><div class="lecturer-copy-group">${copyField('name', 'tên giảng viên', lecturer.name)}${copyField('phone', 'số điện thoại', phoneCopy, formatLecturerPhone(phone))}${copyField('email', 'email', lecturer.email || '')}<p class="lecturer-load" data-lecturer-load="${escapeAttribute(lecturer.id)}">${lecturerLoadLine(course.id, lecturer)}</p></div><div class="lecturer-drive-actions">${resourceStrip}</div><div class="lecturer-sessions" data-lecturer-sessions="${escapeAttribute(lecturer.id)}">${lecturerSessionList(course.id, lecturer, `${course.code} · ${course.name}`)}</div></article>`;
  }).join('');
  const empty = '<div class="lecturer-drive-empty"><h3>Chưa cập nhật giảng viên</h3><p>Học phần này chưa có tên giảng viên trong dữ liệu.</p></div>';
  const legacy = admin && legacyUrl ? `<div class="legacy-drive"><span class="eyebrow ink">Liên kết học phần cũ</span><p>Link này chưa được gắn cho giảng viên cụ thể.</p><div><a class="outline-btn" href="${escapeAttribute(legacyUrl)}" target="_blank" rel="noopener noreferrer">Mở link cũ</a>${lecturers.length ? '<button class="primary-btn" type="button" data-transfer-legacy>Chuyển cho giảng viên</button>' : ''}</div></div>` : '';
  return `<div class="drive-editor" role="dialog" aria-modal="true" aria-labelledby="lecturer-drive-title">
    <section class="drive-editor-panel lecturer-drive-panel" data-lecturer-list data-course-id="${course.id}">
      <header><div><h2 id="lecturer-drive-title">${escapeAttribute(course.name)}</h2></div><button type="button" data-close-drive aria-label="Đóng">×</button></header>
      <p class="lecturer-copy-toast" data-copy-toast role="status" aria-live="polite"></p>
      <div class="lecturer-drive-list">${lecturers.length ? lecturerRows : empty}</div>${legacy}${admin ? `<button type="button" class="lecturer-settings-btn" data-lecturer-settings aria-label="Cài đặt giảng viên" title="Cài đặt giảng viên">${icon('settings', 18)}</button>` : ''}
    </section>
  </div>`;
}

function lecturerSettings(course) {
  const lecturers = effectiveLecturers(course);
  return `<div class="drive-editor" role="dialog" aria-modal="true" aria-labelledby="lecturer-settings-title">
    <section class="drive-editor-panel lecturer-drive-panel"><header><div><span class="eyebrow ink">Quản lý giảng viên</span><h2 id="lecturer-settings-title">Giảng viên</h2><p>${course.code} · ${course.name}</p></div><button type="button" data-close-drive aria-label="Đóng">×</button></header>
    <div class="lecturer-settings-list">${lecturers.map(lecturer => `<button type="button" class="lecturer-drive-row" data-edit-lecturer="${lecturer.id}"><span class="lecturer-avatar">${lecturer.name.split(' ').at(-1)[0]}</span><span><strong>${lecturer.name}</strong>${lecturerContact(lecturer)}</span>${icon('chevron', 18)}</button>`).join('')}</div>
    <button type="button" class="outline-btn lecturer-add-btn" data-add-lecturer>${icon('plus', 17)} Thêm giảng viên</button></section>
  </div>`;
}

function lecturerEditor(course, lecturer = null) {
  return `<div class="drive-editor" role="dialog" aria-modal="true" aria-labelledby="lecturer-editor-title">
    <form class="drive-editor-panel lecturer-editor-panel" data-lecturer-form data-lecturer-id="${lecturer?.id || ''}">
      <header><div><span class="eyebrow ink">Quản lý giảng viên</span><h2 id="lecturer-editor-title">${lecturer ? 'Sửa giảng viên' : 'Thêm giảng viên'}</h2><p>${course.code} · ${course.name}</p></div><button type="button" data-close-drive aria-label="Đóng">×</button></header>
      <label for="lecturer-name">Tên giảng viên</label><input id="lecturer-name" name="name" value="${escapeAttribute(lecturer?.name || '')}" required>
      <label for="lecturer-phone">Số điện thoại</label><input id="lecturer-phone" name="phone" type="tel" inputmode="tel" value="${escapeAttribute(lecturer?.phone || '')}" placeholder="Nhập sau">
      <label for="lecturer-email">Email</label><input id="lecturer-email" name="email" type="email" inputmode="email" value="${escapeAttribute(lecturer?.email || '')}" placeholder="Nhập sau">
      <p class="drive-editor-error" data-lecturer-error role="alert"></p>
      <footer><button class="outline-btn" type="button" data-back-lecturer-settings>Quay lại</button><div><button class="primary-btn" type="submit">Lưu</button></div></footer>
    </form>
  </div>`;
}

function legacyTransfer(course) {
  const links = driveLinks();
  const lecturers = effectiveLecturers(course);
  return `<div class="drive-editor" role="dialog" aria-modal="true" aria-labelledby="legacy-transfer-title">
    <section class="drive-editor-panel lecturer-drive-panel" data-legacy-transfer data-course-id="${course.id}">
      <header><div><span class="eyebrow ink">Liên kết học phần cũ</span><h2 id="legacy-transfer-title">Chọn giảng viên nhận link</h2><p>${course.code} · ${course.name}</p></div><button type="button" data-close-drive aria-label="Đóng">×</button></header>
      <div class="lecturer-drive-list">${lecturers.map(lecturer => {
        const targetKey = lecturerDriveKey(course.id, lecturer.id);
        const occupied = Boolean(links[targetKey]);
        return `<button type="button" class="lecturer-drive-row" data-transfer-to="${targetKey}" ${occupied ? 'disabled' : ''}><span class="lecturer-avatar">${lecturer.name.split(' ').at(-1)[0]}</span><span><strong>${lecturer.name}</strong><small>${occupied ? 'Đã có liên kết riêng' : 'Chuyển link cũ vào đây'}</small></span>${occupied ? '' : icon('chevron', 18)}</button>`;
      }).join('')}</div>
    </section>
  </div>`;
}

function driveManager(key, label, url) {
  return `<div class="drive-editor" role="dialog" aria-modal="true" aria-labelledby="drive-manager-title">
    <section class="drive-editor-panel drive-manager-panel" data-drive-manager data-drive-key="${escapeAttribute(key)}">
      <header><div><span class="eyebrow ink">Google Drive</span><h2 id="drive-manager-title">Quản lý liên kết</h2><p>${escapeAttribute(label)}</p></div><button type="button" data-close-drive aria-label="Đóng">×</button></header>
      <div class="drive-manager-actions"><a class="primary-btn" href="${escapeAttribute(url)}" target="_blank" rel="noopener noreferrer">Mở Drive</a><button class="outline-btn" type="button" data-manager-edit>Sửa liên kết</button><button class="drive-remove-btn" type="button" data-manager-remove>Xóa liên kết</button></div>
    </section>
  </div>`;
}

function driveNotice(label) {
  return `<div class="drive-editor" role="dialog" aria-modal="true" aria-labelledby="drive-notice-title">
    <section class="drive-editor-panel drive-notice-panel"><header><div><span class="eyebrow ink">Google Drive bài tập</span><h2 id="drive-notice-title">Chưa có liên kết</h2><p>${escapeAttribute(label)}</p></div><button type="button" data-close-drive aria-label="Đóng">×</button></header><p>Giảng viên này chưa có liên kết Google Drive bài tập.</p><footer><span></span><div><button class="primary-btn" type="button" data-close-drive>Đã hiểu</button></div></footer></section>
  </div>`;
}

function driveEditor(key, label, currentUrl = '') {
  return `<div class="drive-editor" role="dialog" aria-modal="true" aria-labelledby="drive-editor-title">
    <form class="drive-editor-panel" data-drive-form data-drive-key="${escapeAttribute(key)}">
      <header><div><span class="eyebrow ink">Google Drive</span><h2 id="drive-editor-title">${currentUrl ? 'Sửa link' : 'Thêm link'}</h2><p>${escapeAttribute(label)}</p></div><button type="button" data-close-drive aria-label="Đóng">×</button></header>
      <label for="drive-url">Link Google Drive / Slides / Photos</label>
      <input id="drive-url" name="url" type="url" inputmode="url" autocomplete="url" placeholder="https://drive.google.com/…" value="${escapeAttribute(currentUrl)}" required>
      <p class="drive-editor-error" data-drive-error role="alert"></p>
      <footer>${currentUrl ? '<button class="drive-remove-btn" type="button" data-remove-drive>Xóa link</button>' : '<span></span>'}<div><button class="outline-btn" type="button" data-close-drive>Hủy</button><button class="primary-btn" type="submit">Lưu link</button></div></footer>
    </form>
  </div>`;
}

function courseView(semester) {
  const pins = pinnedCourses();
  const courses = [...semester.courses].sort((a, b) => Number(pins.includes(b.id)) - Number(pins.includes(a.id)));
  return `<div class="library-section-heading"><div><span class="eyebrow ink">${semester.period}</span><h2>${semester.name}</h2>${semester.startDate ? `<p class="semester-dates">${icon('calendar', 15)} ${semester.startDate} – ${semester.endDate}</p>` : ''}</div><span>${semester.courses.length} học phần</span></div>
    <div class="course-grid">${courses.map(course => `<article class="course-card ${course.tone}">
      <div class="course-top"><div class="course-symbol">${icon('book', 23)}</div><button class="pin-btn ${pins.includes(course.id) ? 'active' : ''}" data-pin="${course.id}" aria-label="${pins.includes(course.id) ? 'Bỏ ghim' : 'Ghim'} ${course.name}" title="Ghim học phần">${pins.includes(course.id) ? '★' : '☆'}</button></div>
      <span class="course-code">${course.code}</span><h3>${course.name}</h3>
      <div class="course-badges"><span>${course.credits} TC</span><span>${course.category === 'elective' ? `Tự chọn · Nhóm ${course.electiveGroup}` : 'Bắt buộc'}</span>${course.passed ? '<span class="passed-badge">✓ Đã đạt</span>' : ''}</div>
      <div class="course-hours"><span>LT ${course.theory} tiết</span><span>TH ${course.practice} tiết</span></div>
      ${course.startDate ? `<div class="course-dates">${icon('calendar', 14)}<span>${course.startDate} – ${course.endDate}</span></div>` : ''}
      <div class="lecturer-preview">${course.lecturers.length ? course.lecturers.map(lecturer => `<span>${lecturer.name}</span>`).join('') : '<span>Chưa cập nhật giảng viên</span>'}</div>
      <button class="course-open" data-course="${course.id}"><span>${courseDocumentCount(course) ? `${courseDocumentCount(course)} tài liệu` : 'Chưa có tài liệu'}</span>${icon('arrow', 18)}</button>
    </article>`).join('')}</div>`;
}

function lecturerView(course) {
  const lecturers = effectiveLecturers(course);
  return `<div class="library-section-heading"><div><span class="eyebrow ink">${course.code}</span><h2>${course.name}</h2>${course.startDate ? `<p class="semester-dates">${icon('calendar', 15)} ${course.startDate} – ${course.endDate}</p>` : ''}</div><span>${courseDocumentCount(course)} tài liệu</span></div>
    <div class="course-detail-strip"><span><small>Tín chỉ</small><strong>${course.credits}</strong></span><span><small>Lý thuyết</small><strong>${course.theory} tiết</strong></span><span><small>Thực hành</small><strong>${course.practice} tiết</strong></span><span><small>Loại học phần</small><strong>${course.category === 'elective' ? 'Tự chọn' : 'Bắt buộc'}</strong></span></div>
    ${lecturers.length ? `<div class="lecturer-section"><span class="eyebrow ink">Giảng viên</span><div class="lecturer-list">${lecturers.map(lecturer => `<button class="lecturer-card" data-lecturer="${lecturer.id}">
      <span class="lecturer-avatar">${lecturer.name.split(' ').at(-1)[0]}</span><span><small>Giảng viên</small><strong>${lecturer.name}</strong><em>${lecturer.documents.length ? `${lecturer.documents.length} tài liệu` : 'Chưa có tài liệu'}</em></span>${icon('chevron', 19)}
    </button>`).join('')}</div></div>` : `<div class="library-empty-detail">${icon('folder', 30)}<h3>Chưa cập nhật giảng viên và tài liệu</h3><p>Khi kết nối Google Drive, nội dung của học phần sẽ xuất hiện tại đây.</p></div>`}`;
}

function documentsView(lecturer) {
  return `<div class="library-section-heading"><div><span class="eyebrow ink">Tài liệu giảng viên</span><h2>${lecturer.name}</h2></div><span>${lecturer.documents.length} mục</span></div>
    ${lecturer.documents.length ? `<div class="document-table"><div class="document-head"><span>Tên tài liệu</span><span>Loại</span><span>Dung lượng</span><span>Cập nhật</span><span></span></div>
    ${lecturer.documents.map(document => `<a class="document-row" href="${document.url}" data-document="${document.id}"><span class="document-name"><i>${icon(fileIcon(document.type), 19)}</i><strong>${document.name}</strong></span><span><b class="file-type type-${document.type.toLowerCase()}">${document.type}</b></span><span>${document.size}</span><span>${document.updated}</span><span>${icon('arrow', 17)}</span></a>`).join('')}</div>` : `<div class="library-empty-detail">${icon('folder', 30)}<h3>Chưa có tài liệu</h3><p>Tài liệu của giảng viên sẽ xuất hiện tại đây sau khi kết nối Google Drive.</p></div>`}`;
}

function searchView(query) {
  const term = normalize(query);
  const courses = libraryData.flatMap(semester => semester.courses.map(course => ({ semester, course })))
    .filter(({ semester, course }) => normalize(`${semester.name} ${course.name} ${course.code}`).includes(term));
  const lecturers = libraryData.flatMap(semester => semester.courses.flatMap(course => effectiveLecturers(course).map(lecturer => ({ semester, course, lecturer }))))
    .filter(({ semester, course, lecturer }) => normalize(`${semester.name} ${course.name} ${course.code} ${lecturer.name} ${lecturer.phone || ''} ${formatLecturerPhone(lecturer.phone)} ${lecturer.email || ''}`).includes(term));
  const documents = allDocuments().filter(({ semester, course, lecturer, document }) => normalize(`${semester.name} ${course.name} ${course.code} ${lecturer.name} ${document.name} ${document.type}`).includes(term));
  const count = courses.length + lecturers.length + documents.length;
  return `<div class="library-section-heading"><div><span class="eyebrow ink">Kết quả tìm kiếm</span><h2>“${query}”</h2></div><span>${count} kết quả</span></div>
    ${count ? `<div class="search-results">
      ${courses.map(({ semester, course }) => `<button class="search-result" data-result="${semester.id}|${course.id}|"><i>${icon('book', 19)}</i><span><strong>${course.name}</strong><small>${semester.name} · ${course.code} · ${course.credits} tín chỉ</small></span><b>Học phần</b>${icon('chevron', 17)}</button>`).join('')}
      ${lecturers.map(({ semester, course, lecturer }) => `<button class="search-result" data-result="${semester.id}|${course.id}|${lecturer.id}"><i>${icon('user', 19)}</i><span><strong>${lecturer.name}</strong><small>${semester.name} · ${course.code} · ${course.name}</small></span><b>Giảng viên</b>${icon('chevron', 17)}</button>`).join('')}
      ${documents.map(({ semester, course, lecturer, document }) => `<button class="search-result" data-result="${semester.id}|${course.id}|${lecturer.id}"><i>${icon(fileIcon(document.type), 19)}</i><span><strong>${document.name}</strong><small>${semester.name} · ${course.name} · ${lecturer.name}</small></span><b>${document.type}</b>${icon('chevron', 17)}</button>`).join('')}
    </div>` : '<div class="empty-state">Không tìm thấy học phần, giảng viên hoặc tài liệu phù hợp.</div>'}`;
}

// Ô tìm kiếm: ở trang đầu nằm dưới hàng học kỳ / học phần / tài liệu; ở các trang khác nằm trên cùng.
const searchBox = () => `<div class="library-toolbar"><label class="search-box">${icon('search', 19)}<input id="library-search" type="search" value="${escapeAttribute(state.rawQuery || '')}" placeholder="Tìm tài liệu, học phần hoặc giảng viên…" /></label></div>`;

function content() {
  if (state.query) return searchBox() + searchView(state.query);
  const semester = semesterById(state.semesterId);
  if (!semester) return semesterView();
  const course = courseById(semester, state.courseId);
  if (!course) return searchBox() + courseView(semester);
  const lecturer = lecturerById(course, state.lecturerId);
  return searchBox() + (lecturer ? documentsView(lecturer) : lecturerView(course));
}

function picker(kind, filter = '') {
  const term = normalize(filter);
  if (kind === 'semesters') return `<div class="library-picker" role="dialog" aria-modal="true" aria-labelledby="picker-title">
    <div class="picker-panel"><header><div><span class="eyebrow ink">Truy cập nhanh</span><h2 id="picker-title">Chọn học kỳ</h2></div><button data-close-picker aria-label="Đóng">×</button></header>
    <div class="picker-list semester-picker-list">${displayedSemesters().map(semester => `<button class="picker-semester-${semester.status}" data-pick-semester="${semester.id}"><span><strong>${semester.name}</strong><small>${semester.courses.length} học phần · ${semester.requiredCredits + semester.electiveCredits} tín chỉ${semesterDateText(semester.id) ? ` · ${semesterDateText(semester.id)}` : ''}</small></span><b class="picker-semester-status ${semester.status}">${semesterStatusLabel[semester.status]}</b>${icon('chevron', 18)}</button>`).join('')}</div></div></div>`;
  const courses = libraryData.flatMap(semester => semester.courses.map(course => ({ semester, course })))
    .filter(({ semester, course }) => normalize(`${semester.name} ${course.code} ${course.name}`).includes(term));
  return `<div class="library-picker" role="dialog" aria-modal="true" aria-labelledby="picker-title">
    <div class="picker-panel course-picker-panel"><header><div><span class="eyebrow ink">57 học phần</span><h2 id="picker-title">Chọn học phần</h2></div><button data-close-picker aria-label="Đóng">×</button></header>
    <label class="picker-search">${icon('search', 18)}<input data-picker-search value="${escapeAttribute(filter)}" placeholder="Tìm theo tên hoặc mã học phần…"></label>
    <div class="picker-list course-picker-list">${courses.length ? courses.map(({ semester, course }) => `<button data-pick-course="${semester.id}|${course.id}"><span><strong>${course.name}</strong><small>${semester.name} · ${course.code} · ${course.credits} tín chỉ</small></span><span class="picker-tags"><b>${course.category === 'elective' ? 'Tự chọn' : 'Bắt buộc'}</b>${course.passed ? '<b class="passed">Đã đạt</b>' : ''}</span>${icon('chevron', 18)}</button>`).join('') : '<p class="picker-empty">Không tìm thấy học phần phù hợp.</p>'}</div></div></div>`;
}

export function renderLibrary() {
  Object.assign(state, { semesterId: null, courseId: null, lecturerId: null, query: '', rawQuery: '' });
  return `<section class="page library" aria-labelledby="library-title">
    <h1 id="library-title" class="sr-only">Thư viện</h1>
    <p class="login-message" data-library-cloud-error role="status" aria-live="polite"></p>
    <div id="library-breadcrumb">${breadcrumb()}</div><div id="library-content">${content()}</div>
  </section>`;
}

export function mountLibrary(root, account) {
  libraryAccount = account || null;
  const contentRoot = root.querySelector('#library-content');
  const breadcrumbRoot = root.querySelector('#library-breadcrumb');
  let pickerRoot = null;
  let activePicker = null;
  let driveEditorRoot = null;
  // Guest bấm bất kỳ link nào trong Thư viện (thư mục Tài liệu, học phần, tài nguyên buổi học) đều báo "Chỉ dành cho Member" (anh chốt 2026-12-10).
  const guestToast = document.createElement('p');
  guestToast.className = 'lecturer-copy-toast is-wrap';
  guestToast.setAttribute('role', 'status');
  const guardGuest = event => {
    if (previewRole() !== 'guest') return;
    const link = event.target.closest?.('a[data-trial-link], a[target="_blank"]');
    if (!link || !(link.closest('#library-content') || link.closest('.admin-dialog-backdrop'))) return;
    event.preventDefault(); event.stopPropagation();
    if (!guestToast.isConnected) document.body.append(guestToast);
    guestToast.style.left = `${event.clientX}px`; guestToast.style.top = `${event.clientY + 14}px`;
    guestToast.textContent = resourceDeniedMessage('guest');
    guestToast.classList.add('is-visible');
    clearTimeout(guardGuest.timer);
    guardGuest.timer = setTimeout(() => guestToast.classList.remove('is-visible'), 2600);
  };
  document.addEventListener('click', guardGuest, true);
  const handleEscape = event => { if (event.key === 'Escape') closePicker(); };
  const closePicker = () => { pickerRoot?.remove(); pickerRoot = null; activePicker = null; document.body.classList.remove('modal-open'); document.removeEventListener('keydown', handleEscape); };
  const openPicker = (kind, filter = '') => {
    closePicker(); activePicker = kind;
    document.body.insertAdjacentHTML('beforeend', picker(kind, filter));
    pickerRoot = document.body.lastElementChild;
    document.body.classList.add('modal-open');
    document.addEventListener('keydown', handleEscape);
    bindPicker();
    pickerRoot.querySelector('[data-picker-search]')?.focus();
  };
  const bindPicker = () => {
    pickerRoot.querySelector('[data-close-picker]').addEventListener('click', closePicker);
    pickerRoot.addEventListener('click', event => { if (event.target === pickerRoot) closePicker(); });
    pickerRoot.querySelectorAll('[data-pick-semester]').forEach(button => button.addEventListener('click', () => { state.semesterId = button.dataset.pickSemester; state.courseId = null; state.lecturerId = null; closePicker(); draw(); }));
    pickerRoot.querySelectorAll('[data-pick-course]').forEach(button => button.addEventListener('click', () => { const [semesterId, courseId] = button.dataset.pickCourse.split('|'); closePicker(); openCourse(semesterId, courseId); }));
    pickerRoot.querySelector('[data-picker-search]')?.addEventListener('input', event => { const value = event.target.value; const start = event.target.selectionStart; pickerRoot.outerHTML = picker(activePicker, value); pickerRoot = document.body.lastElementChild; bindPicker(); const input = pickerRoot.querySelector('[data-picker-search]'); input.focus(); input.setSelectionRange(start, start); });
  };
  let unsubscribeCloud = null;
  let active = true;
  const showCloudError = () => {
    const notice = root.querySelector('[data-library-cloud-error]');
    if (notice) notice.textContent = 'Không thể đồng bộ thư viện. Vui lòng thử lại.';
  };
  // Vẽ lại mà giữ con trỏ trong ô tìm kiếm (ô nằm trong phần nội dung).
  const draw = () => {
    const typing = document.activeElement?.id === 'library-search' ? document.activeElement.selectionStart : null;
    breadcrumbRoot.innerHTML = breadcrumb(); contentRoot.innerHTML = content(); bindContent();
    const input = root.querySelector('#library-search');
    if (typing !== null && input) { input.focus(); input.setSelectionRange(typing, typing); }
  };
  // Mở học phần được yêu cầu từ lịch Phòng khách (sau khi đã có link tài nguyên), làm nổi bật giảng viên nếu có.
  let linkRequest = takeLibraryCourseRequest();
  const openRequestedCourse = () => {
    if (!linkRequest || !active) return;
    const request = linkRequest; linkRequest = null;
    const found = findLibraryCourse(libraryData, request.subject);
    if (!found) return;
    state.semesterId = found.semester.id; draw();
    openLecturerDriveList(found.course);
    if (!request.teacher) return;
    const lecturer = effectiveLecturers(found.course).find(item => isSameLecturer(item.name, request.teacher));
    const row = lecturer && [...driveEditorRoot.querySelectorAll('.lecturer-drive-row')].find(item => item.querySelector('.lecturer-copy-field')?.dataset.copyValue === lecturer.name);
    if (!row) return;
    row.classList.add('is-highlighted');
    // Danh sách buổi học tải sau làm các ô cao lên — cuộn lại vào giảng viên mỗi lần nội dung đổi, trong vài giây đầu.
    focusRow = { row, until: Date.now() + 4000 };
    // Anh tự cuộn thì thôi không kéo về nữa.
    ['wheel', 'touchstart', 'keydown'].forEach(type => driveEditorRoot.addEventListener(type, () => { focusRow = null; }, { once: true, passive: true }));
    scrollToFocus();
  };
  let focusRow = null;
  const scrollToFocus = () => {
    if (!focusRow) return;
    if (!focusRow.row.isConnected || Date.now() > focusRow.until) { focusRow = null; return; }
    focusRow.row.scrollIntoView({ block: 'start', behavior: 'auto' });
  };
  // Danh sách buổi học. Cập nhật tại chỗ, không vẽ lại ô đang gõ.
  const isRootAdmin = account?.role === 'admin' && account.uid && previewRole() === 'admin';
  const sessionsUid = account?.role === 'member' && account.uid ? account.uid : '';
  sessionView = emptySessions();
  sessionView.mode = sessionsUid ? 'member' : isRootAdmin ? 'admin' : 'public';
  const ready = { timetable: false, titles: !sessionsUid, adminPlans: !isRootAdmin };
  const stops = [];
  let currentCourse = null;
  let refreshLater = false;
  let lessonDraft = null;
  const refreshSessions = (force = false) => {
    sessionView.loaded = Object.values(ready).every(Boolean);
    // Đang giữ/kéo một bài: vẽ lại lúc này sẽ thay mất hàng đang kéo (kéo hỏng giữa chừng). Đợi thả ra rồi vẽ.
    if (driveEditorRoot?.matches('.is-lesson-holding, .is-lesson-dragging') || (lessonDraft && !force)) { refreshLater = true; return; }
    refreshLater = false;
    // Vẽ lại thật thì bản nháp kéo bài (chỉ nằm trên màn hình) không còn.
    if (lessonDraft) { lessonDraft = null; driveEditorRoot?.querySelector('[data-lesson-draft-bar]')?.remove(); }
    const panel = driveEditorRoot?.querySelector('[data-lecturer-list]');
    if (!panel || !currentCourse) return;
    const lecturers = effectiveLecturers(currentCourse);
    panel.querySelectorAll('[data-lecturer-load]').forEach(line => {
      const lecturer = lecturers.find(item => item.id === line.dataset.lecturerLoad);
      if (lecturer) line.innerHTML = lecturerLoadLine(currentCourse.id, lecturer);
    });
    panel.querySelectorAll('[data-lecturer-sessions]').forEach(box => {
      if (!force && box.contains(document.activeElement) && document.activeElement.matches('textarea, [data-lesson-input]')) return;
      const lecturer = lecturers.find(item => item.id === box.dataset.lecturerSessions);
      if (lecturer) box.innerHTML = lecturerSessionList(currentCourse.id, lecturer, `${currentCourse.code} · ${currentCourse.name}`);
    });
    autosizeTitles();
    scrollToFocus();
    markLessonChanges();
  };
  const autosizeTitle = field => { field.style.height = 'auto'; field.style.height = `${field.scrollHeight + 2}px`; };
  const autosizeTitles = () => driveEditorRoot?.querySelectorAll('textarea[data-session-title]').forEach(autosizeTitle);
  const watchTimetable = uid => {
    if (!uid) { ready.timetable = true; refreshSessions(); return; }
    stops.push(subscribePersonalTimetable(uid, data => {
      sessionView.lessons = Array.isArray(data?.lessons) ? data.lessons : [];
      ready.timetable = true;
      refreshSessions();
      // Admin: TKB có giảng viên mới (vd học kỳ mới) thì tự thêm vào Thư viện cho mọi người.
      if (isRootAdmin && withTimetableLecturers(libraryData, sessionView.lessons)) saveTimetableLecturers(firestoreDb, sessionView.lessons, account.uid).catch(() => {});
    }, () => { ready.timetable = true; refreshSessions(); }));
  };
  stops.push(subscribePublicPlans(plans => { sessionView.publicPlans = plans; refreshSessions(); }, () => {}));
  if (sessionsUid) {
    watchTimetable(sessionsUid);
    stops.push(subscribeLessonTitles(sessionsUid, titles => { sessionView.titles = titles; ready.titles = true; refreshSessions(); }, () => { ready.titles = true; refreshSessions(); }));
  } else if (isRootAdmin) {
    stops.push(subscribeAdminPlans(plans => { sessionView.adminPlans = plans; ready.adminPlans = true; refreshSessions(); }, () => { ready.adminPlans = true; refreshSessions(); }));
    findAdminMemberUid(account.uid, testAccountName(account, 'member')).then(uid => { if (active) watchTimetable(uid); }, () => watchTimetable(''));
  }
  const canTagSessions = isRootAdmin || previewRole() === 'mod';
  if (canTagSessions) stops.push(subscribeTagProposals(plans => { sessionView.tagProposals = plans; refreshSessions(); }, () => {}));
  if (canStudyAnki(previewRole())) stops.push(subscribeAnkiIndex(index => { ankiIndex = index; refreshSessions(); }, () => {}));
  const openObsidianSession = async button => {
    const { course: courseId, lecturer, label, date, title } = button.dataset;
    const semester = libraryData.find(item => courseById(item, courseId));
    button.disabled = true;
    try {
      const { openLessonInObsidian } = await import('./obsidian-dialog.js');
      const session = { semester, course: courseById(semester, courseId), lecturerName: lecturer, label, date, title };
      // Icon Obsidian nằm trên hàng của từng bài: mở file Dàn ý của đúng bài đó (0.6.64: không còn ghi chú buổi).
      const build = button.closest('.session-resource-strip')?.querySelector('[data-lesson-build]')?.dataset;
      if (build) {
        const heading = lessonHeading({ courseName: session.course?.name, lecturerName: lecturer, number: Number(build.number) || 0, tag: build.tag, tagNumber: Number(build.tagNumber) || 0, start: build.start, end: build.end, periods: Number(build.periods) || 0, title: build.lessonTitle });
        await openLessonInObsidian(session, Number(build.lessonIndex) || 0, heading.lesson);
      } else throw new Error('Buổi này chưa có bài soạn.');
    } catch (error) {
      sessionToast(button, error?.message || 'Không mở được Obsidian.');
    } finally { button.disabled = false; }
  };
  const buildSession = data => {
    const semester = libraryData.find(item => courseById(item, data.course));
    return { semester, session: { semester, course: courseById(semester, data.course), lecturerName: data.lecturer, label: data.label, date: data.date } };
  };
  const buildHeading = (data, title) => lessonHeading({ courseName: courseById(buildSession(data).semester, data.course)?.name, lecturerName: data.lecturer, number: Number(data.number) || 0, tag: data.tag, tagNumber: Number(data.tagNumber) || 0, start: data.start, end: data.end, periods: Number(data.periods) || 0, title });
  // 0.6.93 (anh chốt): tên bài (tên, số buổi, loại tiết) khác chỗ đang lưu bài soạn thì hiện nút "Có thay đổi" cạnh nút Soạn.
  //   Bấm: hộp xem thay đổi, Cập nhật mới đổi file Obsidian / tên Docs. Chỉ ở app (web không có Obsidian).
  const changeArgs = data => ({ session: buildSession(data).session, lessonIndex: Number(data.lessonIndex) || 0, newName: buildHeading(data, data.lessonTitle).lesson, deckId: deckIdFor(data.course, data.lecturerId, data.slug), driveUrl: data.drive });
  let changeRun = 0;
  const markLessonChanges = async () => {
    if (!isTauriApp() || !isAdmin()) return;
    const run = ++changeRun;
    const { lessonRenameCheck } = await import('./lesson-builder-dialog.js');
    for (const button of [...(driveEditorRoot?.querySelectorAll('[data-lesson-build]') || [])]) {
      if (run !== changeRun) return;
      const change = await lessonRenameCheck(changeArgs(button.dataset)).catch(() => null);
      if (!change || !button.isConnected || button.previousElementSibling?.matches('[data-lesson-change]')) continue;
      button.insertAdjacentHTML('beforebegin', '<button type="button" class="change-pill" data-lesson-change title="Tên bài đã đổi: bấm để xem và cập nhật bài soạn (Obsidian, Google Docs)">Có thay đổi</button>');
    }
  };
  const openLessonChange = async pill => {
    const build = pill.nextElementSibling;
    if (!build?.matches('[data-lesson-build]')) return;
    pill.disabled = true;
    try {
      const { lessonRenameCheck, showLessonChange } = await import('./lesson-builder-dialog.js');
      const args = changeArgs(build.dataset);
      const change = await lessonRenameCheck(args);
      if (!change) { pill.remove(); return; }
      if (await showLessonChange(change, args)) { pill.remove(); sessionToast(build, 'Đã cập nhật bài soạn theo tên mới.'); }
    } catch (error) {
      sessionToast(pill, `Chưa cập nhật được: ${error?.message || error}`);
    } finally { pill.disabled = false; }
  };
  const openLessonBuild = async (button, { redo = false } = {}) => {
    if (!isTauriApp()) { sessionToast(button, 'Soạn bài chỉ sử dụng được ở app.'); return; }
    const data = button.dataset;
    button.disabled = true;
    try {
      const { semester, session } = buildSession(data);
      const { openLessonBuilder } = await import('./lesson-builder-dialog.js');
      await openLessonBuilder({
        session,
        lessonIndex: Number(data.lessonIndex) || 0, slideUrl: data.slide, driveUrl: data.drive, docsKey: data.docsKey || '', docsUrl: data.docsUrl || '',
        icons: { obsidian: SESSION_ICONS.obsidian, drive: SESSION_ICONS.drive, slide: SESSION_ICONS.slide, docs: SESSION_ICONS.docs },
        heading: buildHeading(data, data.lessonTitle),
        deck: { deckId: deckIdFor(data.course, data.lecturerId, data.slug), courseId: data.course, lecturerId: data.lecturerId, slug: data.slug, number: data.number, date: data.date, title: data.lessonTitle, label: data.deckLabel },
        editor: { uid: account?.uid || '', name: account?.displayName || '', role: previewRole() },
        redo
      });
    } catch (error) {
      sessionToast(button, error?.message || 'Không mở được Soạn bài.');
    } finally { button.disabled = false; }
  };
  const sessionToast = (anchor, message, { sticky = false } = {}) => {
    const toast = driveEditorRoot?.querySelector('[data-copy-toast]');
    if (!toast) return;
    const box = anchor.getBoundingClientRect();
    toast.style.left = `${box.left + 20}px`; toast.style.top = `${box.bottom + 6}px`;
    toast.textContent = message; toast.classList.add('is-visible', 'is-wrap');
    clearTimeout(sessionToast.timer);
    if (!sticky) sessionToast.timer = setTimeout(() => toast.classList.remove('is-visible', 'is-wrap'), 2600);
  };
  // Admin sửa tên bài/đổi tag bằng bánh răng: lưu xong đăng luôn để Member thấy ngay.
  const adminPlanSessions = (key, lecturer) => {
    const derived = isDocumentLecturer(lecturer.name) ? [] : lecturerSessions(sessionView.lessons, libraryData, currentCourse.id, lecturer.name);
    return isDocumentLecturer(lecturer.name)
      ? adminDocSections(sessionView.publicPlans[key], sessionView.adminPlans[key])
      : adminSessions(derived, sessionView.publicPlans[key], sessionView.adminPlans[key]);
  };
  const publishNow = async key => {
    const lecturer = effectiveLecturers(currentCourse).find(item => planKey(currentCourse.id, item.id) === key);
    if (!lecturer) return;
    await publishPlan(key, { courseId: currentCourse.id, lecturerId: lecturer.id, lecturerName: lecturer.name, sessions: adminPlanSessions(key, lecturer) });
  };
  // Admin kéo bài: thả ra chỉ dời hàng trên màn hình (bản nháp, kéo bao nhiêu lần cũng được).
  //   Bấm Lưu: đọc thứ tự mới trên màn hình rồi dời tên bài, link Slide/Photo/Audio/Doc/Anki và bộ thẻ (kèm tiến độ học) một lượt, rồi đăng luôn.
  //   Buổi bị trống không tự đổi tag: muốn ghi "Kiểm tra" thì bấm đôi vào tag của buổi đó.
  let movingLesson = false;
  const EMPTY_LESSON = '<div class="session-lesson is-draft-empty"><span class="lecturer-session-text is-empty">Chưa có tên bài giảng</span></div>';
  const syncLessonPlaceholder = list => {
    const hasLessons = Boolean(list.querySelector(':scope > .session-lesson[data-drag-lesson]'));
    list.querySelectorAll(':scope > .session-lesson:not([data-drag-lesson])').forEach(item => {
      if (item.classList.contains('is-draft-empty')) { if (hasLessons) item.remove(); } else item.hidden = hasLessons;
    });
    if (!hasLessons && !list.querySelector(':scope > .session-lesson:not([data-drag-lesson])')) list.insertAdjacentHTML('beforeend', EMPTY_LESSON);
  };
  const showDraftBar = () => {
    let bar = driveEditorRoot?.querySelector('[data-lesson-draft-bar]');
    if (!bar) {
      driveEditorRoot.insertAdjacentHTML('beforeend', '<div class="lesson-draft-bar" data-lesson-draft-bar><span data-lesson-draft-count></span><button type="button" class="session-plan-btn" data-lesson-draft="cancel">Huỷ</button><button type="button" class="session-plan-btn is-primary" data-lesson-draft="save">Lưu</button></div>');
      bar = driveEditorRoot.querySelector('[data-lesson-draft-bar]');
    }
    bar.querySelector('[data-lesson-draft-count]').textContent = `Đã kéo ${lessonDraft.moves} lần · chưa lưu`;
  };
  const placeLessonDraft = ({ row, from, target, insertIndex }) => {
    if (movingLesson) { sessionToast(target, 'Đang lưu lần trước, chờ chút.'); return; }
    const plan = target.dataset.dropPlan;
    if (lessonDraft && lessonDraft.plan !== plan) { sessionToast(target, 'Giảng viên khác đang có thay đổi chưa lưu: bấm Lưu hoặc Huỷ trước.'); return; }
    const list = target.querySelector('.lecturer-session-lessons');
    if (!list) return;
    const parent = row.parentElement;
    const next = row.nextElementSibling;
    const rows = [...list.querySelectorAll(':scope > .session-lesson[data-drag-lesson]')].filter(item => item !== row);
    const before = Number.isInteger(insertIndex) ? rows[insertIndex] : null;
    if (before) list.insertBefore(row, before);
    else if (rows.length) rows.at(-1).after(row);
    else list.prepend(row);
    if (row.parentElement === parent && row.nextElementSibling === next) return;
    syncLessonPlaceholder(list);
    if (parent && parent !== list) syncLessonPlaceholder(parent);
    row.classList.add('is-draft-moved');
    target.classList.add('is-draft-changed');
    from.classList.add('is-draft-changed');
    lessonDraft = lessonDraft || { plan, moves: 0 };
    lessonDraft.moves += 1;
    showDraftBar();
  };
  const cancelLessonDraft = () => { if (movingLesson) return; refreshSessions(true); };
  const saveLessonDraft = async () => {
    if (!lessonDraft || movingLesson || !currentCourse) return;
    const { plan } = lessonDraft;
    const course = currentCourse;
    const lecturer = effectiveLecturers(course).find(item => planKey(course.id, item.id) === plan);
    const box = driveEditorRoot?.querySelector(`[data-drop-plan="${CSS.escape(plan)}"]`)?.closest('.lecturer-sessions');
    const bar = driveEditorRoot?.querySelector('[data-lesson-draft-bar]');
    const say = message => { const label = bar?.querySelector('[data-lesson-draft-count]'); if (label) label.textContent = message; else sessionToast(box, message); };
    if (!lecturer || !box) { cancelLessonDraft(); return; }
    const sessions = adminPlanSessions(plan, lecturer);
    const byKey = new Map(sessions.map(item => [item.key, item]));
    const slotId = slot => `${slot.item.key}#${slot.index}`;
    const deckOf = slot => deckIdFor(course.id, lecturer.id, lessonSlug(slot.item, slot.index));
    const linkKey = (slot, resource) => sessionResourceKey(course.id, lecturer.id, slot.item, resource, slot.index);
    // Đọc thứ tự mới trên màn hình: mỗi bài nhớ chỗ cũ (buổi + thứ tự) và chỗ mới.
    const rows = [];
    const titles = {};
    box.querySelectorAll('[data-drop-session]').forEach(element => {
      const item = byKey.get(element.dataset.dropSession);
      if (!item) return;
      const old = lessonLines(item.title || '');
      let lines;
      if (element.querySelector('.session-lesson.is-editing')) {
        lines = old;
        old.forEach((line, index) => rows.push({ from: { item, index }, to: { item, index }, line }));
      } else {
        lines = [];
        element.querySelectorAll('.lecturer-session-lessons > .session-lesson[data-drag-lesson]').forEach(row => {
          const origin = byKey.get(row.dataset.originSession);
          const index = Number(row.dataset.dragLesson);
          const line = origin && lessonLines(origin.title || '')[index];
          if (!line) return;
          rows.push({ from: { item: origin, index }, to: { item, index: lines.length }, line });
          lines.push(line);
        });
      }
      if (lines.join('\n') !== old.join('\n')) titles[item.key] = lines.join('\n');
    });
    const moved = rows.filter(row => slotId(row.from) !== slotId(row.to));
    if (!moved.length && !Object.keys(titles).length) { cancelLessonDraft(); return; }
    const slots = new Map();
    moved.forEach(row => { slots.set(slotId(row.from), row.from); slots.set(slotId(row.to), row.to); });
    const origins = new Set(rows.map(row => slotId(row.from)));
    const lineAt = new Map(rows.map(row => [slotId(row.to), row.line]));
    // Chỗ trước đây chưa có bài mà đã gắn tài nguyên/bộ thẻ: dời bài vào sẽ đè mất, nên dừng lại.
    for (const [id, slot] of slots) {
      if (origins.has(id)) continue;
      if (ankiIndex[deckOf(slot)] || SESSION_RESOURCES.some(resource => driveLinks()[linkKey(slot, resource)])) {
        say(`${sessionLabel(slot.item)} có tài nguyên nhưng chưa có tên bài ${slot.index + 1}: đặt tên bài trước, hoặc Huỷ.`);
        return;
      }
    }
    movingLesson = true;
    box.classList.add('is-moving-lesson');
    bar?.classList.add('is-saving');
    say(`Đang lưu ${moved.length} bài đổi chỗ…`);
    try {
      // 1. Bộ thẻ: thứ tự mới là một hoán vị các chỗ; tách thành từng lượt đổi chỗ, bỏ lượt hai chỗ đều trống.
      if (moved.length) {
        const next = new Map(moved.map(row => [slotId(row.from), slotId(row.to)]));
        const targets = new Set(next.values());
        const filled = [...slots.keys()].filter(id => !next.has(id));
        const vacated = [...slots.keys()].filter(id => !targets.has(id));
        filled.forEach((id, index) => next.set(id, vacated[index]));
        const has = new Map([...slots].map(([id, slot]) => [id, Boolean(ankiIndex[deckOf(slot)])]));
        const spot = id => {
          const slot = slots.get(id);
          return { deckId: deckOf(slot), slug: lessonSlug(slot.item, slot.index), title: lineAt.get(id) || '', number: slot.item.number ?? 0, date: slot.item.date || '', courseId: course.id, lecturerId: lecturer.id };
        };
        const steps = [];
        const seen = new Set();
        for (const start of next.keys()) {
          if (seen.has(start)) continue;
          const cycle = [];
          for (let id = start; id && !seen.has(id); id = next.get(id)) { seen.add(id); cycle.push(id); }
          // Vòng a1 → a2 → … → an: đổi a1 với a2, rồi a1 với a3 … a1 với an.
          for (let j = 1; j < cycle.length; j += 1) {
            const [a, b] = [cycle[0], cycle[j]];
            if (has.get(a) || has.get(b)) steps.push(has.get(a) ? { from: spot(a), to: spot(b) } : { from: spot(b), to: spot(a) });
            const value = has.get(a);
            has.set(a, has.get(b));
            has.set(b, value);
          }
        }
        if (steps.length) await moveDecks(steps, { uid: account?.uid || '', name: account?.displayName || '' });
      }
      // 2. Link tài nguyên từng bài và 3. tên bài các buổi: ghi cùng lúc.
      await Promise.all([
        moved.length ? updateDriveLinks(links => {
          const old = { ...links };
          slots.forEach(slot => SESSION_RESOURCES.forEach(resource => delete links[linkKey(slot, resource)]));
          moved.forEach(row => SESSION_RESOURCES.forEach(resource => {
            const value = old[linkKey(row.from, resource)];
            if (value) links[linkKey(row.to, resource)] = value;
          }));
          return links;
        }).then(saved => { sharedLibrary = saved; }) : null,
        Object.keys(titles).length ? saveAdminPlanTitles(plan, titles) : null
      ]);
      const current = sessionView.adminPlans[plan] || {};
      const merged = { ...(current.titles || {}), ...titles };
      Object.keys(titles).forEach(key => { if (!titles[key]) delete merged[key]; });
      sessionView.adminPlans = { ...sessionView.adminPlans, [plan]: { ...current, titles: merged } };
      await publishNow(plan);
      movingLesson = false;
      refreshSessions(true);
      sessionToast(driveEditorRoot?.querySelector(`[data-drop-plan="${CSS.escape(plan)}"]`) || box, `Đã lưu: ${moved.length} bài đổi chỗ.`);
    } catch (error) {
      movingLesson = false;
      box.classList.remove('is-moving-lesson');
      bar?.classList.remove('is-saving');
      say(`Không lưu được: ${error?.message || error}. Bấm Lưu thử lại hoặc Huỷ.`);
    } finally {
      movingLesson = false;
    }
  };
  const runPlanAction = async (button, action, key) => {
    sessionView.menu = '';
    if (action === 'edit') {
      if (sessionView.editing.has(key)) sessionView.editing.delete(key); else sessionView.editing.add(key);
      refreshSessions();
      if (sessionView.editing.has(key)) driveEditorRoot?.querySelector(`[data-plan-key="${CSS.escape(key)}"]`)?.focus();
      return;
    }
    const lecturer = effectiveLecturers(currentCourse).find(item => planKey(currentCourse.id, item.id) === key);
    if (!lecturer) return;
    const anchor = button.closest('.lecturer-sessions') || button;
    try {
      if (action === 'publish') {
        await publishNow(key);
        sessionView.editing.delete(key);
        sessionToast(anchor, 'Đã đăng công khai, mọi người đều thấy.');
      } else if (action === 'hide') {
        await hidePlan(key);
        sessionToast(anchor, 'Đã ẩn khỏi công khai.');
      } else if (action === 'add-section' || action === 'remove-section') {
        // Thẻ "Tài liệu:": thêm mục mới (mở sẵn ô đặt tên) hoặc bỏ mục cuối còn trống; lưu xong đăng luôn.
        const current = sessionView.adminPlans[key] || {};
        const count = docSectionCount(current, sessionView.publicPlans[key]) + (action === 'add-section' ? 1 : -1);
        const saved = await saveAdminPlanSections(key, count);
        sessionView.adminPlans = { ...sessionView.adminPlans, [key]: { ...current, sections: saved } };
        await publishNow(key);
        if (action === 'add-section') {
          sessionView.editing.add(`${key}::muc-${saved}`);
          refreshSessions(true);
          // Ô tên buổi mới điền sẵn số thứ tự ("2. "), anh gõ tiếp tên chương/bài.
          const field = driveEditorRoot?.querySelector(`[data-lesson-input][data-plan-key="${CSS.escape(key)}"][data-session-title="muc-${saved}"]`);
          if (field && !field.value) field.value = `${saved}. `;
          focusLessonInput(`muc-${saved}`, 0);
          return;
        }
      }
    } catch {
      sessionToast(anchor, 'Không thực hiện được. Vui lòng thử lại.');
    }
    refreshSessions();
  };
  const focusLessonInput = (key, index) => {
    const field = driveEditorRoot?.querySelector(`[data-lesson-input][data-session-title="${CSS.escape(key)}"][data-lesson-index="${index}"]`);
    if (field) { field.focus(); field.setSelectionRange?.(field.value.length, field.value.length); }
  };
  // Gộp các ô bài giảng của một buổi thành tên bài nhiều dòng (mỗi dòng một bài) rồi lưu.
  const lessonTitleFrom = input => [...(input.closest('.lecturer-session-lessons')?.querySelectorAll('[data-lesson-input]') || [input])].map(field => field.value).join('\n');
  // Bộ thẻ đã có của từng bài trong buổi: tên bài mới thì tên bộ thẻ ở Phòng học đổi theo.
  const syncDeckTitles = (input, saved) => {
    const lines = lessonLines(saved);
    const buttons = [...(input.closest('.lecturer-session-lessons')?.querySelectorAll('[data-anki-edit]') || [])];
    buttons.forEach(button => {
      const deckId = button.dataset.ankiEdit;
      const meta = ankiIndex[deckId];
      const index = Number(button.dataset.ankiSlug?.match(/-b(\d+)$/)?.[1] || 1) - 1;
      const title = (lines[index] || '').trim();
      if (!meta?.cards || !title || meta.title === title) return;
      renameDeck(deckId, title, { uid: account?.uid || '', name: account?.displayName || '' })
        .catch(error => { console.warn('Đổi tên bộ thẻ', deckId, error); sessionToast(input, 'Đã lưu tên bài, nhưng chưa đổi được tên bộ thẻ ở Phòng học.'); });
    });
  };
  // Xoá trắng một buổi (Admin): bỏ tên các bài, link Slide/Photo/Audio/Doc/Anki của từng bài, bộ thẻ thành trống (bản cũ vẫn ở lịch sử bộ thẻ).
  //   File Soạn bài trong Obsidian không đụng tới.
  const clearSession = async (course, button) => {
    const { clearSession: key, plan } = button.dataset;
    const lecturer = effectiveLecturers(course).find(item => planKey(course.id, item.id) === plan);
    const item = lecturer && adminPlanSessions(plan, lecturer).find(session => session.key === key);
    if (!item) return;
    button.disabled = true;
    button.textContent = 'Đang xoá…';
    const count = lessonLines(item.title || '').length + (sessionView.extraLessons[key] || 0);
    const indexes = [...Array(count).keys()];
    let cleared = null;
    try {
      // 0.6.90 (anh chốt "xoá là xoá hết"): trong app thì xoá luôn file Soạn bài trong Obsidian + Google Docs của từng bài (vào Thùng rác Drive).
      //   Làm trước khi xoá tên bài (đường dẫn file theo tên bài).
      if (isTauriApp()) {
        const { clearLessonBuild } = await import('./lesson-builder-dialog.js');
        const semester = libraryData.find(entry => courseById(entry, course.id));
        const session = { semester, course, lecturerName: lecturer.name, label: sessionLabel(item), date: item.date };
        const lines = lessonLines(item.title || '');
        cleared = { removed: 0, docs: 0, docsFailed: false };
        for (const index of indexes) {
          const title = lines[index] || (index === 0 ? item.title || '' : '');
          const heading = lessonHeading({ courseName: course.name, lecturerName: lecturer.name, number: Number(item.number) || 0, tag: item.tag, tagNumber: Number(item.tagNumber) || 0, start: item.start, end: item.end, periods: Number(item.periods) || 0, title });
          const done = await clearLessonBuild({ session, lessonIndex: index, lessonName: heading.lesson });
          cleared.removed += done.removed; cleared.docs += done.docs; cleared.docsFailed ||= done.docsFailed;
        }
      }
      const linkKeys = indexes.flatMap(index => SESSION_RESOURCES.map(resource => sessionResourceKey(course.id, lecturer.id, item, resource, index)));
      if (linkKeys.some(link => driveLinks()[link]) && !(await saveShared(() => updateDriveLinks(links => { linkKeys.forEach(link => delete links[link]); return links; })))) throw new Error('links');
      for (const index of indexes) {
        const deckId = deckIdFor(course.id, lecturer.id, lessonSlug(item, index));
        const meta = ankiIndex[deckId];
        if (meta?.cards) await saveDeck(deckId, { ...meta, title: '' }, [], 'draft', { uid: account?.uid || '', name: account?.displayName || '' });
      }
      const saved = await saveAdminPlanTitle(plan, key, '');
      const current = sessionView.adminPlans[plan] || {};
      sessionView.adminPlans = { ...sessionView.adminPlans, [plan]: { ...current, titles: { ...(current.titles || {}), [key]: saved } } };
      await publishNow(plan);
      sessionView.editing.delete(`${plan}::${key}`);
      delete sessionView.extraLessons[key];
      draw();
      reopenLecturerList(course);
      if (cleared) {
        const anchor = driveEditorRoot?.querySelector(`[data-session-title="${CSS.escape(key)}"], [data-title-edit$="::${CSS.escape(key)}"]`);
        if (anchor) sessionToast(anchor, `Đã xoá ${cleared.removed} file Soạn bài, ${cleared.docs} Google Docs (vào Thùng rác Drive).${cleared.docsFailed ? ' Chưa xoá được Google Docs: anh đăng nhập Google trong app rồi xoá lại.' : ''}`);
      }
    } catch {
      button.disabled = false;
      button.classList.remove('is-armed');
      button.textContent = button.dataset.label;
      sessionToast(button, 'Không xoá được hết nội dung buổi này. Vui lòng thử lại.');
    }
  };
  const saveSessionTitle = async (input, value) => {
    const key = input.dataset.sessionTitle;
    const plan = input.dataset.planKey;
    if (plan && isRootAdmin) {
      const saved = await saveAdminPlanTitle(plan, key, value);
      const current = sessionView.adminPlans[plan] || {};
      sessionView.adminPlans = { ...sessionView.adminPlans, [plan]: { ...current, titles: { ...(current.titles || {}), [key]: saved } } };
      await publishNow(plan);
      syncDeckTitles(input, saved);
      return saved;
    }
    if (sessionsUid) {
      const saved = await saveLessonTitle(sessionsUid, key, value);
      sessionView.titles = { ...sessionView.titles, [key]: saved };
      return saved;
    }
    return value;
  };
  // Tag buổi học: Admin đổi ngay (ưu tiên hơn tag tự động); Mod gửi đề xuất, Admin duyệt / từ chối.
  const runTagAction = async button => {
    const { tagPlan: plan, tagSession: key } = button.dataset;
    if (!plan || !key) return;
    const id = `${plan}::${key}`;
    if (button.hasAttribute('data-session-menu')) {
      sessionView.tagMenu = sessionView.tagMenu === id ? '' : id;
      sessionView.menu = '';
      refreshSessions();
      return;
    }
    sessionView.tagMenu = '';
    const anchor = button.closest('.lecturer-session') || button;
    try {
      if (button.hasAttribute('data-tag-set') && isRootAdmin) {
        const saved = await saveAdminPlanTag(plan, key, button.dataset.tagSet);
        const current = sessionView.adminPlans[plan] || {};
        const tags = { ...(current.tags || {}) };
        if (saved) tags[key] = saved; else delete tags[key];
        sessionView.adminPlans = { ...sessionView.adminPlans, [plan]: { ...current, tags } };
        await publishNow(plan);
        sessionToast(anchor, 'Đã đổi tag và đăng, mọi người đều thấy.');
      } else if (button.hasAttribute('data-tag-set') && previewRole() === 'mod') {
        await proposeSessionTag(plan, key, button.dataset.tagSet, { uid: account?.uid || '', name: account?.displayName || '' });
        sessionToast(anchor, 'Đã gửi đề xuất, chờ Admin duyệt.');
      } else if (isRootAdmin && (button.hasAttribute('data-tag-approve') || button.hasAttribute('data-tag-reject'))) {
        const approve = button.hasAttribute('data-tag-approve');
        await resolveTagProposal(plan, key, approve, button.dataset.tagApprove || '');
        if (approve) {
          const current = sessionView.adminPlans[plan] || {};
          sessionView.adminPlans = { ...sessionView.adminPlans, [plan]: { ...current, tags: { ...(current.tags || {}), [key]: button.dataset.tagApprove } } };
        }
        if (approve) await publishNow(plan);
        sessionToast(anchor, approve ? 'Đã duyệt tag và đăng, mọi người đều thấy.' : 'Đã từ chối đề xuất.');
      }
    } catch {
      sessionToast(anchor, 'Không lưu được tag. Vui lòng thử lại.');
    }
    refreshSessions();
  };
  // Esc: đóng cửa sổ con trước (quay lại danh sách giảng viên), rồi mới tới menu đang mở, cuối cùng là danh sách giảng viên.
  const onEscape = event => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (document.querySelector('[data-anki-editor]')) return;
    if (subDialog) { event.preventDefault(); closeSubDialog(); return; }
    if (!driveEditorRoot) return;
    event.preventDefault();
    // Đang gõ tên bài giảng: Esc chỉ thoát ô gõ (và lưu), không đóng cửa sổ.
    if (event.target instanceof HTMLElement && event.target.matches('textarea, input')) { event.target.blur(); return; }
    if (sessionView.tagMenu || sessionView.menu) { sessionView.tagMenu = ''; sessionView.menu = ''; refreshSessions(); return; }
    closeDriveModal();
  };
  document.addEventListener('keydown', onEscape);
  const initializeCloud = async () => {
    try {
      sharedLibrary = await migrateLocalLibraryIfEmpty(isAdmin());
      if (!active) return;
      draw();
      let firstSnapshot = true;
      unsubscribeCloud = subscribeSharedLibrary(previewRole(), data => { if (!active) return; sharedLibrary = data; draw(); if (firstSnapshot) { firstSnapshot = false; openRequestedCourse(); } }, () => { showCloudError(); openRequestedCourse(); });
    } catch {
      showCloudError();
    }
  };
  const openCourse = (semesterId, courseId) => { state.semesterId = semesterId; state.courseId = courseId; state.lecturerId = null; draw(); };
  // Cửa sổ con nổi trên danh sách giảng viên (sửa link, thông báo): đóng bằng ×, Hủy, Esc hay bấm ra ngoài
  // thì chỉ cửa sổ con biến mất, danh sách giảng viên vẫn ở nguyên chỗ đang xem.
  let subDialog = null;
  const closeSubDialog = () => { subDialog?.remove(); subDialog = null; };
  const openSubDialog = html => {
    closeSubDialog();
    document.body.insertAdjacentHTML('beforeend', html);
    subDialog = document.body.lastElementChild;
    subDialog.classList.add('is-stacked');
    subDialog.querySelectorAll('[data-close-drive]').forEach(item => item.addEventListener('click', closeSubDialog));
    subDialog.addEventListener('click', event => { if (event.target === subDialog) closeSubDialog(); });
    return subDialog;
  };
  const closeDriveModal = () => { closeSubDialog(); driveEditorRoot?.remove(); driveEditorRoot = null; document.body.classList.remove('modal-open'); };
  const mountDriveModal = html => {
    closeDriveModal();
    document.body.insertAdjacentHTML('beforeend', html);
    driveEditorRoot = document.body.lastElementChild;
    document.body.classList.add('modal-open');
    driveEditorRoot.querySelectorAll('[data-close-drive]').forEach(item => item.addEventListener('click', closeDriveModal));
    driveEditorRoot.addEventListener('click', event => { if (event.target === driveEditorRoot) closeDriveModal(); });
  };
  const openDriveEditor = (key, label, currentUrl = '', after = () => { closeDriveModal(); draw(); }) => {
    mountDriveModal(driveEditor(key, label, currentUrl));
    const form = driveEditorRoot.querySelector('[data-drive-form]');
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const url = form.elements.url.value.trim();
      const error = form.querySelector('[data-drive-error]');
      if (!validDriveUrl(url)) {
        error.textContent = 'Chỉ chấp nhận link Google Drive, Docs/Slides hoặc Google Photos.';
        return;
      }
      if (await saveShared(() => updateDriveLinks(links => ({ ...links, [key]: url })), () => { error.textContent = 'Không thể lưu liên kết. Vui lòng thử lại.'; })) after();
    });
    form.querySelector('[data-remove-drive]')?.addEventListener('click', async () => {
      if (await saveShared(() => updateDriveLinks(links => { delete links[key]; return links; }))) after();
    });
    form.elements.url.focus();
  };
  // Vẽ lại danh sách giảng viên (sau khi lưu link) mà giữ nguyên vị trí cuộn.
  const reopenLecturerList = course => {
    const scrollOf = root => [root?.scrollTop || 0, root?.querySelector('[data-lecturer-list]')?.scrollTop || 0];
    const [outer, inner] = scrollOf(driveEditorRoot);
    openLecturerDriveList(course);
    driveEditorRoot.scrollTop = outer;
    const list = driveEditorRoot.querySelector('[data-lecturer-list]');
    if (list) list.scrollTop = inner;
  };
  const openStackedLinkEditor = (course, key, label, currentUrl = '', legacyKey = '') => {
    const root = openSubDialog(driveEditor(key, label, currentUrl));
    const form = root.querySelector('[data-drive-form]');
    const done = () => { closeSubDialog(); draw(); reopenLecturerList(course); };
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const url = form.elements.url.value.trim();
      const error = form.querySelector('[data-drive-error]');
      if (!validDriveUrl(url)) {
        error.textContent = 'Chỉ chấp nhận link Google Drive, Docs/Slides hoặc Google Photos.';
        return;
      }
      if (await saveShared(() => updateDriveLinks(links => { if (legacyKey) delete links[legacyKey]; return { ...links, [key]: url }; }), () => { error.textContent = 'Không thể lưu liên kết. Vui lòng thử lại.'; })) done();
    });
    form.querySelector('[data-remove-drive]')?.addEventListener('click', async () => {
      if (await saveShared(() => updateDriveLinks(links => { delete links[key]; if (legacyKey) delete links[legacyKey]; return links; }))) done();
    });
    form.elements.url.focus();
  };
  const openDriveManager = (key, label, url) => {
    mountDriveModal(driveManager(key, label, url));
    driveEditorRoot.querySelector('[data-manager-edit]').addEventListener('click', () => openDriveEditor(key, label, url));
    driveEditorRoot.querySelector('[data-manager-remove]').addEventListener('click', async () => {
      if (await saveShared(() => updateDriveLinks(links => { delete links[key]; return links; }))) { closeDriveModal(); draw(); }
    });
  };
  const courseFromIds = (semesterId, courseId) => courseById(semesterById(semesterId), courseId);
  const openLecturerSettings = course => {
    mountDriveModal(lecturerSettings(course));
    driveEditorRoot.querySelectorAll('[data-edit-lecturer]').forEach(button => button.addEventListener('click', () => {
      const lecturer = effectiveLecturers(course).find(item => item.id === button.dataset.editLecturer);
      if (lecturer) openLecturerEditor(course, lecturer);
    }));
    driveEditorRoot.querySelector('[data-add-lecturer]').addEventListener('click', () => openLecturerEditor(course));
  };
  const openLecturerEditor = (course, lecturer = null) => {
    mountDriveModal(lecturerEditor(course, lecturer));
    const form = driveEditorRoot.querySelector('[data-lecturer-form]');
    form.querySelector('[data-back-lecturer-settings]').addEventListener('click', () => openLecturerSettings(course));
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const name = form.elements.name.value.trim();
      const phone = form.elements.phone.value.trim();
      const email = form.elements.email.value.trim();
      if (!name) return;
      const id = form.dataset.lecturerId || `${course.id}-gv-custom-${Date.now()}`;
      const error = form.querySelector('[data-lecturer-error]');
      if (await saveShared(() => updateLecturerProfiles(profiles => {
        const courseProfiles = { ...(profiles[course.id] || {}) };
        courseProfiles[id] = { id, name, phone, email, custom: lecturer?.custom || !form.dataset.lecturerId };
        return { ...profiles, [course.id]: courseProfiles };
      }), () => { error.textContent = 'Không thể lưu giảng viên. Vui lòng thử lại.'; })) openLecturerSettings(course);
    });
    form.elements.name.focus();
  };
  const openLecturerDriveList = course => {
    mountDriveModal(lecturerDriveList(course));
    currentCourse = course;
    sessionView.menu = '';
    if (sessionView.mode === 'admin') bindLessonDrag(driveEditorRoot, { onDrop: placeLessonDraft, onEnd: () => { if (refreshLater && !lessonDraft) refreshSessions(); } });
    driveEditorRoot.addEventListener('click', event => {
      const button = event.target.closest?.('[data-lesson-draft]');
      if (!button) return;
      if (button.dataset.lessonDraft === 'save') saveLessonDraft(); else cancelLessonDraft();
    });
    bindAdminLinkEdit(driveEditorRoot, button => {
      const data = button.dataset;
      if ('adminLink' in data) openStackedLinkEditor(course, data.adminLink, data.adminLinkLabel, data.adminLinkUrl);
      else if ('sessionLink' in data) openStackedLinkEditor(course, data.sessionLink, data.resourceLabel, data.sessionLinkUrl);
      else if ('ankiEdit' in data) button.click();
      else {
        const build = 'lessonBuild' in data ? button : button.closest('.session-resource-strip')?.querySelector('[data-lesson-build]');
        if (build) openLessonBuild(build, { redo: true });
      }
    });
    // Enter để xuống dòng; bấm ra ngoài là lưu. Ô tự cao theo nội dung.
    driveEditorRoot.addEventListener('input', event => { if (event.target.matches('textarea[data-session-title]')) autosizeTitle(event.target); });
    autosizeTitles();
    driveEditorRoot.addEventListener('click', event => {
      const menuButton = event.target.closest('[data-plan-menu]');
      const actionButton = event.target.closest('[data-plan-action]');
      if (actionButton) { runPlanAction(actionButton, actionButton.dataset.planAction, actionButton.dataset.plan); return; }
      const sessionLink = event.target.closest('[data-session-link]');
      if (sessionLink) { openStackedLinkEditor(course, sessionLink.dataset.sessionLink, sessionLink.dataset.resourceLabel, sessionLink.dataset.sessionLinkUrl); return; }
      const ankiStudy = event.target.closest('[data-anki-study]');
      if (ankiStudy) { requestStudyNode(ankiStudy.dataset.ankiStudy); closeDriveModal(); location.hash = '#study-room'; return; }
      const ankiEdit = event.target.closest('[data-anki-edit]');
      if (ankiEdit) {
        const data = ankiEdit.dataset;
        // Các bài khác trong cùng buổi: Admin chuyển bộ thẻ sang đó khi đổi thứ tự bài.
        const moveTargets = [...(ankiEdit.closest('.lecturer-session-lessons')?.querySelectorAll('[data-anki-edit]') || [])]
          .filter(button => button !== ankiEdit)
          .map(button => ({ deckId: button.dataset.ankiEdit, slug: button.dataset.ankiSlug, title: button.dataset.ankiTitle, cards: Number(ankiIndex[button.dataset.ankiEdit]?.cards) || 0 }));
        openAnkiEditor({
          moveTargets,
          deckId: data.ankiEdit,
          meta: { courseId: data.ankiCourse, lecturerId: data.ankiLecturer, slug: data.ankiSlug, number: data.ankiNumber, date: data.ankiDate, title: data.ankiTitle, label: data.ankiLabel },
          legacyUrl: data.ankiLegacy, uid: account?.uid || '', name: account?.displayName || '', role: previewRole()
        });
        return;
      }
      const record = event.target.closest('[data-lecture-record]');
      if (record) {
        const data = record.dataset;
        import('./lecture-recorder.js').then(({ openLectureRecorder }) => openLectureRecorder({ lessonKey: data.lectureRecord, title: data.recordTitle, driveUrl: data.recordUrl }), error => sessionToast(record, error?.message || 'Không mở được trình ghi âm.'));
        return;
      }
      const change = event.target.closest('[data-lesson-change]');
      if (change) { openLessonChange(change); return; }
      const build = event.target.closest('[data-lesson-build]');
      if (build) { openLessonBuild(build); return; }
      const obsidian = event.target.closest('[data-obsidian-session]');
      if (obsidian) { openObsidianSession(obsidian); return; }
      const denied = event.target.closest('[data-session-denied]');
      if (denied) { sessionToast(denied, resourceDeniedMessage(previewRole())); return; }
      const tagButton = event.target.closest('[data-tag-set], [data-tag-approve], [data-tag-reject]');
      if (tagButton) { runTagAction(tagButton); return; }
      const next = menuButton ? (sessionView.menu === menuButton.dataset.planMenu ? '' : menuButton.dataset.planMenu) : '';
      if (next !== sessionView.menu || sessionView.tagMenu) { sessionView.menu = next; sessionView.tagMenu = ''; refreshSessions(); }
    });
    // Nút xoá trắng buổi: giữ con trỏ trong ô tên bài (không thoát chế độ sửa); bấm lần 1 hỏi lại, lần 2 trong 4 giây mới xoá.
    driveEditorRoot.addEventListener('mousedown', event => { if (event.target.closest?.('[data-clear-session]')) event.preventDefault(); });
    driveEditorRoot.addEventListener('click', event => {
      const button = event.target.closest?.('[data-clear-session]');
      if (!button || button.disabled) return;
      const key = button.dataset.clearSession;
      if (!clearArmed(key)) {
        Object.assign(clearArm, { key, until: Date.now() + 4000 });
        button.classList.add('is-armed');
        button.textContent = isTauriApp() ? 'Bấm lần nữa: xoá hết, cả file Soạn bài + Google Docs' : 'Bấm lần nữa để xác nhận xoá';
        setTimeout(() => {
          if (clearArmed(key)) return;
          driveEditorRoot?.querySelectorAll(`[data-clear-session="${CSS.escape(key)}"]:not(:disabled)`).forEach(element => { element.classList.remove('is-armed'); element.textContent = element.dataset.label; });
        }, 4050);
        return;
      }
      clearArm.key = '';
      clearSession(course, button);
    });
    // Bấm đôi vào tag: mở bảng đổi tag. Bấm đôi vào tên bài (Admin): sửa ngay tại chỗ.
    driveEditorRoot.addEventListener('dblclick', event => {
      const tagChip = event.target.closest('[data-session-menu]');
      if (tagChip) { runTagAction(tagChip); return; }
      const title = event.target.closest('[data-title-edit]');
      if (!title) return;
      sessionView.editing.add(title.dataset.titleEdit);
      sessionView.tagMenu = '';
      refreshSessions(true);
      focusLessonInput(title.dataset.titleEdit.split('::').slice(1).join('::'), Number(title.dataset.lessonIndex) || 0);
    });
    // Sửa xong (bấm ra ngoài buổi đó): thôi sửa, tên đã được lưu và đăng ở bước change.
    driveEditorRoot.addEventListener('focusout', event => {
      const input = event.target.closest?.('[data-lesson-input][data-plan-key]');
      if (!input) return;
      const key = input.dataset.sessionTitle;
      const id = `${input.dataset.planKey}::${key}`;
      setTimeout(() => {
        const box = driveEditorRoot.querySelector(`[data-lesson-input][data-session-title="${CSS.escape(key)}"]`)?.closest('.lecturer-session-lessons');
        if (!sessionView.editing.has(id) || box?.contains(document.activeElement)) return;
        sessionView.editing.delete(id);
        delete sessionView.extraLessons[key];
        refreshSessions();
      }, 300);
    });
    driveEditorRoot.addEventListener('change', async event => {
      const input = event.target.closest('[data-session-title]');
      if (!input || input.dataset.skipSave) return;
      const key = input.dataset.sessionTitle;
      const plan = input.dataset.planKey;
      const previous = plan ? sessionView.adminPlans[plan]?.titles?.[key] || '' : sessionView.titles[key] || '';
      try {
        const saved = await saveSessionTitle(input, input.matches('[data-lesson-input]') ? lessonTitleFrom(input) : input.value);
        // Ô mới đã có chữ thì thành bài thật; ô trống thì bỏ.
        const count = lessonLines(saved).filter(Boolean).length;
        const fields = input.closest('.lecturer-session-lessons')?.querySelectorAll('[data-lesson-input]').length || 0;
        sessionView.extraLessons[key] = Math.max(0, Math.min(sessionView.extraLessons[key] || 0, fields - count));
        if (!input.matches('[data-lesson-input]')) input.value = saved;
      } catch {
        if (!input.matches('[data-lesson-input]')) input.value = previous;
        sessionToast(input, 'Không lưu được tên bài giảng. Vui lòng thử lại.');
      }
      // Số bài đổi thì số hàng tài nguyên cũng đổi theo.
      refreshSessions();
    });
    // Enter: sang ô bài tiếp theo; ô cuối thì mở thêm ô bài mới (có hàng tài nguyên riêng).
    // Backspace ở ô trống vừa mở: bỏ ô đó, quay lên ô trên.
    driveEditorRoot.addEventListener('keydown', async event => {
      const input = event.target.closest?.('[data-lesson-input]');
      if (!input || event.isComposing) return;
      const key = input.dataset.sessionTitle;
      const index = Number(input.dataset.lessonIndex);
      const fields = [...input.closest('.lecturer-session-lessons').querySelectorAll('[data-lesson-input]')];
      if (event.key === 'Enter') {
        event.preventDefault();
        if (index < fields.length - 1) { fields[index + 1].focus(); return; }
        if (!input.value.trim()) return;
        input.dataset.skipSave = '1';
        try { await saveSessionTitle(input, lessonTitleFrom(input)); } catch { sessionToast(input, 'Không lưu được tên bài giảng. Vui lòng thử lại.'); return; }
        sessionView.extraLessons[key] = 1;
        refreshSessions(true);
        focusLessonInput(key, index + 1);
        return;
      }
      if (event.key === 'Backspace' && !input.value && index > 0 && index === fields.length - 1 && (sessionView.extraLessons[key] || 0) > 0) {
        event.preventDefault();
        input.dataset.skipSave = '1';
        sessionView.extraLessons[key] = 0;
        refreshSessions(true);
        focusLessonInput(key, index - 1);
      }
    });
    driveEditorRoot.querySelectorAll('[data-copy-value]').forEach(button => button.addEventListener('click', async event => {
      const value = button.dataset.copyValue;
      const toast = driveEditorRoot.querySelector('[data-copy-toast]');
      toast.style.left = `${event.clientX}px`;
      toast.style.top = `${event.clientY + 14}px`;
      try {
        await navigator.clipboard.writeText(value);
        toast.textContent = `Đã copy ${button.dataset.copyLabel}`;
        toast.classList.add('is-visible');
        clearTimeout(openLecturerDriveList.copyTimer);
        openLecturerDriveList.copyTimer = setTimeout(() => {
          if (!toast.isConnected) return;
          toast.classList.remove('is-visible');
          toast.textContent = '';
        }, 1200);
      } catch {
        toast.textContent = 'Không thể copy. Vui lòng thử lại.';
        toast.classList.add('is-visible');
      }
    }));
    driveEditorRoot.querySelectorAll('[data-resource-denied]').forEach(button => button.addEventListener('click', event => {
      const toast = driveEditorRoot.querySelector('[data-copy-toast]');
      toast.style.left = `${event.clientX}px`;
      toast.style.top = `${event.clientY + 14}px`;
      toast.textContent = resourceDeniedMessage(previewRole());
      toast.classList.add('is-visible', 'is-wrap');
      clearTimeout(openLecturerDriveList.copyTimer);
      openLecturerDriveList.copyTimer = setTimeout(() => {
        if (!toast.isConnected) return;
        toast.classList.remove('is-visible', 'is-wrap');
        toast.textContent = '';
      }, 2600);
    }));
    driveEditorRoot.querySelectorAll('[data-resource-link]').forEach(button => button.addEventListener('click', () => {
      const { resourceLink: key, resourceLabel: label, resourceLegacy: legacyKey = '' } = button.dataset;
      openStackedLinkEditor(course, key, label, driveLinks()[key] || driveLinks()[legacyKey] || '', legacyKey);
    }));
    driveEditorRoot.querySelectorAll('[data-missing-drive]').forEach(button => button.addEventListener('click', () => openSubDialog(driveNotice(button.dataset.missingDrive))));
    driveEditorRoot.querySelector('[data-lecturer-settings]')?.addEventListener('click', () => openLecturerSettings(course));
    driveEditorRoot.querySelector('[data-transfer-legacy]')?.addEventListener('click', () => {
      mountDriveModal(legacyTransfer(course));
      driveEditorRoot.querySelectorAll('[data-transfer-to]').forEach(button => button.addEventListener('click', async () => {
        const legacyKey = courseDriveKey(course.id);
        if (await saveShared(() => updateDriveLinks(links => {
          if (!links[legacyKey] || links[button.dataset.transferTo]) return links;
          links[button.dataset.transferTo] = links[legacyKey];
          delete links[legacyKey];
          return links;
        }))) openLecturerDriveList(course);
      }));
    });
  };
  const bindContent = () => {
    contentRoot.querySelector('[data-root-drive]')?.addEventListener('click', () => {
      const url = driveLinks()[LIBRARY_DRIVE_KEY];
      if (url) openDriveManager(LIBRARY_DRIVE_KEY, 'Thư mục chính · Thư viện', url);
      else openDriveEditor(LIBRARY_DRIVE_KEY, 'Thư mục chính · Thư viện');
    });
    contentRoot.querySelector('[data-translated-books]')?.addEventListener('click', openTranslatedBooks);
    contentRoot.querySelector('[data-root-drive-missing]')?.addEventListener('click', () => mountDriveModal(driveNotice('Thư mục chính · Thư viện')));
    contentRoot.querySelectorAll('[data-toggle-semester]').forEach(button => button.addEventListener('click', () => {
      const semesterId = button.dataset.toggleSemester;
      if (expandedCollapsedSemesters.has(semesterId)) expandedCollapsedSemesters.delete(semesterId);
      else expandedCollapsedSemesters.add(semesterId);
      draw();
    }));
    bindCourseSorting(contentRoot, { onDrop: (semesterId, ids) => {
      const role = previewRole();
      const uid = libraryAccount?.uid || '';
      if (!canSortCourses(role) || !uid) return;
      const shared = sortsShared(role);
      applyCourseOrderLocally({ semesterId, ids, shared, silent: true });
      // Member kéo lần đầu ở học kỳ này: cần vẽ lại để hiện nút "Về thứ tự chung".
      if (!shared && !contentRoot.querySelector(`[data-course-order-reset="${semesterId}"]`)) draw();
      saveCourseOrder(firestoreDb, { uid, semesterId, ids, shared }).catch(error => window.alert(error?.message || 'Không lưu được thứ tự học phần, thử lại sau.'));
    } });
    contentRoot.querySelectorAll('[data-course-order-reset]').forEach(button => button.addEventListener('click', () => {
      const uid = libraryAccount?.uid || '';
      if (uid) clearPersonalCourseOrder(firestoreDb, uid, button.dataset.courseOrderReset).catch(error => window.alert(error?.message || 'Không bỏ được thứ tự riêng, thử lại sau.'));
    }));
    contentRoot.querySelectorAll('[data-picker]').forEach(button => button.addEventListener('click', () => openPicker(button.dataset.picker)));
    contentRoot.querySelectorAll('[data-semester]').forEach(button => button.addEventListener('click', () => { if (button.dataset.course) return openCourse(button.dataset.semester, button.dataset.course); state.semesterId = button.dataset.semester; state.courseId = null; state.lecturerId = null; draw(); }));
    contentRoot.querySelectorAll('[data-course]').forEach(button => button.addEventListener('click', () => openCourse(state.semesterId, button.dataset.course)));
    contentRoot.querySelectorAll('[data-lecturer]').forEach(button => button.addEventListener('click', () => { state.lecturerId = button.dataset.lecturer; draw(); }));
    contentRoot.querySelectorAll('[data-pin]').forEach(button => button.addEventListener('click', event => { if (previewRole() === 'guest') return; event.stopPropagation(); const pins = pinnedCourses(); const id = button.dataset.pin; savePins(pins.includes(id) ? pins.filter(item => item !== id) : [...pins, id]); draw(); }));
    contentRoot.querySelectorAll('[data-result]').forEach(button => button.addEventListener('click', () => { [state.semesterId, state.courseId, state.lecturerId] = button.dataset.result.split('|'); state.query = ''; state.rawQuery = ''; draw(); }));
    contentRoot.querySelectorAll('[data-document]').forEach(link => link.addEventListener('click', event => { if (link.getAttribute('href') === '#') event.preventDefault(); }));
    const chipLecturer = chip => {
      const [semesterId, courseId, lecturerId] = chip.dataset.lecturerPhoto.split('|');
      return effectiveLecturers(courseFromIds(semesterId, courseId) || { lecturers: [], id: '' }).find(item => item.id === lecturerId);
    };
    // SĐT/email: bấm để chép; tên: rê chuột hoặc bấm để xem ảnh. Không mở thẻ, không bắt đầu kéo đổi thứ tự.
    contentRoot.querySelectorAll('[data-copy-chip], [data-lecturer-photo]').forEach(chip => {
      chip.addEventListener('pointerdown', event => event.stopPropagation());
      chip.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();
        if (chip.dataset.copyChip) {
          copyToClipboard(chip.dataset.copyChip).then(ok => chipToast(event, ok ? `Đã chép ${chip.dataset.copyName}: ${chip.dataset.copyChip}` : 'Không chép được. Vui lòng thử lại.'));
          return;
        }
        clearTimeout(chip.hoverTimer);
        const lecturer = chipLecturer(chip);
        if (lecturer) openLecturerPhoto(lecturer, event);
      });
      if (!chip.dataset.lecturerPhoto) return;
      chip.addEventListener('pointerenter', event => {
        if (event.pointerType !== 'mouse') return;
        chip.hoverTimer = setTimeout(() => { const lecturer = chipLecturer(chip); if (lecturer) openLecturerPhoto(lecturer, event, { hover: true }); }, 500);
      });
      chip.addEventListener('pointerleave', () => {
        clearTimeout(chip.hoverTimer);
        if (lecturerPhotoView?.root.classList.contains('is-hover')) closeLecturerPhoto();
      });
    });
    contentRoot.querySelectorAll('[data-course-lecturers]').forEach(button => button.addEventListener('click', () => {
      const [semesterId, courseId] = button.dataset.courseLecturers.split('|');
      const course = courseFromIds(semesterId, courseId);
      if (course) openLecturerDriveList(course);
    }));
  };
  breadcrumbRoot.addEventListener('click', event => { const button = event.target.closest('[data-level]'); if (!button) return; if (button.dataset.level === 'root') Object.assign(state, { semesterId: null, courseId: null, lecturerId: null }); if (button.dataset.level === 'semester') Object.assign(state, { courseId: null, lecturerId: null }); if (button.dataset.level === 'course') state.lecturerId = null; state.query = ''; state.rawQuery = ''; draw(); });
  contentRoot.addEventListener('input', event => { if (event.target.id !== 'library-search') return; state.rawQuery = event.target.value; state.query = event.target.value.trim(); draw(); });
  bindContent();
  initializeCloud();
  return () => { active = false; unsubscribeCloud?.(); stops.forEach(stop => stop?.()); sessionView = emptySessions(); ankiIndex = {}; closePicker(); closeDriveModal(); document.removeEventListener('keydown', onEscape); document.removeEventListener('click', guardGuest, true); guestToast.remove(); document.querySelector('[data-anki-editor]')?.remove(); closeTranslatedBooks(); };
}
