import { libraryData } from './curriculum-store.js';
import { currentEffectiveRole, isReadOnlyRole } from './role-preview.js';

const ACTIVITY_KEY = 'myhome-study-activity';
const TREE_STATE_KEY = 'myhome-study-tree-open';
const LECTURER_PROFILES_KEY = 'myhome-lecturer-profiles';
let guestOpenIds = null;

const zeroCounts = { newCount: 0, learningCount: 0, dueCount: 0 };
// Học kỳ đang học, đọc lại mỗi lần để theo dữ liệu mới nhất từ database.
const hk4Semester = () => libraryData.find(semester => semester.id === 'hoc-ky-4') || libraryData.find(semester => semester.status === 'current');

export function buildStudyTree(profiles = {}) {
  const tree = [
    { id: 'hong-bang-k25-kp2', name: 'Hồng Bàng. K25-KP2', level: 0, parentId: null, ...zeroCounts },
    { id: 'hk-iv', name: 'HK IV', level: 1, parentId: 'hong-bang-k25-kp2', ...zeroCounts }
  ];
  (hk4Semester()?.courses || []).forEach(course => {
    const courseId = `course-${course.id}`;
    tree.push({ id: courseId, name: course.name, level: 2, parentId: 'hk-iv', ...zeroCounts });
    const saved = profiles[course.id] || {};
    const originalIds = new Set(course.lecturers.map(lecturer => lecturer.id));
    const lecturers = [
      ...course.lecturers.map(lecturer => ({ ...lecturer, ...saved[lecturer.id] })),
      ...Object.values(saved).filter(lecturer => lecturer.custom && !originalIds.has(lecturer.id))
    ];
    lecturers.forEach(lecturer => tree.push({ id: `lecturer-${course.id}-${lecturer.id}`, name: lecturer.name, level: 3, parentId: courseId, ...zeroCounts }));
  });
  return tree;
}

export const STUDY_TREE = buildStudyTree();

const dateKey = date => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const readJson = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback)); }
  catch { return fallback; }
};

export const activityLevel = cards => cards < 50 ? 0 : cards < 100 ? 1 : cards < 200 ? 2 : cards < 500 ? 3 : 4;

const displayDate = value => value.split('-').reverse().join('/');

export function buildActivityDays(activity = {}, year = 2026) {
  return Array.from({ length: 365 }, (_, index) => {
    const date = new Date(year, 0, index + 1);
    const key = dateKey(date);
    const entry = activity[key] || {};
    const cards = Number(entry.cards) || 0;
    const seconds = Number(entry.seconds) || 0;
    return { date: key, cards, seconds, level: activityLevel(cards) };
  });
}

const formatSeconds = seconds => {
  if (seconds < 60) return `${seconds} giây`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest ? `${minutes} phút ${rest} giây` : `${minutes} phút`;
};

export function todaySummary(activity = {}, now = new Date()) {
  const entry = activity[dateKey(now)] || {};
  const cards = Number(entry.cards) || 0;
  const seconds = Number(entry.seconds) || 0;
  const average = cards ? Math.round(seconds / cards) : 0;
  return `Đã học ${cards} thẻ trong ${formatSeconds(seconds)} hôm nay (${average} giây/thẻ)`;
}

export function recordStudyActivity(cards = 1, seconds = 0, now = new Date()) {
  if (isReadOnlyRole()) return null;
  const activity = readJson(ACTIVITY_KEY, {});
  const key = dateKey(now);
  const current = activity[key] || {};
  activity[key] = {
    cards: (Number(current.cards) || 0) + Math.max(0, Number(cards) || 0),
    seconds: (Number(current.seconds) || 0) + Math.max(0, Number(seconds) || 0)
  };
  localStorage.setItem(ACTIVITY_KEY, JSON.stringify(activity));
  return activity[key];
}

const hasChild = (tree, id) => tree.some(node => node.parentId === id);
const isVisible = (tree, node, openIds) => {
  let parentId = node.parentId;
  while (parentId) {
    if (!openIds.has(parentId)) return false;
    parentId = tree.find(item => item.id === parentId)?.parentId || null;
  }
  return true;
};

function heatmap(days) {
  const firstDate = new Date(`${days[0].date}T00:00:00`);
  const leadingCount = (firstDate.getDay() + 6) % 7;
  const trailingCount = (7 - ((leadingCount + days.length) % 7)) % 7;
  const leading = Array.from({ length: leadingCount }, () => '<span class="study-heat-placeholder" data-empty="before" aria-hidden="true"></span>').join('');
  const trailing = Array.from({ length: trailingCount }, () => '<span class="study-heat-placeholder" data-empty="after" aria-hidden="true"></span>').join('');
  const cells = days.map(day => `<span class="study-heat-cell" data-level="${day.level}" title="${displayDate(day.date)}" aria-label="${displayDate(day.date)}"></span>`).join('');
  return `<div class="study-heat-scroll"><div class="study-heatmap" role="img" aria-label="Lịch học năm 2026, từ Thứ Hai đến Chủ nhật">${leading}${cells}${trailing}</div></div>`;
}

// Router gọi render(account); chỉ dùng tham số là ngày khi nó thật sự là Date (test truyền ngày cố định).
export function renderStudyRoom(maybeNow) {
  const now = maybeNow instanceof Date ? maybeNow : new Date();
  const role = currentEffectiveRole();
  const activity = readJson(ACTIVITY_KEY, {});
  const tree = buildStudyTree(readJson(LECTURER_PROFILES_KEY, {}));
  const defaultOpen = tree.filter(node => hasChild(tree, node.id)).map(node => node.id);
  const savedOpen = isReadOnlyRole(role) && guestOpenIds ? guestOpenIds : readJson(TREE_STATE_KEY, defaultOpen);
  const openIds = new Set(Array.isArray(savedOpen) ? savedOpen : defaultOpen);
  const rows = tree.filter(node => isVisible(tree, node, openIds)).map(node => {
    const branch = hasChild(tree, node.id);
    const expanded = openIds.has(node.id);
    return `<div class="study-deck-row" style="--deck-level:${node.level}" role="treeitem"${branch ? ` aria-expanded="${expanded}"` : ''}>
      <span class="study-deck-name">${branch ? `<button type="button" class="study-tree-toggle" data-tree-toggle="${node.id}" aria-label="${expanded ? 'Thu gọn' : 'Mở'} ${node.name}">${expanded ? '−' : '+'}</button>` : '<span class="study-tree-spacer"></span>'}<strong>${node.name}</strong></span>
      <span class="study-count is-new${node.newCount ? '' : ' is-zero'}">${node.newCount}</span>
      <span class="study-count is-learning${node.learningCount ? '' : ' is-zero'}">${node.learningCount}</span>
      <span class="study-count is-due${node.dueCount ? '' : ' is-zero'}">${node.dueCount}</span>
    </div>`;
  }).join('');
  const days = buildActivityDays(activity, 2026);
  return `<section class="page study-room anki-clone" aria-labelledby="study-title">
    <div class="page-heading study-heading"><div><span class="eyebrow ink">Học bằng thẻ ghi nhớ</span><h1 id="study-title">Phòng học</h1></div></div>
    <div class="study-workspace">
      <section class="study-deck-panel" aria-labelledby="deck-tree-title">
        <div class="study-deck-header"><strong id="deck-tree-title">Bộ thẻ</strong><span>Mới</span><span>Đang học</span><span>Đến hạn</span></div>
        <div class="study-deck-tree" role="tree">${rows}</div>
      </section>
      <aside class="study-activity-panel" aria-label="Lịch học">
        ${heatmap(days)}
      </aside>
    </div>
    <p class="study-today-summary">${todaySummary(activity, now)}</p>
  </section>`;
}

export function mountStudyRoom(root) {
  const role = currentEffectiveRole();
  root.querySelectorAll('[data-tree-toggle]').forEach(button => button.addEventListener('click', () => {
    const tree = buildStudyTree(readJson(LECTURER_PROFILES_KEY, {}));
    const defaultOpen = tree.filter(node => hasChild(tree, node.id)).map(node => node.id);
    const savedOpen = isReadOnlyRole(role) && guestOpenIds ? guestOpenIds : readJson(TREE_STATE_KEY, defaultOpen);
    const openIds = new Set(Array.isArray(savedOpen) ? savedOpen : defaultOpen);
    if (openIds.has(button.dataset.treeToggle)) openIds.delete(button.dataset.treeToggle);
    else openIds.add(button.dataset.treeToggle);
    if (!isReadOnlyRole(role)) localStorage.setItem(TREE_STATE_KEY, JSON.stringify([...openIds]));
    else guestOpenIds = [...openIds];
    const page = root.querySelector('.study-room');
    page.outerHTML = renderStudyRoom();
    mountStudyRoom(root);
  }));
}
