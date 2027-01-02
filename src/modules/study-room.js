// Phòng học: cây bộ thẻ, màn học thẻ, lịch học (ô vuông theo ngày), lưu tiến độ, hạn mức User.
import { libraryData } from './curriculum-store.js';
import { classLockedMessage, classState, libraryLocked, loadClassAccess } from './class-roster.js';
import { setStudyActivityProvider, unionDecks } from './study-today.js';
import { clockText, createStudyTime, dayOf, studySeconds, withLocalTime } from './study-time.js';
import { askConfirm } from './ask-confirm.js';
import { currentEffectiveRole, isReadOnlyRole } from './role-preview.js';
import { PREVIEW_ITEMS, applyCardEdits, cardItems, cardPreview, applyCardFields, canEditAnki, canProposeAnki, isPreviewRole, canReviewAnki, canStudyAnki, cardChanges, cardEditFields, choiceOrder, cardImages, pasteImageField, pasteImageSlots, pasteImageTarget, progressGroupFor, resolveItem, validateCard } from './anki-cards.js';
import { RATINGS, answerItem, buildQueue, countDeck, dateKey as ankiDateKey, isDueLearning, nextQueueItem, previewIntervals } from './anki-scheduler.js';
// Firebase nạp khi mở Phòng học (để phần vẽ kiểm thử được không cần Firebase).
const store = () => import('./anki-store.js');
import { LEVELS, activeLevels, cardLabel, splitNumbered, cardLevel, escapeText, explanationText, filterByLevel, hydrateImages, imageTag, occlusionStage, richText } from './anki-view.js';
import { attachRichFields, fitTextareas, formatToolbar } from './anki-format.js';
import { clipboardImageFile, compressImage } from './anki-image.js';
import { icon } from '../components/icons.js';
import { DECK_TAGS, deckCounts, deckTag, effectiveFlags, hiddenRoots, parentTrail, setDeckTag, toggleFlag } from './deck-flags.js';
import { aiButtons, askAi } from './ai-ask.js';
import { aidDocId, aidFits, aidView, canUseGuide, fetchAid, guideBox, guideErrorMessage, translatedParts } from './card-guide.js';
import { canSpeak, cardCopyText, cardLanguage, cardSpeechText, cardToolButtons, copyToClipboard, speak, stopSpeaking, translateCard } from './card-tools.js';
import { BASE_CARDS, KEEP_RULE_TEXT, currentFire, ensureFire, fireCardLimit, noteFireToday, resetFire, showsFire } from './study-fire.js';
import { createFastCounter, guardsRole, recordStrike, showStrikeNotice } from './study-guard.js';
import { STUDY_SHORTCUTS, cardIdOf, dropCardFromQueue, hiddenCount, withoutHidden } from './card-hiding.js';
import { isTrialRole, loadTrialUsage, recordTrialUsage, trialAllows, trialDay, trialLimit, trialLimitMessage, trialRemaining, trialStartMessage, useTrial } from './trial-usage.js';

const ACTIVITY_KEY = 'myhome-study-activity';
const TREE_STATE_KEY = 'myhome-study-tree-toggles';
const LECTURER_PROFILES_KEY = 'myhome-lecturer-profiles';
// Nút Anki trong Thư viện gửi bộ thẻ cần mở qua đây.
const OPEN_REQUEST_KEY = 'myhome-study-open';
const OPEN_CARD_KEY = 'myhome-study-open-card';
const FLUSH_EVERY = 50;
let guestToggles = {};

const zeroCounts = { newCount: 0, learningCount: 0, dueCount: 0 };
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const semesterLabel = semester => {
  const number = Number(String(semester.id).match(/(\d+)$/)?.[1]) || 0;
  return ROMAN[number] ? `HK ${ROMAN[number]}` : semester.name;
};

// Trạng thái Anki dùng chung giữa các lần vẽ lại.
// Bản làm sẵn Dịch + Hướng dẫn đã đọc/làm trong phiên (khoá: deckId__cardId[__r]).
const aidCache = new Map();
const BULB_KEY = 'myhome-study-bulb';
const anki = {
  owner: null, uid: '', trialUid: '', trialCards: null, trialDay: '', index: {}, progress: {}, loadingGroups: new Set(), activity: null,
  pending: {}, pendingActivity: {}, sinceFlush: 0, completions: null, completionsLoading: false,
  view: 'tree', nodeId: '', session: null, message: '', proposals: [], menu: false, speaking: false,
  // Đề xuất vừa bấm Đồng ý/Từ chối: ẩn ngay trên màn hình, lưu lên Firebase ở nền (lần lượt từng cái).
  reviewing: new Set(),
  // Cờ Quan trọng / Tạm dừng / Ẩn (shared/deckFlags) và dòng đang mở menu bánh răng.
  flags: {}, flagMenu: '',
  // Tag bộ thẻ (shared/deckFlags.tags): { deckId: key }.
  tags: {},
  // Thông tin giảng viên + tài liệu thêm của Thư viện (null = chưa tải).
  profiles: null,
  // Nút Dịch / Hướng dẫn là công tắc cho thẻ đang hiện; sang câu hỏi mới thì tự tắt (lật xem đáp án vẫn giữ).
  showTranslate: false, showGuide: false,
  // Mức câu hỏi (0.6.13): levelPrefs[deckId] = { pass, levels, levelsPass } (users/{uid}/ankiLevels); levelOf[deckId] = { itemId: 'nb'|'th'|'vd' } khi đã tải thẻ.
  levelPrefs: null, levelOf: {},
  // Thẻ tự Ẩn / Xoá (card-hiding.js): myHidden[deckId] = { cardId: 'hidden' | 'deleted' } (null = chưa tải).
  myHidden: null, hiddenLoad: null,
  // Bóng đèn màn học: bật thì hiện các nút đang ẩn (Ẩn, Xoá, Sửa thẻ, dãy hỗ trợ + AI) và bảng phím tắt. Nhớ trên máy.
  bulb: readBulb()
};
function readBulb() { try { return localStorage.getItem(BULB_KEY) === '1'; } catch { return false; } }

const deckNodeId = deckId => `deck-${deckId}`;
const deckLabel = meta => `Buổi ${meta.number || '?'}${meta.title ? `. ${meta.title.split('\n')[0]}` : ''}`;
// Giảng viên chỉ có một buổi mà buổi đó chia nhiều bài (ví dụ thầy Phương: Practice Test 1–4) thì chỉ ghi tên bài, bỏ "Buổi N.".
const treeDeckLabel = (meta, singleSession) => singleSession && meta.title ? meta.title.split('\n')[0] : deckLabel(meta);
// Thứ tự bộ thẻ: ngày, số buổi, rồi giờ + thứ tự bài trong buổi theo slug ("20261115-0800" < "-b2" < "-b3" … "-b10").
const compareDecks = ([idA, a], [idB, b]) => String(a.date).localeCompare(String(b.date))
  || (a.number || 0) - (b.number || 0)
  || String(a.slug || idA).localeCompare(String(b.slug || idB), 'en', { numeric: true });

// Khung bộ thẻ theo lịch học: Trường › Học kỳ (đã học + đang học, tính theo ngày bắt đầu học kỳ) › Học phần › Giảng viên › Buổi.
// Học kỳ sắp tới chỉ hiện khi đã có bộ thẻ.
export function buildStudyTree(profiles = {}, decks = {}, { showDrafts = false } = {}) {
  const root = 'hong-bang-k25-kp2';
  const tree = [{ id: root, name: 'Hồng Bàng. K25-KP2', level: 0, parentId: null, ...zeroCounts }];
  const lecturersOf = course => {
    const saved = profiles[course.id] || {};
    const originalIds = new Set(course.lecturers.map(lecturer => lecturer.id));
    return [
      ...course.lecturers.map(lecturer => ({ ...lecturer, ...saved[lecturer.id] })),
      ...Object.values(saved).filter(lecturer => lecturer.custom && !originalIds.has(lecturer.id))
    ];
  };
  const addSemester = semester => {
    const semesterNode = `sem-${semester.id}`;
    tree.push({ id: semesterNode, name: semesterLabel(semester), level: 1, parentId: root, status: semester.status, ...zeroCounts });
    semester.courses.forEach(course => {
      const courseId = `course-${course.id}`;
      tree.push({ id: courseId, name: course.name, level: 2, parentId: semesterNode, ...zeroCounts });
      lecturersOf(course).forEach(lecturer => tree.push({ id: `lecturer-${course.id}-${lecturer.id}`, name: lecturer.name, level: 3, parentId: courseId, ...zeroCounts }));
    });
  };
  const visible = Object.entries(decks).filter(([, meta]) => meta && (meta.cards > 0) && (showDrafts || meta.status === 'published'));
  const courseIdsWithDecks = new Set(visible.map(([, meta]) => meta.courseId));
  libraryData
    .filter(semester => semester.status === 'done' || semester.status === 'current' || semester.courses.some(course => courseIdsWithDecks.has(course.id)))
    .forEach(addSemester);
  // Bộ thẻ của từng buổi nằm dưới giảng viên.
  visible.sort(compareDecks);
  // Một bài có thể có nhiều bộ thẻ (bộ chính + "<bài>-on-luyen"…, 0.6.76): gộp thành một dòng bài.
  const lessons = new Map();
  for (const entry of visible) {
    const key = lessonKey(entry[1]);
    if (!lessons.has(key)) lessons.set(key, []);
    lessons.get(key).push(entry);
  }
  const sessionsOf = {};
  for (const entries of lessons.values()) {
    const meta = entries[0][1];
    const key = `${meta.courseId}|${meta.lecturerId}`;
    const sessions = sessionsOf[key] || (sessionsOf[key] = { keys: new Set(), decks: 0 });
    sessions.keys.add(`${meta.date}|${meta.number}`);
    sessions.decks += 1;
  }
  const singleSession = meta => {
    const sessions = sessionsOf[`${meta.courseId}|${meta.lecturerId}`];
    return sessions.keys.size === 1 && sessions.decks > 1;
  };
  const deckName = meta => `${treeDeckLabel(meta, singleSession(meta))}${meta.status === 'published' ? '' : ' · nháp'}`;
  for (const entries of lessons.values()) {
    // Bộ chính (slug không đuôi) đứng đầu và đặt tên cho dòng bài.
    const [deckId, meta] = entries.find(([, item]) => item.slug === lessonSlug(item.slug)) || entries[0];
    const lecturerNode = `lecturer-${meta.courseId}-${meta.lecturerId}`;
    if (!tree.some(node => node.id === lecturerNode)) {
      const courseNode = `course-${meta.courseId}`;
      if (!tree.some(node => node.id === courseNode)) continue;
      // Giảng viên/tài liệu chưa có trong danh sách: chèn cuối học phần đó (không đẩy xuống cuối cây).
      let after = tree.findIndex(node => node.id === courseNode) + 1;
      while (after < tree.length && tree[after].level > 2) after += 1;
      tree.splice(after, 0, { id: lecturerNode, name: meta.lecturerId, level: 3, parentId: courseNode, ...zeroCounts });
    }
    // Chèn ngay sau giảng viên và các buổi trước đó (kể cả các bộ của bài) để cây giữ đúng thứ tự.
    let position = tree.findIndex(node => node.id === lecturerNode) + 1;
    while (position < tree.length && tree[position].level > 3) position += 1;
    if (entries.length === 1) {
      tree.splice(position, 0, { id: deckNodeId(deckId), deckId, name: deckName(meta), level: 4, parentId: lecturerNode, ...zeroCounts });
      continue;
    }
    // Dòng bài giữ mã "deck-<bộ chính>" (cờ cũ, nút Anki ở Thư viện vẫn trỏ đúng); mỗi bộ là một dòng con không vẽ (part),
    // bấm ô tag thì mở dòng con đó. Bộ chính dùng mã "deck-<id>-only" để không trùng dòng bài.
    const lessonNode = deckNodeId(deckId);
    const parts = [[deckId, meta], ...entries.filter(([id]) => id !== deckId)].map(([id, item]) => ({ id: id === deckId ? `${lessonNode}-only` : deckNodeId(id), deckId: id, name: deckName(item), level: 5, parentId: lessonNode, part: true, ...zeroCounts }));
    tree.splice(position, 0, { id: lessonNode, name: deckName(meta), level: 4, parentId: lecturerNode, lesson: true, ...zeroCounts }, ...parts);
  }
  return tree;
}
// Bài của bộ thẻ: cùng học phần, giảng viên, slug bỏ đuôi "-on-luyen".
const lessonSlug = slug => String(slug || '').replace(/-on-luyen$/, '');
const lessonKey = meta => `${meta.courseId}|${meta.lecturerId}|${lessonSlug(meta.slug)}`;

// Mặc định: Trường mở, học kỳ đang học mở, học kỳ đã học đóng, các học phần đóng (mở học phần là thấy luôn giảng viên và các buổi).
// Mục "Đã ẩn" cuối cây: mặc định mở.
export const HIDDEN_GROUP = 'hidden-group';
export const defaultOpenIds = tree => [...tree.filter(node => node.level === 0 || node.level === 3 || (node.level === 1 && node.status === 'current')).map(node => node.id), HIDDEN_GROUP];
// Anh tự mở/đóng thì chỉ nhớ những chỗ khác mặc định ({ id: true/false }), nên sang học kỳ mới cây vẫn tự mở đúng học kỳ đang học.
export const treeOpenIds = (tree, toggles = {}) => {
  const open = new Set(defaultOpenIds(tree));
  for (const [id, value] of Object.entries(toggles || {})) value ? open.add(id) : open.delete(id);
  return open;
};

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

// Cấp màu theo số thẻ học trong ngày: từ cấp 2 mỗi mốc gấp đôi (10, 20, 40… 2560); 0 thẻ là cấp 0 (xám), cấp 10 màu vàng.
export const ACTIVITY_LEVELS = [1, 10, 20, 40, 80, 160, 320, 640, 1280, 2560];
// Tên mỗi cấp theo chặng đời học hành (anh chọn 02/11/2026), cấp 10 Giáo sư màu vàng.
export const ACTIVITY_NAMES = ['Sơ sinh', 'Đầy tháng', 'Thôi nôi', 'Tiểu học', 'Trung học cơ sở', 'Trung học phổ thông', 'Đại học', 'Thạc sĩ', 'Tiến sĩ', 'Giáo sư'];
export const activityLevel = cards => ACTIVITY_LEVELS.filter(min => cards >= min).length;
// Hàng chú thích Ít → Nhiều: mỗi ô một cấp, rê chuột thấy tên và khoảng số thẻ, ví dụ "Sơ sinh (1–9)".
const levelRange = level => {
  const min = ACTIVITY_LEVELS[level - 1];
  const next = ACTIVITY_LEVELS[level];
  return next ? (next - 1 === min ? `${min}` : `${min}–${next - 1}`) : `từ ${min}`;
};
export function heatLegend() {
  const swatch = level => {
    const tip = level ? `${ACTIVITY_NAMES[level - 1]} (${levelRange(level)})` : 'Chưa học (0)';
    return `<span class="study-heat-swatch" data-level="${level}" data-tip="${tip}" aria-label="${tip}"></span>`;
  };
  return `<div class="study-heat-legend" aria-label="Chú thích màu"><span>Ít</span>${Array.from({ length: ACTIVITY_LEVELS.length + 1 }, (_, level) => swatch(level)).join('')}<span>Nhiều</span></div>`;
}
const heatTip = day => [displayDate(day.date), day.level ? ACTIVITY_NAMES[day.level - 1] : '', `${day.cards} thẻ`].filter(Boolean).join(' · ');

const displayDate = value => value.split('-').reverse().join('/');

export function buildActivityDays(activity = {}, year = 2026) {
  const length = new Date(year, 1, 29).getMonth() === 1 ? 366 : 365;
  return Array.from({ length }, (_, index) => {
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

// Thời gian và giây/thẻ tính theo giờ ngồi học (study-time.js).
export function todaySummary(activity = {}, now = new Date()) {
  const entry = activity[dateKey(now)] || {};
  const cards = Number(entry.cards) || 0;
  const seconds = studySeconds(entry);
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

// Lịch học: số liệu trên tài khoản (Firestore) cộng phần chưa kịp lưu; chưa có tài khoản thì dùng bản trên máy.
function activityData() {
  if (!anki.activity) return readJson(ACTIVITY_KEY, {});
  const merged = { ...anki.activity };
  for (const [date, entry] of Object.entries(anki.pendingActivity)) {
    const current = merged[date] || {};
    merged[date] = { ...current, cards: (Number(current.cards) || 0) + entry.cards, seconds: (Number(current.seconds) || 0) + entry.seconds, decks: unionDecks(current.decks, entry.decks) };
  }
  return merged;
}
// Menu Tài khoản › Lịch sử dùng số liệu này khi Phòng học đã tải lịch học của đúng tài khoản.
setStudyActivityProvider(uid => (anki.uid === uid && anki.activity ? withLocalTime(uid, activityData()) : null));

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
  // Rê chuột (hoặc chạm) vào ô: ô phóng nhẹ và hiện ngày cùng số thẻ đã học (data-tip, xem onHeatHover).
  const cells = days.map(day => `<span class="study-heat-cell" data-level="${day.level}" data-tip="${heatTip(day)}" aria-label="${heatTip(day)}"></span>`).join('');
  return `<div class="study-heat-scroll"><div class="study-heatmap" role="img" aria-label="Lịch học năm ${firstDate.getFullYear()}, từ Thứ Hai đến Chủ nhật">${leading}${cells}${trailing}</div></div>`;
}

// ---------- Đếm thẻ ----------
// Chỉ tính các câu thuộc mức đang bật (thẻ không nhãn luôn tính). Chưa tải thẻ của bộ thì chưa biết mức: tính hết.
const deckLevels = deckId => activeLevels(anki.levelPrefs?.[deckId]);
const deckItems = deckId => {
  const all = withoutHidden(anki.index[deckId]?.itemIds || [], anki.myHidden?.[deckId]);
  const levelOf = anki.levelOf[deckId];
  return levelOf ? filterByLevel(all, levelOf, deckLevels(deckId)) : all;
};
const rememberLevels = deck => {
  // Bản xem trước (người ngoài lớp, Guest) có sẵn bảng mức của cả bộ thẻ.
  if (deck.levels && typeof deck.levels === 'object') { anki.levelOf[deck.id] = Object.keys(deck.levels).length ? deck.levels : null; return; }
  const levelOf = {};
  for (const card of deck.cards || []) { const level = cardLevel(card); if (level) for (const item of cardItems(card)) levelOf[item.itemId] = level; }
  anki.levelOf[deck.id] = Object.keys(levelOf).length ? levelOf : null;
};
// Guest vẫn thấy đủ số câu nhưng chỉ làm được 20 câu đầu mỗi bài (PREVIEW_ITEMS); quá số đó thì báo.
const GUEST_LIMIT_MESSAGE = 'Vui lòng đăng kí làm thành viên để mở rộng giới hạn sử dụng tài nguyên hệ thống.';
const GUEST_START_MESSAGE = `Khách học thử ${PREVIEW_ITEMS} câu đầu mỗi bài. Đăng nhập để học nhiều hơn.`;
const GUEST_AI_MESSAGE = 'Khách chưa dùng được nút hỏi AI. Đăng nhập tài khoản User để dùng 10 lần mỗi ngày.';
const progressForDeck = deckId => {
  const meta = anki.index[deckId];
  if (!meta) return {};
  return anki.progress[progressGroupFor(meta.courseId, meta.lecturerId)]?.[meta.slug] || {};
};
const treeToggles = role => {
  const saved = isReadOnlyRole(role) ? guestToggles : readJson(TREE_STATE_KEY, {});
  return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
};
// Tên giảng viên/tài liệu lấy theo Thư viện (shared/libraryPrivate); chưa tải xong thì dùng bản cũ trong máy.
const currentTree = role => buildStudyTree(anki.profiles || readJson(LECTURER_PROFILES_KEY, {}), canStudyAnki(role) ? anki.index : {}, { showDrafts: canEditAnki(role) });
const deckIdsUnder = (tree, nodeId) => {
  const ids = [];
  const walk = id => tree.filter(node => node.parentId === id).forEach(node => { if (node.deckId) ids.push(node.deckId); walk(node.id); });
  const self = tree.find(node => node.id === nodeId);
  if (self?.deckId) ids.push(self.deckId);
  walk(nodeId);
  return ids;
};
// Bộ tạm dừng không tính; bộ ẩn chỉ cộng vào chính nó và dòng ẩn bên trên (mục "Đã ẩn"), không cộng lên dòng cha đang hiện.
function withCounts(tree, now = Date.now()) {
  const effective = effectiveFlags(tree, anki.flags);
  const byId = new Map(tree.map(node => [node.id, { ...node, ...zeroCounts, flags: effective.get(node.id) }]));
  for (const node of byId.values()) {
    if (!node.deckId) continue;
    const counts = countDeck(deckItems(node.deckId), progressForDeck(node.deckId), now);
    let target = node;
    while (target) {
      if (deckCounts(effective, node.id, target.id)) { target.newCount += counts.newCount; target.learningCount += counts.learningCount; target.dueCount += counts.dueCount; }
      target = target.parentId ? byId.get(target.parentId) : null;
    }
  }
  return tree.map(node => byId.get(node.id));
}
// Các bộ thẻ được học khi mở dòng nodeId (bỏ bộ tạm dừng, bộ ẩn).
const studyDeckIds = (tree, nodeId) => {
  const effective = effectiveFlags(tree, anki.flags);
  const nodeOf = new Map(tree.filter(node => node.deckId).map(node => [node.deckId, node.id]));
  return deckIdsUnder(tree, nodeId).filter(deckId => deckCounts(effective, nodeOf.get(deckId) || deckNodeId(deckId), nodeId));
};
// Dòng con được vẽ (bỏ các bộ của một bài, part).
const hasRowChild = (tree, id) => tree.some(node => node.parentId === id && !node.part);
// Các bộ thẻ của một dòng: dòng bộ thẻ là chính nó, dòng bài là các dòng con part.
const rowDecks = (tree, node) => node.deckId ? [node] : node.lesson ? tree.filter(item => item.parentId === node.id && item.part) : [];

// Ô tag bên phải tên bài: bấm là học riêng bộ đó; rê chuột hiện chú thích.
function tagChips(tree, node, clickable) {
  return rowDecks(tree, node).map(part => {
    const tag = deckTag(anki.tags, part.deckId);
    if (!tag) return '';
    const attrs = `class="deck-tag is-${tag.key}" title="${escapeText(tag.hint)}" aria-label="${escapeText(`${tag.label}: ${tag.hint}`)}"`;
    return clickable ? `<button type="button" ${attrs} data-open-node="${part.id}">${tag.label}</button>` : `<span ${attrs}>${tag.label}</span>`;
  }).join('');
}
// Phần Tag trong menu bánh răng (Admin, Mod): mỗi bộ của dòng một hàng lựa chọn.
function tagMenu(tree, node) {
  const decks = rowDecks(tree, node);
  if (!decks.length) return '';
  const choices = deckId => {
    const current = deckTag(anki.tags, deckId)?.key || '';
    return [{ key: '', label: 'Không tag', hint: 'Bỏ tag của bộ này' }, ...DECK_TAGS].map(tag => `<button type="button" class="deck-tag-choice${tag.key ? ` deck-tag is-${tag.key}` : ' is-none'}" aria-pressed="${current === tag.key}" title="${escapeText(tag.hint)}" data-tag-set="${tag.key}" data-tag-deck="${escapeText(deckId)}">${tag.label}</button>`).join('');
  };
  const rows = decks.map(part => `<div class="deck-tag-row">${decks.length > 1 ? `<small>${escapeText(part.name)}</small>` : ''}<div class="deck-tag-choices" role="group" aria-label="Tag ${escapeText(part.name)}">${choices(part.deckId)}</div></div>`).join('');
  return `<div class="deck-tag-menu"><p>Tag</p>${rows}</div>`;
}

// Bánh răng (chỉ Admin): rê vào dòng thì hiện ở lề trái, bấm mở menu Quan trọng / Tạm dừng / Ẩn.
const FLAG_ITEMS = [['important', 'Quan trọng', 'star'], ['paused', 'Tạm dừng', 'pause'], ['hidden', 'Ẩn', 'eyeClosed']];
function flagMenu(tree, node, admin) {
  const tags = tagMenu(tree, node);
  if (!admin) return `<div class="deck-flag-menu" role="menu" data-flag-menu>${tags}</div>`;
  const from = node.flags?.from || {};
  const items = FLAG_ITEMS.map(([key, label, iconName]) => {
    const inherited = from[key] && from[key] !== node.id;
    const on = Boolean(node.flags?.[key]);
    const owner = inherited ? tree.find(item => item.id === from[key]) : null;
    return `<button type="button" role="menuitemcheckbox" aria-checked="${on}" class="deck-flag-item is-${key}"${inherited ? ' disabled' : ''} data-flag-toggle="${key}" data-flag-node="${node.id}">
      <span class="deck-flag-tile">${icon(iconName, 18)}</span><span class="deck-flag-label">${label}${owner ? `<small>Theo ${escapeText(owner.name)}</small>` : ''}</span><span class="deck-flag-switch${on ? ' is-on' : ''}" aria-hidden="true"></span>
    </button>`;
  }).join('');
  return `<div class="deck-flag-menu" role="menu" data-flag-menu><p>Áp dụng cho <b>${escapeText(node.name)}</b>${hasRowChild(tree, node.id) ? ' và mọi mục bên trong' : ''}</p>${items}${tags}</div>`;
}

// ---------- Vẽ ----------
function treeView(role, now) {
  const tree = withCounts(currentTree(role), now);
  const openIds = treeOpenIds(tree, treeToggles(role));
  const studyable = canStudyAnki(role);
  const admin = role === 'admin';
  // Mod chỉ đổi tag: bánh răng chỉ hiện ở dòng có bộ thẻ.
  const tagEditor = canEditAnki(role);
  // inHidden: dòng nằm trong mục "Đã ẩn".
  const row = (node, { inHidden = false } = {}) => {
    const key = node.id;
    const branch = !inHidden && hasRowChild(tree, node.id);
    const expanded = openIds.has(key);
    const flags = node.flags || {};
    const paused = Boolean(flags.paused);
    const hasDecks = studyable && (node.deckId || deckIdsUnder(tree, node.id).length);
    // Ngôi sao chỉ ở dòng đặt cờ; các dòng con chỉ giữ nền vàng cho đỡ rối.
    const star = flags.important && flags.from?.important === node.id ? `<span class="deck-flag-star" title="Quan trọng" aria-label="Quan trọng">${icon('star', 15)}</span>` : '';
    const name = hasDecks ? `<button type="button" class="study-deck-open" data-open-node="${node.id}">${escapeText(node.name)}</button>` : `<strong>${escapeText(node.name)}</strong>`;
    const hasGear = node.level > 0 && (admin || (tagEditor && rowDecks(tree, node).length));
    const gear = hasGear ? `<button type="button" class="deck-flag-gear" data-flag-gear="${node.id}" aria-haspopup="menu" aria-expanded="${anki.flagMenu === node.id}" aria-label="Tuỳ chọn ${escapeText(node.name)}" title="${admin ? 'Quan trọng · Tạm dừng · Ẩn' : ''}${admin && rowDecks(tree, node).length ? ' · ' : ''}${rowDecks(tree, node).length ? 'Tag' : ''}">${icon('cog', 16)}</button>` : '';
    const count = (value, kind) => paused ? `<span class="study-count is-${kind} is-zero">–</span>` : `<span class="study-count is-${kind}${value ? '' : ' is-zero'}">${value}</span>`;
    const classes = ['study-deck-row', node.deckId && 'is-deck', node.id === anki.focusNode && 'is-focus', flags.important && 'is-important', paused && 'is-paused', inHidden && 'is-hidden-item', anki.flagMenu === node.id && 'is-flag-open'].filter(Boolean).join(' ');
    return `<div class="${classes}" data-node-row="${node.id}" style="--deck-level:${inHidden ? 1 : node.level}" role="treeitem"${branch ? ` aria-expanded="${expanded}"` : ''}>
      ${gear}<span class="study-deck-name">${branch ? `<button type="button" class="study-tree-toggle" data-tree-toggle="${key}" aria-label="${expanded ? 'Thu gọn' : 'Mở'} ${escapeText(node.name)}">${expanded ? '−' : '+'}</button>` : '<span class="study-tree-spacer"></span>'}${inHidden ? `<span class="deck-hidden-trail">${escapeText(parentTrail(tree, node))} ›</span>` : ''}${name}${star}${tagChips(tree, node, hasDecks)}</span>
      ${count(node.newCount, 'new')}${count(node.learningCount, 'learning')}${count(node.dueCount, 'due')}
      ${anki.flagMenu === node.id && hasGear ? flagMenu(tree, node, admin) : ''}
    </div>`;
  };
  const effective = new Map(tree.map(node => [node.id, node.flags]));
  const hidden = hiddenRoots(tree, effective);
  const hiddenOpen = openIds.has(HIDDEN_GROUP);
  // Mục "Đã ẩn": mỗi mục ẩn một hàng ngang "HK IV › Khoa học vận động › ThS. Giảng Viên Phát" (chữ mờ, tên mục ẩn to hơn), bấm vào học như thường.
  const hiddenRows = () => hidden.map(node => row(node, { inHidden: true })).join('');
  const hiddenGroup = hidden.length ? `<div class="deck-hidden-group">
      <div class="study-deck-row is-hidden-head" style="--deck-level:0" role="treeitem" aria-expanded="${hiddenOpen}"><span class="study-deck-name"><button type="button" class="study-tree-toggle" data-tree-toggle="${HIDDEN_GROUP}" aria-label="${hiddenOpen ? 'Thu gọn' : 'Mở'} mục Đã ẩn">${hiddenOpen ? '−' : '+'}</button><strong>Đã ẩn · ${hidden.length} bộ</strong></span></div>
      ${hiddenOpen ? hiddenRows() : ''}
    </div>` : '';
  const rows = tree.filter(node => !node.part && !node.flags?.hidden && isVisible(tree, node, openIds)).map(node => row(node)).join('') + hiddenGroup;
  const activity = activityData();
  const days = buildActivityDays(activity, new Date(now).getFullYear());
  const note = isPreviewRole(role) ? `<p class="study-locked-note">Guest học thử ${PREVIEW_ITEMS} câu đầu mỗi bài.</p>` : studyable ? trialNote(role) : '';
  return `<div class="study-workspace">
      <section class="study-deck-panel" aria-labelledby="deck-tree-title">
        <div class="study-deck-header"><strong id="deck-tree-title">Bộ thẻ</strong><span>Mới</span><span>Đang học</span><span>Đến hạn</span></div>
        <div class="study-deck-tree" role="tree">${rows}</div>
      </section>
      <aside class="study-activity-panel" aria-label="Lịch học">
        ${heatmap(days)}
        ${heatLegend()}
        <span class="study-heat-tip" data-heat-tip role="status" hidden></span>
      </aside>
    </div>
    ${note}
    ${proposalsHtml(role)}
    <p class="study-today-summary">${todaySummary(withLocalTime(anki.uid, activity), new Date(now))}</p>`;
}

// User: số thẻ học thử còn lại.
// 2026-11-26 anh dặn: "400/400"; có lửa/quà thì tách phần cộng thêm, vd "400 / 100+100🐝+200🦉".
export function limitBreakdown(info) {
  if (!info) return [];
  const fireExtra = fireCardLimit(info.start) - BASE_CARDS;
  return [...(fireExtra > 0 ? [`${fireExtra}🔥`] : []), ...(info.gifts || []).map(gift => `${gift.bonus}${gift.emoji}`)];
}
function limitText(left, limit) {
  const extras = limitBreakdown(currentFire());
  return extras.length ? `${left} / ${[BASE_CARDS, ...extras].join(' + ')}` : `${left}/${limit}`;
}
const trialCardKey = entry => `${entry.deckId}:${entry.itemId}`;
function trialNote(role) {
  if (!isTrialRole(role) || !anki.trialCards) return '';
  const limit = trialLimit(role, 'cards');
  const left = trialRemaining(anki.trialCards, limit);
  return `<p class="study-locked-note">${left ? `Hôm nay còn ${limitText(left, limit)} thẻ.<br><span class="keep-fire-tip" tabindex="0" data-tip="${KEEP_RULE_TEXT}">Giữ lửa</span> để tăng số thẻ học` : trialLimitMessage(role, 'cards')}</p>`;
}

// Admin, Mod: đề xuất sửa thẻ của Member chờ duyệt.
const visibleProposals = () => anki.proposals.filter(item => !anki.reviewing.has(item.id));
const proposalKey = () => visibleProposals().map(item => item.id).join('|');
function proposalsHtml(role) {
  const proposals = visibleProposals();
  if (!canReviewAnki(role) || !proposals.length) return '';
  const items = proposals.map(item => {
    const meta = anki.index[item.deckId];
    if (item.kind === 'delete') return `<li class="proposal-item is-delete"><div class="proposal-head"><strong>${escapeText(meta ? deckLabel(meta) : item.deckId)}</strong><span>${escapeText(item.name || 'Member')}</span></div><p class="proposal-delete"><b>Yêu cầu xoá thẻ</b><span>${escapeText(cardPreview(item.original || {}) || '(thẻ trống)')}</span></p><div class="proposal-actions"><button type="button" class="text-btn" data-proposal-reject="${escapeText(item.id)}">Giữ thẻ</button><button type="button" class="primary-btn" data-proposal-approve="${escapeText(item.id)}">Xoá thẻ</button></div></li>`;
    const side = (change, value) => change.image ? (value ? imageTag(value, change.label, 'anki-image proposal-image') : '(không có ảnh)') : escapeText(value || '(trống)');
    const changes = cardChanges(item.original, item.proposed).map(change => `<li><b>${escapeText(change.label)}</b><del>${side(change, change.from)}</del><ins>${side(change, change.to)}</ins></li>`).join('');
    return `<li class="proposal-item"><div class="proposal-head"><strong>${escapeText(meta ? deckLabel(meta) : item.deckId)}</strong><span>${escapeText(item.name || 'Member')}</span></div><ul class="proposal-changes">${changes || '<li>Không có thay đổi.</li>'}</ul><div class="proposal-actions"><button type="button" class="text-btn" data-proposal-reject="${escapeText(item.id)}">Từ chối</button><button type="button" class="primary-btn" data-proposal-approve="${escapeText(item.id)}">Đồng ý</button></div></li>`;
  }).join('');
  return `<section class="study-proposals" aria-labelledby="proposals-title"><h2 id="proposals-title">Đề xuất sửa, xoá thẻ (${proposals.length})</h2><p>Sửa thẻ: đồng ý thì mọi Member thấy thẻ mới; từ chối thì Member đó quay về thẻ cũ. Xoá thẻ: đồng ý thì thẻ ẩn khỏi bộ thẻ chung; giữ thẻ thì chỉ người yêu cầu không thấy thẻ đó.</p><ul>${items}</ul></section>`;
}

// Ba số đầu màn học: thẻ đang hiện thuộc loại nào thì số đó được gạch chân; rê chuột vào số thì hiện nhãn.
const COUNT_KINDS = [['new', 'newCount', 'Mới'], ['learning', 'learningCount', 'Đang học'], ['due', 'dueCount', 'Đến hạn']];
const countsLine = (counts, active = '') => COUNT_KINDS.map(([kind, key, label]) =>
  `<span class="study-count is-${kind}${kind === active ? ' is-active' : ''}" data-label="${label}" aria-label="${label}: ${counts[key]}">${counts[key]}</span>`).join('');
const stateKind = state => !state ? 'new' : state.s === 'l' || state.s === 'rl' ? 'learning' : 'due';

// Cài đặt bộ thẻ: ai có tài khoản đều học lại từ đầu được; Member trở lên xem được toàn bộ thẻ (User chỉ học thử nên không xem).
export const canResetDeck = (role, uid = anki.uid) => Boolean(uid) && canStudyAnki(role) && !isPreviewRole(role);
export const canViewDeckOverview = role => canProposeAnki(role) || canEditAnki(role);
// Ẩn thẻ: ai có tài khoản học thẻ (trừ Khách). Xoá: Member gửi yêu cầu; Admin, Mod xoá thẳng khỏi bộ thẻ chung.
export const canHideCards = (role, uid = anki.uid) => canResetDeck(role, uid);
export const canDeleteCards = (role, uid = anki.uid) => Boolean(uid) && (canProposeAnki(role) || canEditAnki(role));
function settingsMenu(role) {
  const reset = canResetDeck(role);
  const view = canViewDeckOverview(role);
  const hidden = canHideCards(role) ? hiddenCount(anki.myHidden, deckIdsUnder(currentTree(role), anki.nodeId)) : 0;
  if (!reset && !view) return '';
  const items = [
    view ? '<button type="button" role="menuitem" data-deck-overview-open><strong>Xem tổng quan</strong><small>Danh sách toàn bộ thẻ trong bộ (chỉ xem)</small></button>' : '',
    hidden ? `<button type="button" role="menuitem" data-deck-unhide><strong>Hiện lại thẻ đã ẩn (${hidden})</strong><small>Đưa các thẻ anh đã bấm Ẩn trở lại bộ thẻ</small></button>` : '',
    reset ? '<button type="button" role="menuitem" data-deck-reset><strong>Học lại từ đầu</strong><small>Xoá tiến độ, mọi thẻ trở về Mới</small></button>' : ''
  ].join('');
  return `<div class="study-settings" data-study-settings><button type="button" class="study-settings-btn" data-study-menu aria-haspopup="menu" aria-expanded="${anki.menu}" aria-label="Cài đặt bộ thẻ" title="Cài đặt bộ thẻ">${icon('settings', 18)}</button>${anki.menu ? `<div class="study-settings-menu" role="menu">${items}</div>` : ''}</div>`;
}

// Hàng chip mức câu hỏi ở đầu bài (chỉ khi bộ thẻ có thẻ gắn nhãn). Bấm để bật/tắt; mặc định mở dần theo lần học.
function levelChips(node) {
  if (!node.deckId || !anki.levelOf[node.deckId]) return '';
  const on = deckLevels(node.deckId);
  const pass = anki.levelPrefs?.[node.deckId]?.pass || 1;
  return `<div class="study-levels" role="group" aria-label="Mức câu hỏi">${LEVELS.map(level => `<button type="button" class="study-level${on.includes(level.id) ? ' is-on' : ''}" data-study-level="${level.id}" aria-pressed="${on.includes(level.id)}">${level.label}</button>`).join('')}<small title="Lần 1: Nhận biết · lần 2: thêm Thông hiểu · lần 3: thêm Vận dụng (Học lại từ đầu để sang lần mới)">Lần học ${pass}</small></div>`;
}
function overviewView(role, now) {
  const tree = withCounts(currentTree(role), now);
  const node = tree.find(item => item.id === anki.nodeId);
  if (!node) return '<p class="study-empty">Không tìm thấy bộ thẻ này.</p>';
  const total = node.newCount + node.learningCount + node.dueCount;
  return `<section class="study-overview" aria-labelledby="study-overview-title">
    <div class="study-overview-top"><button type="button" class="study-back" data-study-back>← Phòng học</button>${settingsMenu(role)}</div>
    <h2 id="study-overview-title">${escapeText(node.name)}</h2>
    ${levelChips(node)}
    <dl class="study-overview-counts">
      <div><dt>Mới</dt><dd class="study-count is-new">${node.newCount}</dd></div>
      <div><dt>Đang học</dt><dd class="study-count is-learning">${node.learningCount}</dd></div>
      <div><dt>Đến hạn</dt><dd class="study-count is-due">${node.dueCount}</dd></div>
    </dl>
    ${total ? '<button type="button" class="primary-btn study-start" data-study-start>Học ngay</button>' : `<p class="study-done-text">Hôm nay đã học xong bộ thẻ này.</p>`}
    ${trialNote(role)}
    ${anki.message ? `<p class="study-message" role="status">${escapeText(anki.message)}</p>` : ''}
  </section>`;
}

// Sửa thẻ: ảnh của ô Câu hỏi / Giải thích (mặt trước / sau). Không có nút chèn: dán ảnh (⌘V / Ctrl+V) thẳng vào ô chữ.
// Giá trị nằm ở ô ẩn để Lưu đọc cùng các ô chữ; dán ảnh mới thì thay ảnh cũ.
// Admin/Mod dán là lưu thẳng; Member dán vào bản sửa riêng, gửi Admin/Mod duyệt cùng phần chữ.
const canPasteImage = role => canEditAnki(role) || canProposeAnki(role);
function editImageBlock(card, name, canUpload) {
  if (!name) return '';
  const id = card[name] || '';
  return `<span class="study-edit-image" data-edit-image="${name}"><input type="hidden" name="${name}" value="${escapeText(id)}">${id ? `${imageTag(id, 'Ảnh đã dán')}${canUpload ? `<button type="button" class="text-btn" data-edit-image-remove="${name}">Bỏ ảnh</button>` : ''}` : ''}<small data-edit-image-status></small></span>`;
}

function ratingButtons(state, suggested = 0) {
  const labels = previewIntervals(state, Date.now());
  return `<div class="study-ratings" role="group" aria-label="Đánh giá">${RATINGS.map(rating => `<button type="button" class="study-rating is-${rating.key}${suggested === rating.value ? ' is-suggested' : ''}" data-study-rate="${rating.value}" aria-label="${rating.label}: ôn lại sau ${labels[rating.value]}" data-tip="Ôn lại sau ${labels[rating.value]}"><span class="study-rating-main"><span>${rating.label}</span></span></button>`).join('')}</div>`;
}

function sessionCounts(session) {
  const counts = { newCount: 0, learningCount: 0, dueCount: 0 };
  const entries = [...session.queue.main, ...session.queue.learning, ...(session.current ? [session.current] : [])];
  for (const entry of entries) {
    const kind = stateKind(progressForDeck(entry.deckId)[entry.itemId]);
    counts[`${kind}Count`] += 1;
  }
  return counts;
}

// Bóng đèn: tắt là nét mảnh, bật (hoặc rê chuột) thì tô vàng và toả sáng (CSS .study-bulb).
// Bật đèn: chỉ phần bóng thuỷ tinh sáng (dây tóc đỏ cam, tia sáng toả ra), đui đèn giữ màu xám như đèn thật.
const BULB_ICON = '<svg viewBox="-2.5 -2.5 29 29" width="28" height="28" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
  + '<g class="study-bulb-rays" stroke-width="1.6"><path d="M12 -1.6v2"/><path d="M3.6 2.2l1.4 1.4"/><path d="M20.4 2.2 19 3.6"/><path d="M-.6 9.6h2"/><path d="M24.6 9.6h-2"/></g>'
  + '<path class="study-bulb-glass" stroke-width="1.7" d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1.1 2V16h5v-.2c.1-.8.5-1.5 1.1-2A6 6 0 0 0 12 3z"/>'
  + '<path class="study-bulb-filament" stroke-width="1" d="M10.8 15.7v-2.2l.6-.9.6.7.6-.7.6.9v2.2"/>'
  + '<path class="study-bulb-base" stroke-width="1.7" d="M9.5 18.5h5M10.5 21h3"/></svg>';
// Tag của bộ chứa thẻ đang hiện, cạnh "← Bộ thẻ" (chỉ để xem).
// Có tag thì gói chung với nút để hàng trên giữ nguyên hai cột như cũ.
const cardTag = (deckId, back) => {
  const tag = deckTag(anki.tags, deckId);
  return tag ? `<span class="study-back-tag">${back}<span class="deck-tag is-${tag.key}" title="${escapeText(tag.hint)}">${tag.label}</span></span>` : back;
};
// 0.7.2 (anh chốt): khung hướng dẫn dưới đáp án mặc định thu gọn thành một thanh nhỏ chữ xám mờ
//   "Hướng dẫn (bấm để mở)" · nhãn thẻ bên phải; bấm thì mở / thu. Mỗi thẻ mới lại thu gọn (nhớ theo thẻ đang học, không lưu).
function explainFold(current, levelTag, inner) {
  const open = Boolean(current.explainOpen);
  return `<details class="study-explain-fold"${open ? ' open' : ''} data-explain-fold><summary><span class="study-explain-hint">Hướng dẫn${open ? '' : ' (bấm để mở)'}</span>${levelTag}</summary><div class="study-explanation">${inner}</div></details>`;
}

function cardView() {
  const session = anki.session;
  const current = session.current;
  const { card, mask, reverse } = current.resolved;
  const state = progressForDeck(current.deckId)[current.itemId];
  const revealed = current.revealed;
  const text = key => card[key];
  const editing = session.editing;
  const aidsOn = !editing && card.type !== 'occlusion';
  // Bật Dịch: chữ gốc xen kẽ chữ dịch ngay trên thẻ (translatedParts); bật Hướng dẫn: khung ngay dưới các lựa chọn.
  const tr = aidsOn && anki.showTranslate ? translatedParts(current) : null;
  const guided = aidsOn && anki.showGuide && canUseGuide(session.role);
  const guideHtml = guided ? guideBox(current) : '';
  let body = '';
  let suggested = 0;
  if (card.type === 'mcq') {
    const correct = current.chosen === card.correct;
    const explanationImage = imageTag(card.explanationImage, 'Ảnh giải thích') + imageTag(card.explanationImage2, 'Ảnh giải thích 2');
    // Bấm Space chỉ tô đáp án đúng (không chọn): tự đánh giá như thẻ lật, gợi ý "Được".
    const picked = current.chosen >= 0;
    if (revealed) suggested = !picked || correct ? 3 : 1;
    const label = revealed ? cardLabel(card.explanation) : null;
    // 0.6.18: nhãn mức độ nằm trong khung Giải thích (lật thẻ không đẩy câu hỏi xuống); bỏ ✓/✗ cạnh lựa chọn.
    const levelTag = label ? `<span class="study-level-tag is-${label.level || 'other'}">${escapeText(label.text)}</span>` : '';
    const explainBody = card.explanation ? tr?.explanation ?? explanationText(text('explanation')) : '';
    body = `<div class="study-question">${tr?.question ?? richText(splitNumbered(text('question')))}</div>${tr?.note || ''}${imageTag(card.image, 'Ảnh câu hỏi')}
      <ol class="study-choices">${current.order.map((choice, position) => {
        const classes = ['study-choice'];
        if (revealed && choice === card.correct) classes.push('is-correct');
        if (revealed && choice === current.chosen && !correct) classes.push('is-wrong');
        return `<li><button type="button" class="${classes.join(' ')}" data-mcq-choice="${choice}"${revealed ? ' aria-disabled="true"' : ''}>${tr?.choices[choice] ? `<span class="tr-choice-line"><span>${richText(card.choices[choice])}</span>${tr.choices[choice]}</span>` : `<span>${richText(card.choices[choice])}</span>`}</button></li>`;
      }).join('')}</ol>
      ${revealed ? `${picked ? `<p class="study-verdict ${correct ? 'is-correct' : 'is-wrong'}">${correct ? 'Chính xác!' : 'Chưa đúng, đáp án đúng tô xanh.'}</p>` : ''}${explainBody || explanationImage ? explainFold(current, levelTag, `${explainBody}${explanationImage}`) : levelTag ? `<div class="study-explanation">${levelTag}</div>` : ''}` : ''}${guideHtml}`;
  } else if (card.type === 'occlusion') {
    body = `${card.title ? `<div class="study-question">${richText(card.title)}</div>` : ''}${occlusionStage(card, { target: mask.id, revealed })}
      ${revealed ? `<p class="study-answer-line">${escapeText(mask.label)}</p>` : ''}`;
  } else {
    const front = reverse ? { text: text('back'), image: card.backImage } : { text: text('front'), image: card.frontImage };
    const back = reverse ? { text: text('front'), image: card.frontImage } : { text: text('back'), image: card.backImage };
    body = `<div class="study-question">${tr?.front ?? richText(front.text)}</div>${tr?.note || ''}${imageTag(front.image, 'Mặt trước')}
      ${revealed ? `<hr class="study-divider"><div class="study-answer is-flipped">${tr?.back ?? richText(back.text)}${imageTag(back.image, 'Mặt sau')}</div>` : ''}${guideHtml}`;
  }
  if (editing) {
    body = `<form class="study-edit" data-card-form>${cardEditFields(card).map(field => `<label><span>${escapeText(field.label)}</span>${field.options
      ? `<select name="${field.name}">${field.options.map((option, index) => `<option value="${index}"${String(index) === field.value ? ' selected' : ''}>${option}</option>`).join('')}</select>`
      : field.multiline ? `${formatToolbar()}<textarea name="${field.name}" rows="5" data-rich data-autosize${pasteImageField(card.type, field.name) && canPasteImage(session.role) ? ' placeholder="Gõ chữ, hoặc dán ảnh (⌘V / Ctrl+V)"' : ''}>${escapeText(field.value)}</textarea>${pasteImageSlots(card.type, field.name).map(name => editImageBlock(card, name, canPasteImage(session.role))).join('')}` : `<input name="${field.name}" value="${escapeText(field.value)}">`}</label>`).join('')}</form>`;
  }
  const footer = editing
    ? `<p class="study-hint">${session.editError ? escapeText(session.editError) : canEditAnki(session.role) ? 'Sửa xong bấm Lưu: thẻ đổi cho mọi người học.' : 'Bản sửa chỉ dùng cho anh; Admin hoặc Mod đồng ý thì mọi Member mới thấy.'}</p>`
    : revealed
    ? ratingButtons(state, suggested)
    : card.type === 'mcq' ? '<button type="button" class="primary-btn study-show" data-study-reveal>Hiện đáp án đúng</button>' : '<button type="button" class="primary-btn study-show" data-study-reveal>Hiện đáp án</button>';
  // Nút Ẩn · Xoá · Sửa thẻ và dãy hỗ trợ + AI mặc định ẩn (study-peek): rê chuột / chạm vào chỗ đó thì hiện, bật bóng đèn thì hiện hết.
  const hideButton = !editing && canHideCards(session.role) ? '<button type="button" class="outline-btn study-bar-btn study-peek" data-card-hide data-tip="Ẩn thẻ này khỏi bộ thẻ của anh">Ẩn</button>' : '';
  const deleteButton = !editing && canDeleteCards(session.role) ? `<button type="button" class="outline-btn study-bar-btn study-peek" data-card-delete data-tip="${canEditAnki(session.role) ? 'Xoá thẻ khỏi bộ thẻ chung' : 'Xoá khỏi bộ thẻ của anh và gửi Admin, Mod duyệt'}">Xoá</button>` : '';
  const aids = !editing && card.type !== 'occlusion' ? `<div class="study-peek">${aiButtons(cardToolButtons({ translated: anki.showTranslate, guided: anki.showGuide && canUseGuide(session.role), speaking: anki.speaking, guide: canUseGuide(session.role) }))}</div>` : '';
  const bulbTip = anki.bulb ? 'Tắt đèn: ẩn bớt các nút' : 'Bật đèn: hiện các nút ẩn và phím tắt';
  const bulbButton = editing ? '' : `<button type="button" class="study-bulb${anki.bulb ? ' is-on' : ''}" data-study-bulb aria-pressed="${anki.bulb}" aria-label="${bulbTip}" data-tip="${bulbTip}">${BULB_ICON}</button>`;
  const bulb = editing ? '' : `${aids}
    <dl class="study-shortcuts" aria-label="Phím tắt">${STUDY_SHORTCUTS.map(([keys, text]) => `<div><dt>${keys.split(' · ').map(key => `<kbd>${escapeText(key)}</kbd>`).join('')}</dt><dd>${escapeText(text)}</dd></div>`).join('')}</dl>`;
  return `<section class="study-card-screen${editing ? ' is-editing' : ''}${anki.bulb ? ' is-lit' : ''}" aria-live="polite">
    <div class="study-card-bar"><span class="study-bar-side is-left">${cardTag(current.deckId, '<button type="button" class="study-back" data-study-deck>← Bộ thẻ</button>')}${hideButton}</span><span class="study-card-counts">${countsLine(sessionCounts(session), stateKind(state))}</span><span class="study-bar-side is-right">${deleteButton}${editing
      ? `<span class="study-edit-actions"><button type="button" class="text-btn" data-card-cancel>Huỷ</button><button type="button" class="primary-btn" data-card-save>${canEditAnki(session.role) ? 'Lưu' : 'Lưu và báo admin'}</button></span>`
      : canEditAnki(session.role) || canProposeAnki(session.role) ? '<button type="button" class="outline-btn study-edit-btn study-peek" data-card-edit>Sửa thẻ</button>' : ''}</span></div>
    <article class="study-card is-${card.type}">${body}</article>${bulb}
    <div class="study-card-footer"><div class="study-footer-row"><span class="study-clock" data-study-clock role="timer" aria-live="off" title="Thời gian học hôm nay" hidden></span>${bulbButton}</div>${footer}</div>${session.notice ? `<p class="study-message" role="status">${escapeText(session.notice)}</p>` : ''}
  </section>`;
}

// 0.7.17 (anh chốt): chạm nhanh trên thẻ trắc nghiệm (điện thoại, web, app).
//   Chưa hiện đáp án: chạm khoảng trống dưới các ý chọn = Hiện đáp án đúng.
//   Đã hiện: chạm vùng ý chọn hoặc khoảng trống = chọn đúng → Được (3); chọn sai hoặc chưa chọn → Khó (2).
export function mcqTapAction({ revealed, chosen, correct }, zone) {
  if (!revealed) return zone === 'gap' ? 'reveal' : null;
  return chosen >= 0 && chosen === correct ? 3 : 2;
}

// Dòng dưới "Chúc mừng!": số lần đã học xong bộ thẻ (cộng dồn) và số thẻ của bộ.
export function completionLine(times, cards) {
  return times > 0 ? `Bạn đã hoàn thành bộ thẻ này ${times} lần (${cards} thẻ)` : '';
}

const nodeCardCount = (tree, nodeId) => deckIdsUnder(tree, nodeId).reduce((sum, deckId) => sum + deckItems(deckId).length, 0);

function doneView(role, now) {
  const tree = withCounts(currentTree(role), now);
  const node = tree.find(item => item.id === anki.nodeId);
  const waiting = anki.session?.queue.learning.length || 0;
  const completed = node && !isPreviewRole(role) ? completionLine(Number(anki.completions?.[anki.nodeId]) || 0, nodeCardCount(tree, anki.nodeId)) : '';
  return `<section class="study-overview study-finished">
    <div class="study-overview-top"><button type="button" class="study-back" data-study-deck>← Bộ thẻ</button></div>
    <h2>Chúc mừng!</h2>${completed ? `
    <p class="study-done-count">${completed}</p>` : ''}
    <p class="study-done-text">${anki.session?.answered ? `Bạn vừa học ${anki.session.answered} thẻ. ` : ''}${isPreviewRole(role) ? GUEST_LIMIT_MESSAGE : waiting ? `Còn ${waiting} thẻ đang học, quay lại sau ít phút nhé.` : 'Đã học xong bộ thẻ này cho hôm nay.'}</p>
    ${node ? `<div class="study-finish-actions"><button type="button" class="primary-btn" data-study-again>Học, học nữa, học mãi</button><button type="button" class="outline-btn" data-study-library>Biết đủ là hạnh phúc</button></div>` : ''}
  </section>`;
}

// Router gọi render(account); chỉ dùng tham số là ngày khi nó thật sự là Date (test truyền ngày cố định).
export function renderStudyRoom(maybeNow) {
  const now = maybeNow instanceof Date ? maybeNow : new Date();
  const role = currentEffectiveRole();
  const view = anki.view === 'study' && anki.session?.current ? cardView()
    : anki.view === 'done' ? doneView(role, now.getTime())
      : anki.view === 'overview' ? overviewView(role, now.getTime())
        : treeView(role, now.getTime());
  return `<section class="page study-room anki-clone${anki.view === 'tree' ? '' : ' is-studying'}" aria-labelledby="study-title">
    <h1 id="study-title" class="sr-only">Phòng học</h1>
    ${view}
  </section>`;
}

// ---------- Học ----------
function rememberChange(deckId, itemId, state) {
  const meta = anki.index[deckId];
  if (!meta) return;
  const group = progressGroupFor(meta.courseId, meta.lecturerId);
  anki.progress[group] = anki.progress[group] || {};
  anki.progress[group][meta.slug] = { ...(anki.progress[group][meta.slug] || {}), [itemId]: state };
  anki.pending[group] = anki.pending[group] || {};
  anki.pending[group][meta.slug] = { ...(anki.pending[group][meta.slug] || {}), [itemId]: state };
}

// Lưu gom: chỉ những câu vừa học, cứ 50 thẻ, khi học xong hoặc rời trang.
async function flush() {
  const uid = anki.uid;
  if (!uid) return;
  const pending = anki.pending; const activity = anki.pendingActivity;
  anki.pending = {}; anki.pendingActivity = {}; anki.sinceFlush = 0;
  try {
    const { addActivity, saveProgress } = await store();
    await Promise.all(Object.entries(pending).map(([group, changes]) => saveProgress(uid, group, changes)));
    if (Object.keys(activity).length) {
      await addActivity(uid, activity);
      // Số thẻ cho Bảng xếp hạng / lửa (studyProof, tự giãn 10 phút một lần; trang đang ẩn thì gửi ngay).
      import('./study-proof.js').then(module => module.syncStudyProof(uid, { force: document.visibilityState === 'hidden' })).catch(() => {});
      anki.activity = { ...(anki.activity || {}) };
      for (const [date, entry] of Object.entries(activity)) {
        const current = anki.activity[date] || {};
        anki.activity[date] = { ...current, cards: (Number(current.cards) || 0) + entry.cards, seconds: (Number(current.seconds) || 0) + entry.seconds, decks: unionDecks(current.decks, entry.decks) };
      }
    }
  } catch {
    // Mạng lỗi: giữ lại để lần sau lưu tiếp.
    for (const [group, changes] of Object.entries(pending)) {
      anki.pending[group] = anki.pending[group] || {};
      for (const [slug, items] of Object.entries(changes)) anki.pending[group][slug] = { ...items, ...(anki.pending[group][slug] || {}) };
    }
    for (const [date, entry] of Object.entries(activity)) {
      const current = anki.pendingActivity[date] || { cards: 0, seconds: 0 };
      anki.pendingActivity[date] = { cards: current.cards + entry.cards, seconds: current.seconds + entry.seconds, decks: unionDecks(current.decks, entry.decks) };
    }
  }
}

function presentNext() {
  const session = anki.session;
  const progressFor = deckId => progressForDeck(deckId);
  let entry = nextQueueItem(session.queue, Date.now(), progressFor);
  while (entry) {
    const deck = session.decks.get(entry.deckId);
    const resolved = deck && resolveItem(deck.cards, entry.itemId);
    if (resolved) {
      session.notice = '';
      stopSpeaking();
      anki.speaking = false;
      // Trắc nghiệm: lần đầu gặp giữ thứ tự gốc; đã từng trả lời (hoặc đã gặp trong lượt học này) thì xáo lựa chọn.
      const seenKey = `${entry.deckId}/${entry.itemId}`;
      const seen = (progressFor(entry.deckId)[entry.itemId]?.n || 0) > 0 || session.seen.has(seenKey);
      session.seen.add(seenKey);
      // Câu hỏi mới: tắt Dịch và Hướng dẫn, anh muốn xem thì bấm lại.
      anki.showTranslate = false;
      anki.showGuide = false;
      session.current = { ...entry, resolved, revealed: false, explainOpen: false, chosen: -1, order: resolved.card.type === 'mcq' ? choiceOrder(resolved.card, Math.random, seen) : [], shownAt: Date.now() };
      prefetchImages(session);
      return true;
    }
    entry = nextQueueItem(session.queue, Date.now(), progressFor);
  }
  session.current = null;
  return false;
}

function prefetchImages(session) {
  [...session.queue.learning.slice(0, 2), ...session.queue.main.slice(0, 3)].forEach(entry => {
    const deck = session.decks.get(entry.deckId);
    const resolved = deck && resolveItem(deck.cards, entry.itemId);
    if (resolved) cardImages(resolved.card).forEach(id => store().then(module => module.loadImage(id)).catch(() => {}));
  });
}

function answer(rating) {
  const session = anki.session;
  const current = session?.current;
  if (!current?.revealed) return;
  const now = Date.now();
  // Học lại từ đầu (cram): không đổi lịch ôn, chỉ cộng lượt học; bấm Lại thì thẻ quay lại cuối hàng.
  const prev = progressForDeck(current.deckId)[current.itemId];
  const today = ankiDateKey(now);
  const spent = Math.min(60, Math.max(1, Math.round((now - current.shownAt) / 1000)));
  // ← quay lại: nhớ trạng thái trước lần chấm (tối đa 20 lần gần nhất trong lượt học).
  session.undo = [...(session.undo || []).slice(-19), { current, prev, queue: { main: [...session.queue.main], learning: [...session.queue.learning] }, answered: session.answered, today, spent }];
  const next = session.cram ? null : answerItem(prev, rating, now);
  if (next) rememberChange(current.deckId, current.itemId, next);
  else if (rating === 1) session.queue.main.push({ deckId: current.deckId, itemId: current.itemId });
  // Thẻ bấm quá nhanh (dưới 0,5 giây, study-guard.js) không được tính vào số thẻ trong ngày.
  const entry = anki.pendingActivity[today] || { cards: 0, seconds: 0 };
  if (!current.fast) anki.pendingActivity[today] = { cards: entry.cards + 1, seconds: entry.seconds + spent, decks: unionDecks(entry.decks, [current.deckId]) };
  session.undo[session.undo.length - 1].counted = !current.fast;
  session.answered += 1;
  anki.sinceFlush += 1;
  const trialKey = trialCardKey(current);
  if (isTrialRole(session.role) && anki.trialCards && !anki.trialCards.includes(trialKey)) {
    anki.trialCards = [...anki.trialCards, trialKey];
    recordTrialUsage(anki.trialUid, 'cards', trialKey).catch(() => {});
  }
  if (next && isDueLearning(next, now, Infinity)) session.queue.learning.push({ deckId: current.deckId, itemId: current.itemId });
  if (anki.sinceFlush >= FLUSH_EVERY) flush();
  if (!presentNext()) { anki.view = 'done'; recordCompletion(); flush(); }
}

// Phím ←: quay lại thẻ vừa chấm, trả tiến độ và hàng đợi về như trước, thẻ hiện lại mặt hỏi để chấm lại.
function undoAnswer() {
  const session = anki.session;
  const last = session?.undo?.pop();
  if (!last) return false;
  const { current, prev } = last;
  if (!session.cram) {
    if (prev) rememberChange(current.deckId, current.itemId, prev);
    else forgetChange(current.deckId, current.itemId);
  }
  session.queue.main = last.queue.main;
  session.queue.learning = last.queue.learning;
  session.answered = last.answered;
  if (anki.sinceFlush > 0) anki.sinceFlush -= 1;
  const entry = anki.pendingActivity[last.today];
  if (last.counted !== false && entry?.cards > 0) anki.pendingActivity[last.today] = { ...entry, cards: entry.cards - 1, seconds: Math.max(0, entry.seconds - last.spent) };
  stopSpeaking();
  anki.speaking = false;
  anki.showTranslate = false;
  anki.showGuide = false;
  session.notice = '';
  session.current = { ...current, revealed: false, explainOpen: false, chosen: -1, shownAt: Date.now() };
  return true;
}

// Thẻ đang Mới mà bị chấm rồi hoàn tác: xoá tiến độ vừa ghi (null = xoá trên máy chủ).
function forgetChange(deckId, itemId) {
  const meta = anki.index[deckId];
  if (!meta) return;
  const group = progressGroupFor(meta.courseId, meta.lecturerId);
  const saved = { ...(anki.progress[group]?.[meta.slug] || {}) };
  delete saved[itemId];
  anki.progress[group] = { ...(anki.progress[group] || {}), [meta.slug]: saved };
  anki.pending[group] = anki.pending[group] || {};
  anki.pending[group][meta.slug] = { ...(anki.pending[group][meta.slug] || {}), [itemId]: null };
}

// Học xong cả bộ (không còn thẻ chờ ôn lại trong lượt): cộng 1 lần cho mục đang mở, lưu theo tài khoản.
function recordCompletion() {
  const session = anki.session;
  if (!anki.uid || !anki.nodeId || !session?.answered || session.queue.learning.length || isPreviewRole(session.role)) return;
  const nodeId = anki.nodeId;
  anki.completions = { ...(anki.completions || {}), [nodeId]: (Number(anki.completions?.[nodeId]) || 0) + 1 };
  store().then(module => module.addCompletion(anki.uid, nodeId)).catch(() => {});
}

// ---------- Gắn sự kiện ----------
export function requestStudyNode(nodeId, cardId = '') {
  try { sessionStorage.setItem(OPEN_REQUEST_KEY, nodeId); sessionStorage.setItem(OPEN_CARD_KEY, cardId); } catch { /* bỏ qua */ }
}
export const studyNodeForDeck = deckNodeId;
export const studyNodeForLecturer = (courseId, lecturerId) => `lecturer-${courseId}-${lecturerId}`;

export function mountStudyRoom(root, account) {
  const role = currentEffectiveRole();
  const studyable = canStudyAnki(role);
  const uid = studyable && account?.uid ? account.uid : '';
  const owner = `${role}:${uid}`;
  if (anki.owner !== owner) Object.assign(anki, { owner, uid, trialUid: uid, trialCards: null, index: {}, progress: {}, loadingGroups: new Set(), activity: null, pending: {}, pendingActivity: {}, sinceFlush: 0, completions: null, completionsLoading: false, view: 'tree', nodeId: '', session: null, myHidden: null, hiddenLoad: null });
  anki.menu = false;
  let active = true;
  // Lớp K25-KP2 (0.7.65): Phòng học ai cũng vào xem, chỉ người thuộc lớp (và Admin, Mod) mới bấm Học ngay được.
  const classLock = { locked: libraryLocked(role, account ? classState(account.uid).member : false), name: classState(account?.uid || '').name };
  if (account && classLock.locked && role !== 'guest') loadClassAccess(account.uid).then(result => { classLock.locked = !result.member; classLock.name = result.name; });
  // Bật Dịch/Hướng dẫn thì nạp bản soạn sẵn cho thẻ đang hiện (gán ở dưới, sau khi các hàm nạp đã có).
  let syncAids = () => {};
  // Giờ ngồi học (luật ở study-time.js); gán ở dưới.
  let syncClock = () => {};
  let reviewQueue = Promise.resolve();
  const rerender = () => {
    if (!active) return;
    const page = root.querySelector('.study-room');
    if (!page) return;
    const scroll = root.querySelector('.study-deck-tree')?.scrollTop || 0;
    // Thay phần bên trong, giữ nguyên khung trang để không chạy lại hiệu ứng mở trang mỗi lần lật thẻ.
    const template = document.createElement('template');
    template.innerHTML = renderStudyRoom();
    const next = template.content.firstElementChild;
    page.className = next.className;
    page.innerHTML = next.innerHTML;
    hydrateImages(root);
    fitTextareas(root);
    const tree = root.querySelector('.study-deck-tree');
    if (tree) tree.scrollTop = scroll;
    syncAids();
    syncClock();
  };
  // Mở trang bộ thẻ: tải thẻ ở nền (có bộ nhớ đệm theo phiên bản) để biết mức câu hỏi, rồi đếm lại theo mức đang bật.
  const loadLevels = nodeId => {
    const deckIds = deckIdsUnder(currentTree(role), nodeId).filter(id => !(id in anki.levelOf));
    if (!deckIds.length) return;
    // Người ngoài lớp, Guest: không đọc được bộ thẻ, lấy mức từ bản xem trước.
    const fromPreview = isPreviewRole(role) || classLock.locked;
    store().then(module => Promise.all([
      anki.levelPrefs || !uid ? anki.levelPrefs : module.loadLevelPrefs(uid).catch(() => ({})),
      ...deckIds.map(id => (fromPreview ? module.loadPreview(id) : module.loadDeck(id, anki.index[id]?.version || 0)).catch(() => null))
    ])).then(([prefs, ...decks]) => {
      anki.levelPrefs = prefs || anki.levelPrefs || {};
      decks.filter(Boolean).forEach(rememberLevels);
      if (anki.view === 'overview') rerender();
    }, () => {});
  };
  const toggleLevel = levelId => {
    const deckId = currentTree(role).find(item => item.id === anki.nodeId)?.deckId;
    if (!deckId) return;
    const prefs = { ...(anki.levelPrefs?.[deckId] || {}) };
    prefs.pass = prefs.pass || 1;
    const on = new Set(activeLevels(prefs));
    if (on.has(levelId)) on.delete(levelId); else on.add(levelId);
    if (!on.size) return; // luôn còn ít nhất một mức
    Object.assign(prefs, { levels: LEVELS.map(level => level.id).filter(id => on.has(id)), levelsPass: prefs.pass });
    anki.levelPrefs = { ...(anki.levelPrefs || {}), [deckId]: prefs };
    if (uid) store().then(module => module.saveLevelPrefs(uid, deckId, prefs)).catch(() => {});
    rerender();
  };
  const openNode = nodeId => { anki.nodeId = nodeId; anki.focusNode = ''; anki.view = 'overview'; anki.message = ''; anki.menu = false; loadLevels(nodeId); rerender(); window.scrollTo({ top: 0, behavior: 'instant' }); };
  let pendingRequest = null;
  let pendingCard = '';
  try { pendingRequest = sessionStorage.getItem(OPEN_REQUEST_KEY); pendingCard = sessionStorage.getItem(OPEN_CARD_KEY) || ''; sessionStorage.removeItem(OPEN_REQUEST_KEY); sessionStorage.removeItem(OPEN_CARD_KEY); } catch { pendingRequest = null; }
  if (pendingRequest && anki.view === 'study') anki.session = null;

  const ensureProgress = () => {
    if (!uid) return;
    const groups = new Set(Object.values(anki.index).map(meta => progressGroupFor(meta.courseId, meta.lecturerId)));
    for (const group of groups) {
      if (anki.progress[group] || anki.loadingGroups.has(group)) continue;
      anki.loadingGroups.add(group);
      store().then(module => module.loadProgress(uid, group)).then(data => {
        anki.progress[group] = { ...data, ...(anki.progress[group] || {}) };
        anki.loadingGroups.delete(group);
        if (anki.view !== 'study') rerender();
      }, () => anki.loadingGroups.delete(group));
    }
  };
  // Thẻ tự Ẩn / Xoá: tải một lần cho mỗi tài khoản; học thì chờ tải xong để không gặp lại thẻ đã ẩn.
  const ensureHidden = () => {
    if (!uid || isPreviewRole(role)) return Promise.resolve();
    anki.hiddenLoad ||= store().then(module => module.loadHiddenCards(uid)).then(hidden => {
      if (anki.owner !== owner) return;
      anki.myHidden = { ...hidden, ...(anki.myHidden || {}) };
      if (anki.view !== 'study') rerender();
    }, () => { anki.hiddenLoad = null; });
    return anki.hiddenLoad;
  };
  ensureHidden();
  const stops = [];
  // Cờ Quan trọng / Tạm dừng / Ẩn: mọi người nghe chung một tài liệu.
  store().then(({ subscribeDeckFlags }) => {
    if (!active) return;
    stops.push(subscribeDeckFlags((nodes, tags) => { anki.flags = nodes; anki.tags = tags; if (anki.view !== 'study') rerender(); }, () => {}));
  });
  // Tên giảng viên / tài liệu thêm giống Thư viện (dùng chung kênh nghe với Thư viện, không tốn thêm lượt đọc).
  // Người ngoài lớp, Guest: chỉ có tên trong libraryPublic (cloud-store.js), không còn hiện mã giảng viên.
  import('./cloud-store.js').then(({ subscribeLecturerProfiles }) => {
    if (!active) return;
    stops.push(subscribeLecturerProfiles(profiles => { anki.profiles = profiles; if (anki.view !== 'study') rerender(); }, () => {}, { guest: role === 'guest' }));
  });
  // Lượt học thử tính theo ngày: mở Phòng học ở ngày mới thì tải lại.
  // Giữ lửa: User, Member (lửa quyết định số thẻ User học được hôm nay).
  if (uid && showsFire(role)) ensureFire(uid, role).then(() => { if (anki.owner === owner && anki.view !== 'study') rerender(); });
  if (isTrialRole(role) && (!anki.trialCards || anki.trialDay !== trialDay())) loadTrialUsage(uid).then(usage => { if (anki.owner !== owner) return; Object.assign(anki, { trialCards: usage.cards, trialDay: trialDay() }); if (anki.view !== 'study') rerender(); }, () => {});
  if (studyable) {
    let previewsSynced = false;
    store().then(module => {
      const { subscribeAnkiIndex } = module;
      if (!active) return;
      stops.push(subscribeAnkiIndex(index => {
      // Bộ thẻ đổi phiên bản (vừa thêm/sửa thẻ) thì tính lại mức câu hỏi của bộ đó.
      for (const [id, meta] of Object.entries(index)) if (anki.index[id]?.version !== meta.version) delete anki.levelOf[id];
      anki.index = index;
      ensureProgress();
      if (anki.view === 'overview' && anki.nodeId) loadLevels(anki.nodeId);
      if (canEditAnki(role) && !previewsSynced) { previewsSynced = true; module.syncPreviews(index).catch(() => {}); }
      if (pendingRequest) {
        const tree = currentTree(role);
        if (tree.some(node => node.id === pendingRequest)) {
          openNode(pendingRequest);
          // Từ ô Tra cứu: Member trở lên mở luôn đúng thẻ; User và Guest dừng ở trang bộ thẻ.
          if (pendingCard && canViewDeckOverview(role)) showOverview(pendingCard);
        }
        pendingRequest = null;
        return;
      }
      if (anki.view !== 'study') rerender();
      }, () => {}));
    });
    if (canReviewAnki(role)) store().then(({ subscribePendingProposals }) => {
      if (!active) return;
      stops.push(subscribePendingProposals(items => {
        // Đề xuất đã duyệt xong thì Firebase tự bỏ khỏi danh sách; danh sách đang hiện không đổi thì khỏi vẽ lại cả trang.
        const before = proposalKey();
        anki.proposals = items;
        const ids = new Set(items.map(item => item.id));
        for (const id of anki.reviewing) if (!ids.has(id)) anki.reviewing.delete(id);
        if (anki.view === 'tree' && proposalKey() !== before) rerender();
      }, () => {}));
    });
    // Số lần học xong: tải một lần cho mỗi tài khoản (mở lại trang khi đang tải thì không tải lặp).
    if (uid && !anki.completions && !anki.completionsLoading) {
      anki.completionsLoading = true;
      store().then(module => module.loadCompletions(uid)).then(nodes => {
        if (anki.owner !== owner) return;
        // Lỡ học xong một lần trước khi tải kịp: cộng thêm phần đó (đã gửi lên riêng).
        const local = anki.completions || {};
        anki.completions = { ...nodes };
        for (const [nodeId, times] of Object.entries(local)) anki.completions[nodeId] = (Number(nodes[nodeId]) || 0) + times;
        anki.completionsLoading = false;
        if (anki.view === 'done') rerender();
      }, () => { anki.completionsLoading = false; });
    }
    if (uid && !anki.activity) store().then(module => module.loadActivity(uid, new Date().getFullYear())).then(days => { anki.activity = days; if (anki.view === 'tree') rerender(); }, () => {});
  }

  const startSession = async (cram = false) => {
    // Người ngoài lớp (0.7.65): xem và bấm bộ thẻ được, nhưng không học.
    if (classLock.locked) {
      anki.message = classLockedMessage(); rerender();
      // Mỗi lần bấm đều phóng to dòng thông báo lên cho dễ thấy.
      const note = root.querySelector('.study-message');
      if (note) { note.classList.remove('is-pop'); void note.offsetWidth; note.classList.add('is-pop'); }
      return;
    }
    const tree = currentTree(role);
    const deckIds = studyDeckIds(tree, anki.nodeId);
    anki.message = 'Đang tải thẻ…'; rerender();
    try {
      const { loadDeck, loadPreview } = await store();
      await ensureHidden();
      const loaded = (await Promise.all(deckIds.map(id => isPreviewRole(role) ? loadPreview(id).catch(() => null) : loadDeck(id, anki.index[id]?.version || 0)))).filter(Boolean);
      if (!loaded.length && isPreviewRole(role)) { anki.message = 'Bài này chưa có câu học thử.'; rerender(); return; }
      // Member: dùng bản thẻ mình đã sửa (nếu thẻ gốc chưa đổi).
      const { loadMyCardEdits } = await store();
      const decks = !canProposeAnki(role) ? loaded : await Promise.all(loaded.map(async deck => ({ ...deck, cards: applyCardEdits(deck.cards, await loadMyCardEdits(uid, deck.id).catch(() => ({}))) })));
      if (!isPreviewRole(role)) decks.forEach(rememberLevels);
      // Guest: chỉ có 300 câu đầu (bản xem trước); câu đang học cũng đưa vào luôn để làm hết một lượt.
      const forQueue = decks.map(deck => ({ id: deck.id, itemIds: isPreviewRole(role) ? deck.itemIds || [] : deckItems(deck.id) }));
      const queue = cram ? { learning: [], main: forQueue.flatMap(deck => deck.itemIds.map(itemId => ({ deckId: deck.id, itemId }))) } : buildQueue(forQueue, progressForDeck, Date.now());
      // Học thử: thẻ đã học thử thì học lại được; thẻ mới chỉ lấy cho đủ số lượt còn lại.
      if (isTrialRole(role)) {
        if (!anki.trialCards) { anki.message = 'Đang tải lượt học thử, thử lại sau giây lát.'; rerender(); return; }
        await ensureFire(uid, role);
        if (anki.trialDay !== trialDay()) Object.assign(anki, { trialCards: [], trialDay: trialDay() });
        const used = anki.trialCards;
        const limit = trialLimit(role, 'cards');
        const picked = [];
        const allowed = entry => {
          const key = trialCardKey(entry);
          if (!trialAllows([...used, ...picked], key, limit)) return false;
          if (!used.includes(key) && !picked.includes(key)) picked.push(key);
          return true;
        };
        queue.learning = queue.learning.filter(allowed);
        queue.main = queue.main.filter(allowed);
        if (!queue.learning.length && !queue.main.length) { anki.message = trialLimitMessage(role, 'cards'); rerender(); return; }
      }
      // Thông báo hạn mức ngay khi bắt đầu học (hết khi sang thẻ sau).
      const startNotice = isPreviewRole(role) ? GUEST_START_MESSAGE : isTrialRole(role) ? trialStartMessage(role, 'cards', anki.trialCards) : '';
      anki.session = { decks: new Map(decks.map(deck => [deck.id, deck])), queue, current: null, answered: 0, role, cram, editing: false, editError: '', notice: '', seen: new Set() };
      anki.message = '';
      anki.view = presentNext() ? 'study' : 'done';
      anki.session.notice = startNotice;
    } catch {
      anki.message = 'Không tải được thẻ. Kiểm tra mạng rồi thử lại.';
    }
    rerender();
  };
  const saveToggles = toggles => { if (!isReadOnlyRole(role)) localStorage.setItem(TREE_STATE_KEY, JSON.stringify(toggles)); else guestToggles = toggles; };
  const backToTree = () => { anki.view = 'tree'; anki.session = null; anki.message = ''; flush(); rerender(); };
  // "Biết đủ là hạnh phúc": về cây Bộ thẻ, mở sẵn các thư mục chứa bài vừa học, tô sáng và cuộn tới dòng đó (anh dặn 2026-11-25).
  const backToTreeAtNode = () => {
    const nodeId = anki.nodeId;
    const tree = currentTree(role);
    const defaults = defaultOpenIds(tree);
    const toggles = { ...treeToggles(role) };
    for (let id = tree.find(node => node.id === nodeId)?.parentId; id; id = tree.find(node => node.id === id)?.parentId) {
      if (defaults.includes(id)) delete toggles[id]; else toggles[id] = true;
    }
    saveToggles(toggles);
    anki.focusNode = nodeId;
    backToTree();
    root.querySelector(`[data-node-row="${CSS.escape(nodeId)}"]`)?.scrollIntoView({ block: 'center' });
  };
  // Từ màn Thẻ (hoặc Chúc mừng) lùi một bậc về trang Bộ thẻ, không nhảy thẳng ra Phòng học.
  const backToDeck = () => { anki.view = 'overview'; anki.session = null; anki.message = ''; flush(); rerender(); window.scrollTo({ top: 0, behavior: 'instant' }); };

  const resetDeck = async () => {
    anki.menu = false;
    const tree = currentTree(role);
    const node = tree.find(item => item.id === anki.nodeId);
    const deckIds = deckIdsUnder(tree, anki.nodeId);
    const studied = deckIds.reduce((sum, id) => sum + Object.keys(progressForDeck(id)).length, 0);
    if (!studied) { anki.message = 'Bộ thẻ này chưa học câu nào, không cần đặt lại.'; rerender(); return; }
    if (!(await askConfirm(`Học lại từ đầu "${node?.name || 'bộ thẻ này'}"?\n\nTiến độ ${studied} câu đã học trong bộ thẻ sẽ bị xoá, mọi thẻ trở về Mới. Lịch học (số thẻ đã học mỗi ngày) vẫn giữ. Không hoàn tác được.`, { ok: 'Học lại từ đầu' }))) { rerender(); return; }
    const slugsByGroup = {};
    for (const id of deckIds) {
      const meta = anki.index[id];
      if (meta) (slugsByGroup[progressGroupFor(meta.courseId, meta.lecturerId)] ||= []).push(meta.slug);
    }
    anki.message = 'Đang đặt lại…'; rerender();
    try {
      // Bỏ phần chưa kịp lưu của các bộ này, lưu phần còn lại rồi mới xoá, để không ghi đè ngược.
      for (const [group, slugs] of Object.entries(slugsByGroup)) slugs.forEach(slug => { if (anki.pending[group]) delete anki.pending[group][slug]; });
      await flush();
      const { resetProgress } = await store();
      await Promise.all(Object.entries(slugsByGroup).map(([group, slugs]) => resetProgress(uid, group, slugs)));
      for (const [group, slugs] of Object.entries(slugsByGroup)) slugs.forEach(slug => { if (anki.progress[group]) delete anki.progress[group][slug]; });
      // Sang lần học mới: mức câu hỏi về mặc định của lần đó (lần 2 thêm Thông hiểu, lần 3 thêm Vận dụng).
      const prefsAll = anki.levelPrefs || (await store().then(module => module.loadLevelPrefs(uid)).catch(() => ({})));
      anki.levelPrefs = { ...prefsAll };
      for (const id of deckIds) {
        const prefs = { pass: (prefsAll[id]?.pass || 1) + 1, levels: null, levelsPass: null };
        anki.levelPrefs[id] = prefs;
        store().then(module => module.saveLevelPrefs(uid, id, prefs)).catch(() => {});
      }
      anki.message = 'Đã đặt lại. Mọi thẻ trở về Mới, bấm Học ngay để học từ đầu.';
    } catch {
      anki.message = 'Không đặt lại được. Kiểm tra mạng rồi thử lại.';
    }
    rerender();
  };

  // Xem tổng quan: tải các bộ thẻ (Member thấy cả bản mình đã sửa), bỏ thẻ ẩn, mở cửa sổ chỉ xem.
  const showOverview = async (cardId = '') => {
    anki.menu = false;
    const tree = currentTree(role);
    const node = tree.find(item => item.id === anki.nodeId);
    const deckIds = deckIdsUnder(tree, anki.nodeId);
    anki.message = 'Đang mở danh sách thẻ…'; rerender();
    try {
      const module = await store();
      const loaded = (await Promise.all(deckIds.map(id => module.loadDeck(id, anki.index[id]?.version || 0)))).filter(Boolean);
      const decks = await Promise.all(loaded.map(async deck => {
        const cards = canProposeAnki(role) ? applyCardEdits(deck.cards, await module.loadMyCardEdits(uid, deck.id).catch(() => ({}))) : deck.cards;
        return { label: anki.index[deck.id] ? deckLabel(anki.index[deck.id]) : deck.id, cards: cards.filter(card => !card.hidden) };
      }));
      anki.message = ''; rerender();
      const { openDeckOverview } = await import('./anki-overview.js');
      openDeckOverview({ title: node?.name || 'Bộ thẻ', decks, cardId });
    } catch {
      anki.message = 'Không tải được thẻ. Kiểm tra mạng rồi thử lại.'; rerender();
    }
  };
  // Chống gian lận (User, Member): đo từ lúc thẻ hiện đến lúc lật/chọn; 10 thẻ nhanh liên tiếp là 1 lần vi phạm.
  const checkSpeed = current => {
    const session = anki.session;
    if (!session || !anki.uid || !guardsRole(session.role)) return;
    session.fastCounter ||= createFastCounter();
    const { fast, strike } = session.fastCounter.check(Date.now() - current.shownAt);
    current.fast = fast;
    if (!strike) return;
    const uid = anki.uid;
    // Lưu phần đã học trước khi ghi vi phạm: lần thứ 4 là khoá ngay, sau đó máy chủ không nhận tiến độ nữa.
    flush().then(() => recordStrike(uid)).then(async count => {
      if (count === 3) resetFire(uid);
      await showStrikeNotice(count);
      if (count >= 4) location.reload();
    }, () => {});
  };
  const choose = choice => {
    const current = anki.session?.current;
    if (!current || current.revealed || current.resolved.card.type !== 'mcq') return;
    checkSpeed(current);
    current.chosen = choice; current.revealed = true; rerender();
  };

  // Copy · Dịch · Đọc (mọi vai, không tính lượt).
  let readSelection = '';
  const onToolDown = event => {
    // Nhớ phần bôi đen ngay lúc nhấn nút Đọc (Safari/app Mac bỏ bôi đen khi bấm nút).
    if (event.target.closest?.('[data-card-tool="read"]')) readSelection = String(window.getSelection?.() || '').trim();
  };
  const toolNotice = (session, message) => {
    if (anki.session !== session) return;
    session.notice = message;
    rerender();
  };
  const useCardTool = key => {
    const session = anki.session;
    const current = session.current;
    if (key === 'copy') {
      copyToClipboard(cardCopyText(current)).then(ok => toolNotice(session, ok ? 'Đã copy nội dung thẻ.' : 'Trình duyệt chặn copy.'));
      return;
    }
    if (key === 'read') {
      if (anki.speaking) { stopSpeaking(); anki.speaking = false; rerender(); return; }
      if (!canSpeak()) return toolNotice(session, 'Trình duyệt này chưa hỗ trợ đọc to.');
      const words = readSelection || cardSpeechText(current);
      readSelection = '';
      anki.speaking = speak(words, () => { if (anki.speaking) { anki.speaking = false; rerender(); } });
      rerender();
      return;
    }
    if (key === 'translate' || key === 'guide') return toggleAidPart(session, key);
  };
  // Nút Dịch + Hướng dẫn chỉ ĐỌC bản LÀM SẴN của thẻ (anh chốt 2026-11-17): bản dịch, gợi ý từng lựa chọn và hướng dẫn có đáp án
  // được soạn MỘT LẦN lúc soạn thẻ (Claude, nạp bằng sao-luu/tools/nap-lam-san.mjs) hoặc bằng nút "Làm sẵn cho cả bộ" (Admin),
  // lưu ở cardAids. Người học không gọi AI. Thứ tự: nhớ trong phiên → bản đã lưu (1 lượt đọc). Thẻ đã sửa thì bản cũ không dùng.
  // Chưa có bản làm sẵn: thẻ tiếng Anh vẫn dịch bằng Google (miễn phí) như trước; thẻ tiếng Việt không dịch; hướng dẫn báo chưa có.
  const ensureAid = (session, current) => {
    const guide = current.guide = current.guide || {};
    const { card, reverse = false } = current.resolved;
    guide.lang = cardLanguage(card, reverse);
    if (guide.view || guide.loading || guide.missing || guide.error) return maybeTranslate(session, current);
    const key = aidDocId(current.deckId, card.id, reverse);
    Object.assign(guide, { loading: true, error: '', missing: false });
    (async () => {
      let aid = aidCache.get(key);
      if (!aidFits(aid, card, reverse)) aid = await fetchAid(current.deckId, card.id, reverse).catch(() => null);
      if (aidFits(aid, card, reverse)) { aidCache.set(key, aid); guide.view = aidView(aid, card); }
      else guide.missing = true;
    })().catch(error => { console.warn('Làm sẵn thẻ', error); guide.error = guideErrorMessage(error); })
      .finally(() => {
        guide.loading = false;
        if (anki.session === session && session.current === current) rerender();
      });
  };
  // Thẻ tiếng Anh chưa có bản soạn sẵn mà đang bật Dịch: dịch bằng Google (một lần cho mỗi thẻ, lỗi thì chờ anh bấm Thử lại).
  const maybeTranslate = (session, current) => {
    const guide = current.guide;
    if (anki.showTranslate && !guide.view && !guide.loading && guide.lang === 'en' && !guide.translation && !guide.translating && !guide.translateError) loadTranslation(session, current);
  };
  // Dịch thẻ tiếng Anh bằng Google, Google tạm chặn thì dự phòng MyMemory (card-tools.js). force: anh bấm Thử lại thì hỏi lại Google ngay.
  const loadTranslation = (session, current, { force = false } = {}) => {
    const guide = current.guide = current.guide || {};
    Object.assign(guide, { translating: true, translateError: '', translation: null });
    if (force) rerender();
    translateCard(current.resolved.card, { forceGoogle: force }).then(result => { guide.translation = result; }, error => { console.warn('Dịch thẻ', error); guide.translateError = error?.name === 'TranslateError' ? error.message : `Chưa dịch được (${error?.message || error}).`; })
      .then(() => { guide.translating = false; if (anki.session === session && session.current === current) rerender(); });
  };
  // Nút Dịch (mọi vai) và nút Hướng dẫn (Member+) là công tắc bật/tắt, hiện ngay trên thẻ; sang câu hỏi mới thì tự tắt (presentNext).
  const toggleAidPart = (session, part) => {
    if (part === 'guide' && !canUseGuide(session.role)) return;
    const flag = part === 'guide' ? 'showGuide' : 'showTranslate';
    anki[flag] = !anki[flag];
    rerender();
  };
  syncAids = () => {
    const session = anki.session;
    const current = session?.current;
    if (anki.view !== 'study' || !current || session.editing || current.resolved.card.type === 'occlusion') return;
    if (anki.showTranslate || (anki.showGuide && canUseGuide(session.role))) ensureAid(session, current);
  };
  const reveal = () => { const current = anki.session?.current; if (current && !current.revealed) { checkSpeed(current); current.revealed = true; rerender(); } };

  // Sửa thẻ đang học: Admin/Mod lưu thẳng vào bộ thẻ; Member lưu bản riêng và gửi đề xuất.
  const saveCardEdit = async () => {
    const session = anki.session; const current = session?.current;
    const form = root.querySelector('[data-card-form]');
    if (!current || !form) return;
    const base = current.resolved.card;
    const card = applyCardFields(base, Object.fromEntries(new FormData(form)));
    const problem = validateCard(card);
    if (problem) { session.editError = problem; rerender(); return; }
    root.querySelectorAll('[data-card-save], [data-card-cancel]').forEach(button => { button.disabled = true; });
    try {
      const module = await store();
      if (canEditAnki(role)) await module.saveDeckCard(current.deckId, card, uid);
      else {
        const original = (await module.loadDeck(current.deckId, anki.index[current.deckId]?.version || 0))?.cards.find(item => item.id === base.id) || base;
        await module.proposeCardEdit({ uid, name: account?.displayName || account?.name || account?.email || '', deckId: current.deckId, base: original, card });
      }
      const deck = session.decks.get(current.deckId);
      deck.cards = deck.cards.map(item => (item.id === card.id ? card : item));
      current.resolved = resolveItem(deck.cards, current.itemId) || current.resolved;
      Object.assign(session, { editing: false, editError: '', notice: canEditAnki(role) ? 'Đã lưu thẻ.' : 'Đã lưu bản của anh và báo Admin, Mod xem xét.' });
    } catch (error) {
      session.editError = error?.message || 'Không lưu được, thử lại sau.';
    }
    rerender();
  };
  // Ẩn / Xoá thẻ đang học (card-hiding.js): thẻ rời bộ thẻ của người học ngay, sang thẻ tiếp theo; lưu chạy nền.
  const dropCurrentCard = (session, deckId, cardId, notice) => {
    session.queue = dropCardFromQueue(session.queue, deckId, cardId);
    session.undo = (session.undo || []).filter(step => !(step.current.deckId === deckId && cardIdOf(step.current.itemId) === cardId))
      .map(step => ({ ...step, queue: dropCardFromQueue(step.queue, deckId, cardId) }));
    if (!presentNext()) { anki.view = 'done'; flush(); }
    else session.notice = notice;
    rerender();
  };
  const markHidden = (deckId, cardId, kind) => {
    const cards = { ...(anki.myHidden?.[deckId] || {}) };
    if (kind) cards[cardId] = kind; else delete cards[cardId];
    anki.myHidden = { ...(anki.myHidden || {}), [deckId]: cards };
  };
  const hideCurrentCard = () => {
    const session = anki.session; const current = session?.current;
    if (!current || session.editing || !canHideCards(role)) return;
    const { deckId } = current; const cardId = current.resolved.card.id;
    markHidden(deckId, cardId, 'hidden');
    store().then(module => module.setHiddenCard(uid, deckId, cardId, 'hidden')).catch(() => {
      markHidden(deckId, cardId, '');
      if (anki.session === session) { session.notice = 'Không lưu được thẻ ẩn, kiểm tra mạng rồi thử lại.'; rerender(); }
    });
    dropCurrentCard(session, deckId, cardId, 'Đã ẩn thẻ khỏi bộ thẻ của anh. Muốn hiện lại: Cài đặt bộ thẻ › Hiện lại thẻ đã ẩn.');
  };
  // Xoá không hỏi lại (anh dặn 2026-12-14): nút ẩn nào cũng phải bấm 2 lần mới chạy, chỉ báo một dòng nhỏ dưới cùng.
  const deleteCurrentCard = () => {
    const session = anki.session; const current = session?.current;
    if (!current || session.editing || !canDeleteCards(role)) return;
    const { deckId } = current; const card = current.resolved.card;
    const editor = canEditAnki(role);
    if (!editor) markHidden(deckId, card.id, 'deleted');
    const failed = error => {
      if (!editor) markHidden(deckId, card.id, '');
      if (anki.session === session) { session.notice = error?.message || 'Không xoá được thẻ, thử lại sau.'; rerender(); }
    };
    store().then(async module => {
      if (editor) {
        await module.removeDeckCard(deckId, card.id, uid);
        const deck = session.decks.get(deckId);
        if (deck) deck.cards = deck.cards.map(item => (item.id === card.id ? { ...item, hidden: true } : item));
      } else {
        const original = (await module.loadDeck(deckId, anki.index[deckId]?.version || 0))?.cards.find(item => item.id === card.id) || card;
        await module.requestCardDelete({ uid, name: account?.displayName || account?.name || account?.email || '', deckId, card: original });
      }
    }).catch(failed);
    dropCurrentCard(session, deckId, card.id, editor ? 'Đã xoá thẻ khỏi bộ thẻ chung.' : 'Đã xoá thẻ khỏi bộ thẻ của anh và gửi yêu cầu cho Admin, Mod.');
  };
  // Cài đặt bộ thẻ › Hiện lại thẻ đã ẩn: mọi thẻ anh bấm Ẩn trong bộ (thẻ đã Xoá thì không).
  const unhideDeck = () => {
    anki.menu = false;
    const deckIds = deckIdsUnder(currentTree(role), anki.nodeId);
    const changes = deckIds.flatMap(deckId => Object.entries(anki.myHidden?.[deckId] || {}).filter(([, kind]) => kind === 'hidden').map(([cardId]) => [deckId, cardId]));
    changes.forEach(([deckId, cardId]) => markHidden(deckId, cardId, ''));
    anki.message = changes.length ? `Đã hiện lại ${changes.length} thẻ.` : '';
    rerender();
    store().then(module => Promise.all(changes.map(([deckId, cardId]) => module.setHiddenCard(uid, deckId, cardId, '')))).catch(() => {
      changes.forEach(([deckId, cardId]) => markHidden(deckId, cardId, 'hidden'));
      anki.message = 'Không hiện lại được, kiểm tra mạng rồi thử lại.';
      rerender();
    });
  };
  // Nút ẩn (.study-peek) bấm 2 lần (anh dặn 2026-12-14, tránh bấm nhầm): lần 1 hiện nút + đánh dấu "chờ xác nhận", lần 2 mới chạy.
  //   Máy tính: rê chuột chỉ để thấy nút, vẫn phải bấm 2 lần. Bấm chỗ khác hoặc sau 4 giây thì bỏ đánh dấu.
  let armTimer = 0;
  const disarm = () => { clearTimeout(armTimer); root.querySelectorAll('.is-armed').forEach(button => { button.classList.remove('is-armed'); if (button.dataset.tipBefore !== undefined) { button.dataset.tip = button.dataset.tipBefore; delete button.dataset.tipBefore; } }); };
  const armFirst = (event, target) => {
    const button = target.closest('.study-peek button, button.study-peek');
    if (!button || button.disabled) { disarm(); return false; }
    if (button.classList.contains('is-armed')) { disarm(); return false; }
    disarm();
    button.closest('.study-peek')?.classList.add('is-peeked');
    button.classList.add('is-armed');
    button.dataset.tipBefore = button.dataset.tip || '';
    button.dataset.tip = 'Bấm lần nữa để xác nhận';
    armTimer = setTimeout(disarm, 4000);
    event.preventDefault();
    return true;
  };

  // Bấm Đồng ý/Từ chối: thẻ đề xuất thu gọn và biến mất ngay, không chờ Firebase; việc lưu chạy nền theo hàng đợi
  // (các lần duyệt cùng bộ thẻ không tranh nhau giao dịch). Lỗi thì đề xuất hiện lại kèm thông báo.
  const reviewCard = (id, approve, button) => {
    const proposal = anki.proposals.find(item => item.id === id);
    if (!proposal || anki.reviewing.has(id)) return;
    anki.reviewing.add(id);
    removeProposalItem(button.closest('.proposal-item'));
    reviewQueue = reviewQueue.then(async () => {
      try { await (await store()).reviewProposal(proposal, approve, uid); } catch (error) {
        anki.reviewing.delete(id);
        if (anki.view === 'tree') rerender();
        window.alert(error?.message || 'Không duyệt được đề xuất.');
      }
    });
  };
  const removeProposalItem = item => {
    const section = item?.closest('.study-proposals');
    if (!section) return;
    const left = visibleProposals().length;
    const title = section.querySelector('#proposals-title');
    if (title) title.textContent = `Đề xuất sửa, xoá thẻ (${left})`;
    const done = () => { if (!item.isConnected) return; if (left) item.remove(); else section.remove(); };
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return done();
    item.style.height = `${item.offsetHeight}px`;
    item.classList.add('is-leaving');
    requestAnimationFrame(() => { item.style.height = '0px'; });
    setTimeout(done, 260);
  };

  const onClick = event => {
    const target = event.target;
    if (anki.view === 'study' && armFirst(event, target)) return;
    if (target.closest('[data-study-bulb]')) {
      anki.bulb = !anki.bulb;
      try { localStorage.setItem(BULB_KEY, anki.bulb ? '1' : '0'); } catch { /* bỏ qua */ }
      rerender();
      return;
    }
    if (target.closest('[data-card-hide]')) return hideCurrentCard();
    if (target.closest('[data-card-delete]')) return deleteCurrentCard();
    if (target.closest('[data-deck-unhide]')) return unhideDeck();
    const gearButton = target.closest('[data-flag-gear]');
    if (gearButton) { anki.flagMenu = anki.flagMenu === gearButton.dataset.flagGear ? '' : gearButton.dataset.flagGear; rerender(); return; }
    const flagButton = target.closest('[data-flag-toggle]');
    if (flagButton) {
      if (role !== 'admin' || flagButton.disabled) return;
      const before = anki.flags;
      anki.flags = toggleFlag(before, flagButton.dataset.flagNode, flagButton.dataset.flagToggle);
      // Ẩn thì dòng chuyển xuống mục "Đã ẩn": đóng menu cho gọn.
      if (flagButton.dataset.flagToggle === 'hidden') anki.flagMenu = '';
      rerender();
      store().then(module => module.saveDeckFlags(anki.flags, uid)).catch(error => { anki.flags = before; rerender(); window.alert(error?.message || 'Không lưu được, thử lại sau.'); });
      return;
    }
    const tagButton = target.closest('[data-tag-set]');
    if (tagButton) {
      if (!canEditAnki(role)) return;
      const { tagDeck, tagSet } = tagButton.dataset;
      if ((deckTag(anki.tags, tagDeck)?.key || '') === tagSet) return;
      const before = anki.tags;
      anki.tags = setDeckTag(before, tagDeck, tagSet);
      rerender();
      store().then(module => module.saveDeckTag(tagDeck, tagSet, uid)).catch(error => { anki.tags = before; rerender(); window.alert(error?.message || 'Không lưu được, thử lại sau.'); });
      return;
    }
    if (anki.flagMenu && !target.closest('[data-flag-menu]')) { anki.flagMenu = ''; rerender(); }
    if (target.closest('[data-study-menu]')) { anki.menu = !anki.menu; rerender(); return; }
    // Bấm ra ngoài thì đóng menu cài đặt.
    if (anki.menu && !target.closest('[data-study-settings]')) { anki.menu = false; rerender(); }
    const toggle = target.closest('[data-tree-toggle]');
    if (toggle) {
      const tree = currentTree(role);
      const id = toggle.dataset.treeToggle;
      const toggles = { ...treeToggles(role) };
      const open = !treeOpenIds(tree, toggles).has(id);
      // Trở về đúng mặc định thì bỏ ghi nhớ.
      if (defaultOpenIds(tree).includes(id) === open) delete toggles[id];
      else toggles[id] = open;
      saveToggles(toggles);
      rerender();
      return;
    }
    const open = target.closest('[data-open-node]');
    if (open) return openNode(open.dataset.openNode);
    if (target.closest('[data-study-back]')) return backToTree();
    if (target.closest('[data-study-deck]')) return backToDeck();
    if (target.closest('[data-deck-reset]')) return resetDeck();
    if (target.closest('[data-deck-overview-open]')) return showOverview();
    if (target.closest('[data-study-start]')) return startSession();
    if (target.closest('[data-study-level]')) return toggleLevel(target.closest('[data-study-level]').dataset.studyLevel);
    if (target.closest('[data-study-again]')) return startSession(true);
    if (target.closest('[data-study-library]')) return backToTreeAtNode();
    if (target.closest('[data-card-edit]')) { anki.session.current.guide = null; Object.assign(anki.session, { editing: true, editError: '', notice: '' }); rerender(); root.querySelector('[data-card-form] textarea, [data-card-form] input')?.focus(); return; }
    if (target.closest('[data-card-cancel]')) { Object.assign(anki.session, { editing: false, editError: '' }); rerender(); return; }
    if (target.closest('[data-card-save]')) return saveCardEdit();
    const removeImage = target.closest('[data-edit-image-remove]');
    if (removeImage) { setEditImage(removeImage.dataset.editImageRemove, ''); return; }
    const review = target.closest('[data-proposal-approve], [data-proposal-reject]');
    if (review) return reviewCard(review.dataset.proposalApprove || review.dataset.proposalReject, Boolean(review.dataset.proposalApprove), review);
    if (target.closest('[data-guide-retry]') && anki.session?.current?.guide) { Object.assign(anki.session.current.guide, { error: '', missing: false }); return ensureAid(anki.session, anki.session.current); }
    if (target.closest('[data-translate-retry]') && anki.session?.current?.guide) return loadTranslation(anki.session, anki.session.current, { force: true });
    if (target.closest('[data-card-guide]')) return;
    const tool = target.closest('[data-card-tool]');
    if (tool && anki.session?.current) return useCardTool(tool.dataset.cardTool);
    const aiButton = target.closest('[data-ai-ask]');
    if (aiButton && anki.session?.current) {
      const session = anki.session;
      // Guest: báo hạn chế. User: 10 lần mỗi ngày (cùng thẻ + cùng AI hỏi lại không tính).
      if (isPreviewRole(session.role)) { session.notice = GUEST_AI_MESSAGE; rerender(); return; }
      const current = session.current;
      aiAt = Date.now();
      useTrial(anki.trialUid, session.role, 'ai', `${current.deckId}:${current.itemId}:${aiButton.dataset.aiAsk}`).catch(() => '').then(limited => {
        if (limited) { if (anki.session === session) { session.notice = limited; rerender(); } return null; }
        return askAi(aiButton.dataset.aiAsk, current);
      }).then(notice => {
        if (anki.session !== session || !notice) return;
        session.notice = notice;
        rerender();
      });
      return;
    }
    if (target.closest('[data-study-reveal]')) return reveal();
    const choice = target.closest('[data-mcq-choice]');
    if (choice && String(window.getSelection?.() || '').trim() && choice.contains(window.getSelection().anchorNode)) return;
    if (choice && !anki.session?.current?.revealed) return choose(Number(choice.dataset.mcqChoice));
    // Chạm nhanh thẻ trắc nghiệm: vùng ý chọn / khoảng trống dưới thẻ (mcqTapAction).
    const tapCurrent = anki.session?.current;
    if (anki.view === 'study' && tapCurrent && !anki.session.editing && tapCurrent.resolved.card.type === 'mcq' && !String(window.getSelection?.() || '').trim()) {
      const zone = target.closest('.study-choices') ? 'choices'
        : target.matches?.('.study-card-screen, .study-card.is-mcq, .study-card-footer, .study-footer-row') ? 'gap' : '';
      const action = zone && mcqTapAction({ revealed: tapCurrent.revealed, chosen: tapCurrent.chosen, correct: tapCurrent.resolved.card.correct }, zone);
      if (action === 'reveal') return reveal();
      if (action) { answer(action); rerender(); return; }
    }
    const rate = target.closest('[data-study-rate]');
    if (rate) { answer(Number(rate.dataset.studyRate)); rerender(); }
  };
  const onKey = event => {
    if (anki.menu && event.key === 'Escape') { anki.menu = false; rerender(); return; }
    if (anki.view !== 'study' || !anki.session?.current) return;
    if (event.target.closest?.('input, textarea, select') || event.metaKey || event.ctrlKey || event.altKey) return;
    if (anki.session.editing) return;
    const current = anki.session.current;
    // Mũi tên: → = Space, ↓ = Lại (1), ↑ = Dễ (4), ← = quay lại thẻ vừa chấm.
    const key = { arrowright: ' ', arrowdown: '1', arrowup: '4' }[event.key.toLowerCase()] ?? event.key.toLowerCase();
    if (key === 'arrowleft') { event.preventDefault(); if (undoAnswer()) rerender(); return; }
    if (!current.revealed) {
      if (key === ' ' || key === 'enter') { event.preventDefault(); reveal(); }
      return;
    }
    if (/^[1-4]$/.test(key)) { event.preventDefault(); answer(Number(key)); rerender(); return; }
    if (key === ' ' || key === 'enter') {
      event.preventDefault();
      // Space / Enter = Được.
      answer(3);
      rerender();
    }
  };
  const onHide = () => { comeBack(); syncClock(); if (document.visibilityState === 'hidden') flush(); };
  // ---------- Giờ ngồi học ----------
  const timer = uid && !isPreviewRole(role) ? createStudyTime({ uid }) : null;
  let counting = false;
  let saving = false;
  let retryAt = 0;
  let lastActivity = 0;
  let lastPoint = '';
  let fireCheckAt = 0;
  // Nút AI: rời trang trong 10 giây sau khi bấm thì coi là sang trang AI (away).
  let aiAt = 0;
  let away = false;
  const leftForAi = now => { if (!away && counting && now - aiAt <= 10_000) { timer.leaveForAi(now); away = true; } return away; };
  const comeBack = () => { if (!away || document.visibilityState !== 'visible') return; away = false; timer.activity(Date.now()); lastActivity = Date.now(); syncClock(); };
  const saveTime = async (force = false) => {
    const days = timer.unsaved();
    if (saving || !Object.keys(days).length) return;
    saving = true;
    try {
      await (await store()).saveStudyTime(uid, days); timer.markSaved(days, Date.now());
      import('./study-proof.js').then(module => module.syncStudyProof(uid, { force })).catch(() => {});
    }
    catch { retryAt = Date.now() + 60_000; /* mạng lỗi: số vẫn nằm trên máy, lần sau ghi lại */ }
    finally { saving = false; }
  };
  const stopClock = () => { if (counting) { timer.stop(Date.now()); counting = false; away = false; } };
  if (timer) syncClock = () => {
    const now = Date.now();
    const cardOpen = active && anki.view === 'study' && Boolean(anki.session?.current);
    const onCard = cardOpen && document.visibilityState === 'visible';
    if (onCard && !counting) { timer.activity(now); counting = true; lastActivity = now; }
    if (!onCard && !(cardOpen && leftForAi(now))) stopClock();
    const clock = root.querySelector('[data-study-clock]');
    if (clock) {
      // Máy khác của cùng tài khoản: số đã lưu lúc mở Phòng học.
      const others = Object.entries(anki.activity?.[dayOf(now)]?.room || {}).reduce((sum, [device, seconds]) => sum + (device === timer.device() ? 0 : Number(seconds) || 0), 0);
      const paused = timer.paused(now);
      clock.hidden = false;
      clock.classList.toggle('is-paused', paused);
      clock.textContent = `${paused ? '‖ ' : ''}${clockText(timer.todayMs(now) + others * 1000)}`;
    }
    if (timer.saveDue(now) && now >= retryAt) saveTime();
    // Giữ lửa: vừa đạt 20 thẻ + 5 phút thì lửa sáng lên ngay (mỗi 5 giây kiểm một lần).
    if (showsFire(role) && now - fireCheckAt >= 5000) { fireCheckAt = now; noteFireToday(uid, withLocalTime(uid, activityData(), now)[dayOf(now)]); }
  };
  const onActivity = event => {
    // Chuột đứng yên mà trang đổi bên dưới thì trình duyệt vẫn báo di chuột: bỏ qua.
    if (event.type === 'pointermove') { const point = `${event.screenX},${event.screenY}`; if (point === lastPoint) return; lastPoint = point; }
    const now = Date.now();
    // Đang ở trang AI mà chuột chỉ lướt qua cửa sổ học: chưa phải quay lại.
    if (!counting || (away && !document.hasFocus()) || now - lastActivity < 1000) return;
    away = false;
    lastActivity = now;
    timer.activity(now);
  };
  const ACTIVITY_EVENTS = ['pointerdown', 'pointermove', 'touchmove', 'wheel', 'keydown'];
  const onBlur = () => { if (timer) leftForAi(Date.now()); };
  const onFocus = () => { if (timer) comeBack(); };
  const onLeave = () => { if (!timer) return; stopClock(); saveTime(true); };
  const clockInterval = timer ? setInterval(() => syncClock(), 1000) : 0;
  if (timer) ACTIVITY_EVENTS.forEach(type => document.addEventListener(type, onActivity, { capture: true, passive: true }));
  const onHeatHover = event => {
    const tip = root.querySelector('[data-heat-tip]');
    if (!tip) return;
    const cell = event.target.closest?.('.study-heat-cell, .study-heat-swatch');
    if (!cell) { tip.hidden = true; return; }
    const panel = tip.parentElement.getBoundingClientRect();
    const box = cell.getBoundingClientRect();
    tip.textContent = cell.dataset.tip;
    tip.hidden = false;
    // Tên cấp dài ("Trung học phổ thông"): giữ khung gợi ý trong khung lịch, không tràn ra mép màn hình.
    const half = tip.offsetWidth / 2;
    const center = box.left + box.width / 2 - panel.left;
    tip.style.left = `${Math.min(Math.max(center, half), panel.width - half)}px`;
    tip.style.top = `${box.top - panel.top}px`;
  };
  root.addEventListener('mouseover', onHeatHover);
  // Điện thoại: chạm vào ô cũng hiện gợi ý.
  root.addEventListener('pointerdown', onHeatHover);
  root.addEventListener('click', onClick);
  // Mở / thu khung hướng dẫn: nhớ cho thẻ đang học (vẽ lại thẻ vẫn giữ), đổi chữ gợi ý.
  root.addEventListener('toggle', event => {
    const fold = event.target;
    if (!fold.matches?.('[data-explain-fold]') || !anki.session?.current) return;
    anki.session.current.explainOpen = fold.open;
    const hint = fold.querySelector('.study-explain-hint');
    if (hint) hint.textContent = fold.open ? 'Hướng dẫn' : 'Hướng dẫn (bấm để mở)';
  }, true);
  root.addEventListener('pointerdown', onToolDown, true);
  // Dán ảnh vào ô Câu hỏi / Giải thích khi Sửa thẻ: nén (≤ ~200 KB) rồi lưu vào ankiImages, thẻ chỉ giữ mã ảnh.
  const setEditImage = (name, id, status = '') => {
    const box = root.querySelector(`[data-card-form] [data-edit-image="${name}"]`);
    if (!box) return;
    box.querySelector('input[type="hidden"]').value = id;
    box.querySelectorAll('img, [data-edit-image-remove], .anki-image-missing').forEach(node => node.remove());
    if (id) box.insertAdjacentHTML('afterbegin', `${imageTag(id, 'Ảnh đã dán')}<button type="button" class="text-btn" data-edit-image-remove="${name}">Bỏ ảnh</button>`);
    box.querySelector('[data-edit-image-status]').textContent = status;
    hydrateImages(box);
  };
  const onPaste = async event => {
    const session = anki.session; const current = session?.current;
    const field = event.target.closest?.('[data-card-form] textarea');
    if (!session?.editing || !current || !field) return;
    const form = root.querySelector('[data-card-form]');
    const name = pasteImageTarget(pasteImageSlots(current.resolved.card.type, field.name), slot => form?.elements[slot]?.value);
    const file = name && clipboardImageFile(event.clipboardData);
    if (!file) return;
    event.preventDefault();
    const box = root.querySelector(`[data-card-form] [data-edit-image="${name}"]`);
    const status = box?.querySelector('[data-edit-image-status]');
    if (!canPasteImage(session.role)) { if (status) status.textContent = 'Tài khoản này chưa dán ảnh vào thẻ được.'; return; }
    const save = root.querySelector('[data-card-save]');
    try {
      if (save) save.disabled = true;
      if (status) status.textContent = 'Đang nén ảnh…';
      const compressed = await compressImage(file);
      if (status) status.textContent = `Đang tải ảnh lên (${Math.round(compressed.dataUrl.length * 0.75 / 1024)} KB)…`;
      const id = await (await store()).uploadImage(compressed, current.deckId, uid);
      if (anki.session === session && session.editing) setEditImage(name, id, canEditAnki(session.role) ? 'Đã dán ảnh. Bấm Lưu để giữ.' : 'Đã dán ảnh. Bấm "Lưu và báo admin" để gửi duyệt.');
    } catch (error) {
      const message = String(error?.message || '');
      if (status) status.textContent = /^(Ảnh|Chỉ|Không đọc)/.test(message) ? message : 'Không tải được ảnh. Thử lại.';
    } finally {
      if (save?.isConnected) save.disabled = false;
    }
  };
  root.addEventListener('paste', onPaste);
  const detachRich = attachRichFields(root);
  document.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('pagehide', flush);
  window.addEventListener('pagehide', onLeave);
  window.addEventListener('blur', onBlur);
  window.addEventListener('focus', onFocus);
  syncClock();
  hydrateImages(root);
  // Quay lại Phòng học khi Dịch/Hướng dẫn đang bật: nạp bản soạn sẵn cho thẻ đang hiện.
  syncAids();
  return () => {
    active = false;
    root.removeEventListener('mouseover', onHeatHover);
    root.removeEventListener('pointerdown', onHeatHover);
    root.removeEventListener('click', onClick);
    root.removeEventListener('pointerdown', onToolDown, true);
    stopSpeaking();
    anki.speaking = false;
    detachRich();
    root.removeEventListener('paste', onPaste);
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('pagehide', flush);
    window.removeEventListener('pagehide', onLeave);
    window.removeEventListener('blur', onBlur);
    window.removeEventListener('focus', onFocus);
    ACTIVITY_EVENTS.forEach(type => document.removeEventListener(type, onActivity, { capture: true }));
    clearInterval(clockInterval);
    onLeave();
    stops.forEach(stop => stop?.());
    flush();
  };
}
