import { libraryData } from '../data/mock-data.js';
import { icon } from '../components/icons.js';
import { getSession } from './auth.js';
import { migrateLocalLibraryIfEmpty, subscribeSharedLibrary, updateDriveLinks, updateLecturerProfiles } from './cloud-store.js';

const state = { semesterId: null, courseId: null, lecturerId: null, query: '' };
const expandedCollapsedSemesters = new Set();
const displayedSemesters = () => [...libraryData].sort((a, b) => Number(b.status === 'current') - Number(a.status === 'current'));
const LIBRARY_DRIVE_KEY = 'root:library';
let sharedLibrary = { driveLinks: {}, lecturerProfiles: {} };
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
const isAdmin = () => getSession()?.role === 'admin';
const validDriveUrl = value => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && (url.hostname === 'drive.google.com' || url.hostname.endsWith('.drive.google.com'));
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
  if (url) return `<a class="root-drive-card" href="${escapeAttribute(url)}" target="_blank" rel="noopener noreferrer">${content}</a>`;
  return `<button type="button" class="root-drive-card" data-root-drive-missing>${content}</button>`;
}

function semesterView() {
  return `<div class="curriculum-summary">
      <button data-picker="semesters" aria-haspopup="dialog"><span><strong>${libraryData.length}</strong> học kỳ</span>${icon('chevron', 18)}</button>
      <button data-picker="courses" aria-haspopup="dialog"><span><strong>${courseCount()}</strong> học phần</span>${icon('chevron', 18)}</button>
      ${libraryDriveCard()}
    </div>
    <div class="library-section-heading semester-heading"><div><span class="eyebrow ink">Chương trình đào tạo</span></div><span>120 tín chỉ</span></div>
    <div class="semester-grid semester-drive-grid">${displayedSemesters().map(semester => {
      const collapsible = semester.status === 'done' || semester.status === 'upcoming';
      const expanded = !collapsible || expandedCollapsedSemesters.has(semester.id);
      const credits = semester.courses.reduce((total, course) => total + course.credits, 0);
      const summary = `<div class="semester-summary-row"><span class="semester-name">${semester.name}</span><span class="semester-credit-total">${credits} tín chỉ</span><span class="semester-status ${semester.status}">${semesterStatusLabel[semester.status]}</span></div>`;
      return `<article class="semester-card status-${semester.status}${expanded ? ' expanded' : ' collapsed'}">
        ${collapsible ? `<button type="button" class="semester-summary" data-toggle-semester="${semester.id}" aria-expanded="${expanded}" aria-controls="courses-${semester.id}" aria-label="${expanded ? 'Thu gọn' : 'Mở'} ${semester.name}">${summary}<span class="semester-toggle-icon" aria-hidden="true">${icon('chevron', 18)}</span></button>` : `<div class="semester-summary">${summary}</div>`}
        <div class="semester-course-list" id="courses-${semester.id}"${expanded ? '' : ' hidden'}>${semester.courses.map(course => {
          const lecturers = effectiveLecturers(course);
          const lecturerNames = lecturers.length ? lecturers.map(lecturer => lecturer.name) : ['Chưa cập nhật giảng viên'];
          const lecturerRows = lecturerNames.map((name, index) => `<span class="semester-course-lecturer-row"><small>${name}</small>${index === lecturerNames.length - 1 ? `<span class="course-credit" aria-label="${course.credits} tín chỉ">${course.credits}TC</span>` : ''}</span>`).join('');
          const courseContent = `<strong>${course.name}</strong><span class="semester-course-lecturers">${lecturerRows}</span>`;
          return `<div class="semester-course-item"><button class="semester-course-link" data-course-lecturers="${semester.id}|${course.id}">${courseContent}</button></div>`;
        }).join('')}</div>
      </article>`;
    }).join('')}</div>`;
}

function lecturerDriveList(course) {
  const links = driveLinks();
  const admin = isAdmin();
  const lecturers = effectiveLecturers(course);
  const legacyKey = courseDriveKey(course.id);
  const legacyUrl = links[legacyKey];
  const lecturerRows = lecturers.map(lecturer => {
    const key = lecturerDriveKey(course.id, lecturer.id);
    const url = links[key];
    const label = `${course.code} · ${course.name} · ${lecturer.name}`;
    const action = admin
      ? `<button type="button" class="lecturer-drive-row" data-lecturer-drive="${key}" data-drive-label="${escapeAttribute(label)}"><span class="lecturer-avatar">${lecturer.name.split(' ').at(-1)[0]}</span><span><strong>${lecturer.name}</strong>${lecturerContact(lecturer)}</span>${icon('chevron', 18)}</button>`
      : url
        ? `<a class="lecturer-drive-row" href="${escapeAttribute(url)}" target="_blank" rel="noopener noreferrer"><span class="lecturer-avatar">${lecturer.name.split(' ').at(-1)[0]}</span><span><strong>${lecturer.name}</strong>${lecturerContact(lecturer)}</span>${icon('arrow', 18)}</a>`
        : `<button type="button" class="lecturer-drive-row" data-missing-drive="${escapeAttribute(label)}"><span class="lecturer-avatar">${lecturer.name.split(' ').at(-1)[0]}</span><span><strong>${lecturer.name}</strong>${lecturerContact(lecturer)}</span>${icon('chevron', 18)}</button>`;
    return action;
  }).join('');
  const empty = '<div class="lecturer-drive-empty"><h3>Chưa cập nhật giảng viên</h3><p>Học phần này chưa có tên giảng viên trong dữ liệu.</p></div>';
  const legacy = admin && legacyUrl ? `<div class="legacy-drive"><span class="eyebrow ink">Liên kết học phần cũ</span><p>Link này chưa được gắn cho giảng viên cụ thể.</p><div><a class="outline-btn" href="${escapeAttribute(legacyUrl)}" target="_blank" rel="noopener noreferrer">Mở link cũ</a>${lecturers.length ? '<button class="primary-btn" type="button" data-transfer-legacy>Chuyển cho giảng viên</button>' : ''}</div></div>` : '';
  return `<div class="drive-editor" role="dialog" aria-modal="true" aria-labelledby="lecturer-drive-title">
    <section class="drive-editor-panel lecturer-drive-panel" data-lecturer-list data-course-id="${course.id}">
      <header><div><h2 id="lecturer-drive-title">${escapeAttribute(course.name)}</h2></div><button type="button" data-close-drive aria-label="Đóng">×</button></header>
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
      <label for="drive-url">Link Google Drive</label>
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

function content() {
  if (state.query) return searchView(state.query);
  const semester = semesterById(state.semesterId);
  if (!semester) return semesterView();
  const course = courseById(semester, state.courseId);
  if (!course) return courseView(semester);
  const lecturer = lecturerById(course, state.lecturerId);
  return lecturer ? documentsView(lecturer) : lecturerView(course);
}

function picker(kind, filter = '') {
  const term = normalize(filter);
  if (kind === 'semesters') return `<div class="library-picker" role="dialog" aria-modal="true" aria-labelledby="picker-title">
    <div class="picker-panel"><header><div><span class="eyebrow ink">Truy cập nhanh</span><h2 id="picker-title">Chọn học kỳ</h2></div><button data-close-picker aria-label="Đóng">×</button></header>
    <div class="picker-list semester-picker-list">${displayedSemesters().map(semester => `<button class="picker-semester-${semester.status}" data-pick-semester="${semester.id}"><span><strong>${semester.name}</strong><small>${semester.courses.length} học phần · ${semester.requiredCredits + semester.electiveCredits} tín chỉ</small></span><b class="picker-semester-status ${semester.status}">${semesterStatusLabel[semester.status]}</b>${icon('chevron', 18)}</button>`).join('')}</div></div></div>`;
  const courses = libraryData.flatMap(semester => semester.courses.map(course => ({ semester, course })))
    .filter(({ semester, course }) => normalize(`${semester.name} ${course.code} ${course.name}`).includes(term));
  return `<div class="library-picker" role="dialog" aria-modal="true" aria-labelledby="picker-title">
    <div class="picker-panel course-picker-panel"><header><div><span class="eyebrow ink">57 học phần</span><h2 id="picker-title">Chọn học phần</h2></div><button data-close-picker aria-label="Đóng">×</button></header>
    <label class="picker-search">${icon('search', 18)}<input data-picker-search value="${escapeAttribute(filter)}" placeholder="Tìm theo tên hoặc mã học phần…"></label>
    <div class="picker-list course-picker-list">${courses.length ? courses.map(({ semester, course }) => `<button data-pick-course="${semester.id}|${course.id}"><span><strong>${course.name}</strong><small>${semester.name} · ${course.code} · ${course.credits} tín chỉ</small></span><span class="picker-tags"><b>${course.category === 'elective' ? 'Tự chọn' : 'Bắt buộc'}</b>${course.passed ? '<b class="passed">Đã đạt</b>' : ''}</span>${icon('chevron', 18)}</button>`).join('') : '<p class="picker-empty">Không tìm thấy học phần phù hợp.</p>'}</div></div></div>`;
}

export function renderLibrary() {
  Object.assign(state, { semesterId: null, courseId: null, lecturerId: null, query: '' });
  return `<section class="page library" aria-labelledby="library-title">
    <div class="page-heading library-page-heading"><div><h1 id="library-title">Thư viện</h1></div></div>
    <div class="library-toolbar"><label class="search-box">${icon('search', 19)}<input id="library-search" type="search" placeholder="Tìm tài liệu, học phần hoặc giảng viên…" /></label></div>
    <p class="login-message" data-library-cloud-error role="status" aria-live="polite"></p>
    <div id="library-breadcrumb">${breadcrumb()}</div><div id="library-content">${content()}</div>
  </section>`;
}

export function mountLibrary(root) {
  const contentRoot = root.querySelector('#library-content');
  const breadcrumbRoot = root.querySelector('#library-breadcrumb');
  const search = root.querySelector('#library-search');
  let pickerRoot = null;
  let activePicker = null;
  let driveEditorRoot = null;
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
  const draw = () => { breadcrumbRoot.innerHTML = breadcrumb(); contentRoot.innerHTML = content(); bindContent(); };
  const initializeCloud = async () => {
    try {
      sharedLibrary = await migrateLocalLibraryIfEmpty(isAdmin());
      if (!active) return;
      draw();
      unsubscribeCloud = subscribeSharedLibrary(data => { if (!active) return; sharedLibrary = data; draw(); }, showCloudError);
    } catch {
      showCloudError();
    }
  };
  const openCourse = (semesterId, courseId) => { state.semesterId = semesterId; state.courseId = courseId; state.lecturerId = null; draw(); };
  const closeDriveModal = () => { driveEditorRoot?.remove(); driveEditorRoot = null; document.body.classList.remove('modal-open'); };
  const mountDriveModal = html => {
    closeDriveModal();
    document.body.insertAdjacentHTML('beforeend', html);
    driveEditorRoot = document.body.lastElementChild;
    document.body.classList.add('modal-open');
    driveEditorRoot.querySelectorAll('[data-close-drive]').forEach(item => item.addEventListener('click', closeDriveModal));
    driveEditorRoot.addEventListener('click', event => { if (event.target === driveEditorRoot) closeDriveModal(); });
  };
  const openDriveEditor = (key, label, currentUrl = '') => {
    mountDriveModal(driveEditor(key, label, currentUrl));
    const form = driveEditorRoot.querySelector('[data-drive-form]');
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const url = form.elements.url.value.trim();
      const error = form.querySelector('[data-drive-error]');
      if (!validDriveUrl(url)) {
        error.textContent = 'Chỉ chấp nhận link https://drive.google.com/…';
        return;
      }
      if (await saveShared(() => updateDriveLinks(links => ({ ...links, [key]: url })), () => { error.textContent = 'Không thể lưu liên kết. Vui lòng thử lại.'; })) {
        closeDriveModal(); draw();
      }
    });
    form.querySelector('[data-remove-drive]')?.addEventListener('click', async () => {
      if (await saveShared(() => updateDriveLinks(links => { delete links[key]; return links; }))) { closeDriveModal(); draw(); }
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
    driveEditorRoot.querySelectorAll('[data-lecturer-drive]').forEach(button => button.addEventListener('click', () => {
      const key = button.dataset.lecturerDrive;
      const label = button.dataset.driveLabel;
      const url = driveLinks()[key];
      if (url) openDriveManager(key, label, url);
      else openDriveEditor(key, label);
    }));
    driveEditorRoot.querySelectorAll('[data-missing-drive]').forEach(button => button.addEventListener('click', () => mountDriveModal(driveNotice(button.dataset.missingDrive))));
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
    contentRoot.querySelector('[data-root-drive-missing]')?.addEventListener('click', () => mountDriveModal(driveNotice('Thư mục chính · Thư viện')));
    contentRoot.querySelectorAll('[data-toggle-semester]').forEach(button => button.addEventListener('click', () => {
      const semesterId = button.dataset.toggleSemester;
      if (expandedCollapsedSemesters.has(semesterId)) expandedCollapsedSemesters.delete(semesterId);
      else expandedCollapsedSemesters.add(semesterId);
      draw();
    }));
    contentRoot.querySelectorAll('[data-picker]').forEach(button => button.addEventListener('click', () => openPicker(button.dataset.picker)));
    contentRoot.querySelectorAll('[data-semester]').forEach(button => button.addEventListener('click', () => { if (button.dataset.course) return openCourse(button.dataset.semester, button.dataset.course); state.semesterId = button.dataset.semester; state.courseId = null; state.lecturerId = null; draw(); }));
    contentRoot.querySelectorAll('[data-course]').forEach(button => button.addEventListener('click', () => openCourse(state.semesterId, button.dataset.course)));
    contentRoot.querySelectorAll('[data-lecturer]').forEach(button => button.addEventListener('click', () => { state.lecturerId = button.dataset.lecturer; draw(); }));
    contentRoot.querySelectorAll('[data-pin]').forEach(button => button.addEventListener('click', event => { event.stopPropagation(); const pins = pinnedCourses(); const id = button.dataset.pin; savePins(pins.includes(id) ? pins.filter(item => item !== id) : [...pins, id]); draw(); }));
    contentRoot.querySelectorAll('[data-result]').forEach(button => button.addEventListener('click', () => { [state.semesterId, state.courseId, state.lecturerId] = button.dataset.result.split('|'); state.query = ''; search.value = ''; draw(); }));
    contentRoot.querySelectorAll('[data-document]').forEach(link => link.addEventListener('click', event => { if (link.getAttribute('href') === '#') event.preventDefault(); }));
    contentRoot.querySelectorAll('[data-course-lecturers]').forEach(button => button.addEventListener('click', () => {
      const [semesterId, courseId] = button.dataset.courseLecturers.split('|');
      const course = courseFromIds(semesterId, courseId);
      if (course) openLecturerDriveList(course);
    }));
  };
  breadcrumbRoot.addEventListener('click', event => { const button = event.target.closest('[data-level]'); if (!button) return; if (button.dataset.level === 'root') Object.assign(state, { semesterId: null, courseId: null, lecturerId: null }); if (button.dataset.level === 'semester') Object.assign(state, { courseId: null, lecturerId: null }); if (button.dataset.level === 'course') state.lecturerId = null; state.query = ''; search.value = ''; draw(); });
  search.addEventListener('input', () => { state.query = search.value.trim(); draw(); });
  bindContent();
  initializeCloud();
  return () => { active = false; unsubscribeCloud?.(); closePicker(); closeDriveModal(); };
}
