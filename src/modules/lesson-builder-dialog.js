// Hộp thoại Soạn bài (Admin, app Mac): chuỗi 3 bước Nội dung → Chuẩn hoá → Bộ câu hỏi (0.6.77 bỏ hẳn bước Tổng quan).
// Mỗi bước là một file md trong kho Obsidian; file thấy được "<bài>.md" và Google Docs của bài là bản Chuẩn hoá.
// Nút "Soạn bài" chạy các bước còn thiếu tới Chuẩn hoá; nút Slide mở slide của bài.
// Bộ câu hỏi: trang chia 2. Trái là bài Chuẩn hoá: nút "Tạo câu hỏi" soạn cả bài, hoặc bôi đen một đoạn, nút Tạo câu hỏi hiện ngay dưới vùng chọn,
// bấm là Claude soạn câu trắc nghiệm (không tạo thẻ lật), đủ phủ hết các ý, kèm hướng dẫn; đoạn đó mờ đi.
// Phải chỉ có câu hỏi: trên cùng là nút "+ Thẻ lật", "+ Thẻ trắc nghiệm" để anh tự thêm thẻ trống và tự soạn; anh sửa rồi Lưu từng câu vào Phòng học.
import { escapeHtml } from './access-policy.js';
import { inlineHtml, rawText, markdownHtml, mdFromEdit, formatLine, indentUnit, bulletMark, enterItem, enterEmptyItem, goneSpanLines, hasMath, hasMarkdown, explainMd, backspaceAt, deleteForwardAt, joinLines, cellMd, tableEdit, insertTable } from './md-view.js';
import { icon } from '../components/icons.js';
import { askConfirm } from './ask-confirm.js';
import { LEVELS, cardLabel, setLabelLevel, explainParts, composeExplain, mathText, imageTag, hydrateImages } from './anki-view.js';
import { normalizeCard, validateCard, CARD_TYPE_LABELS, searchCards, moveCard } from './anki-cards.js';
import { openDeckHistory } from './deck-tools.js';
import { loadDeckForEdit, loadDeckTags, moveDeck, saveCardAids, saveDeck, saveDeckTag } from './anki-store.js';
import { cacheDelete, cacheGet, cacheSave } from './anki-cache.js';
import { DECK_TAGS, deckTag } from './deck-flags.js';
import { deckIdFor } from './anki-cards.js';
import { updateDriveLinks } from './cloud-store.js';
import { semesterFolder } from './obsidian-vault.js';
import { MODELS, NORMALIZE_SKILL, STAGES, OUTLINE_FILES, oldOverviewFile, overviewMoves, redoMoves, lessonDocKeyOf, AUTO_STAGES, QUESTION_SOURCES, wholeLessonLines, stageIndex, stageModel, stageFile, oldStageFile, flashcardFile, oldFlashcardFile, stampTime, docHtml, driveFolderId, googleDocId, docEditUrl, DOC_FORMAT, rememberDeckFile, modelFor, stripFence, extractMarkdown, lessonFolder, normalizePrompt, splitPractice, practiceCards, quizPassages, isQuizLesson, practiceTitle, practiceSlug, plainCard, sourceLines, questionsPrompt, parseQuestions, shuffleChoices, questionAid, liveKeys, questionsSection, addQuestionsSection, MANUAL_PASSAGE, blankQuestion, fillQuestionPrompt, parseFill, DEFAULT_QUESTION_RULES, QUESTION_FORMAT, flipQuestionsPrompt, splitChapters, splitParts, bareLessonName, renameMoves, partPassage, partText, oldLessonFolder, midLessonFolder, lessonDocTitle, lessonFiles, hasContent, contentMark, normalizeStale, lessonCleanup, WORK_ROOT, QUESTION_DRAFT_FILE, draftFileText, draftFileData, deckFile, cardsFromMarkdown, cardsToMarkdown, flipCardsForVault, mergeFlipCards } from './lesson-builder.js';
import { driveFindDoc, driveSaveDoc, driveTrashDoc, vaultRemove, lessonClaude, lessonImportFile, lessonPasteText, openDriveFile, openLink, vaultCheck, vaultOpen, vaultPath, vaultPrune, vaultRead, vaultRename, vaultWrite } from './tauri-app.js';

// Model chọn riêng cho từng bước, nhớ trên máy này. Mặc định: Chuẩn hoá Opus, Bộ câu hỏi Sonnet (khoá v2 để bỏ lựa chọn cũ).
const MODEL_KEY = stageId => `myhome-lesson-model-v2-${stageId}`;
const readModel = stageId => { try { return stageModel(stageId, localStorage.getItem(MODEL_KEY(stageId))); } catch { return stageModel(stageId); } };
const writeModel = (stageId, id) => { try { localStorage.setItem(MODEL_KEY(stageId), id); } catch { /* bỏ qua */ } };
// Link Google Docs của từng bước, nhớ trên máy này (mất thì app tìm lại trên Drive theo mã của bước).
const DOCS_KEY = folder => `myhome-lesson-docs:${folder}`;
const readDocs = folder => { try { return JSON.parse(localStorage.getItem(DOCS_KEY(folder)) || '{}') || {}; } catch { return {}; } };
// Thời gian chạy của từng bước (lần gần nhất), nhớ trên máy này để hiện dưới mỗi bước.
const TIMES_KEY = folder => `myhome-lesson-times:${folder}`;
const readTimes = folder => { try { return JSON.parse(localStorage.getItem(TIMES_KEY(folder)) || '{}') || {}; } catch { return {}; } };
const saveTimes = (folder, times) => { try { localStorage.setItem(TIMES_KEY(folder), JSON.stringify(times)); } catch { /* bỏ qua */ } };
// Dấu Nội dung lúc Chuẩn hoá gần nhất (0.6.90), nhớ trên máy này: Nội dung sửa sau đó thì Soạn bài chuẩn hoá lại.
const MARK_KEY = folder => `myhome-lesson-normalized-from:${folder}`;
const readMark = folder => { try { return localStorage.getItem(MARK_KEY(folder)) || ''; } catch { return ''; } };
const saveMark = (folder, mark) => { try { localStorage.setItem(MARK_KEY(folder), mark); } catch { /* bỏ qua */ } };
const saveDocs = (folder, docs) => { try { localStorage.setItem(DOCS_KEY(folder), JSON.stringify(docs)); } catch { /* bỏ qua */ } };
// Bộ câu hỏi đang soạn dở (các đoạn đã chọn, câu hỏi chưa lưu), nhớ trên máy này để đóng mở lại không mất.
const QA_KEY = folder => `myhome-lesson-questions:${folder}`;
// 0.6.93: nhớ tên bài lần mở trước của mỗi bộ thẻ (mã bộ thẻ không đổi khi đổi tên bài) để biết tên vừa đổi.
const PLACE_KEY = deckId => `myhome-lesson-place:${deckId}`;
const readPlace = deckId => { try { return deckId ? localStorage.getItem(PLACE_KEY(deckId)) || '' : ''; } catch { return ''; } };
const savePlace = (deckId, name) => { try { if (deckId) localStorage.setItem(PLACE_KEY(deckId), name); } catch { /* bỏ qua */ } };
// Chuyển dữ liệu nhớ trên máy (Docs, thời gian, bộ câu hỏi soạn dở, dấu Chuẩn hoá) từ mã tên cũ sang mã tên mới; mã mới đã có thì giữ.
//   Docs giữ đúng Google Docs cũ (mã Docs cũ lưu kèm), lần lưu tới tự đổi tên Docs theo tên bài mới.
function moveLocal(oldKey, newKey) {
  if (!oldKey || oldKey === newKey) return;
  for (const make of [DOCS_KEY, TIMES_KEY, QA_KEY, MARK_KEY]) {
    try {
      let value = localStorage.getItem(make(oldKey));
      if (value === null || localStorage.getItem(make(newKey)) !== null) continue;
      if (make === DOCS_KEY) { const docs = JSON.parse(value || '{}') || {}; docs.docKey = docs.docKey || lessonDocKeyOf(oldKey); value = JSON.stringify(docs); }
      localStorage.setItem(make(newKey), value);
      localStorage.removeItem(make(oldKey));
    } catch { /* bỏ qua */ }
  }
}
// 0.7.50: bộ câu hỏi soạn dở lưu trong IndexedDB (kho lớn) thay vì localStorage. localStorage chỉ 5 MB cho cả app, đầy rồi thì
//   câu mới tạo không ghi xuống máy được mà không báo, đóng Soạn bài là mất (bài Lượng giá chủ quan 2026-12-30). Bản cũ trong
//   localStorage chuyển sang một lần, chép xong mới xoá.
const QA_DB = folder => `lesson-questions:${folder}`;
const cleanQa = value => {
  const passages = (Array.isArray(value?.passages) ? value.passages : []).map(passage => ({ ...passage, items: (passage.items || []).map(item => ({ ...item, card: plainCard(item.card) })) }));
  return { source: 'normalize', passages }; // 0.6.77: chỉ còn nguồn Chuẩn hoá (bộ cũ lưu 'outline' cũng chuyển)
};
const loadQa = async folder => {
  try {
    const stored = await cacheGet(QA_DB(folder));
    if (stored) return cleanQa(stored);
    const old = localStorage.getItem(QA_KEY(folder));
    if (old === null) return cleanQa({});
    const value = JSON.parse(old || '{}') || {};
    if (await cacheSave(QA_DB(folder), { source: value.source || 'normalize', passages: Array.isArray(value.passages) ? value.passages : [] })) localStorage.removeItem(QA_KEY(folder));
    return cleanQa(value);
  } catch { return cleanQa({}); }
};
// Trả về true khi đã ghi xong xuống máy.
const saveQa = (folder, qa) => cacheSave(QA_DB(folder), JSON.parse(JSON.stringify({ source: qa.source, passages: qa.passages }))).catch(() => false);
const hasQa = async folder => Boolean((await cacheGet(QA_DB(folder)))?.passages?.length) || localStorage.getItem(QA_KEY(folder)) !== null;
const moveQa = async (oldKey, newKey) => {
  if (!oldKey || oldKey === newKey) return;
  const value = await cacheGet(QA_DB(oldKey));
  if (value === undefined || (await cacheGet(QA_DB(newKey))) !== undefined) return;
  if (await cacheSave(QA_DB(newKey), value)) await cacheDelete(QA_DB(oldKey));
};
// Độ rộng bên nguồn (phần trăm) của trang Bộ câu hỏi, anh kéo thanh giữa để chỉnh, nhớ trên máy này.
const SPLIT_KEY = 'myhome-lesson-qa-split';
// Các ô hình của thẻ (trắc nghiệm: hình câu hỏi + 2 hình giải thích; thẻ lật: hình mặt trước/sau), hiện ở danh sách câu đã lấy.
const IMAGE_FIELDS = ['image', 'explanationImage', 'explanationImage2', 'frontImage', 'backImage'];
const readSplit = () => { const value = Number(localStorage.getItem(SPLIT_KEY)); return value >= 20 && value <= 75 ? value : 40; };

// Phần "Yêu cầu" của prompt tạo câu hỏi do anh tự chỉnh (nút Prompt ở trang Bộ câu hỏi), nhớ trên máy này. Trống = bản mặc định.
const RULES_KEY = 'myhome-lesson-question-rules';
const readRules = () => { try { return localStorage.getItem(RULES_KEY) || ''; } catch { return ''; } };
const writeRules = value => { try { if (value) localStorage.setItem(RULES_KEY, value); else localStorage.removeItem(RULES_KEY); } catch { /* bỏ qua */ } };

async function readyVault() {
  const vault = await vaultPath();
  if (!(await vaultCheck(vault))) throw new Error('Không thấy kho Obsidian. Vào menu tài khoản → Kho Obsidian để chọn lại đường dẫn.');
  return vault;
}

// 0.6.93: chuyển file Soạn bài trong kho từ chỗ tên cũ sang chỗ tên mới (không ghi đè).
//   'moved' = đã chuyển (số file), 'none' = chỗ cũ không có bài.
const hasBuildAt = async (vault, dir) => { for (const stage of STAGES) if (hasContent(await vaultRead(vault, stageFile(dir, stage.id)).catch(() => ''))) return true; return false; };
// 0.6.96 (anh chốt: nội dung trong app là bản đúng nhất): Cập nhật luôn giữ bản app đang mở (chỗ tên cũ).
//   File cũ còn nằm ở chỗ tên mới (bản bỏ lại từ trước, hay file trống) bị thay: xoá đi (kho trên Google Drive nên vào Thùng rác Drive), không hỏi, không giữ bản phụ.
const removeFiles = async (vault, files) => { for (const file of files) await vaultRemove(vault, file).catch(() => false); };
async function moveBuild(vault, item) {
  if (!(await hasBuildAt(vault, item.from))) return { status: 'none', moved: 0 };
  await removeFiles(vault, item.moves.map(([, to]) => to));
  let moved = 0;
  for (const [from, to] of item.moves) if (await vaultRename(vault, from, to).catch(() => false)) moved += 1;
  await vaultPrune(vault, item.from).catch(() => 0);
  return { status: 'moved', moved };
}
// 0.6.93 (anh chốt): tên bài trong app (tên bài, số buổi, loại tiết) khác chỗ đang lưu bài soạn thì KHÔNG tự đổi:
//   app hiện nút "Cập nhật" (0.6.95: app là chính, Obsidian/Docs chỉ là nơi lưu; Thư viện + hộp Soạn bài), anh xem rồi bấm Cập nhật. Chưa cập nhật thì Soạn bài mở bài theo tên cũ.
//   Tên cũ: tên nhớ lần mở/cập nhật trước (theo mã bộ thẻ), bài chưa từng nhớ thì đoán phần trước ": " (lúc chưa nhập tên bài).
//   Trả về null (không lệch) hoặc { oldName, newName, lines: [[mục, cũ, mới]] }.
export async function lessonRenameCheck({ session, lessonIndex = 0, newName = '', deckId = '' }) {
  if (!newName) return null;
  const place = readPlace(deckId);
  const names = (place ? [place] : [bareLessonName(newName)]).filter(name => name && name !== newName);
  if (!names.length) return null;
  let vault;
  try { vault = await readyVault(); } catch { return null; }
  for (const oldName of names) {
    const item = renameMoves(session, lessonIndex, oldName, newName);
    if (!item.moves.length || !(await hasBuildAt(vault, item.from))) continue;
    const lines = [['File bài trong Obsidian', stageFile(item.from, 'normalize').split('/').pop(), stageFile(item.to, 'normalize').split('/').pop()],
      ['Thư mục các bước (.soan-bai)', item.from.split('/').pop(), item.to.split('/').pop()]];
    const docs = readDocs(item.oldKey);
    if (docs.lesson || docs.outline) lines.push(['Tên Google Docs', docs.title || lessonDocTitle(session, oldName), lessonDocTitle(session, newName)]);
    if (await hasQa(item.oldKey)) lines.push(['Bộ câu hỏi đang soạn', 'đi theo bài', '']);
    if (await hasBuildAt(vault, item.to)) lines.push(['File cũ ở tên mới', 'bị thay bằng bài đang soạn trong app (vào Thùng rác Drive)', '']);
    return { oldName, newName, lines };
  }
  savePlace(deckId, newName); // không còn bài ở tên cũ: nhớ tên mới, lần sau khỏi tìm lại
  return null;
}
// Hộp xem thay đổi: Cập nhật → đổi thật (true); Để sau → giữ nguyên (false).
export async function showLessonChange(change, { session, lessonIndex = 0, deckId = '', driveUrl = '' }) {
  const list = change.lines.map(([what, from, to]) => (to ? `• ${what}:\n   ${from}\n   → ${to}` : `• ${what}: ${from}`)).join('\n');
  if (!(await askConfirm(`Đẩy thay đổi trong app lên Obsidian và Google Docs:\n\n${list}`, { ok: 'Cập nhật', cancel: 'Để sau' }))) return false;
  await renameLessonBuild({ session, lessonIndex, oldName: change.oldName, newName: change.newName, deckId, driveUrl });
  return true;
}
// Cập nhật (anh bấm ở hộp "Có thay đổi") (kể cả từ chưa có tên sang có tên) thì ngay lúc đó đổi theo:
//   đổi file Soạn bài trong Obsidian, dữ liệu nhớ trên máy (bộ câu hỏi soạn dở, thời gian, Docs) và tên Google Docs (giữ đúng Docs cũ).
//   Docs lỗi (mạng…) thì lần mở Soạn bài tới tự đổi lại (tên Docs đã nhớ khác tên mới). Trả về câu báo cho anh ('' = không có gì).
export async function renameLessonBuild({ session, lessonIndex = 0, oldName = '', newName = '', deckId = '', driveUrl = '' }) {
  const item = renameMoves(session, lessonIndex, oldName, newName);
  if (!item.moves.length) return '';
  const vault = await readyVault();
  const result = await moveBuild(vault, item);
  moveLocal(item.oldKey, item.newKey);
  await moveQa(item.oldKey, item.newKey);
  savePlace(deckId, newName);
  const docs = readDocs(item.newKey);
  const parent = driveFolderId(driveUrl);
  let docNote = '';
  if ((docs.lesson || docs.outline) && parent) {
    const text = await vaultRead(vault, stageFile(item.to, 'normalize')).catch(() => '');
    const title = lessonDocTitle(session, newName);
    if (docs.title !== title && hasContent(text)) {
      try {
        await driveSaveDoc(parent, title, docs.docKey || lessonDocKeyOf(item.oldKey), docHtml(text));
        saveDocs(item.newKey, { ...docs, title, format: DOC_FORMAT });
        docNote = ', đổi tên Google Docs';
      } catch { docNote = ' (Google Docs chưa đổi được tên, lần mở Soạn bài tới app tự đổi)'; }
    }
  }
  return result.status === 'moved' ? `Đã đổi tên bài soạn trong Obsidian (${result.moved} file)${docNote}.` : (docNote ? `Đã${docNote.slice(1)}.` : '');
}

// Nút "Xoá toàn bộ nội dung bài học" ở Thư viện (0.6.90): xoá mọi file Soạn bài của bài trong kho Obsidian (kho trên Drive → vào Thùng rác Drive),
//   cho Google Docs của bài vào Thùng rác Drive, quên dữ liệu Soạn bài nhớ trên máy. Mở lại Soạn bài là bài trắng. Trả số file / Docs đã xoá.
export async function clearLessonBuild({ session, lessonIndex = 0, lessonName = '' }) {
  const { key, files, folders, docKeys } = lessonCleanup(session, lessonIndex, lessonName);
  const kept = readDocs(key).docKey; // 0.6.93: bài đổi tên vẫn dùng Docs cũ
  if (kept && !docKeys.includes(kept)) docKeys.push(kept);
  const vault = await vaultPath();
  let removed = 0, docs = 0;
  if (await vaultCheck(vault)) {
    for (const file of files) if (await vaultRemove(vault, file)) removed += 1;
    for (const dir of folders) await vaultPrune(vault, dir).catch(() => 0);
  }
  let docsFailed = false;
  for (const docKey of docKeys) docs += await driveTrashDoc(docKey).catch(() => { docsFailed = true; return 0; });
  for (const name of [DOCS_KEY(key), TIMES_KEY(key), QA_KEY(key), MARK_KEY(key)]) { try { localStorage.removeItem(name); } catch { /* bỏ qua */ } }
  await cacheDelete(QA_DB(key)).catch(() => {});
  return { removed, docs, docsFailed };
}

// 0.6.99: bài có file Chuẩn hoá thì icon Doc của bài luôn trỏ Google Docs bài Chuẩn hoá (anh chốt; trước đây anh tự chèn link).
//   Chưa có Docs → tạo; tên Docs khác quy tắc "HK V. Học phần. Bài" → đổi tên (cập nhật lại nội dung); icon Doc trỏ link khác → thay.
//   Chạy khi mở Soạn bài và khi mở danh sách buổi của giảng viên ở Thư viện (app Mac, Admin). Trả true nếu có ghi gì lên Drive/icon.
export async function ensureLessonDoc({ session, lessonIndex = 0, lessonName = '', place = lessonName, driveUrl = '', docsKey = '', docsUrl = '', vault = '', text = null }) {
  const key = oldLessonFolder(session, lessonIndex, place);
  const docs = readDocs(key);
  const title = lessonDocTitle(session, lessonName);
  const known = docs.lesson || docs.outline || '';
  const linked = Boolean(googleDocId(known)) && googleDocId(known) === googleDocId(docsUrl);
  const fresh = docs.title === title && docs.format === DOC_FORMAT; // 0.7.0: Docs dựng theo cách cũ thì dựng lại
  if (known && fresh && (linked || !docsKey)) return false;
  const parent = driveFolderId(driveUrl);
  if (!parent) return false;
  if (text === null) {
    const where = vault || await vaultPath();
    text = await vaultRead(where, stageFile(lessonFolder(session, lessonIndex, place), 'normalize')).catch(() => '');
  }
  if (!hasContent(text)) return false;
  const url = known && fresh ? known : await driveSaveDoc(parent, title, docs.docKey || lessonDocKeyOf(key), docHtml(text));
  saveDocs(key, { ...docs, lesson: url, title, format: DOC_FORMAT });
  if (docsKey && googleDocId(url) !== googleDocId(docsUrl)) await updateDriveLinks(links => ({ ...links, [docsKey]: docEditUrl(url) }));
  return true;
}

export async function openLessonBuilder(args) {
  const { session, lessonIndex = 0, slideUrl, driveUrl = '', docsKey = '', docsUrl = '', heading, deck, editor, icons = {}, redo = false, moveTargets = [] } = args;
  document.querySelector('[data-lesson-builder]')?.remove();
  // 0.6.93: tên bài đổi mà chưa cập nhật → hỏi trước; Để sau thì mở bài theo tên cũ (không hiện trống), nút "Có thay đổi" ở đầu hộp.
  let change = await lessonRenameCheck({ session, lessonIndex, newName: heading.lesson, deckId: deck.deckId });
  if (change && await showLessonChange(change, { session, lessonIndex, deckId: deck.deckId, driveUrl })) change = null;
  const place = change ? change.oldName : heading.lesson;
  const folder = lessonFolder(session, lessonIndex, place);
  // Mã của bài giữ theo thư mục cũ: Docs đã tạo, thời gian soạn, câu hỏi đang làm vẫn nhận ra sau khi chuyển thư mục.
  const key = oldLessonFolder(session, lessonIndex, place);
  const lessonName = place || deck.label;
  const state = { stage: 0, busy: '', running: '', error: '', notice: '', md: { extract: '', normalize: '', cards: '' }, picked: new Set(), vault: '', modeOpen: false, modeTarget: 'normalize', startedAt: 0, docs: readDocs(key), times: readTimes(key), stepStartedAt: 0, docsUrl, qa: await loadQa(key), selection: null, qaLeft: readSplit(), qaRunning: '', float: null, filling: new Set(), prompt: null, deckCards: null, savedCards: [], savedPassage: null, savedDirty: new Set(), qaView: 'draft', savedQuery: '', deckStatus: 'draft', deckMenu: false, editing: '', editSaved: '',
    // Tag bộ thẻ khi nạp (0.6.76): main = bộ thẻ của bài (Bộ câu hỏi), practice = bộ "<bài>. Ôn luyện". Bộ đã có tag thì hiện sẵn tag đó,
    // chưa có thì gợi ý Củng cố / Lượng giá; saved = tag đang lưu (null = chưa đọc).
    tags: { main: 'cung-co', practice: 'luong-gia' }, savedTags: null };
  document.body.insertAdjacentHTML('beforeend', `<div class="drive-editor lesson-builder" role="dialog" aria-modal="true" aria-labelledby="lesson-builder-title" data-lesson-builder><section class="drive-editor-panel lesson-builder-panel"></section></div>`);
  const root = document.body.lastElementChild;
  const panel = root.querySelector('section');
  document.body.classList.add('modal-open');
  // Bôi đen ở bên nguồn: nút "Tạo câu hỏi" hiện ngay dưới vùng chọn. App nhớ vùng chọn (dòng + chữ) để bấm nút không bị mất.
  const placeFloat = () => {
    const float = panel.querySelector('[data-qa-float]');
    if (!float) return;
    float.hidden = !state.float;
    // Chừa chỗ dưới dòng cuối của đoạn cho nút, các dòng sau tự lùi xuống (không bị nút che).
    panel.querySelectorAll('[data-qa-lines] .has-float').forEach(line => line.classList.remove('has-float'));
    if (!state.float) return;
    const last = sourceBlocks(panel.querySelector('[data-qa-lines]')).find(el => blockRows(el).includes(state.float.line));
    (last?.closest('li, p, h1, h2, h3, h4, h5, h6, .md-table, .md-block') || last)?.classList.add('has-float');
    float.style.top = `${state.float.top}px`;
    // Không tràn ra ngoài khung nguồn (khi hiện thêm đồng hồ thì nút dài ra).
    const room = float.parentElement.clientWidth - float.offsetWidth - 4;
    float.style.left = `${Math.max(0, Math.min(state.float.left, room))}px`;
  };
  // Kéo chuột bôi đen xong (thả chuột) mới hiện nút, để lúc đang kéo các dòng không bị dịch xuống.
  let selecting = false;
  const onSelection = () => {
    if (state.busy) return;
    const current = document.getSelection();
    if (selecting && current && !current.isCollapsed) return;
    const selection = document.getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
    const node = range && (range.commonAncestorContainer.nodeType === 1 ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement);
    const lines = node?.closest('[data-qa-lines]');
    if (!range || selection.isCollapsed || !lines || !selection.toString().trim()) { if (state.float) { state.float = null; state.selection = null; placeFloat(); } return; }
    // 0.6.92: khung trái vẽ như Chuẩn hoá; mỗi khối mang data-line (số dòng md) → đổi ra các dòng nguồn (sourceLines) bị chạm.
    const touched = sourceBlocks(lines).filter(el => range.intersectsNode(el));
    const rows = new Set(touched.flatMap(blockRows));
    const picked = sourceLines(state.md[state.qa.source]).flatMap((line, index) => (rows.has(line.row) ? [index] : []));
    state.selection = { source: state.qa.source, lines: picked, text: rawText(range.cloneContents()).trim() };
    // Nút nằm ngay dưới dòng cuối của đoạn được chọn (không đè lên chữ của đoạn).
    const box = lines.getBoundingClientRect(), rect = range.getBoundingClientRect();
    const bottom = touched.length ? touched[touched.length - 1].getBoundingClientRect().bottom : rect.bottom;
    state.float = { top: Math.round(bottom - box.top + lines.scrollTop + 4), left: Math.round(Math.max(0, rect.left - box.left)), line: touched.length ? Math.max(...blockRows(touched[touched.length - 1])) : -1 };
    placeFloat();
  };
  const onDown = event => { if (event.target.closest?.('[data-qa-lines]') && !event.target.closest('[data-qa-float]')) selecting = true; };
  const onUp = () => { if (selecting) { selecting = false; onSelection(); } };
  document.addEventListener('selectionchange', onSelection);
  document.addEventListener('mousedown', onDown);
  document.addEventListener('mouseup', onUp);
  let editTimer = 0;
  let keeping = false; // đang vẽ lại mà giữ khung bài soạn cũ: bỏ qua focusout
  let live = null; // khung Nội dung / Chuẩn hoá đang sửa liền mạch (0.6.85): bản gốc lúc vẽ + hẹn lưu
  const saveEdit = async () => {
    clearTimeout(editTimer); editTimer = 0;
    const id = state.editing;
    if (!id) return;
    await vaultWrite(state.vault, stageFile(folder, id), state.md[id]);
    dirtyAdd(id);
    state.editSaved = 'Đã lưu Obsidian';
    const line = panel.querySelector('[data-lesson-edit-status]'); if (line) line.textContent = state.editSaved;
  };
  // Xong (hoặc chuyển bước / đóng): ghi Obsidian lần cuối, cập nhật Google Docs của bước đó.
  const finishEdit = async () => {
    const id = state.editing;
    if (!id) return;
    try { await saveEdit(); } catch (error) { warn(`Chưa lưu được Obsidian: ${error?.message || error}`); }
    state.editing = ''; state.editSaved = '';
    if (stageDirty.delete(id)) await pushDoc(id);
    draw();
  };
  const close = async () => {
    await liveSave();
    if (state.editing) await finishEdit();
    if (state.busy && !(await askConfirm('Đang chạy. Đóng luôn?', { ok: 'Đóng' }))) return;
    await flushQaFile();
    // Câu đang lưu dở vẫn chạy tiếp; xong thì cập nhật Google Docs của bước Bộ câu hỏi một lần.
    saveQueue.then(() => (docsDirty ? pushDoc('cards') : null)).catch(() => {});
    // File nào đã sửa thì cập nhật Google Docs của bước đó.
    clearTimeout(docTimer);
    Promise.resolve(docRun).then(() => { for (const source of stageDirty) pushDoc(source, { quiet: true }).catch(() => {}); stageDirty.clear(); });
    document.removeEventListener('selectionchange', onSelection);
    document.removeEventListener('selectionchange', fmtState);
    document.removeEventListener('mousedown', onDown);
    document.removeEventListener('mouseup', onUp);
    document.removeEventListener('keydown', onArrow);
    window.removeEventListener('keydown', onEsc, true);
    root.remove();
    if (!document.querySelector('.drive-editor')) document.body.classList.remove('modal-open');
  };

  const label = id => STAGES[stageIndex(id)].label;
  const has = id => hasContent(state.md[id]); // file chỉ còn "# " + dòng trống tính là chưa có (0.6.90)
  const stale = () => normalizeStale(state.md.extract, state.md.normalize, readMark(key));
  // Chữ nhỏ dưới mỗi bước: đang chạy thì đếm giờ; xong thì thời gian lần chạy gần nhất; Bộ câu hỏi thì số câu đã lưu.
  const nodeStatus = id => {
    if (state.running === id) return clock(Date.now() - (state.stepStartedAt || Date.now()));
    if (id === 'cards') return '';
    if (id === 'normalize' && stale()) return 'Cần chạy lại';
    return has(id) && state.times[id] ? clock(state.times[id]) : '';
  };
  // Obsidian và Docs của bước đang xem (nút nhỏ đầu thanh công cụ).
  const RING = [
    { kind: 'obsidian', name: 'Obsidian', icon: () => icons.obsidian || '◆', tip: 'Mở bài Chuẩn hoá trong Obsidian' },
    { kind: 'docs', name: 'Docs', icon: () => icons.docs || '▤', tip: 'Mở Google Docs bài Chuẩn hoá (xem trên điện thoại)' }
  ];
  // Thanh bước gọn: Nội dung → Chuẩn hoá → Bộ câu hỏi, bấm tên để chuyển bước.
  const flow = () => `<ol class="lesson-steps">${STAGES.map((stage, index) => {
    const classes = ['lesson-step', index === state.stage && 'is-current', has(stage.id) && 'is-done', state.running === stage.id && 'is-running'].filter(Boolean).join(' ');
    // 0.7.51 (anh chốt): dưới "Câu hỏi" ghi "yy/xx" như thời gian của Chuẩn hoá: yy = câu đã đăng vào bộ thẻ, xx = tổng câu đã soạn (đang soạn + đã đăng).
    // Bấm yy hiện các câu đã đăng, bấm xx hiện các câu đang soạn / kiểm.
    const status = stage.id === 'cards' && state.running !== 'cards' ? qaCounts() : escapeHtml(nodeStatus(stage.id));
    return `<li class="${classes}"><button type="button" data-lesson-step="${index}"${index === state.stage ? ' aria-current="step"' : ''}>${stage.label}</button><small data-node-status="${stage.id}">${status}</small></li>`;
  }).join('')}</ol>`;
  // Hàng chọn tag của bộ thẻ sẽ nạp: Không tag + 5 tag (màu, chú thích như cây Bộ thẻ). Bấm là lưu luôn tag cho bộ đó.
  const tagRow = which => {
    const name = which === 'practice' ? `Bộ "${practiceDeck.title}"` : 'Bộ thẻ của bài';
    const chips = [{ key: '', label: 'Không tag', hint: 'Bộ này không gắn tag' }, ...DECK_TAGS].map(tag => `<button type="button" class="deck-tag-choice${tag.key ? ` deck-tag is-${tag.key}` : ' is-none'}" aria-pressed="${state.tags[which] === tag.key}" title="${escapeHtml(tag.hint)}" data-lesson-tag="${which}" data-tag-key="${tag.key}">${escapeHtml(tag.label)}</button>`).join('');
    return `<div class="lesson-tag-row"><span title="Tag của bộ thẻ khi nạp vào Phòng học">Tag · ${escapeHtml(name)}</span><div class="deck-tag-choices" role="group" aria-label="Tag ${escapeHtml(name)}">${chips}</div></div>`;
  };
  // Ghi tag đang chọn nếu khác tag đã lưu (gọi sau khi nạp bộ thẻ, hoặc khi anh bấm đổi tag).
  const keepTag = async which => {
    const deckId = which === 'practice' ? practiceDeck.deckId : deck.deckId;
    const key = state.tags[which];
    if (!state.savedTags || state.savedTags[which] === key) return;
    await saveDeckTag(deckId, key, editor.uid);
    state.savedTags[which] = key;
  };
  // Sửa được Nội dung / Chuẩn hoá cả khi Claude đang chạy bước khác (0.6.86); chỉ khoá đúng bước Claude đang ghi,
  //   hoặc mọi bước khi đang làm việc chung (mở, đọc lại, Nhập/Dán, cất bản cũ).
  const canEdit = id => ['extract', 'normalize'].includes(id) && has(id) && !(state.busy && (!state.running || state.running === id));
  const mdStage = id => {
    const empty = { extract: 'Chưa có nội dung. Bấm "Nhập" để chọn file md trong Tải về hoặc "Dán" để dán chữ đã copy, rồi bấm "Soạn bài" để chạy tiếp các bước sau.', normalize: 'Chưa chuẩn hoá. Bấm "Soạn bài".' }[id];
    // Chuẩn hoá sửa thẳng trong app (0.6.62 cho Dàn ý, 0.6.77 chuyển sang Chuẩn hoá): bấm đôi vào chữ → khung chữ md mở đúng chỗ đó; ngừng gõ 1 giây là tự lưu Obsidian; Esc thì xong và cập nhật Docs.
    if (state.editing === id) return `<textarea class="lesson-md lesson-md-edit" data-lesson-edit="${id}" spellcheck="false" aria-label="Sửa ${escapeHtml(label(id))}">${escapeHtml(state.md[id])}</textarea>`;
    const bar = canEdit(id) ? fmtBar() : '';
    if (id === 'normalize') return `${tagRow('practice')}${mdView(id, empty)}${bar}`;
    return `${mdView(id, empty)}${bar}`;
  };
  // 0.6.86: thanh định dạng dưới khung bài soạn (Nội dung, Chuẩn hoá). Nút không lấy focus nên vùng chọn trong khung giữ nguyên.
  const FMT = [
    { key: 'bold', label: '<b>B</b>', tip: 'In đậm (⌘B)' },
    { key: 'italic', label: '<i>I</i>', tip: 'In nghiêng (⌘I)' },
    // Tên bài (#) đã có sẵn nên không có nút; H1 = chương I, II (##), H2 = mục A, B (###), H3 = phần 1, 2 (####) — anh chốt 2026-12-18.
    { key: 'h2', label: 'H1', tip: 'H1 · Chương (I, II, III)' },
    { key: 'h3', label: 'H2', tip: 'H2 · Mục (A, B, C)' },
    { key: 'h4', label: 'H3', tip: 'H3 · Phần (1, 2, 3)' },
    { key: 'bullet', label: '•', tip: 'Chấm tròn (gạch đầu dòng)' },
    { key: 'outdent', label: '⇤', tip: 'Lùi ra (Shift+Tab)' },
    { key: 'indent', label: '⇥', tip: 'Thụt vào (Tab)' },
    { key: 'table', label: icon('table', 18), tip: 'Chèn bảng 3 × 3 ngay dưới dòng đang đứng' },
  ];
  // Công cụ bảng (0.7.10): hiện thay nút Bảng khi dấu nháy ở trong ô; chuột phải vào ô cũng ra các lệnh này.
  const TABLE_OPS = [
    { key: 'rowAbove', tip: 'Thêm dòng phía trên' },
    { key: 'rowBelow', tip: 'Thêm dòng phía dưới' },
    { key: 'colLeft', tip: 'Thêm cột bên trái' },
    { key: 'colRight', tip: 'Thêm cột bên phải' },
    { key: 'delRow', tip: 'Xoá dòng' },
    { key: 'delCol', tip: 'Xoá cột' },
    { key: 'delTable', tip: 'Xoá bảng', icon: 'trash' },
  ];
  const tableOpButtons = cls => TABLE_OPS.map(item => `<button type="button" class="${cls}" data-table-op="${item.key}" title="${item.tip}" aria-label="${item.tip}">${icon(item.icon || item.key, 18)}${cls === 'lesson-table-menu-item' ? `<span>${item.tip}</span>` : ''}</button>`).join('');
  const fmtBar = () => `<div class="lesson-fmt" role="toolbar" aria-label="Định dạng" data-lesson-fmt>${FMT.map(item => `<button type="button" class="lesson-fmt-btn" data-fmt="${item.key}" title="${item.tip}" aria-label="${item.tip}" aria-pressed="false">${item.label}</button>`).join('')}<span class="lesson-table-tools" role="group" aria-label="Công cụ bảng" data-table-tools hidden>${tableOpButtons('lesson-fmt-btn')}</span></div>`;
  const mdView = (id, empty) => {
    if (!has(id)) return `<div class="lesson-md md-view" data-lesson-md><p class="lesson-empty">${escapeHtml(empty)}</p></div>`;
    const edit = canEdit(id) ? ` data-live="${id}" contenteditable="plaintext-only" spellcheck="false" title="Bấm vào chữ để sửa, tự lưu Obsidian"` : '';
    return `<div class="lesson-md md-view" data-lesson-md${edit}>${edit ? liveHtml(state.md[id]) : markdownHtml(state.md[id])}</div>`;
  };
  // Nút Mode: chọn model Claude cho bước đang xem (Chuẩn hoá, Bộ câu hỏi).
  const modePicker = target => {
    const current = modelFor(readModel(target));
    const list = state.modeOpen ? `<ul class="lesson-mode-list" role="listbox" aria-label="Chọn model">${MODELS.map(model => `<li><button type="button" role="option" aria-selected="${model.id === current.id}" class="${model.id === current.id ? 'is-current' : ''}" data-lesson-mode="${model.id}"><strong>${escapeHtml(model.label)}${model.id === current.id ? ' ✓' : ''}</strong><span>${escapeHtml(model.power)} · ${escapeHtml(model.speed)}</span><span>Hợp: ${escapeHtml(model.hint)}</span></button></li>`).join('')}</ul>` : '';
    return `<div class="lesson-mode"><button type="button" class="outline-btn" data-lesson-mode-toggle="${target}" aria-haspopup="listbox" aria-expanded="${state.modeOpen}"${state.busy ? ' disabled' : ''} title="Đổi model Claude của bước này">${escapeHtml(current.label)} ▾</button>${list}</div>`;
  };
  const stageLinks = () => {
    const stage = STAGES[state.stage];
    const slide = `<button type="button" class="lesson-ring-btn is-slide" data-lesson-slide${slideUrl ? ' title="Mở Slide của bài"' : ' disabled title="Bài này chưa gán link Slide"'} aria-label="Slide">${icons.slide || '▭'}</button>`;
    // 0.7.1 (anh chốt): ↻ đứng trước Obsidian; sáng lên khi có sửa chưa cập nhật lên Google Docs. Bấm: lưu Obsidian + cập nhật Docs.
    const dirty = isDirty();
    const sync = `<button type="button" class="lesson-ring-btn is-sync${dirty ? ' is-dirty' : ''}" data-lesson-sync${state.busy ? ' disabled' : ''} title="${dirty ? 'Có thay đổi chưa cập nhật: bấm để lưu Obsidian và cập nhật Google Docs' : 'Cập nhật: đọc lại file Obsidian và cập nhật Google Docs'}" aria-label="Cập nhật Obsidian và Google Docs">${icon('refresh', 18)}</button>`;
    return `<span class="lesson-stage-links">${sync}${RING.map(item => `<button type="button" class="lesson-ring-btn is-${item.kind}" data-ring="${item.kind}" data-ring-stage="${stage.id}" title="${escapeHtml(item.tip)}" aria-label="${item.name} · ${stage.label}"${has(stage.id) && stage.id === 'normalize' ? '' : ' disabled'}>${item.icon()}</button>`).join('')}${slide}</span>`;
  };
  // Nút chính theo bước (0.6.91, anh chốt): Nội dung → "Chuẩn hoá", Chuẩn hoá → "Tạo câu hỏi", Bộ câu hỏi giữ "Soạn bài".
  const mainButton = id => ({
    extract: { label: 'Chuẩn hoá', tip: 'Chuẩn hoá bài từ Nội dung (chưa có Nội dung thì mở hộp Nhập)' },
    normalize: { label: 'Tạo câu hỏi', tip: isQuizLesson(state.md.normalize) ? 'Bài toàn câu hỏi: chuyển thẳng các câu đã chuẩn hoá sang Bộ câu hỏi, không cần Claude soạn' : 'Claude tạo câu trắc nghiệm cho cả bài Chuẩn hoá, lần lượt từng mục chính' },
  }[id] || { label: 'Soạn bài', tip: 'Chạy các bước còn thiếu: Nội dung (chưa có thì mở hộp Nhập) → Chuẩn hoá' });
  const toolbar = () => {
    const stage = STAGES[state.stage];
    const busy = state.busy || state.editing ? ' disabled' : ''; // đang sửa Chuẩn hoá thì chưa cho chạy lại / đọc lại (tránh ghi đè chữ đang gõ)
    // Cùng hàng với tiêu đề: tên model (bấm để đổi), nút Soạn bài. (0.7.1: icon ↻ Cập nhật chuyển sang trái icon Obsidian.)
    // Bước Nội dung: Nhập (chọn file md/txt trong Tải về) hoặc Dán (chữ đang copy).
    const sources = `<button type="button" class="outline-btn" data-lesson-import${busy} title="Chọn file md hoặc txt trong thư mục Tải về làm nội dung">Nhập</button><button type="button" class="outline-btn" data-lesson-paste${busy} title="Dán chữ anh đã copy làm nội dung">Dán</button>`;
    const edit = state.editing === 'normalize' && stage.id === 'normalize' ? `<span class="lesson-edit-status"><span data-lesson-edit-status>${escapeHtml(state.editSaved)}</span> · Esc để xong</span>` : '';
    return `<div class="lesson-toolbar">${edit}${stage.id === 'extract' ? sources : modePicker(stage.id)}<button type="button" class="primary-btn" data-lesson-all${busy} title="${escapeHtml(mainButton(stage.id).tip)}">${mainButton(stage.id).label}</button></div>`;
  };
  // Bước Bộ câu hỏi: trái là nguồn, phải là các câu hỏi đang soạn.
  // Dòng nguồn: mờ = đã Lưu xong; zoom nhẹ = đoạn đang tạo hoặc vừa tạo còn câu chưa lưu (ưu tiên hơn mờ); bình thường = chưa tạo tới.
  const savedSet = () => liveKeys(state.md.cards, state.deckCards || []);
  const activeSet = () => { const active = new Set(); for (const passage of state.qa.passages) if (passage.id === state.qaRunning || passage.items?.length) for (const key of passage.keys || []) active.add(key); return active; };
  // Ô cao đủ hiện hết các dòng (câu tổ hợp có 4 mệnh đề).
  // 0.6.91: ô có công thức $…$ hiện thành công thức (KaTeX như Phòng học); bấm vào thì hiện ô chữ để sửa, rời ô thì vẽ lại công thức.
  // 0.7.48: ô Giải thích vẽ cả md (bảng, <br> trong ô, gạch đầu dòng, chữ đậm, công thức) bằng markdownHtml như khung Nội dung; bấm vào thì sửa chữ thô.
  const richField = (value, field) => (field === 'explanation' ? hasMarkdown(value) : hasMath(value));
  const viewClass = field => (field === 'explanation' ? 'lesson-qa-math lesson-qa-md md-view' : 'lesson-qa-math rich-text');
  const viewHtml = (value, field) => (field === 'explanation' ? markdownHtml(explainMd(value)) : mathText(value));
  const mathView = (value, field) => (richField(value, field) ? `<div class="${viewClass(field)}" data-qa-math tabindex="0" title="Bấm để sửa">${viewHtml(value, field)}</div>` : '');
  const mathHide = (value, field) => (richField(value, field) ? ' hidden' : '');
  const qaField = (pid, index, field, value, { rows = 2, extra = '' } = {}) => `${mathView(value, field)}<textarea rows="${Math.max(rows, String(value || '').split('\n').length)}" spellcheck="false" data-qa-field="${field}" data-qa-p="${pid}" data-qa-i="${index}"${extra}${mathHide(value, field)}>${escapeHtml(value || '')}</textarea>`;
  const qaCard = (pid, index, { card }) => {
    // Hướng dẫn soạn sẵn không hiện ở đây (anh không cần sửa), vẫn lưu kèm câu hỏi.
    // Đang tạo các chương sau thì thẻ của chương đã xong vẫn Sửa/Bỏ/Lưu/Tạo được (0.6.15), chỉ thẻ đang chờ đang tạo (đoạn đang chạy) thì khoá.
    const busy = pid === state.qaRunning ? ' disabled' : '';
    const filling = state.filling.has(card.id);
    const fill = `<button type="button" class="outline-btn" data-qa-fill="${pid}" data-qa-i="${index}" title="Claude soạn phần còn lại theo câu hỏi anh ghi"${busy || (filling ? ' disabled' : '')}>${filling ? 'Đang tạo…' : 'Tạo'}</button>`;
    const buttons = pid === SAVED
      ? `<span class="lesson-qa-card-btns"><button type="button" class="outline-btn" data-qa-delete-saved="${index}" title="Xoá câu này khỏi bộ thẻ">Xoá</button><button type="button" class="primary-btn" data-qa-update="${index}" title="Lưu thay đổi của câu này vào bộ thẻ">Lưu</button></span>`
      : `<span class="lesson-qa-card-btns">${fill}<button type="button" class="outline-btn" data-qa-remove-card="${pid}" data-qa-i="${index}"${busy}>Bỏ</button><button type="button" class="primary-btn" data-qa-save-card="${pid}" data-qa-i="${index}"${busy}>Lưu</button></span>`;
    // Trắc nghiệm: chip mức câu hỏi (dòng "Nhãn:" đầu ô Giải thích), bấm để đổi Nhận biết → Thông hiểu → Vận dụng.
    const label = card.type === 'mcq' ? cardLabel(card.explanation) : null;
    const level = card.type === 'mcq' ? `<button type="button" class="lesson-qa-level is-${label?.level || 'other'}" data-qa-level="${pid}" data-qa-i="${index}" title="Bấm để đổi mức câu hỏi">${escapeHtml(label?.text || 'Gắn nhãn')}</button>` : '';
    // 0.7.53: câu đã lấy có tay kéo (đổi thứ tự trong bộ thẻ) và hiện hình của thẻ (chỉ xem; sửa chữ vẫn giữ hình).
    const grip = pid === SAVED ? '<span class="lesson-qa-grip" data-qa-grip title="Đè rồi kéo để đổi thứ tự" aria-hidden="true">⠿</span>' : '';
    const pics = pid === SAVED ? IMAGE_FIELDS.map(field => card[field]).filter(Boolean) : [];
    const head = `<div class="lesson-qa-card-head"><span>${grip}<span class="lesson-qa-no" aria-hidden="true"></span><span class="lesson-qa-kind is-${card.type}">${CARD_TYPE_LABELS[card.type]}</span>${level}</span>${buttons}</div>${pics.length ? `<div class="lesson-qa-images">${pics.map(id => imageTag(id, 'Hình trong thẻ', 'lesson-qa-image')).join('')}</div>` : ''}`;
    if (card.type === 'mcq') {
      // 0.6.18: bỏ nhận xét từng lựa chọn; ô Giải thích chỉ hiện định nghĩa (dòng Nhãn ở chip, nhận xét cũ ẩn đi nhưng vẫn giữ trong dữ liệu).
      const four = card.choices.slice(0, 4);
      const parts = explainParts(card.explanation, four);
      const choices = four.map((choice, at) => `<label class="lesson-qa-choice${card.correct === at ? ' is-correct' : ''}"><input type="radio" name="qa-${pid}-${index}" data-qa-field="correct" data-qa-p="${pid}" data-qa-i="${index}" value="${at}"${card.correct === at ? ' checked' : ''} aria-label="Đáp án đúng"><textarea rows="1" spellcheck="false" data-qa-field="choice" data-qa-k="${at}" data-qa-p="${pid}" data-qa-i="${index}" placeholder="Lựa chọn ${at + 1}"${mathHide(choice)}>${escapeHtml(choice)}</textarea>${mathView(choice)}</label>`).join('');
      return `<li class="lesson-qa-card" data-qa-card="${pid}" data-qa-i="${index}">${head}${qaField(pid, index, 'question', card.question, { extra: ' aria-label="Câu hỏi" placeholder="Câu hỏi"' })}<div class="lesson-qa-choices" title="Chấm xanh = đáp án đúng">${choices}</div>${qaField(pid, index, 'explanation', parts.rest, { extra: ' aria-label="Giải thích" placeholder="Giải thích (anh tự thêm nếu cần)"' })}</li>`;
    }
    return `<li class="lesson-qa-card" data-qa-card="${pid}" data-qa-i="${index}">${head}${qaField(pid, index, 'front', card.front, { extra: ' aria-label="Mặt trước" placeholder="Mặt trước"' })}${qaField(pid, index, 'back', card.back, { rows: 3, extra: ' aria-label="Mặt sau" placeholder="Mặt sau"' })}</li>`;
  };
  // Khung chỉnh prompt: chỉ phần "Yêu cầu"; thông tin bài, đoạn, ý chính và dạng JSON app tự ghép (sửa không làm hỏng việc đọc kết quả).
  const promptBox = () => `<div class="lesson-qa-prompt-box"><p class="lesson-qa-prompt-note">Phần "Yêu cầu" khi Claude tạo câu hỏi từ đoạn anh bôi đen. Thông tin bài, đoạn, ý chính và dạng kết quả (JSON) app tự ghép thêm.${readRules() ? ' Đang dùng bản anh chỉnh.' : ' Đang dùng bản mặc định.'}</p><textarea spellcheck="false" data-qa-prompt-text aria-label="Yêu cầu khi tạo câu hỏi">${escapeHtml(state.prompt)}</textarea><div class="lesson-qa-prompt-format" title="App tự ghép phần này vào cuối, không sửa được"><span>App tự ghép vào cuối (chỉ để xem):</span><pre>${escapeHtml(QUESTION_FORMAT)}</pre></div><div class="lesson-qa-prompt-btns"><button type="button" class="outline-btn" data-qa-prompt-reset>Về mặc định</button><button type="button" class="outline-btn" data-qa-prompt-close>Đóng</button><button type="button" class="primary-btn" data-qa-prompt-save>Lưu</button></div></div>`;
  // 0.6.92 khung nguồn vẽ bằng markdownHtml: khối = tiêu đề, đoạn, dòng gạch đầu (chữ của dòng), bảng / công thức (cả khối nhiều dòng).
  const sourceBlocks = box => (box ? [...box.querySelectorAll('h1[data-line], h2[data-line], h3[data-line], h4[data-line], h5[data-line], h6[data-line], p[data-line], .md-li-text[data-line], .md-table[data-line], .md-block[data-line]')] : []);
  const blockRows = el => { const start = Number(el.dataset.line), end = el.dataset.end !== undefined ? Number(el.dataset.end) : start; return Array.from({ length: Math.max(1, end - start + 1) }, (_, at) => start + at); };
  // Dòng md đầu tiên của một đoạn đã tạo câu hỏi (đoạn cũ chỉ có mã dòng → tìm lại theo mã).
  const rowFinder = lines => { const byKey = new Map(); for (const line of lines) if (!byKey.has(line.key)) byKey.set(line.key, line.row); return passage => (passage ? passage.rowStart ?? passage.keys?.map(key => byKey.get(key)).find(row => row !== undefined) : undefined); };
  // Sau khi vẽ: dòng của đoạn đang tạo to lên, dòng đã có câu hỏi mờ đi; câu đang xem thì tô phần nguồn của nó.
  const markSource = () => {
    const box = panel.querySelector('[data-qa-lines]');
    if (!box) return;
    const keyOf = new Map(sourceLines(state.md[state.qa.source]).map(line => [line.row, line.key]));
    const saved = savedSet(), active = activeSet();
    const look = state.look ? new Set(state.look.rows) : null;
    for (const el of sourceBlocks(box)) {
      const rows = blockRows(el), keys = rows.map(row => keyOf.get(row)).filter(Boolean);
      const on = keys.some(key => active.has(key));
      el.classList.toggle('is-active', on);
      el.classList.toggle('is-used', !on && keys.some(key => saved.has(key)));
      el.classList.toggle('is-look', !!look && rows.some(row => look.has(row)));
    }
  };
  // Cuộn khung nguồn để dòng md "row" nằm ở đầu khung (đang tạo chương nào thì chương đó ở trên; xem câu nào thì tới phần của câu đó).
  const scrollSource = row => {
    const box = panel.querySelector('[data-qa-lines]');
    const el = sourceBlocks(box).find(block => blockRows(block).includes(row)) || sourceBlocks(box).find(block => Number(block.dataset.line) >= row);
    if (el) box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - 4;
  };
  // Xem một câu: tô + cuộn tới phần nguồn (câu cũ không có vị trí thì tới đoạn/chương đã tạo ra nó).
  const lookAt = (pid, index) => {
    const passage = findPassage(pid), item = passage?.items?.[index];
    if (!item) return;
    let rows = item.src?.rows ? Array.from({ length: item.src.rows[1] - item.src.rows[0] + 1 }, (_, at) => item.src.rows[0] + at) : null;
    if (!rows) { const keys = new Set(passage.keys || []); rows = sourceLines(state.md[state.qa.source]).filter(line => keys.has(line.key)).map(line => line.row); }
    if (!rows.length) return;
    state.look = { rows };
    markSource();
    scrollSource(rows[0]);
  };
  const cardStage = () => {
    const source = state.qa.source;
    const lines = sourceLines(state.md[source]);
    // 0.6.77: bỏ thanh tab nguồn (chỉ còn Chuẩn hoá); nút "Tạo câu hỏi" soạn cả bài (bỏ phần giới thiệu, Ôn luyện, tài liệu tham khảo).
    const wholeStatus = state.qaRunning && state.qaWhole ? `<span class="lesson-qa-status" role="status" aria-live="polite" data-lesson-status>${escapeHtml(statusText())}</span>` : '';
    const quiz = isQuizLesson(state.md.normalize);
    const makeAll = `<button type="button" class="primary-btn" data-qa-make-all title="${quiz ? 'Bài toàn câu hỏi: chuyển thẳng các câu đã chuẩn hoá sang đây, không cần Claude soạn' : 'Claude tạo câu trắc nghiệm cho cả bài Chuẩn hoá, lần lượt từng mục chính'}"${state.busy || (!lines.length && !quiz) ? ' disabled' : ''}>Tạo câu hỏi</button>${wholeStatus}`;
    // 0.6.92: khung trái vẽ đúng như khung Chuẩn hoá (bảng, tiêu đề, danh sách); chỉ xem, sửa ở bước Chuẩn hoá. Dòng đã/đang có câu hỏi đánh dấu sau khi vẽ (markSource).
    const text = lines.length ? markdownHtml(state.md[source])
      : `<p class="lesson-empty">Chưa có ${escapeHtml(QUESTION_SOURCES.find(item => item.id === source).label)}. Ở bước Nội dung bấm "Chuẩn hoá" trước.</p>`;
    // Bên phải chỉ có câu hỏi: thẻ anh tự thêm ở trên cùng (mới nhất trước), rồi thẻ lật, rồi trắc nghiệm; mỗi câu một khung.
    const entries = state.qa.passages.flatMap(passage => (passage.items || []).map((item, index) => ({ pid: passage.id, index, item })));
    const manual = entries.filter(entry => entry.pid === MANUAL_PASSAGE);
    const rest = entries.filter(entry => entry.pid !== MANUAL_PASSAGE);
    // 0.6.92: câu xếp theo vị trí nguồn trong bài (chương → phần → thứ tự Claude trả); câu chưa biết vị trí đứng sau, giữ thứ tự cũ.
    const rowOf = rowFinder(lines);
    const at = entry => entry.item.src?.rows?.[0] ?? rowOf(findPassage(entry.pid)) ?? Infinity;
    const mcqs = rest.filter(entry => entry.item.card.type === 'mcq').map((entry, order) => ({ entry, order })).sort((x, y) => at(x.entry) - at(y.entry) || x.order - y.order).map(({ entry }) => entry);
    const sorted = [...manual, ...rest.filter(entry => entry.item.card.type !== 'mcq'), ...mcqs];
    const unsaved = entries.filter(entry => entry.pid !== state.qaRunning).length;
    const add = `<div class="lesson-qa-add"><button type="button" class="outline-btn" data-qa-add="flip">+ Thẻ lật</button><button type="button" class="outline-btn" data-qa-add="mcq">+ Thẻ trắc nghiệm</button>${unsaved ? `<button type="button" class="primary-btn lesson-qa-save-all" data-qa-save-all title="Lưu một lần mọi thẻ đang hiện (bỏ qua thẻ chưa đủ)">Lưu tất cả (${unsaved})</button>` : ''}</div>`;
    const float = `<div class="lesson-qa-float" contenteditable="false" data-qa-float${state.float ? ` style="top:${state.float.top}px;left:${state.float.left}px"` : ' hidden'}><button type="button" class="primary-btn" data-qa-make${state.busy ? ' disabled' : ''}>Tạo câu hỏi</button>${state.qaRunning && !state.qaWhole ? `<span class="lesson-qa-status" role="status" aria-live="polite" data-lesson-status>${escapeHtml(statusText())}</span>` : ''}</div>`;
    const lessonQa = work => `<div class="lesson-qa" style="--qa-left:${state.qaLeft}%">
      <section class="lesson-qa-source"><div class="lesson-qa-head">${makeAll}<button type="button" class="lesson-qa-prompt" data-qa-prompt title="Chỉnh prompt tạo câu hỏi" aria-label="Chỉnh prompt tạo câu hỏi">${icon('settings', 15)}<span>Prompt</span></button></div><p class="lesson-qa-from" title="${escapeHtml(stageFile(folder, source))}">Nguồn: Chuẩn hoá · ${escapeHtml(stageFile(folder, source).split('/').pop())}</p>${state.prompt === null ? `<div class="lesson-qa-text md-view" data-qa-lines>${text}${float}</div>` : promptBox()}</section>
      <div class="lesson-qa-split" data-qa-split role="separator" aria-orientation="vertical" aria-label="Kéo để chỉnh độ rộng hai bên" title="Kéo sang trái/phải để chỉnh độ rộng"></div>
      <section class="lesson-qa-work">${work}</section>
    </div>`;
    // 0.7.52: ô tìm câu đã lấy (lọc ngay khi gõ, chỉ ẩn câu không khớp nên không mất chữ đang sửa) + nút Xoá trên từng câu.
    const savedShown = savedMatches();
    const savedList = (state.savedPassage?.items || []).map((item, index) => qaCard(SAVED, index, item).replace('<li ', `<li${savedShown && !savedShown.has(index) ? ' hidden' : ''} style="counter-set: qa-no ${index + 1}" `)).join('');
    const savedHead = `<div class="lesson-qa-add lesson-qa-saved-head"><input type="search" class="lesson-qa-search" data-qa-saved-search placeholder="Tìm câu đã lấy" value="${escapeHtml(state.savedQuery)}" autocomplete="off" spellcheck="false"><span class="lesson-qa-saved-note" data-qa-saved-note>${savedNote(savedShown)}</span>${deckMenu()}</div>`;
    if (state.qaView === 'saved') return lessonQa(tagRow('main') + savedHead + (savedList ? `<ol class="lesson-qa-cards">${savedList}</ol>` : '<p class="lesson-empty">Chưa có câu nào trong bộ thẻ của bài.</p>'));
    const work = tagRow('main') + add + (sorted.length ? `<ol class="lesson-qa-cards">${sorted.map(entry => qaCard(entry.pid, entry.index, entry.item)).join('')}</ol>` : `<p class="lesson-empty">Bấm "Tạo câu hỏi" ở bên trái để Claude soạn câu trắc nghiệm cho cả bài, hoặc bôi đen một đoạn để soạn riêng đoạn đó. Muốn tự soạn thì bấm "+ Thẻ lật" hoặc "+ Thẻ trắc nghiệm".</p>`);
    return lessonQa(work);
  };
  const clock = ms => { const total = Math.floor(ms / 1000); return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`; };
  // Chỉ hiện dòng trạng thái khi đang chạy (anh không cần dòng thông báo sau khi xong).
  const statusText = () => state.busy ? `${state.busy}${state.startedAt ? ` · ${clock(Date.now() - state.startedAt)}` : ''}` : '';
  // Tên bài không kèm "B3 – LT3 (4 tiết):" vì một hàng tiêu đề đã đủ.
  const shortName = lessonName.replace(/^(?:B\d+|LT\d*|TH\d*|TT\d*|KT\d*|Thi)\b[^:]*:\s*/u, '') || lessonName;
  const draw = () => {
    liveSave();
    const id = STAGES[state.stage].id;
    // Đang gõ trong khung bài soạn mà hộp vẽ lại (Claude đang chạy bước khác báo tiến độ): giữ nguyên khung cũ, dấu nháy, vùng chọn.
    const liveOld = panel.querySelector('[data-live]');
    const selection = document.getSelection();
    const keep = liveOld && document.activeElement === liveOld && liveOld.dataset.live === id && canEdit(id)
      ? { box: liveOld, top: liveOld.scrollTop, range: selection.rangeCount && liveOld.contains(selection.anchorNode) ? [selection.anchorNode, selection.anchorOffset, selection.focusNode, selection.focusOffset] : null } : null;
    keeping = !!keep;
    const scroll = { work: panel.querySelector('.lesson-qa-work')?.scrollTop || 0, source: panel.querySelector('.lesson-qa-text')?.scrollTop || 0, md: panel.querySelector('[data-lesson-md]')?.scrollTop || 0, body: panel.querySelector('.lesson-body')?.scrollTop || 0 };
    // Đang gõ trong một thẻ mà chương sau tạo xong (vẽ lại): giữ con trỏ ở đúng ô, đúng vị trí.
    const typing = document.activeElement?.closest?.('.lesson-qa-card') && document.activeElement.matches('textarea[data-qa-field]') ? document.activeElement : null;
    const editBox = panel.querySelector('[data-lesson-edit]');
    const editCaret = editBox ? { start: editBox.selectionStart, end: editBox.selectionEnd, top: editBox.scrollTop, focused: document.activeElement === editBox } : null;
    const caret = typing ? { p: typing.dataset.qaP, i: typing.dataset.qaI, field: typing.dataset.qaField, k: typing.dataset.qaK, start: typing.selectionStart, end: typing.selectionEnd } : null;
    // Ba cụm: "Soạn bài: tên bài" · các bước · nút. Cửa sổ hẹp thì cả cụm xuống hàng, không tách lẻ.
    // 0.7.46: khối 1 = tên bài; khối 2 + 3 (các bước, nút) gói chung. Đủ rộng: 1 hàng; thiếu: 1 trên, 2+3 dưới; hẹp hơn nữa: 3 hàng.
    panel.innerHTML = `<header><div class="lesson-head-main"><h2 id="lesson-builder-title" class="lesson-headline" title="${escapeHtml([heading.course, heading.lecturer, lessonName].filter(Boolean).join(' / '))}"><span class="lesson-headline-kind">Soạn bài:</span> <strong class="lesson-zoom">${escapeHtml(shortName)}</strong></h2><div class="lesson-head-actions">${flow()}<div class="lesson-tools">${stageLinks()}${toolbar()}${change ? '<button type="button" class="change-pill" data-lesson-change title="Tên bài trong app đã đổi: bấm để đẩy thay đổi lên Obsidian và Google Docs">Cập nhật</button>' : ''}</div></div></div><button type="button" data-lesson-close aria-label="Đóng">×</button></header>
      <div class="lesson-body${id === 'cards' ? ' is-qa' : ''}">${id === 'cards' ? cardStage() : mdStage(id)}</div>
      ${state.busy && !state.qaRunning ? `<p class="lesson-status" role="status" aria-live="polite" data-lesson-status>${escapeHtml(statusText())}</p>` : ''}
      ${state.error ? `<p class="anki-form-error" role="alert">${escapeHtml(state.error)}</p>` : ''}`;
    fitAll();
    markSource();
    placeFloat();
    hydrateImages(panel);
    // Vẽ lại không làm nhảy vị trí đang cuộn của hai bên.
    const work = panel.querySelector('.lesson-qa-work'); if (work) work.scrollTop = scroll.work;
    const source = panel.querySelector('.lesson-qa-text'); if (source) source.scrollTop = scroll.source;
    const fresh = keep && panel.querySelector('[data-live]');
    if (fresh) {
      fresh.replaceWith(keep.box);
      keep.box.focus({ preventScroll: true });
      if (keep.range) document.getSelection().setBaseAndExtent(...keep.range);
    }
    keeping = false;
    const mdBox = panel.querySelector('[data-lesson-md]'); if (mdBox) mdBox.scrollTop = scroll.md;
    if (!fresh) liveRemember(); // khung cũ giữ nguyên bản gốc lúc vẽ (live) để dựng md tiếp cho đúng
    fmtState();
    const bodyBox = panel.querySelector('.lesson-body'); if (bodyBox) bodyBox.scrollTop = scroll.body;
    const newEdit = panel.querySelector('[data-lesson-edit]');
    if (newEdit && editCaret) { newEdit.scrollTop = editCaret.top; if (editCaret.focused) { newEdit.focus({ preventScroll: true }); newEdit.setSelectionRange(editCaret.start, editCaret.end); } }
    if (caret) {
      const box = [...panel.querySelectorAll('textarea[data-qa-field]')].find(item => item.dataset.qaP === caret.p && item.dataset.qaI === caret.i && item.dataset.qaField === caret.field && item.dataset.qaK === caret.k);
      if (box) {
        if (box.hidden) { [box.previousElementSibling, box.nextElementSibling].forEach(el => { if (el?.matches('[data-qa-math]')) el.hidden = true; }); box.hidden = false; fit(box); } // đang sửa ô có công thức: giữ ô chữ
        box.focus({ preventScroll: true }); box.setSelectionRange(caret.start, caret.end);
      }
    }
  };
  // Ô câu hỏi, lựa chọn, giải thích tự cao vừa đủ nội dung (không phải kéo, không bị khuất chữ).
  const fit = box => { box.style.height = 'auto'; box.style.height = `${box.scrollHeight + 2}px`; };
  // 0.6.94: gom đọc/ghi chiều cao (trước đây mỗi ô bắt trình duyệt dàn trang lại một lần: ~1.000 ô = rất giật khi bộ có ~170 câu).
  const fitAll = () => {
    const boxes = [...panel.querySelectorAll('.lesson-qa-card textarea')].filter(box => !box.hidden);
    for (const box of boxes) box.style.height = 'auto';
    const heights = boxes.map(box => box.scrollHeight);
    boxes.forEach((box, at) => { box.style.height = `${heights[at] + 2}px`; });
  };
  const say = text => { state.busy = text; draw(); };
  const warn = text => { state.error = [state.error, text].filter(Boolean).join(' '); };
  const work = async (message, task, { timed = false } = {}) => {
    state.busy = message; state.error = ''; state.notice = ''; state.startedAt = timed ? Date.now() : 0; draw();
    const ticker = timed ? setInterval(() => {
      const line = panel.querySelector('[data-lesson-status]');
      if (line) line.textContent = statusText();
      const node = state.running && panel.querySelector(`[data-node-status="${state.running}"]`);
      if (node) node.textContent = nodeStatus(state.running);
    }, 1000) : null;
    let failed = false;
    try { await task(); } catch (error) { failed = true; warn(error?.message || 'Lỗi không rõ.'); }
    if (ticker) clearInterval(ticker);
    if (timed) {
      const spent = `${failed ? 'Dừng' : 'Xong'} sau ${clock(Date.now() - state.startedAt)}.`;
      state.notice = state.notice ? `${spent} ${state.notice}` : spent;
    }
    state.busy = ''; state.running = ''; state.startedAt = 0; draw();
  };
  const addNotice = text => { state.notice = [state.notice, text].filter(Boolean).join(' '); };

  const write = async (id, text) => { if (text.trim()) await vaultWrite(state.vault, stageFile(folder, id), text); };
  // Đọc lại 4 file từ Obsidian (bản Obsidian là bản chính).
  const sync = async () => {
    for (const stage of STAGES) state.md[stage.id] = (await vaultRead(state.vault, stageFile(folder, stage.id))) || '';
    state.picked.clear();
  };
  // Bài soạn trước 0.5.96: đổi tên file theo thứ tự mới, sửa link trong file dàn ý trỏ sang tên mới của file Chuẩn hoá.
  const migrate = async () => {
    // 0.6.64: bài ở chỗ cũ ("…/Docs/Buổi N/<bài>/" trước 0.6.62, "…/<giảng viên>/<bài>/" của 0.6.62) → Dàn ý thành file "<bài>.md"
    // thấy được trong Obsidian, các file khác vào thư mục ẩn .soan-bai. Thư mục cũ trống thì xoá (cả Docs/Buổi N nếu trống).
    const from = [midLessonFolder(session, heading.lesson), key].filter(dir => dir && dir !== folder);
    let moved = 0;
    for (const dir of from) {
      for (const name of lessonFiles()) {
        const to = OUTLINE_FILES.includes(name) ? oldOverviewFile(folder) : `${folder}/${name}`;
        if (await vaultRename(state.vault, `${dir}/${name}`, to)) moved += 1;
      }
      await vaultPrune(state.vault, dir).catch(() => 0);
    }
    if (moved) addNotice('Đã chuyển bài sang cách lưu mới (các bước nằm trong thư mục ẩn .soan-bai).');
    let renamed = 0;
    for (const stage of STAGES) if (oldStageFile(folder, stage.id) && await vaultRename(state.vault, oldStageFile(folder, stage.id), `${folder}/${stage.file}`)) renamed += 1;
    if (await vaultRename(state.vault, oldFlashcardFile(folder), flashcardFile(folder))) renamed += 1;
    if (renamed) addNotice(`Đã đổi tên ${renamed} file của bài sang tên mới (1. Nội dung, 2. Chuẩn hoá).`);
    // 0.6.77: bỏ bước Tổng quan. Bài cũ: file Tổng quan "<bài>.md" đổi tên thành "<bài> (Tổng quan cũ).md" (không xoá),
    // bài Chuẩn hoá trong thư mục ẩn ra thay chỗ đó (file thấy được trong Obsidian, Google Docs của bài).
    const moves = overviewMoves(folder);
    if (moves.length && (await vaultRead(state.vault, moves[1][0]))?.trim()) {
      const kept = await vaultRename(state.vault, ...moves[0]);
      if (await vaultRename(state.vault, ...moves[1])) addNotice(`Đã bỏ bước Tổng quan: file "${moves[1][1].split('/').pop()}" trong Obsidian giờ là bài Chuẩn hoá${kept ? `, Tổng quan cũ đổi tên thành "${moves[0][1].split('/').pop()}" (anh xoá nếu không cần)` : ''}.`);
      else warn(`Chưa chuyển được bài Chuẩn hoá ra file "${moves[1][1].split('/').pop()}" (đã có file trùng tên). Anh kiểm tra trong Obsidian.`);
    }
  };
  // Mỗi bước lưu thành một Google Docs trong thư mục Docs của giảng viên trên Drive. Lỗi Drive không làm hỏng việc chính.
  // quiet (tự lưu Docs 0.7.1): không vẽ lại hộp (đang gõ không bị mất dấu nháy), lỗi thì im lặng — nút ↻ vẫn sáng.
  const pushDoc = async (id, { quiet = false } = {}) => {
    if (id !== 'normalize') return; // 0.6.64: mỗi bài một Google Docs (xem trên điện thoại); 0.6.77: Docs đó là bài Chuẩn hoá
    const text = state.md[id];
    if (!text?.trim()) return;
    const parent = driveFolderId(driveUrl);
    if (!parent) { if (!quiet && !state.error.includes('link thư mục Drive')) warn('Chưa lưu được Google Docs: giảng viên chưa có link thư mục Drive (bấm bút chì cạnh Drive để gán).'); return; }
    const before = state.busy;
    if (!quiet) say(`Đang lưu Google Docs (${label(id)})…`);
    let ok = false;
    try {
      const url = await driveSaveDoc(parent, lessonDocTitle(session, lessonName), state.docs.docKey || lessonDocKeyOf(key), docHtml(text));
      state.docs.lesson = url;
      state.docs.title = lessonDocTitle(session, lessonName);
      state.docs.format = DOC_FORMAT;
      saveDocs(key, state.docs);
      const linked = await linkDoc(url);
      if (!quiet) addNotice(linked);
      ok = true;
    } catch (error) { if (!quiet) warn(`Chưa lưu được Google Docs (${label(id)}): ${error?.message || error}`); }
    if (!quiet) say(before);
    return ok;
  };
  // Docs của bài (Chuẩn hoá) gán vào icon Doc của bài (Thư viện, Phòng khách); icon Obsidian mở file Chuẩn hoá.
  //   0.6.99: icon đang trỏ link khác (link anh chèn tay trước đây) thì thay luôn, không hỏi.
  const linkDoc = async url => {
    if (!docsKey || !url) return '';
    if (googleDocId(url) && googleDocId(url) === googleDocId(state.docsUrl)) return '';
    const replaced = Boolean(state.docsUrl);
    await updateDriveLinks(links => ({ ...links, [docsKey]: docEditUrl(url) }));
    state.docsUrl = docEditUrl(url);
    return replaced ? 'Đã thay link icon Doc của bài bằng Google Docs bài Chuẩn hoá.' : 'Đã gán Google Docs bài Chuẩn hoá vào icon Doc của bài.';
  };
  const ask = (auto, id, message, ok) => (auto || !has(id) ? true : askConfirm(message, { ok }));

  // Bước 1 · Nội dung: anh tự Nhập hoặc Dán md; "Soạn bài" chỉ chạy từ Chuẩn hoá khi file 1 đã có nội dung.
  // Bấm Soạn bài khi chưa có md: mở luôn hộp Nhập như nút Nhập (0.6.75); anh không chọn file thì dừng ở đây.
  const runExtract = async () => {
    await useText(lessonImportFile, 'import');
    if (!has('extract')) throw new Error('Chưa có nội dung. Anh chọn file md trong hộp Nhập (hoặc bấm "Dán") rồi bấm Soạn bài lại.');
  };
  // Bước 1 bằng tay: nội dung lấy từ file anh chọn (Nhập) hoặc clipboard (Dán), chèn tiêu đề bài, đổi dấu trang thành [Slide N], bỏ chú thích hình.
  const useText = async (read, from) => {
    const text = await read();
    if (!text?.trim()) { addNotice(from === 'paste' ? 'Clipboard đang trống, anh copy nội dung rồi bấm Dán lại.' : 'Chưa chọn file nào.'); return; }
    if (!(await ask(false, 'extract', 'Thay nội dung sẽ ghi đè file "1. Nội dung" trong Obsidian. Thay tiếp?', 'Thay'))) { addNotice('Đã huỷ, giữ nguyên file 1.'); return; }
    await write('extract', extractMarkdown(text, heading));
    await sync();
    await pushDoc('extract');
    addNotice(from === 'paste' ? 'Đã dán vào "1. Nội dung".' : 'Đã nhập file vào "1. Nội dung".');
  };
  // Bộ thẻ "<tên bài>. Ôn luyện": câu ôn tập của giảng viên lấy từ mục Ôn luyện cuối bài chuẩn hoá (0.6.75, anh chốt nạp luôn, vào Phòng học sửa sau).
  // Bộ riêng cạnh bộ thẻ của bài (khoá "<bài>-on-luyen"), để phân biệt với câu em soạn ở Bộ câu hỏi. Có rồi thì hỏi trước khi thay.
  const practiceDeck = { deckId: deckIdFor(deck.courseId, deck.lecturerId, practiceSlug(deck.slug)), slug: practiceSlug(deck.slug), title: practiceTitle(deck.title || lessonName) };
  const savePractice = async () => {
    const cards = practiceCards(state.md.normalize);
    if (!cards.length) { addNotice(splitPractice(state.md.normalize).practice ? 'Mục Ôn luyện chưa đọc được câu nào (cần dạng "Câu 1." + "- Đáp án: …").' : 'Bài không có mục Ôn luyện.'); return; }
    say(`Đang nạp ${cards.length} câu vào bộ "${practiceDeck.title}"…`);
    const current = await loadDeckForEdit(practiceDeck.deckId);
    if (current?.cards?.length && !(await askConfirm(`Bộ "${practiceDeck.title}" đã có ${current.cards.length} thẻ (có thể anh đã sửa ở Phòng học). Thay bằng ${cards.length} câu mới từ mục Ôn luyện?`, { ok: 'Thay bộ Ôn luyện' }))) { addNotice('Giữ nguyên bộ Ôn luyện cũ.'); return; }
    const meta = { courseId: deck.courseId, lecturerId: deck.lecturerId, slug: practiceDeck.slug, number: deck.number, date: deck.date, title: practiceDeck.title };
    await saveDeck(practiceDeck.deckId, meta, cards, current?.status || 'draft', { uid: editor.uid, name: editor.name });
    try { await keepTag('practice'); } catch (error) { warn(`Chưa lưu được tag bộ Ôn luyện: ${error?.message || error}`); }
    const mine = cards.filter(card => (card.type === 'mcq' ? card.choices[card.correct] : card.back).trim().endsWith('..')).length;
    addNotice(`Đã nạp ${cards.length} câu vào bộ "${practiceDeck.title}" (nháp, xem ở Phòng học)${mine ? `, ${mine} câu em tự chọn đáp án (dấu "..")` : ''}.`);
  };
  // Bước 2 · Chuẩn hoá: một lần gọi Claude, chỉ đọc file 1 và skill chuẩn hoá. Xong thì nạp mục Ôn luyện thành bộ thẻ riêng.
  const runNormalize = async ({ auto = false } = {}) => {
    await sync();
    if (!state.md.extract.trim()) throw new Error('File "1. Nội dung" trong Obsidian chưa có nội dung.');
    if (!(await ask(auto, 'normalize', 'Chuẩn hoá lại sẽ ghi đè file "2. Chuẩn hoá" (kể cả phần anh đã sửa trong Obsidian). Chạy tiếp?', 'Chuẩn hoá lại'))) { addNotice('Đã huỷ, giữ nguyên file 2.'); return; }
    const skill = await vaultRead(state.vault, NORMALIZE_SKILL);
    if (!skill?.trim()) throw new Error(`Không thấy skill chuẩn hoá trong kho Obsidian: ${NORMALIZE_SKILL}`);
    say(`Claude (${modelFor(readModel('normalize')).label}) đang chuẩn hoá bài, có thể mất vài phút…`);
    const from = contentMark(state.md.extract);
    const text = stripFence(await lessonClaude(normalizePrompt(skill, state.md.extract), readModel('normalize')));
    await write('normalize', `${stampTime(text.trim())}\n`);
    saveMark(key, from);
    await sync();
    // 0.7.15: đề trắc nghiệm (toàn câu hỏi) không nạp bộ Ôn luyện nữa, vì "Tạo câu hỏi" đã chuyển các câu đó vào Bộ câu hỏi (nạp cả hai thì Phòng học ra gấp đôi).
    if (isQuizLesson(state.md.normalize)) addNotice('Bài là đề trắc nghiệm: anh bấm "Tạo câu hỏi" để chuyển các câu sang Bộ câu hỏi (không tạo bộ Ôn luyện riêng).');
    else try { await savePractice(); } catch (error) { warn(`Chưa nạp được bộ Ôn luyện: ${error?.message || error}`); }
    await pushDoc('normalize');
  };
  const RUNNERS = { extract: runExtract, normalize: runNormalize };
  // Soạn bài: đi lần lượt Nội dung → Chuẩn hoá, bỏ qua bước đã có file. Xong thì mở bước Bộ câu hỏi để anh tự chọn đoạn.
  //   0.6.90: Nội dung sửa sau lần Chuẩn hoá gần nhất thì hỏi rồi chuẩn hoá lại (Chuẩn hoá rỗng thì chạy luôn).
  //   force (nút "Chuẩn hoá" ở bước Nội dung, 0.6.91): Chuẩn hoá đã có cũng hỏi rồi chuẩn hoá lại.
  const runAll = async ({ force = false } = {}) => {
    await sync();
    let ran = 0;
    for (const stage of AUTO_STAGES) {
      const redo = stage.id === 'normalize' && (stale() || force);
      if (has(stage.id) && !redo) continue;
      if (has(stage.id) && !(await askConfirm(stale() ? 'Nội dung đã sửa sau lần Chuẩn hoá trước. Chuẩn hoá lại sẽ ghi đè file Chuẩn hoá (kể cả phần anh đã sửa). Chạy lại?' : 'Bài đã chuẩn hoá. Chuẩn hoá lại sẽ ghi đè file Chuẩn hoá (kể cả phần anh đã sửa). Chạy lại?', { ok: 'Chuẩn hoá lại' }))) continue;
      state.stage = stageIndex(stage.id); state.running = stage.id; state.stepStartedAt = Date.now(); draw();
      await RUNNERS[stage.id]({ auto: true });
      state.times[stage.id] = Date.now() - state.stepStartedAt;
      saveTimes(key, state.times);
      ran += 1;
    }
    state.running = '';
    state.stage = stageIndex('cards');
    addNotice(ran ? `Đã chạy ${ran} bước còn thiếu. Giờ chọn đoạn để tạo câu hỏi.` : 'Nội dung, Chuẩn hoá đã có. Muốn làm lại bước nào thì xoá file của bước đó trong Obsidian rồi bấm Soạn bài.');
  };

  // ---- Bộ câu hỏi ----
  const SAVED = '__saved'; // danh sách câu đã đăng (bộ thẻ), chỉ để xem / sửa, không nằm trong file câu đang soạn
  // 0.7.53 (anh chốt): việc trên cả bộ thẻ, chuyển từ khung sửa bộ thẻ cũ sang: Đăng / Ẩn khỏi Member, Lịch sử, Đồng bộ Obsidian, Chuyển sang bài khác.
  const deckMenu = () => {
    const published = state.deckStatus === 'published';
    const items = [
      `<li><button type="button" role="menuitem" data-deck-act="publish"><strong>${published ? 'Ẩn khỏi Member' : 'Đăng cho Member'}</strong><span>${published ? 'Bộ thẻ về Nháp, Member không học được nữa.' : 'Member học được bộ thẻ này ngay.'}</span></button></li>`,
      '<li><button type="button" role="menuitem" data-deck-act="history"><strong>Lịch sử bộ thẻ</strong><span>Xem các bản trước và khôi phục.</span></button></li>',
      '<li><button type="button" role="menuitem" data-deck-act="pull"><strong>Lấy từ Obsidian → Anki</strong><span>Đọc file "4. Flashcard" của bài, thay các thẻ lật trong bộ này. Bộ cũ vào Lịch sử.</span></button></li>',
      '<li><button type="button" role="menuitem" data-deck-act="push"><strong>Đẩy từ Anki → Obsidian</strong><span>Ghi các thẻ lật đang có đè lên file "4. Flashcard" trong Obsidian.</span></button></li>',
      ...moveTargets.map((spot, index) => `<li><button type="button" role="menuitem" data-deck-act="move" data-deck-move="${index}"><strong>Chuyển sang: ${escapeHtml(spot.title || 'Chưa có tên bài')}</strong><span>${spot.cards ? `Đã có bộ ${spot.cards} thẻ: hai bộ đổi chỗ cho nhau.` : 'Chưa có bộ thẻ: chuyển bộ này sang.'}</span></button></li>`)
    ];
    return `<span class="lesson-deck-status is-${state.deckStatus}">${published ? 'Đã đăng' : 'Nháp'}</span><div class="lesson-mode lesson-deck-menu"><button type="button" class="outline-btn" data-deck-menu aria-haspopup="menu" aria-expanded="${state.deckMenu}">Bộ thẻ ▾</button>${state.deckMenu ? `<ul class="lesson-mode-list" role="menu">${items.join('')}</ul>` : ''}</div>`;
  };
  const deckMeta = () => ({ courseId: deck.courseId, lecturerId: deck.lecturerId, slug: deck.slug, number: deck.number, date: deck.date, title: deck.title });
  // Ghi cả bộ thẻ theo thứ tự hàng đợi lưu (không chen với lần Lưu câu khác), xong đọc lại danh sách câu đã lấy.
  const deckJob = (job, failText) => {
    state.error = '';
    saveQueue = saveQueue.then(async () => {
      try { const text = await job(await loadDeckForEdit(deck.deckId)); if (text) addNotice(text); }
      catch (error) { state.error = `${failText}: ${error?.message || error}`; }
      await loadDeckCards();
      if (root.isConnected) draw();
    });
  };
  const deckAction = async (act, button) => {
    state.deckMenu = false;
    if (act === 'publish') {
      const next = state.deckStatus === 'published' ? 'draft' : 'published';
      if (next === 'published' && !state.deckCards?.length) { state.error = 'Lưu ít nhất một câu trước khi đăng.'; draw(); return; }
      if (next === 'draft' && !(await askConfirm('Ẩn bộ thẻ khỏi Member? Member không học được bộ này cho tới khi đăng lại.', { ok: 'Ẩn khỏi Member' }))) { draw(); return; }
      deckJob(async current => { await saveDeck(deck.deckId, deckMeta(), current?.cards || [], next, { uid: editor.uid, name: editor.name }); return next === 'published' ? 'Đã đăng bộ thẻ cho Member.' : 'Đã ẩn bộ thẻ khỏi Member.'; }, 'Chưa đổi được trạng thái bộ thẻ');
      draw(); return;
    }
    if (act === 'history') {
      draw();
      if (state.savedDirty.size && !(await askConfirm('Còn câu đã lấy đang sửa chưa Lưu. Khôi phục bản cũ sẽ bỏ phần đang sửa. Vẫn mở Lịch sử?', { ok: 'Mở Lịch sử' }))) return;
      openDeckHistory({ host: root, deckId: deck.deckId, editor: { uid: editor.uid, name: editor.name }, onRestored: (_, entry) => { state.savedDirty.clear(); addNotice(`Đã khôi phục bộ thẻ về phiên bản ${entry.version}.`); loadDeckCards().then(() => { if (root.isConnected) draw(); }); } });
      return;
    }
    if (act === 'pull' || act === 'push') {
      draw();
      const file = deckFile(deck.deckId) || flashcardFile(folder);
      const vault = await vaultPath();
      if (act === 'pull') {
        const cards = cardsFromMarkdown(await vaultRead(vault, file).catch(() => ''));
        if (!cards.length) { state.error = 'File "4. Flashcard" trong Obsidian chưa có thẻ.'; draw(); return; }
        const flips = (state.savedCards || []).filter(card => card.type === 'flip').length;
        if (!(await askConfirm(`Thay ${flips} thẻ lật trong bộ này bằng ${cards.length} thẻ lấy từ Obsidian? Thẻ trắc nghiệm giữ nguyên, bộ cũ vào Lịch sử.`, { ok: 'Lấy từ Obsidian' }))) return;
        deckJob(async current => { await saveDeck(deck.deckId, deckMeta(), mergeFlipCards(current?.cards || [], cards), current?.status || 'draft', { uid: editor.uid, name: editor.name }); return `Đã lấy ${cards.length} thẻ từ Obsidian.`; }, 'Chưa lấy được thẻ từ Obsidian');
        return;
      }
      const { cards, skipped } = flipCardsForVault(state.savedCards || []);
      if (!cards.length) { state.error = 'Bộ này chưa có thẻ lật để đẩy sang Obsidian.'; draw(); return; }
      if (!(await askConfirm(`Ghi ${cards.length} thẻ lật đè lên file "4. Flashcard" trong Obsidian?${skipped ? ` (${skipped} thẻ ẩn / trắc nghiệm không ghi được sang md.)` : ''}`, { ok: 'Đẩy sang Obsidian' }))) return;
      try { await vaultWrite(vault, file, cardsToMarkdown(cards)); addNotice(`Đã đẩy ${cards.length} thẻ sang Obsidian.`); }
      catch (error) { state.error = `Không ghi được sang Obsidian: ${error?.message || error}`; }
      draw(); return;
    }
    if (act === 'move') {
      const spot = moveTargets[Number(button.dataset.deckMove)];
      if (!spot) return;
      draw();
      if (state.savedDirty.size) { state.error = 'Lưu các câu đang sửa trước rồi mới chuyển bộ thẻ.'; draw(); return; }
      const here = deck.title || 'bài này';
      const question = spot.cards ? `Đổi chỗ bộ thẻ của "${here}" với bộ ${spot.cards} thẻ của "${spot.title}"? Tiến độ học của mọi người đi theo bộ thẻ.` : `Chuyển bộ thẻ này từ "${here}" sang "${spot.title}"? Tiến độ học của mọi người đi theo bộ thẻ.`;
      if (!(await askConfirm(question, { ok: spot.cards ? 'Đổi chỗ' : 'Chuyển' }))) return;
      deckJob(async () => { await moveDeck({ deckId: deck.deckId, slug: deck.slug, title: deck.title, courseId: deck.courseId, lecturerId: deck.lecturerId }, spot, { uid: editor.uid, name: editor.name }); return spot.cards ? `Đã đổi chỗ bộ thẻ với "${spot.title}".` : `Đã chuyển bộ thẻ sang "${spot.title}".`; }, 'Không chuyển được bộ thẻ');
    }
  };
  // Kéo thả đổi thứ tự câu đã lấy (đè tay kéo ⠿). Đang lọc thì không kéo (thứ tự giữa các câu ẩn không rõ).
  const reorderSaved = (from, to) => {
    const items = state.savedPassage?.items || [];
    const id = items[from]?.card?.id;
    if (!id || from === to) return;
    deckJob(async current => {
      const cards = current?.cards || [];
      if (cards.length !== items.length || cards[from]?.id !== id) throw new Error('bộ thẻ vừa đổi ở nơi khác, đóng rồi mở lại Soạn bài');
      // Câu đang sửa dở giữ nguyên chữ: đọc lại danh sách sẽ lấy bản đang sửa theo mã thẻ.
      await saveDeck(deck.deckId, deckMeta(), moveCard(cards, from, to), current?.status || 'draft', { uid: editor.uid, name: editor.name });
      return `Đã đổi thứ tự: câu ${from + 1} → vị trí ${to + 1}.`;
    }, 'Chưa đổi được thứ tự');
    state.savedPassage.items = moveCard(items, from, to);
    draw();
  };
  const findPassage = id => (id === SAVED ? state.savedPassage : state.qa.passages.find(passage => passage.id === id));
  // Câu đã lấy khớp ô tìm (không dấu, không phân biệt hoa thường): tập số thứ tự, hoặc null khi ô tìm trống.
  const savedMatches = () => (state.savedQuery.trim() ? new Set(searchCards((state.savedPassage?.items || []).map(item => item.card), state.savedQuery).map(hit => hit.index)) : null);
  const savedNote = shown => `Đã lấy ${state.savedPassage?.items?.length || 0} câu${shown ? ` · khớp ${shown.size}` : ''} · sửa xong bấm Lưu trên câu đó`;
  const filterSaved = () => {
    const shown = savedMatches();
    for (const card of panel.querySelectorAll(`.lesson-qa-cards > [data-qa-card="${SAVED}"]`)) card.hidden = Boolean(shown) && !shown.has(Number(card.dataset.qaI));
    const note = panel.querySelector('[data-qa-saved-note]'); if (note) note.textContent = savedNote(shown);
  };
  const draftCount = () => state.qa.passages.reduce((sum, passage) => sum + (passage.items?.length || 0), 0);
  const countOf = kind => (state.deckCards?.length || 0) + (kind === 'total' ? draftCount() : 0);
  const qaCounts = () => ['saved', 'total'].map(kind => {
    const view = kind === 'saved' ? 'saved' : 'draft';
    const on = STAGES[state.stage].id === 'cards' && state.qaView === view;
    return `<button type="button" class="lesson-step-count${on ? ' is-on' : ''}" data-qa-view="${view}" data-qa-count="${kind}" title="${kind === 'saved' ? 'Đã lấy vào bộ thẻ, bấm để xem và sửa' : 'Tổng số câu đã soạn, bấm để xem các câu đang soạn'}">${countOf(kind)}</button>`;
  }).join('/');
  // Số "đã đăng/đã soạn" dưới bước Câu hỏi sửa tại chỗ (không vẽ lại cả hộp).
  const refreshCounts = () => {
    for (const el of panel.querySelectorAll('[data-qa-count]')) el.textContent = String(countOf(el.dataset.qaCount));
  };
  // File "4. Câu hỏi đang soạn.md" trong thư mục bài: ghi sau khi ngừng sửa 0,8s; đóng hộp thì ghi ngay phần còn chờ.
  const QA_FILE = `${folder}/${QUESTION_DRAFT_FILE}`;
  let qaFileTimer = 0, qaFileData = null, qaFileRun = Promise.resolve();
  const flushQaFile = () => {
    clearTimeout(qaFileTimer);
    if (qaFileData === null || !state.vault) return qaFileRun;
    const text = qaFileData; qaFileData = null;
    qaFileRun = qaFileRun.then(() => vaultWrite(state.vault, QA_FILE, text)).catch(error => { warn(`Chưa ghi được file câu hỏi đang soạn: ${error?.message || error}`); draw(); });
    return qaFileRun;
  };
  const queueQaFile = passages => {
    qaFileData = draftFileText({ format: 'myhome-cau-hoi-dang-soan-v1', lesson: lessonName, updatedAt: new Date().toISOString(), source: state.qa.source, passages });
    clearTimeout(qaFileTimer);
    qaFileTimer = setTimeout(flushQaFile, 800);
  };
  // Mở bài: file trong thư mục bài là bản chính; chưa có file thì ghi bản đang nhớ trên máy (nháp cũ) ra file.
  const loadQaFile = async () => {
    const raw = await vaultRead(state.vault, QA_FILE).catch(() => null);
    if (raw && raw.trim()) {
      try { const data = draftFileData(raw); if (!data) throw new Error('no data'); state.qa = cleanQa(data); saveQa(key, state.qa); return; } catch { warn('File câu hỏi đang soạn bị lỗi, em dùng bản nhớ trên máy.'); }
    }
    if (state.qa.passages.length) { queueQaFile(state.qa.passages); await flushQaFile(); }
  };
  // 0.7.50: câu đã bấm Lưu mà chưa vào bộ thẻ vẫn nằm trong bản nháp trên máy (đóng app giữa chừng không mất); vào bộ thẻ rồi mới bỏ.
  const pending = new Set(); // { passage, item }
  let qaWarned = false;
  const keepQa = () => {
    const passages = state.qa.passages.map(passage => ({ ...passage, items: [...(passage.items || [])] }));
    for (const entry of pending) {
      let copy = passages.find(passage => passage.id === entry.passage.id);
      if (!copy) { copy = { ...entry.passage, items: [] }; passages.push(copy); }
      if (!copy.items.some(item => item.card.id === entry.item.card.id)) copy.items.push(entry.item);
    }
    queueQaFile(passages);
    refreshCounts();
    return saveQa(key, { source: state.qa.source, passages }).then(ok => {
      if (ok) { qaWarned = false; return true; }
      if (!qaWarned) {
        qaWarned = true;
        warn('Bản nhớ câu hỏi đang soạn trên máy chưa ghi được (file trong thư mục bài vẫn ghi).');
        draw();
      }
      return false;
    });
  };
  // 0.7.50: câu nháp đã có trong bộ thẻ (lưu rồi mà nháp chưa kịp bỏ) thì bỏ khỏi nháp, bấm Lưu lại không bị trùng. Trả số câu bỏ.
  const dropSaved = () => {
    const saved = new Set(state.deckCards || []);
    if (!saved.size) return 0;
    let dropped = 0;
    for (const passage of state.qa.passages) {
      if (passage.id === state.qaRunning) continue;
      const before = passage.items?.length || 0;
      passage.items = (passage.items || []).filter(item => !saved.has(item.card.id));
      dropped += before - passage.items.length;
    }
    if (!dropped) return 0;
    state.qa.passages = state.qa.passages.filter(passage => passage.id === state.qaRunning || passage.items.length);
    keepQa();
    return dropped;
  };
  // 0.6.94: Bỏ / Lưu một câu chỉ gỡ đúng thẻ đó (không vẽ lại cả ~170 thẻ và khung nguồn): đánh lại số các thẻ sau cùng đoạn,
  //   sửa số trên nút "Lưu tất cả", tô lại khung nguồn. Hết thẻ hoặc đang báo lỗi thì vẽ lại cả hộp như cũ.
  let qaGap = -1; // chỗ câu vừa Lưu / Bỏ trong danh sách (-1 = không có)
  const dropCard = (pid, index) => {
    const list = panel.querySelector('.lesson-qa-cards');
    const node = list?.querySelector(`[data-qa-card="${CSS.escape(pid)}"][data-qa-i="${index}"]`);
    if (!node || state.error || list.children.length <= 1) { draw(); return; }
    // 0.7.3: giữ chỗ câu vừa Lưu / Bỏ để phím ↓ đi tiếp câu ngay sau nó (giờ mang số của câu vừa rời), ↑ về câu ngay trước;
    //   câu vừa rời là câu cuối thì chọn luôn câu liền trước.
    const cards = [...list.children], at = cards.indexOf(node);
    cards.forEach(card => card.classList.remove('is-picked'));
    node.remove();
    qaGap = at < cards.length - 1 ? at : -1;
    if (qaGap < 0 && cards[at - 1]) cards[at - 1].classList.add('is-picked');
    for (const card of list.querySelectorAll(`[data-qa-card="${CSS.escape(pid)}"]`)) {
      const at = Number(card.dataset.qaI);
      if (at <= index) continue;
      for (const el of [card, ...card.querySelectorAll('[data-qa-i]')]) el.dataset.qaI = String(at - 1);
      card.querySelectorAll('input[type=radio]').forEach(radio => { radio.name = `qa-${pid}-${at - 1}`; });
    }
    const all = panel.querySelector('[data-qa-save-all]');
    const left = state.qa.passages.filter(passage => passage.id !== state.qaRunning).reduce((sum, passage) => sum + (passage.items?.length || 0), 0);
    if (all) { if (left) all.textContent = `Lưu tất cả (${left})`; else all.remove(); }
    markSource();
  };
  // Tạo câu hỏi từ vùng bôi đen (nút nổi "Tạo câu hỏi" = trắc nghiệm; "+ Thẻ lật" / "+ Thẻ trắc nghiệm" khi đang bôi đen).
  // Các dòng chạm vùng chọn là đoạn (chữ to lên khi đang/vừa tạo, mờ khi đã Lưu); chữ bôi đen là ý chính.
  // Vùng chọn có từ 2 chương thì soạn lần lượt từng chương, xong chương nào hiện câu chương đó; lỗi chương nào ghi lại rồi chạy tiếp.
  const stageDirty = new Set();
  // ↻ sáng khi có chữ đã sửa mà Google Docs chưa cập nhật (đang gõ dở hoặc đã lưu Obsidian nhưng chưa đẩy Docs).
  const isDirty = () => Boolean(stageDirty.size || live?.dirty);
  const markDirty = () => { const button = panel.querySelector('[data-lesson-sync]'); if (button) button.classList.toggle('is-dirty', isDirty()); };
  // Tự lưu Docs (0.7.1, anh chốt): nút sáng mà anh ngừng gõ 5 giây thì app tự dựng lại Google Docs, xong tắt sáng.
  //   Gõ tiếp thì đếm lại; không chạy hai lượt chồng nhau (đang chạy thì xong lượt đó rồi hẹn lượt mới); lỗi thì vẫn sáng, thử lại lần gõ sau / bấm ↻.
  let docTimer = 0, docRun = null;
  const autoDoc = () => {
    clearTimeout(docTimer);
    docTimer = setTimeout(async () => {
      if (!stageDirty.size) return;
      if (live?.dirty || state.busy || docRun) { autoDoc(); return; } // đang gõ dở / đang chạy việc khác: hẹn lại
      const ids = [...stageDirty];
      stageDirty.clear();
      docRun = (async () => { for (const id of ids) if ((await pushDoc(id, { quiet: true })) === false) stageDirty.add(id); })();
      try { await docRun; } finally { docRun = null; }
      markDirty();
    }, 5000);
  };
  const dirtyAdd = id => { stageDirty.add(id); markDirty(); autoDoc(); };
  const hasSelection = () => state.selection?.source === state.qa.source && state.selection.lines?.length > 0;
  const makeQuestions = async (type = 'mcq', { whole = false } = {}) => {
    const picked = !whole && hasSelection() ? state.selection.lines : [];
    const all = sourceLines(state.md[state.qa.source]);
    const lines = whole ? wholeLessonLines(all) : all.filter((_, index) => picked.includes(index));
    if (!lines.length) { state.error = whole ? 'Bài Chuẩn hoá chưa có mục nào để tạo câu hỏi.' : 'Bôi đen một đoạn ở bên trái trước.'; draw(); return; }
    const chapters = splitChapters(lines, all);
    const focus = whole || chapters.length > 1 ? '' : state.selection.text;
    state.qaWhole = whole;
    const titles = chapters.map(chapter => chapter.title);
    state.selection = null; state.error = ''; state.qaView = 'draft';
    document.getSelection()?.removeAllRanges();
    const model = readModel('cards');
    const info = { semester: semesterFolder(session.semester), course: heading.course, lecturer: heading.lecturer, lesson: lessonName };
    const label = type === 'flip' ? 'thẻ lật' : 'câu trắc nghiệm';
    await work('Đang tạo…', async () => { // tên model đã hiện ở hàng trên
      for (const [at, chapter] of chapters.entries()) {
        const passage = { id: `p${Date.now().toString(36)}${at}`, source: state.qa.source, lines: chapter.lines.map(line => line.text), keys: chapter.lines.map(line => line.key), rowStart: chapter.lines[0]?.row, focus, items: [] };
        const parts = splitParts(chapter.lines, all); // 0.6.92: chương chia theo phần (###), Claude ghi mỗi câu thuộc phần nào
        state.qa.passages.push(passage);
        state.qaRunning = passage.id; // dòng "Đang tạo… · 00:09" hiện ngay cạnh nút, các dòng của chương này to lên
        state.busy = chapters.length > 1 ? `Đang tạo… chương ${at + 1}/${chapters.length}` : 'Đang tạo…';
        draw();
        // Đang tạo chương nào thì tiêu đề chương đó nằm đầu khung trái (anh nhìn biết đang tới đâu).
        if (chapters.length > 1) scrollSource((chapter.lines.find(line => line.level) || chapter.lines[0]).row);
        const where = chapters.length > 1 ? `Chương "${chapter.title}": ` : '';
        try {
          const args = { info, passage: partPassage(parts), focus, chapters: chapters.length > 1 ? titles : [], current: chapter.title };
          const raw = await lessonClaude(type === 'flip' ? flipQuestionsPrompt(args) : questionsPrompt({ ...args, rules: readRules() }), model);
          let items;
          try { items = parseQuestions(raw); } catch (error) {
            await vaultWrite(state.vault, `${folder}/Lỗi Bộ câu hỏi.md`, raw).catch(() => {});
            throw new Error(`${error.message} Kết quả thô lưu ở file "Lỗi Bộ câu hỏi" trong thư mục bài.`);
          }
          // 0.6.92: Claude không viết giải thích; app chép nguyên phần (###) chứa câu làm Giải thích và nhớ vị trí nguồn (trỏ lại khi xem câu).
          //   Mã phần sai/thiếu: chương chỉ có một phần thì lấy phần đó, không thì để trống (vẫn trỏ được về chương).
          const named = parts.filter(part => part.id);
          const order = new Map(named.map((part, index) => [part.id, index]));
          passage.items = items.filter(item => item.card.type === type)
            .map(item => ({ item, part: named.find(part => part.id === item.part) || (named.length === 1 ? named[0] : null) }))
            .map((entry, index) => ({ ...entry, index })).sort((x, y) => (order.get(x.part?.id) ?? Infinity) - (order.get(y.part?.id) ?? Infinity) || x.index - y.index)
            .map(({ item, part }) => {
              const next = shuffleChoices(item);
              if (!part) return next;
              const label = String(next.card.explanation || '').trim();
              const src = { chapter: chapter.title, part: part.id, title: part.title, rows: [part.lines[0].row, part.lines[part.lines.length - 1].row] };
              return { ...next, card: next.card.type === 'mcq' ? { ...next.card, explanation: [label, partText(part)].filter(Boolean).join('\n') } : next.card, src };
            });
          if (!passage.items.length) throw new Error(`Claude không trả về ${label} nào.`);
        } catch (error) { warn(`${where}${error?.message || 'Lỗi không rõ.'}`); }
        // Lỗi, không ra câu nào thì bỏ đoạn đó (dòng nguồn hết nổi).
        if (!passage.items.length) state.qa.passages = state.qa.passages.filter(item => item !== passage);
        keepQa();
      }
    }, { timed: true });
    state.qaRunning = ''; state.qaWhole = false; state.float = null; draw();
  };
  // 0.7.14 (anh chốt): bài toàn câu hỏi (đề trắc nghiệm đã chuẩn hoá) thì "Tạo câu hỏi" chuyển thẳng các câu của mục Ôn luyện
  //   sang Bộ câu hỏi, không gọi Claude. Câu đã có (đang chờ Lưu hoặc đã trong bộ thẻ) thì bỏ qua, bấm lại không bị trùng.
  const makeQuiz = () => {
    const have = new Set([...(state.deckCards || []), ...state.qa.passages.flatMap(passage => (passage.items || []).map(item => item.card.id))]);
    const found = quizPassages(state.md.normalize);
    const fresh = found.filter(entry => !have.has(entry.card.id));
    state.selection = null; state.float = null; state.error = ''; state.qaView = 'draft';
    if (!fresh.length) { addNotice(found.length ? 'Các câu của bài đã có trong Bộ câu hỏi.' : 'Mục Ôn luyện chưa đọc được câu nào (cần dạng "Câu 1." + "- Đáp án: …").'); draw(); return; }
    fresh.forEach((entry, at) => state.qa.passages.push({ id: `q${Date.now().toString(36)}${at}`, source: state.qa.source, lines: entry.lines, keys: entry.keys, rowStart: entry.rowStart, focus: '', items: [{ card: entry.card, aid: { guide: '', hints: [] } }] }));
    keepQa();
    const check = fresh.filter(entry => entry.check.length).map(entry => entry.number);
    const mine = fresh.filter(entry => (entry.card.type === 'mcq' ? entry.card.choices[entry.card.correct] : entry.card.back).trim().endsWith('..')).length;
    addNotice(`Đã chuyển ${fresh.length} câu sang Bộ câu hỏi${mine ? `, ${mine} câu em tự chọn đáp án (dấu "..")` : ''}.${check.length ? ` Câu cần anh kiểm tay: ${check.join(', ')}.` : ''}`);
    draw();
  };
  const makeAll = () => (isQuizLesson(state.md.normalize) ? makeQuiz() : makeQuestions('mcq', { whole: true }));
  // Nút "Tạo" trên một thẻ: anh ghi câu hỏi (mặt trước), Claude soạn lựa chọn/mặt sau + hướng dẫn. Chỉ khoá nút của thẻ đó.
  const fillCard = async (pid, index) => {
    const start = findPassage(pid)?.items?.[index];
    if (!start) return;
    const ask = start.card.type === 'mcq' ? start.card.question : start.card.front;
    if (!String(ask || '').trim()) { state.error = 'Ghi câu hỏi trước đã.'; draw(); return; }
    const id = start.card.id;
    state.filling.add(id); state.error = ''; draw();
    try {
      const info = { semester: semesterFolder(session.semester), course: heading.course, lecturer: heading.lecturer, lesson: lessonName };
      const raw = await lessonClaude(fillQuestionPrompt({ info, card: start.card, context: { normalize: state.md.normalize } }), readModel('cards'));
      // Trong lúc chờ anh có thể đã sửa/xoá thẻ khác: tìm lại thẻ theo mã, lấy bản mới nhất anh đang sửa.
      const passage = findPassage(pid);
      const at = passage?.items?.findIndex(item => item.card.id === id) ?? -1;
      if (at < 0) return;
      const parsed = parseFill(raw, passage.items[at].card);
      const { aid, shuffle } = parsed;
      const { card } = parsed;
      passage.items[at] = shuffle ? shuffleChoices({ card, aid }) : { card, aid };
      keepQa();
    } catch (error) { warn(error?.message || 'Lỗi không rõ.'); }
    finally { state.filling.delete(id); draw(); }
  };
  // Lưu một câu (nút Lưu trên câu đó). Câu đã lưu rời khỏi đoạn; đoạn hết câu thì đóng lại.
  // Bấm Lưu: câu rời khỏi danh sách ngay, việc lưu chạy ngầm theo hàng đợi (không khoá giao diện, không vẽ lại khi anh đang gõ câu khác).
  // Google Docs của bước chỉ cập nhật một lần khi đóng hộp (trước đây mỗi lần Lưu là đẩy Docs nên rất chậm).
  let saveQueue = Promise.resolve();
  let docsDirty = false;
  // Số trên "Bộ câu hỏi (N)" = số thẻ đang có trong bộ thẻ của bài (theo database của app đang mở); xoá thẻ ở Anki thì giảm.
  const showCount = () => refreshCounts();
  // Tag đang lưu của hai bộ: có thì hiện sẵn; không đọc được thì giữ gợi ý và không tự ghi.
  const loadTags = async () => {
    try {
      const tags = await loadDeckTags();
      const saved = { main: deckTag(tags, deck.deckId)?.key || '', practice: deckTag(tags, practiceDeck.deckId)?.key || '' };
      for (const which of ['main', 'practice']) if (saved[which]) state.tags[which] = saved[which];
      state.savedTags = saved;
    } catch (error) { console.warn('Đọc tag bộ thẻ', error); }
  };
  const loadDeckCards = async () => {
    let cards;
    try { const current = await loadDeckForEdit(deck.deckId); cards = current?.cards || []; state.deckStatus = current?.status || 'draft'; } catch { return; /* giữ số cũ */ }
    state.deckCards = cards.map(card => card.id);
    state.savedCards = cards;
    // Câu đã đăng anh đang sửa dở (chưa bấm Lưu) giữ nguyên chữ đang sửa.
    const editing = new Map((state.savedPassage?.items || []).filter(item => state.savedDirty.has(item.card.id)).map(item => [item.card.id, item]));
    state.savedPassage = { id: SAVED, keys: [], lines: [], items: cards.map(card => editing.get(card.id) || { card: { ...card, choices: [...(card.choices || [])] } }) };
    refreshCounts();
    const dropped = dropSaved();
    if (dropped) addNotice(`Đã bỏ ${dropped} câu nháp vì đã có trong bộ thẻ (tránh lưu trùng).`);
  };
  // Thẻ trắc nghiệm khi Lưu: nhận xét ghép lại đúng thứ tự lựa chọn.
  const readyCard = raw => normalizeCard(raw.type === 'mcq' ? { ...raw, explanation: composeExplain(explainParts(raw.explanation, raw.choices.slice(0, 4)), raw.choices.slice(0, 4), raw.correct) } : raw);
  // "Lưu tất cả": gom mọi thẻ đang hiện (trừ đoạn đang tạo) thành một lần ghi bộ thẻ + một lần ghi nhật ký md. Thẻ chưa đủ thì để lại.
  const saveAll = () => {
    const picked = [];
    let skipped = 0;
    for (const passage of state.qa.passages) {
      if (passage.id === state.qaRunning) continue;
      for (const item of [...(passage.items || [])]) {
        const card = readyCard(item.card);
        if (validateCard(card)) { skipped += 1; continue; }
        picked.push({ passage, item, card });
      }
    }
    if (!picked.length) { state.error = skipped ? `Chưa có thẻ nào đủ để lưu (${skipped} thẻ còn thiếu câu hỏi, lựa chọn hoặc đáp án).` : ''; draw(); return; }
    for (const { passage, item } of picked) passage.items.splice(passage.items.indexOf(item), 1);
    const entries = picked.map(({ passage, item }) => ({ passage, item }));
    entries.forEach(entry => pending.add(entry));
    state.qa.passages = state.qa.passages.filter(passage => passage.id === state.qaRunning || passage.items.length);
    state.error = skipped ? `Đã lưu ${picked.length} thẻ. Còn ${skipped} thẻ chưa đủ (thiếu câu hỏi, lựa chọn hoặc đáp án) nên để lại.` : '';
    keepQa(); draw();
    saveQueue = saveQueue.then(async () => {
      try {
        const current = await loadDeckForEdit(deck.deckId);
        const meta = { courseId: deck.courseId, lecturerId: deck.lecturerId, slug: deck.slug, number: deck.number, date: deck.date, title: deck.title };
        const have = new Set((current?.cards || []).map(card => card.id));
        const fresh = picked.map(entry => entry.card).filter(card => !have.has(card.id)); // câu đã có trong bộ thẻ thì không thêm lần nữa
        if (fresh.length) await saveDeck(deck.deckId, meta, [...(current?.cards || []), ...fresh], current?.status || 'draft', { uid: editor.uid, name: editor.name });
        state.deckCards = [...have, ...fresh.map(card => card.id)];
        entries.forEach(entry => pending.delete(entry));
        keepQa();
        showCount();
        keepTag('main').catch(error => console.warn('Tag bộ thẻ', error));
      } catch (error) {
        // Không lưu được: trả các thẻ về lại danh sách để anh bấm lần nữa.
        entries.forEach(entry => pending.delete(entry));
        for (const { passage, item } of picked) { if (!state.qa.passages.includes(passage)) state.qa.passages.push(passage); passage.items.push(item); }
        keepQa();
        state.error = `Chưa lưu được ${picked.length} thẻ: ${error?.message || error}`;
        draw();
        return;
      }
      const aids = picked.map(({ card, item }) => questionAid({ deckId: deck.deckId, card, aid: item.aid, uid: editor.uid, model: readModel('cards') })).filter(Boolean);
      try { if (aids.length) await saveCardAids(aids); } catch (error) { console.warn('Hướng dẫn soạn sẵn', error); }
      try {
        let text = (await vaultRead(state.vault, stageFile(folder, 'cards'))) || '';
        for (const passage of new Set(picked.map(entry => entry.passage))) {
          const cards = picked.filter(entry => entry.passage === passage).map(entry => entry.card);
          text = addQuestionsSection(text, passage.keys, questionsSection({ passage: passage.lines.join('\n'), focus: passage.focus, cards, keys: passage.keys }));
        }
        state.md.cards = text;
        await write('cards', text);
        docsDirty = true;
      } catch (error) { console.warn('Ghi file Bộ câu hỏi', error); }
      draw();
    });
  };
  const savePassage = (id, index) => {
    const passage = findPassage(id);
    const item = passage?.items?.[index];
    if (!item) return;
    const card = readyCard(item.card);
    const problem = validateCard(card);
    if (problem) { state.error = problem; draw(); return; }
    state.error = '';
    passage.items.splice(index, 1);
    const entry = { passage, item };
    pending.add(entry);
    const emptied = !passage.items.length;
    if (emptied) state.qa.passages = state.qa.passages.filter(entry => entry !== passage);
    keepQa(); dropCard(id, index);
    saveQueue = saveQueue.then(async () => {
      try {
        const current = await loadDeckForEdit(deck.deckId);
        const meta = { courseId: deck.courseId, lecturerId: deck.lecturerId, slug: deck.slug, number: deck.number, date: deck.date, title: deck.title };
        const have = (current?.cards || []).map(item => item.id);
        if (!have.includes(card.id)) await saveDeck(deck.deckId, meta, [...(current?.cards || []), card], current?.status || 'draft', { uid: editor.uid, name: editor.name });
        state.deckCards = have.includes(card.id) ? have : [...have, card.id];
        pending.delete(entry);
        keepQa();
        showCount();
        keepTag('main').catch(error => console.warn('Tag bộ thẻ', error));
      } catch (error) {
        // Không lưu được: đưa câu về lại danh sách để anh bấm Lưu lần nữa.
        pending.delete(entry);
        if (!state.qa.passages.includes(passage)) state.qa.passages.push(passage);
        passage.items.splice(Math.min(index, passage.items.length), 0, item);
        keepQa();
        state.error = `Chưa lưu được câu "${(card.front || card.question || '').slice(0, 60)}": ${error?.message || error}`;
        draw();
        return;
      }
      // Hướng dẫn soạn sẵn (cardAids) và file Obsidian: lỗi thì câu hỏi vẫn đã vào Phòng học.
      const aid = questionAid({ deckId: deck.deckId, card, aid: item.aid, uid: editor.uid, model: readModel('cards') });
      try { if (aid) await saveCardAids([aid]); } catch (error) { console.warn('Hướng dẫn soạn sẵn', error); }
      try {
        const text = (await vaultRead(state.vault, stageFile(folder, 'cards'))) || '';
        state.md.cards = addQuestionsSection(text, passage.keys, questionsSection({ passage: passage.lines.join('\n'), focus: passage.focus, cards: [card], keys: passage.keys }));
        await write('cards', state.md.cards);
        docsDirty = true;
      } catch (error) { console.warn('Ghi file Bộ câu hỏi', error); }
    });
  };
  // Sửa câu đã đăng (danh sách yy): thay đúng câu đó trong bộ thẻ, giữ thứ tự và trạng thái ẩn.
  const updateSaved = index => {
    const item = state.savedPassage?.items?.[index];
    if (!item) return;
    const card = readyCard(item.card);
    const problem = validateCard(card);
    if (problem) { state.error = problem; draw(); return; }
    state.error = '';
    saveQueue = saveQueue.then(async () => {
      try {
        const current = await loadDeckForEdit(deck.deckId);
        const cards = current?.cards || [];
        const at = cards.findIndex(entry => entry.id === card.id);
        if (at < 0) throw new Error('câu này không còn trong bộ thẻ');
        const merged = { ...cards[at], ...card };
        if ('hidden' in cards[at]) merged.hidden = cards[at].hidden;
        const next = [...cards]; next[at] = merged;
        const meta = { courseId: deck.courseId, lecturerId: deck.lecturerId, slug: deck.slug, number: deck.number, date: deck.date, title: deck.title };
        await saveDeck(deck.deckId, meta, next, current?.status || 'draft', { uid: editor.uid, name: editor.name });
        state.savedDirty.delete(card.id);
        state.savedCards = next;
        addNotice(`Đã lưu câu ${index + 1}.`);
      } catch (error) { state.error = `Chưa lưu được câu ${index + 1}: ${error?.message || error}`; }
      draw();
    });
  };
  // Xoá câu đã lấy khỏi bộ thẻ (hỏi trước). Câu bị lưu trùng (cùng mã) thì chỉ bỏ đúng bản đang bấm, giữ bản kia.
  const deleteSaved = async index => {
    const item = state.savedPassage?.items?.[index];
    if (!item) return;
    const name = String(item.card.question || item.card.front || '').replace(/\s+/g, ' ').slice(0, 80);
    if (!(await askConfirm(`Xoá câu ${index + 1} khỏi bộ thẻ?\n\n${name}`, { ok: 'Xoá' }))) return;
    const id = item.card.id;
    const nth = state.savedPassage.items.slice(0, index).filter(entry => entry.card.id === id).length;
    state.error = '';
    saveQueue = saveQueue.then(async () => {
      try {
        const current = await loadDeckForEdit(deck.deckId);
        const cards = current?.cards || [];
        const spots = cards.map((entry, at) => (entry.id === id ? at : -1)).filter(at => at >= 0);
        if (!spots.length) throw new Error('câu này không còn trong bộ thẻ');
        const drop = spots[Math.min(nth, spots.length - 1)];
        const next = cards.filter((_, at) => at !== drop);
        const meta = { courseId: deck.courseId, lecturerId: deck.lecturerId, slug: deck.slug, number: deck.number, date: deck.date, title: deck.title };
        await saveDeck(deck.deckId, meta, next, current?.status || 'draft', { uid: editor.uid, name: editor.name });
        state.savedCards = next;
        state.deckCards = next.map(card => card.id);
        const at = state.savedPassage.items.indexOf(item);
        if (at >= 0) state.savedPassage.items.splice(at, 1);
        if (!next.some(card => card.id === id)) state.savedDirty.delete(id);
        addNotice(`Đã xoá câu khỏi bộ thẻ: ${name}`);
      } catch (error) { state.error = `Chưa xoá được câu ${index + 1}: ${error?.message || error}`; }
      draw();
    });
  };
  const editField = target => {
    const passage = findPassage(target.dataset.qaP);
    const item = passage?.items?.[Number(target.dataset.qaI)];
    if (!item) return;
    const field = target.dataset.qaField;
    const card = item.card;
    // Trắc nghiệm: tách Giải thích theo lựa chọn hiện tại (trước khi sửa), sửa phần tương ứng rồi ghép lại đúng thứ tự.
    const parts = card.type === 'mcq' ? explainParts(card.explanation, card.choices.slice(0, 4)) : null;
    if (field === 'correct') card.correct = Number(target.value);
    else if (field === 'choice') card.choices[Number(target.dataset.qaK)] = target.value;
    else if (field === 'explanation' && parts) parts.rest = target.value;
    else card[field] = target.value;
    if (parts && ['correct', 'choice', 'explanation'].includes(field)) card.explanation = composeExplain(parts, card.choices.slice(0, 4), card.correct);
    if (passage.id === SAVED) { state.savedDirty.add(card.id); return; }
    keepQa();
  };
  const openStageDoc = async () => {
    let url = state.docs.lesson || state.docs.outline; // Docs Tổng quan cũ cùng mã, nay là Docs bài Chuẩn hoá
    if (!url) url = await driveFindDoc(state.docs.docKey || lessonDocKeyOf(key));
    if (!url) throw new Error('Bài chưa có Google Docs. Bấm "Cập nhật từ Obsidian" để tạo.');
    state.docs.lesson = url;
    saveDocs(key, state.docs);
    await openLink(url);
  };

  panel.addEventListener('click', event => {
    const target = event.target.closest('button');
    // Bấm ra ngoài danh sách Mode thì đóng danh sách (nút vừa bấm vẫn chạy bình thường).
    if (state.modeOpen && !target?.matches('[data-lesson-mode-toggle], [data-lesson-mode]')) { state.modeOpen = false; draw(); }
    if (!target || target.disabled) return;
    if (target.matches('[data-lesson-mode-toggle]')) { state.modeOpen = !state.modeOpen; state.modeTarget = target.dataset.lessonModeToggle; draw(); return; }
    if (target.matches('[data-lesson-mode]')) { writeModel(state.modeTarget, target.dataset.lessonMode); state.modeOpen = false; draw(); return; }
    if (target.matches('[data-lesson-close]')) { close(); return; }
    if (target.matches('[data-lesson-tag]')) {
      const which = target.dataset.lessonTag;
      state.tags[which] = target.dataset.tagKey;
      draw();
      keepTag(which).catch(error => { state.error = `Chưa lưu được tag: ${error?.message || error}`; draw(); });
      return;
    }
    if (target.matches('[data-qa-view]')) {
      if (state.editing) finishEdit();
      state.stage = stageIndex('cards'); state.qaView = target.dataset.qaView; state.error = ''; state.modeOpen = false; draw();
      loadDeckCards().then(() => { if (STAGES[state.stage].id === 'cards') draw(); });
      return;
    }
    if (target.matches('[data-lesson-step]')) {
      if (state.editing) finishEdit();
      state.stage = Number(target.dataset.lessonStep); state.error = ''; state.modeOpen = false; draw();
      // Mở Bộ câu hỏi: đọc lại bộ thẻ (anh có thể vừa xoá/sửa thẻ ở Anki) để số và dòng mờ đúng.
      if (STAGES[state.stage].id === 'cards') {
        loadDeckCards().then(() => { if (STAGES[state.stage].id === 'cards') draw(); });
        reloadSource().then(changed => { if (changed && STAGES[state.stage].id === 'cards') draw(); }); // 0.6.92: anh vừa sửa trong Obsidian cũng thấy ngay
      }
      return;
    }
    if (target.matches('[data-ring]')) {
      const id = target.dataset.ringStage;
      const kind = target.dataset.ring;
      state.stage = stageIndex(id);
      if (kind === 'obsidian') { work('Đang mở Obsidian…', () => vaultOpen(state.vault, stageFile(folder, id))); return; }
      if (kind === 'docs') { work('Đang mở Google Docs…', () => openStageDoc(id)); return; }
    }
    if (target.matches('[data-lesson-change]')) {
      work('Đang xem thay đổi…', async () => { if (await showLessonChange(change, { session, lessonIndex, deckId: deck.deckId, driveUrl })) openLessonBuilder(args); });
      return;
    }
    // Cập nhật từ Obsidian: đọc lại 4 file, lưu lại Google Docs của các bước đã có.
    // ↻ Cập nhật (0.7.1): lưu chữ đang sửa vào Obsidian, đọc lại file Obsidian (anh có thể sửa bên đó), dựng lại Google Docs; xong thì tắt sáng.
    if (target.matches('[data-lesson-sync]')) {
      work('Đang cập nhật Obsidian và Google Docs…', async () => {
        clearTimeout(docTimer);
        await liveSave(); await saving; await docRun; clearTimeout(docTimer);
        if (state.editing) await finishEdit();
        await sync();
        stageDirty.clear();
        // Docs lỗi (mạng, chưa đăng nhập Drive…) thì ↻ vẫn sáng để anh bấm lại.
        for (const stage of STAGES) if ((await pushDoc(stage.id)) === false) stageDirty.add(stage.id);
        markDirty();
        addNotice('Đã lưu Obsidian và cập nhật Google Docs.');
      });
      return;
    }
    if (target.matches('[data-lesson-slide]')) { openDriveFile(slideUrl).catch(() => {}); return; }
    if (target.matches('[data-lesson-import]')) { work('Đang mở thư mục Tải về…', () => useText(lessonImportFile, 'import')); return; }
    if (target.matches('[data-lesson-paste]')) { work('Đang dán nội dung…', () => useText(lessonPasteText, 'paste')); return; }
    if (target.matches('[data-lesson-all]')) {
      const at = STAGES[state.stage].id;
      if (at === 'normalize') { state.stage = stageIndex('cards'); state.selection = null; state.float = null; draw(); reloadSource().then(makeAll); return; }
      work(at === 'extract' ? 'Đang chuẩn hoá…' : 'Đang soạn bài…', () => runAll({ force: at === 'extract' }), { timed: true });
      return;
    }
    if (target.matches('[data-qa-make-all]')) { state.selection = null; state.float = null; makeAll(); return; }
    if (target.matches('[data-qa-make]')) { makeQuestions('mcq'); return; }
    // Thêm thẻ trống để anh tự soạn: hiện ở đầu danh sách bên phải, con trỏ vào ô đầu tiên.
    if (target.matches('[data-qa-add]')) {
      state.qaView = 'draft';
      // Đang bôi đen bên trái: Claude soạn đúng loại thẻ của nút từ vùng chọn. Không bôi đen: thêm thẻ trống để anh tự soạn.
      if (hasSelection()) { makeQuestions(target.dataset.qaAdd === 'flip' ? 'flip' : 'mcq'); return; }
      let passage = findPassage(MANUAL_PASSAGE);
      if (!passage) { passage = { id: MANUAL_PASSAGE, source: '', lines: [], keys: [], focus: '', items: [] }; state.qa.passages.unshift(passage); }
      passage.items.unshift(blankQuestion(target.dataset.qaAdd));
      state.error = '';
      keepQa(); draw();
      const work = panel.querySelector('.lesson-qa-work'); if (work) work.scrollTop = 0;
      panel.querySelector(`[data-qa-p="${MANUAL_PASSAGE}"][data-qa-i="0"][data-qa-field]:not([type=radio])`)?.focus();
      return;
    }
    if (target.matches('[data-qa-prompt]')) { state.prompt = state.prompt === null ? (readRules() || DEFAULT_QUESTION_RULES) : null; state.float = null; draw(); return; }
    if (target.matches('[data-qa-prompt-close]')) { state.prompt = null; draw(); return; }
    if (target.matches('[data-qa-prompt-reset]')) { state.prompt = DEFAULT_QUESTION_RULES; draw(); return; }
    if (target.matches('[data-qa-prompt-save]')) {
      const value = String(state.prompt || '').trim();
      writeRules(value && value !== DEFAULT_QUESTION_RULES.trim() ? value : '');
      state.prompt = null; draw(); return;
    }
    if (target.matches('[data-qa-level]')) {
      const item = findPassage(target.dataset.qaLevel)?.items?.[Number(target.dataset.qaI)];
      if (!item) return;
      const current = cardLabel(item.card.explanation)?.level;
      const next = LEVELS[(LEVELS.findIndex(level => level.id === current) + 1) % LEVELS.length].id;
      item.card = { ...item.card, explanation: setLabelLevel(item.card.explanation, next) };
      if (target.dataset.qaLevel === SAVED) { state.savedDirty.add(item.card.id); draw(); return; }
      keepQa(); draw(); return;
    }
    if (target.matches('[data-qa-fill]')) { fillCard(target.dataset.qaFill, Number(target.dataset.qaI)); return; }
    if (target.matches('[data-qa-save-all]')) { saveAll(); return; }
    if (target.matches('[data-qa-update]')) { updateSaved(Number(target.dataset.qaUpdate)); return; }
    if (target.matches('[data-qa-delete-saved]')) { deleteSaved(Number(target.dataset.qaDeleteSaved)); return; }
    if (target.matches('[data-deck-menu]')) { state.deckMenu = !state.deckMenu; draw(); return; }
    if (target.matches('[data-deck-act]')) { deckAction(target.dataset.deckAct, target); return; }
    if (target.matches('[data-qa-save-card]')) { savePassage(target.dataset.qaSaveCard, Number(target.dataset.qaI)); return; }
    if (target.matches('[data-qa-remove-card]')) {
      const passage = findPassage(target.dataset.qaRemoveCard);
      passage?.items?.splice(Number(target.dataset.qaI), 1);
      // Bỏ hết câu thì đoạn cũng đóng (dòng nguồn hết mờ nếu chưa lưu câu nào của đoạn).
      if (passage && !passage.items.length) state.qa.passages = state.qa.passages.filter(item => item.id !== passage.id);
      keepQa(); dropCard(target.dataset.qaRemoveCard, Number(target.dataset.qaI));
      return;
    }
  });
  // Bấm nút Tạo câu hỏi không làm mất vùng bôi đen.
  panel.addEventListener('mousedown', event => { if (event.target.closest('[data-qa-make], [data-qa-add]')) event.preventDefault(); });
  // Kéo thanh giữa nguồn / soạn câu hỏi để chỉnh độ rộng hai bên.
  panel.addEventListener('pointerdown', event => {
    const split = event.target.closest('[data-qa-split]');
    if (!split) return;
    event.preventDefault();
    const grid = split.parentElement;
    const box = grid.getBoundingClientRect();
    const move = ev => { state.qaLeft = Math.round(Math.min(75, Math.max(20, ((ev.clientX - box.left) / box.width) * 100))); grid.style.setProperty('--qa-left', `${state.qaLeft}%`); };
    const stop = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', stop); grid.classList.remove('is-resizing'); try { localStorage.setItem(SPLIT_KEY, String(state.qaLeft)); } catch { /* bỏ qua */ } fitAll(); };
    grid.classList.add('is-resizing');
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
  });
  panel.addEventListener('keydown', event => {
    const liveBox = event.target.closest?.('[data-live]');
    if (liveBox) {
      if (event.key === 'Tab' && !event.isComposing && !event.metaKey && !event.ctrlKey && caretCell(liveBox)) { event.preventDefault(); cellTab(liveBox, caretCell(liveBox), event.shiftKey); return; }
      if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && !event.shiftKey && !event.isComposing && caretCell(liveBox) && cellExit(liveBox, caretCell(liveBox), event.key === 'ArrowDown')) { event.preventDefault(); return; }
      if (event.key === 'Enter' && !event.isComposing && !event.metaKey && !event.ctrlKey) { event.preventDefault(); if (cellsClear(liveBox) === 'mixed') return; liveJoin(liveBox); liveEnter(liveBox); return; }
      // 0.7.9: Backspace / Delete qua chỗ nối hai dòng và bôi đen nhiều dòng tự làm trên md (trình duyệt làm thì dính dòng, để lại dấu chấm rỗng).
      if ((event.key === 'Backspace' || event.key === 'Delete') && !event.isComposing) { if (liveDelete(liveBox, event.key === 'Delete')) event.preventDefault(); return; }
      // Gõ chữ đè lên vùng bôi đen nhiều dòng: xoá vùng chọn trước, để trình duyệt gõ chữ vào chỗ nối.
      //   Chữ thường: tự ghi luôn chữ vừa gõ (WebKit gõ vào chỗ hai dấu cách liền nhau thì nuốt mất một dấu). Bộ gõ (Telex đang soạn): chỉ xoá.
      if (!event.metaKey && !event.ctrlKey && !event.altKey && event.key.length === 1 && event.keyCode !== 229 && !event.isComposing) { const cleared = cellsClear(liveBox); if (cleared === 'mixed' || (!cleared && liveJoin(liveBox, event.key))) event.preventDefault(); return; }
      if (!event.metaKey && !event.ctrlKey && (event.key === 'Process' || event.keyCode === 229)) { if (!cellsClear(liveBox)) liveJoin(liveBox); }
      const undoKey = (event.metaKey || event.ctrlKey) && !event.altKey && !event.isComposing && event.key.toLowerCase();
      if (undoKey === 'z' || undoKey === 'y') { event.preventDefault(); undoStep(undoKey === 'y' || event.shiftKey); return; }
      if (event.key === 'Tab' && !event.isComposing) { event.preventDefault(); fmtApply(event.shiftKey ? 'outdent' : 'indent'); }
      const letter = (event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase();
      if (letter === 'b' || letter === 'i') { event.preventDefault(); fmtApply(letter === 'b' ? 'bold' : 'italic'); }
      return;
    }
  });
  // 0.6.85: khung Nội dung / Chuẩn hoá sửa liền mạch như Google Docs — bấm một lần vào đâu cũng có dấu nháy, sửa qua nhiều dòng.
  //   Không vẽ lại khi đang gõ (giữ dấu nháy): md luôn dựng lại từ bản gốc lúc vẽ + chữ từng khối trên khung.
  //   Khối = đoạn, tiêu đề, dòng gạch đầu, ô bảng; công thức, link [[…]], ghi chú là chip giữ chữ gốc (data-raw).
  const liveHtml = md => markdownHtml(md).replace(/>\n</g, '><'); // khung sửa được giữ khoảng trắng như chữ: bỏ xuống dòng giữa các thẻ
  const liveBlocks = box => [...box.querySelectorAll('[data-cell], li, h1, h2, h3, h4, h5, h6, p')].filter(el => !el.closest('.md-block'));
  const liveKey = el => (el.dataset.cell ? `c${el.dataset.cell}` : el.dataset.line !== undefined ? `l${el.dataset.line}` : '');
  // Ô bảng (0.7.10): xuống dòng trong ô (<br>) ghi thành <br>, dấu | thành \| (cellMd); <br> thừa ở đầu/cuối ô (WebKit tự thêm) bỏ đi.
  const cellText = el => { const copy = el.cloneNode(true); copy.querySelectorAll('br').forEach(br => br.replaceWith('\u0002')); return cellMd(mdFromEdit(copy).replace(/\s*\n\s*/g, ' ').replace(/^[\s\u0002]+|[\s\u0002]+$/g, '').replace(/\s*\u0002\s*/g, '\n')); };
  const liveText = el => (el.dataset?.cell ? cellText(el) : mdFromEdit(el).replace(/\s*\n\s*/g, ' ').trim());
  const liveKind = el => (el.dataset.cell ? 'cell' : /^H\d$/.test(el.tagName) ? 'heading' : el.tagName === 'LI' ? 'item' : el.matches('.md-meta') ? 'meta' : 'para');
  // Khối không phải dòng chữ (bảng, công thức $$, đường kẻ): nhớ dòng đầu–cuối để biết khi bị xoá trên khung.
  const liveSpans = box => [...box.querySelectorAll('.md-table[data-end], .md-block[data-end], hr[data-end]')].map(el => ({ start: Number(el.dataset.line), end: Number(el.dataset.end), table: el.matches('.md-table') }));
  const liveRemember = () => {
    clearTimeout(live?.timer);
    const box = panel.querySelector('[data-live]');
    if (!box) { live = null; return; }
    if (box.contentEditable !== 'plaintext-only') box.setAttribute('contenteditable', 'true'); // trình duyệt chưa nhận plaintext-only
    live = { id: box.dataset.live, rows: state.md[box.dataset.live].replace(/\r/g, '').split('\n'), base: new Map(liveBlocks(box).map(el => [liveKey(el), liveText(el)])), spans: liveSpans(box), dirty: false, composing: false, timer: 0 };
  };
  // Dựng md từ khung: khối cũ đổi chữ thì thay phần chữ của dòng đó; khối mới (Enter) chèn dòng ngay sau khối đứng trước; dòng gạch/đoạn bị xoá hết thì bỏ dòng.
  // Trả md + số dòng của từng khối trong md mới (để thanh định dạng đổi đúng dòng rồi đặt lại dấu nháy).
  const liveBuild = box => {
    const rows = live.rows.map(row => [{ text: row, el: null }]);
    const head = [], seen = new Set();
    let last = -1;
    for (const el of liveBlocks(box)) {
      const key = liveKey(el), text = liveText(el);
      if (key && live.base.has(key) && !seen.has(key) && el.dataset.newPrefix === undefined) {
        seen.add(key);
        const [line, col = -1] = key.slice(1).split(':').map(Number);
        last = line;
        rows[line][0].el = el;
        if (text !== live.base.get(key)) { const parts = splitLine(rows[line][0].text, liveKind(el), col); if (parts) rows[line][0].text = parts.join(text); }
        continue;
      }
      if (key.startsWith('c')) continue; // ô bảng do trình duyệt nhân bản: bỏ
      const prefix = el.dataset.newPrefix ?? (key ? splitLine(live.rows[Number(key.slice(1))], liveKind(el))?.join('') : '') ?? '';
      (last < 0 ? head : rows[last]).push({ text: prefix + text + (el.dataset.newSuffix ?? ''), el });
    }
    for (const key of live.base.keys()) if (key.startsWith('l') && !seen.has(key)) rows[Number(key.slice(1))][0].text = null;
    // Bảng / công thức $$ / đường kẻ bị xoá thì bỏ dòng md của chúng (0.6.89).
    const cellRows = new Map();
    for (const key of live.base.keys()) if (key.startsWith('c')) { const line = Number(key.slice(1).split(':')[0]); cellRows.set(line, cellRows.get(line) || seen.has(key)); }
    const present = new Set(liveSpans(box).map(span => span.start));
    for (const line of goneSpanLines(live.spans, present, cellRows)) rows[line][0].text = null;
    const lines = [...head, ...rows.flat()].filter(row => row.text !== null);
    return { md: lines.map(row => row.text).join('\n'), lineOf: new Map(lines.map((row, at) => [row.el, at]).filter(([el]) => el)) }; // số dòng tính trên cả file (kể cả dòng trống)
  };
  const liveMd = box => liveBuild(box).md;
  // 0.6.92: sang bước Bộ câu hỏi thì đọc lại file Chuẩn hoá (anh có thể vừa sửa trong Obsidian). Đợi lưu xong chỗ vừa sửa trên khung trước.
  let saving = Promise.resolve();
  const reloadSource = async () => {
    await saving.catch(() => {});
    if (!state.vault || state.editing || live?.dirty) return false;
    const text = await vaultRead(state.vault, stageFile(folder, state.qa.source)).catch(() => null);
    if (text === null || text === undefined || text === state.md[state.qa.source]) return false;
    state.md[state.qa.source] = text;
    return true;
  };
  const liveSave = () => {
    const box = panel.querySelector('[data-live]');
    if (!live?.dirty || !box || box.dataset.live !== live.id) return Promise.resolve();
    clearTimeout(live.timer); live.dirty = false;
    const id = live.id, md = liveMd(box);
    if (md === state.md[id]) return Promise.resolve();
    state.md[id] = md;
    const status = panel.querySelector('[data-node-status="normalize"]'); // sửa Nội dung: Chuẩn hoá hiện "Cần chạy lại" ngay (0.6.90)
    if (status) status.textContent = nodeStatus('normalize');
    return (saving = vaultWrite(state.vault, stageFile(folder, id), md))
      .then(() => { dirtyAdd(id); }) // Google Docs cập nhật một lần khi đóng hộp
      .catch(error => { warn(`Chưa lưu được Obsidian: ${error?.message || error}`); draw(); });
  };
  const liveLater = () => { if (!live) return; markDirty(); if (stageDirty.size) autoDoc(); clearTimeout(live.timer); live.timer = setTimeout(() => { if (live && !live.composing) liveSave(); }, 1000); };
  // Bản sao một đoạn của khung (từ điểm from tới điểm to) để đọc lại md của phần chữ đó.
  const piece = (from, to) => { const part = document.createRange(); part.setStart(...from); part.setEnd(...to); const holder = document.createElement('div'); holder.append(part.cloneContents()); return holder; };
  const chipIn = el => el.querySelector('[data-raw]:not([hidden])');
  const subList = block => [...block.childNodes].findIndex(child => /^(UL|OL)$/.test(child.tagName));
  const ownEnd = block => { const end = subList(block); return [block, end < 0 ? block.childNodes.length : end]; };
  // Chữ md của phần đầu (trước dấu nháy) / phần sau (sau dấu nháy) của một khối, giữ khoảng trắng ở chỗ nối.
  const mdPart = el => mdFromEdit(el).replace(/\s*\n\s*/g, ' ');
  const isEmptyPart = el => { const shown = el.cloneNode(true); shown.querySelectorAll('[hidden]').forEach(node => node.remove()); return !liveText(shown) && !chipIn(shown); }; // số mục ẩn của tiêu đề không tính
  const endOffset = block => hiddenLen(block) + textNodes(block).reduce((sum, node) => sum + node.nodeValue.length, 0);
  // Dòng gạch đầu ngoài cùng → đoạn thường (rỗng) ngay chỗ đó; tách danh sách làm hai nếu còn dòng phía sau, dòng con giữ nguyên ngay dưới.
  const itemToPara = block => {
    const end = subList(block);
    const list = block.parentElement, para = document.createElement('p');
    para.dataset.newPrefix = ''; para.append(document.createElement('br'));
    const after = [...list.children].slice([...list.children].indexOf(block) + 1);
    const kids = end < 0 ? null : block.childNodes[end];
    list.after(para);
    if (kids) para.after(kids);
    if (after.length) { const rest = document.createElement(list.tagName); rest.append(...after); (kids || para).after(rest); }
    block.remove();
    if (!list.children.length) list.remove();
    const caret = document.createRange(); caret.setStart(para, 0); caret.collapse(true);
    const selection = document.getSelection(); selection.removeAllRanges(); selection.addRange(caret);
    live.dirty = true; liveLater();
  };
  // Vùng bôi đen qua nhiều dòng: còn một dòng = phần trước vùng chọn của dòng đầu + phần sau vùng chọn của dòng cuối (0.7.9).
  //   Ô bảng ở hai đầu vùng chọn thì để trình duyệt làm như cũ. Trả true nếu đã xoá.
  const liveJoin = (box, insert = '') => {
    const selection = document.getSelection();
    if (!selection?.rangeCount || selection.isCollapsed) return false;
    const range = selection.getRangeAt(0);
    const first = blockOf(range.startContainer), last = blockOf(range.endContainer);
    if (!first || !last || first === last || !box.contains(first) || !box.contains(last) || first.dataset.cell || last.dataset.cell) return false;
    const before = snapshot(box);
    const { md, lineOf } = liveBuild(box);
    const a = lineOf.get(first), b = lineOf.get(last);
    if (a === undefined || b === undefined || b <= a) return false;
    const head = mdPart(piece([first, 0], [range.startContainer, range.startOffset])).replace(/^\s+/, '');
    const tail = mdPart(piece([range.endContainer, range.endOffset], ownEnd(last))).replace(/\s+$/, '');
    const next = joinLines(md, a, head + insert, b, tail);
    if (next === null) return false;
    const offset = caretOffset(first, range) + insert.length;
    undoPush(before);
    liveShow(box, next, a, offset);
    return true;
  };
  // Backspace ở đầu dòng / Delete ở cuối dòng (0.7.9, giống Google Docs). Trả true nếu đã tự làm (chặn trình duyệt).
  //   Backspace đầu gạch đầu: bỏ dấu chấm thành dòng thường tại chỗ (cấp con lùi một cấp), lần nữa mới nối lên dòng trên.
  //   Backspace đầu tiêu đề: thành chữ thường. Đầu đoạn: nối vào cuối dòng trên. Delete cuối dòng: nối dòng dưới lên (bỏ dấu chấm của nó).
  const liveDelete = (box, forward) => {
    const cleared = cellsClear(box);
    if (cleared) return true; // bôi đen nhiều ô: chỉ xoá chữ; lẫn ô với dòng ngoài bảng: không làm gì (không phá khung bảng)
    if (liveJoin(box)) return true;
    const selection = document.getSelection();
    if (!selection?.rangeCount || !selection.isCollapsed) return false;
    const range = selection.getRangeAt(0);
    const block = blockOf(range.startContainer);
    if (block?.dataset.cell) { // ô bảng: đầu ô Backspace / cuối ô Delete không làm gì (không gộp ô)
      const side = forward ? piece([range.startContainer, range.startOffset], [block, block.childNodes.length]) : piece([block, 0], [range.startContainer, range.startOffset]);
      return isEmptyPart(side) && !side.querySelector('br[data-br]');
    }
    if (!block || !box.contains(block)) return false;
    const headEl = piece([block, 0], [range.startContainer, range.startOffset]);
    const tailEl = piece([range.startContainer, range.startOffset], ownEnd(block));
    if (forward ? !isEmptyPart(tailEl) : !isEmptyPart(headEl)) return false;
    const before = snapshot(box);
    const { md, lineOf } = liveBuild(box);
    const line = lineOf.get(block);
    if (line === undefined) return false;
    const blocks = liveBlocks(box), at = blocks.indexOf(block), prev = blocks[at - 1];
    if (forward) {
      const next = deleteForwardAt(md, line);
      if (next === null) return Boolean(blocks[at + 1]?.dataset.cell); // dòng dưới là bảng: không kéo ô bảng lên
      undoPush(before); liveShow(box, next, line, endOffset(block));
      return true;
    }
    if (block.tagName === 'LI' && !block.parentElement?.closest('li') && isEmptyPart(tailEl)) { undoPush(before); itemToPara(block); return true; }
    const result = backspaceAt(md, line, indentUnit(md));
    if (!result) return Boolean(prev?.dataset.cell); // ngay dưới bảng: không nối vào ô bảng; dưới công thức / đường kẻ thì để trình duyệt xoá khối đó
    if (result.line !== line && (!prev || prev.dataset.cell)) return true; // đầu khung / ngay dưới bảng: không làm gì
    undoPush(before);
    liveShow(box, result.md, result.line, result.line === line ? 0 : endOffset(prev));
    return true;
  };
  // Enter: tách khối tại dấu nháy. Ô bảng thì không tách.
  //   0.6.88 dòng gạch đầu/số (giống Google Docs): dòng mới CÙNG CẤP ngay dưới (các dòng con thuộc dòng mới), số +1; dòng rỗng thì lùi ra một cấp
  //   (cấp ngoài cùng thành đoạn thường). Đổi thẳng trên md rồi vẽ lại như thanh định dạng. Đoạn / tiêu đề → đoạn mới ngay dưới.
  const liveEnter = box => {
    const selection = document.getSelection();
    if (!selection?.rangeCount) return;
    const range = selection.getRangeAt(0);
    const start = elOf(range.startContainer);
    const block = start?.closest('[data-cell], li, h1, h2, h3, h4, h5, h6, p');
    if (!block || !box.contains(block)) return;
    const before = snapshot(box);
    if (block.dataset.cell) { // Enter trong ô: xuống dòng trong ô (md ghi <br>), không tách bảng
      undoPush(before);
      range.deleteContents();
      const br = document.createElement('br'); br.dataset.br = '';
      range.insertNode(br);
      const rest = document.createRange(); rest.setStartAfter(br); rest.setEnd(block, block.childNodes.length);
      if (!rest.toString() && !piece([rest.startContainer, rest.startOffset], [block, block.childNodes.length]).querySelector('br, [data-raw]')) br.after(document.createElement('br')); // dòng mới rỗng cuối ô: cần thêm <br> để dấu nháy đứng được
      const caret = document.createRange(); caret.setStartAfter(br); caret.collapse(true);
      selection.removeAllRanges(); selection.addRange(caret);
      live.dirty = true; liveLater();
      return;
    }
    if (block.tagName === 'LI') {
      range.deleteContents();
      // Chữ của dòng tính trên cả li trừ danh sách con (chữ gõ vào dòng rỗng có khi nằm ngoài .md-li-text).
      const headEl = piece([block, 0], [range.startContainer, range.startOffset]);
      const tailEl = piece([range.startContainer, range.startOffset], ownEnd(block));
      const head = liveText(headEl), tail = liveText(tailEl);
      const { md, lineOf } = liveBuild(box);
      const line = lineOf.get(block);
      if (line === undefined) return;
      if (isEmptyPart(headEl) && isEmptyPart(tailEl)) { // dòng rỗng
        const nested = block.parentElement?.closest('li');
        undoPush(before);
        if (nested) { liveShow(box, enterEmptyItem(md, line, indentUnit(md)), line, 0); return; }
        itemToPara(block); // cấp ngoài cùng: thành đoạn thường ngay chỗ đó
        return;
      }
      const next = enterItem(md, line, head, tail);
      if (next === null) return;
      undoPush(before);
      liveShow(box, next, line + 1, 0);
      return;
    }
    undoPush(before);
    range.deleteContents();
    const rest = document.createRange();
    rest.setStart(range.startContainer, range.startOffset);
    rest.setEnd(block, block.childNodes.length);
    const tail = rest.extractContents();
    const next = document.createElement('p'); next.dataset.newPrefix = '';
    block.after(next);
    next.append(tail);
    if (!liveText(next) && !next.querySelector('[data-raw]')) next.replaceChildren(document.createElement('br'));
    if (!liveText(block) && !block.querySelector('[data-raw]:not([hidden])')) block.append(document.createElement('br'));
    const caret = document.createRange();
    caret.setStart(next, 0); caret.collapse(true);
    selection.removeAllRanges(); selection.addRange(caret);
    live.dirty = true; liveLater();
  };
  // Tách một dòng md thành phần đầu (dấu #, "- ", thụt lề, "|") + phần chữ hiện ra để sửa.
  const splitLine = (line, kind, col) => {
    if (line === undefined) return null;
    if (kind === 'cell') {
      const m = line.match(/^(\s*\|?)(.*?)(\|?\s*)$/);
      const links = []; // dấu | trong [[đích|nhãn]] không phải chỗ tách cột
      const cellsOf = m[2].replace(/\[\[[^\]]*\]\]/g, raw => `\u0001${links.push(raw) - 1}\u0001`).split(/(?<!\\)\|/).map(cell => cell.replace(/\u0001(\d+)\u0001/g, (_, at) => links[Number(at)])); // \| là chữ trong ô (0.7.10)
      if (col >= cellsOf.length) return null;
      return { content: cellsOf[col].trim(), join: text => { cellsOf[col] = ` ${text} `; return m[1] + cellsOf.join('|') + m[3]; } };
    }
    const pattern = { heading: /^(\s*#{1,6}\s+)(.*?)(\s*)$/, item: /^(\s*(?:[-*+]|\d+[.)])\s+)(.*?)(\s*)$/, meta: /^(\s*(?:[-*+]\s+)?)(.*?)(\s*)$/, para: /^(\s*)(.*?)(\s*)$/ }[kind];
    const m = line.match(pattern);
    if (!m) return null;
    return { content: m[2], join: text => m[1] + text };
  };
  // Khối đang đứng (theo dấu nháy) và khối có chữ nằm trong vùng chọn; ô bảng không đổi kiểu dòng.
  const fmtRange = () => {
    const box = panel.querySelector('[data-live]'), selection = document.getSelection();
    if (!box || !live || !selection?.rangeCount) return null;
    const range = selection.getRangeAt(0);
    return box.contains(range.commonAncestorContainer) ? { box, range, selection } : null;
  };
  const elOf = node => (node.nodeType === 1 ? node : node.parentElement);
  const blockOf = node => elOf(node)?.closest('[data-cell], li, h1, h2, h3, h4, h5, h6, p');
  const ownText = el => (el.tagName === 'LI' && el.querySelector(':scope > .md-li-text')) || el;
  // Sáng nút theo chỗ đang đứng: đậm/nghiêng, tiêu đề cấp mấy, dòng chấm tròn.
  const fmtState = () => {
    const bar = panel.querySelector('[data-lesson-fmt]');
    if (!bar) return;
    const at = fmtRange();
    const el = at && elOf(at.range.startContainer), block = at && blockOf(at.range.startContainer);
    const on = { bold: !!el?.closest('strong, b'), italic: !!el?.closest('em, i'), h2: block?.tagName === 'H2', h3: block?.tagName === 'H3', h4: block?.tagName === 'H4', bullet: block?.tagName === 'LI' && block.parentElement?.tagName === 'UL' };
    bar.querySelectorAll('[data-fmt]').forEach(button => button.setAttribute('aria-pressed', String(!!on[button.dataset.fmt])));
    // Trong ô bảng: tiêu đề, chấm tròn, thụt lề mờ đi; nút Bảng nhường chỗ cho công cụ bảng.
    const inCell = Boolean(block?.dataset.cell);
    bar.querySelectorAll('[data-fmt="h2"], [data-fmt="h3"], [data-fmt="h4"], [data-fmt="bullet"], [data-fmt="outdent"], [data-fmt="indent"]').forEach(button => { button.disabled = inCell; });
    const tools = bar.querySelector('[data-table-tools]'), add = bar.querySelector('[data-fmt="table"]');
    if (tools) tools.hidden = !inCell;
    if (add) add.hidden = inCell;
  };
  document.addEventListener('selectionchange', fmtState);
  // Đậm / nghiêng: bọc vùng bôi đen (không bôi đen thì cả từ tại dấu nháy); đang đậm/nghiêng thì gỡ.
  const fmtInline = (at, tag) => {
    const { box, range, selection } = at;
    const match = tag === 'strong' ? 'strong, b' : 'em, i';
    const unwrap = el => el.replaceWith(...el.childNodes);
    const wrap = elOf(range.startContainer).closest(match);
    if (wrap && box.contains(wrap) && (range.collapsed || wrap.contains(range.endContainer))) { unwrap(wrap); return true; } // đang đậm/nghiêng: gỡ
    if (range.collapsed) { // không bôi đen: lấy cả từ tại dấu nháy
      const node = range.startContainer;
      if (node.nodeType !== 3) return false;
      const text = node.nodeValue, at0 = range.startOffset;
      let from = at0, to = at0;
      while (from > 0 && /[\p{L}\p{N}_]/u.test(text[from - 1])) from -= 1;
      while (to < text.length && /[\p{L}\p{N}_]/u.test(text[to])) to += 1;
      if (from === to) return false;
      range.setStart(node, from); range.setEnd(node, to);
    }
    // Bôi đen qua nhiều dòng: bọc riêng phần chữ của từng dòng (md không cho ** vắt qua dòng).
    const parts = liveBlocks(box).filter(el => range.intersectsNode(ownText(el))).map(el => {
      const part = document.createRange(), own = ownText(el);
      part.selectNodeContents(own);
      if (own.contains(range.startContainer)) part.setStart(range.startContainer, range.startOffset);
      if (own.contains(range.endContainer)) part.setEnd(range.endContainer, range.endOffset);
      return part;
    }).filter(part => part.toString().trim());
    if (!parts.length) return false;
    const made = parts.map(part => {
      const el = document.createElement(tag);
      const body = part.extractContents();
      body.querySelectorAll?.(match).forEach(unwrap); // không lồng ** trong **
      el.append(body);
      part.insertNode(el);
      return el;
    });
    const pick = document.createRange();
    pick.setStart(made[0], 0); pick.setEnd(made.at(-1), made.at(-1).childNodes.length);
    selection.removeAllRanges(); selection.addRange(pick);
    return true;
  };
  // Vị trí dấu nháy tính bằng số ký tự chữ của khối (bỏ chip công thức/link và danh sách con), để đặt lại sau khi vẽ lại.
  const textNodes = block => {
    const own = ownText(block), out = [];
    const walker = document.createTreeWalker(own, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) { const skip = node.parentElement.closest('[data-raw], ul, ol'); if (!skip || !own.contains(skip)) out.push(node); }
    return out;
  };
  // Số mục ẩn ("1.1. ") của tiêu đề cấp ≥3 cũng tính vào vị trí, để đổi cấp (số hiện ra / ẩn đi) dấu nháy vẫn đứng đúng chữ.
  const hiddenLen = block => ownText(block).querySelector?.(':scope > [hidden][data-raw]')?.dataset.raw.length || 0;
  const caretOffset = (block, range) => {
    let total = hiddenLen(block);
    for (const node of textNodes(block)) {
      if (node === range.startContainer) return total + range.startOffset;
      if (range.comparePoint(node, node.nodeValue.length) >= 0) break;
      total += node.nodeValue.length;
    }
    return total;
  };
  const placeCaret = (block, offset) => {
    const caret = document.createRange();
    caret.selectNodeContents(ownText(block)); caret.collapse(true);
    let left = Math.max(0, offset - hiddenLen(block));
    for (const node of textNodes(block)) {
      caret.setStart(node, Math.min(left, node.nodeValue.length)); caret.collapse(true);
      if (left <= node.nodeValue.length) break;
      left -= node.nodeValue.length;
    }
    const selection = document.getSelection(); selection.removeAllRanges(); selection.addRange(caret);
  };
  const fmtApply = kind => {
    const at = fmtRange();
    if (!at) return;
    if (kind === 'bold' || kind === 'italic') {
      const before = snapshot(at.box);
      if (fmtInline(at, kind === 'bold' ? 'strong' : 'em')) { undoPush(before); live.dirty = true; liveLater(); fmtState(); }
      return;
    }
    if (kind === 'table') { tableInsert(at); return; }
    const { box, range } = at;
    const first = blockOf(range.startContainer);
    const targets = liveBlocks(box).filter(el => !el.dataset.cell && (el === first || (!range.collapsed && range.intersectsNode(ownText(el)))));
    if (!targets.length) return;
    const offset = first && !first.dataset.cell ? caretOffset(first, range) : 0;
    const { md, lineOf } = liveBuild(box);
    const lines = md.split('\n');
    const unit = indentUnit(md), mark = bulletMark(md);
    for (const el of targets) { const at0 = lineOf.get(el); if (at0 !== undefined) lines[at0] = formatLine(lines[at0], kind, unit, mark); }
    const next = lines.join('\n');
    if (next === md) return;
    undoPush({ md, line: lineOf.get(first ?? targets[0]), offset });
    liveShow(box, next, lineOf.get(first ?? targets[0]), offset);
  };
  // ---------- Bảng (0.7.10): ô đang đứng, Tab giữa các ô, ra khỏi bảng bằng mũi tên, thêm/xoá dòng cột, chèn bảng. ----------
  const caretCell = box => { const selection = document.getSelection(); if (!selection?.rangeCount) return null; const cell = elOf(selection.getRangeAt(0).startContainer)?.closest('[data-cell]'); return cell && box.contains(cell) ? cell : null; };
  const cellPos = cell => Number(cell.dataset.cell.split(':')[1]);
  const tableOp = (box, cell, op, toCol) => {
    const before = snapshot(box);
    const { md, lineOf } = liveBuild(box);
    const line = [cell, ...cell.closest('tr').querySelectorAll('[data-cell]')].map(el => lineOf.get(el)).find(at => at !== undefined); // lineOf chỉ nhớ một ô mỗi hàng
    if (line === undefined) return;
    const result = tableEdit(md, line, op, cellPos(cell));
    if (!result) return;
    undoPush(before);
    if (result.line === null) liveShow(box, result.md, result.above, 0);
    else liveShow(box, result.md, result.line, 0, toCol ?? result.col);
  };
  const cellTab = (box, cell, back) => {
    const list = [...cell.closest('table').querySelectorAll('[data-cell]')];
    const target = list[list.indexOf(cell) + (back ? -1 : 1)];
    if (target) { placeCaret(target, endOffset(target)); fmtState(); return; }
    if (!back) tableOp(box, cell, 'rowBelow', 0); // Tab ở ô cuối: thêm dòng mới, dấu nháy vào ô đầu (như Google Docs)
  };
  // Mũi tên lên / xuống trong ô một dòng: sang ô cùng cột của hàng trên / dưới (trình duyệt hay kẹt ở ô trống).
  //   Hết bảng thì ra dòng chữ ngay trước / sau bảng; không còn dòng nào thì tạo dòng trống ngoài bảng (cách bảng một dòng trống trong md).
  const cellExit = (box, cell, down) => {
    if (cell.querySelector('br[data-br]')) return false; // ô nhiều dòng: để trình duyệt đi từng dòng trong ô
    const table = cell.closest('.md-table'), rows = [...table.querySelectorAll('tr')], row = cell.closest('tr');
    const go = (block, end) => { placeCaret(block, end ? endOffset(block) : 0); fmtState(); return true; };
    const nextRow = rows[rows.indexOf(row) + (down ? 1 : -1)];
    if (nextRow) { const target = nextRow.cells[Math.min(cell.cellIndex, nextRow.cells.length - 1)]; return target ? go(target, !down) : false; }
    const blocks = liveBlocks(box), cellsHere = [...table.querySelectorAll('[data-cell]')];
    const outside = down ? blocks[blocks.indexOf(cellsHere.at(-1)) + 1] : blocks[blocks.indexOf(cellsHere[0]) - 1];
    if (outside) return go(outside, !down);
    const para = document.createElement('p');
    para.dataset.newPrefix = down ? '\n' : ''; if (!down) para.dataset.newSuffix = '\n';
    para.append(document.createElement('br'));
    table[down ? 'after' : 'before'](para);
    const caret = document.createRange(); caret.setStart(para, 0); caret.collapse(true);
    const selection = document.getSelection(); selection.removeAllRanges(); selection.addRange(caret);
    fmtState();
    return true;
  };
  // Bôi đen qua nhiều ô cùng bảng: chỉ xoá chữ trong từng ô (trả 'cells'). Lẫn ô bảng với dòng ngoài: 'mixed' (không làm gì). Khác: null.
  const cellsClear = box => {
    const selection = document.getSelection();
    if (!selection?.rangeCount || selection.isCollapsed) return null;
    const range = selection.getRangeAt(0);
    const first = blockOf(range.startContainer), last = blockOf(range.endContainer);
    if (!first || !last || first === last || (!first.dataset.cell && !last.dataset.cell)) return null;
    if (!first.dataset.cell || !last.dataset.cell || first.closest('table') !== last.closest('table')) return 'mixed';
    undoPush(snapshot(box));
    const hit = [...first.closest('table').querySelectorAll('[data-cell]')].filter(cell => range.intersectsNode(cell));
    for (const cell of hit) {
      const part = document.createRange(); part.selectNodeContents(cell);
      if (cell.contains(range.startContainer)) part.setStart(range.startContainer, range.startOffset);
      if (cell.contains(range.endContainer)) part.setEnd(range.endContainer, range.endOffset);
      part.deleteContents();
      if (!cell.textContent && !cell.querySelector('br, [data-raw]')) cell.append(document.createElement('br'));
    }
    const caret = document.createRange(); caret.setStart(range.startContainer, Math.min(range.startOffset, range.startContainer.length ?? range.startContainer.childNodes.length)); caret.collapse(true);
    selection.removeAllRanges(); selection.addRange(caret);
    live.dirty = true; liveLater();
    return 'cells';
  };
  // Nút Bảng: chèn bảng 3 × 3 ngay dưới dòng đang đứng (dòng gạch đầu có dòng con: dưới dòng con cuối), dấu nháy vào ô đầu.
  const tableInsert = at => {
    const { box, range } = at;
    const before = snapshot(box);
    const { md, lineOf } = liveBuild(box);
    let block = blockOf(range.startContainer);
    if (block?.tagName === 'LI') block = [...block.querySelectorAll('li')].at(-1) || block;
    const line = block ? lineOf.get(block) : undefined;
    const result = insertTable(md, line ?? md.split('\n').length - 1);
    undoPush(before);
    liveShow(box, result.md, result.line, 0, result.col);
  };
  let tableMenuCell = null;
  const closeTableMenu = () => { document.querySelector('[data-table-menu]')?.remove(); tableMenuCell = null; document.removeEventListener('pointerdown', outsideTableMenu, true); };
  const outsideTableMenu = event => { if (!event.target.closest?.('[data-table-menu]')) closeTableMenu(); };
  // Ghi md mới cho khung (lưu Obsidian), vẽ lại khung, đặt dấu nháy ở dòng line, ký tự offset.
  const liveShow = (box, md, line, offset, col) => {
    const id = live.id;
    clearTimeout(live.timer); live.dirty = false;
    if (md !== state.md[id]) {
      state.md[id] = md;
      vaultWrite(state.vault, stageFile(folder, id), md).then(() => { dirtyAdd(id); }).catch(error => { warn(`Chưa lưu được Obsidian: ${error?.message || error}`); draw(); });
    }
    box.innerHTML = liveHtml(md);
    liveRemember();
    box.focus({ preventScroll: true });
    const block = col === undefined ? blockAtLine(box, line) : box.querySelector(`[data-cell="${line}:${col}"]`);
    if (block) placeCaret(block, offset);
    fmtState();
  };
  const blockAtLine = (box, line) => (line === undefined ? null : box.querySelector(['li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p'].map(tag => `${tag}[data-line="${line}"]`).join(', ')));
  // ⌘Z / ⇧⌘Z (0.6.87): hoàn tác riêng của khung (trình duyệt không hoàn tác được vì khung bị vẽ lại). Mỗi bước = bản md + chỗ dấu nháy.
  //   Chụp trước mỗi lần bấm nút, Tab, Enter; gõ chữ gom thành từng đợt (ngừng 1 giây hoặc sang dòng khác là đợt mới). Tối đa 100 bước mỗi bước soạn.
  const history = {};
  let burst = null;
  const stacks = () => (history[live.id] ||= { undo: [], redo: [] });
  const snapshot = box => {
    const { md, lineOf } = liveBuild(box);
    const selection = document.getSelection();
    const range = selection.rangeCount && box.contains(selection.anchorNode) ? selection.getRangeAt(0) : null;
    const block = range && blockOf(range.startContainer);
    if (block?.dataset.cell) { const line = [...block.closest('tr').querySelectorAll('[data-cell]')].map(el => lineOf.get(el)).find(at => at !== undefined); return { md, line, col: cellPos(block), offset: caretOffset(block, range) }; } // ô bảng: nhớ cả cột
    return { md, line: block ? lineOf.get(block) : undefined, offset: block ? caretOffset(block, range) : 0 };
  };
  const undoPush = snap => {
    const stack = stacks();
    if (stack.undo.at(-1)?.md === snap.md) return;
    stack.undo.push(snap); if (stack.undo.length > 100) stack.undo.shift();
    stack.redo.length = 0; burst = null;
  };
  const undoStep = redo => {
    const box = panel.querySelector('[data-live]');
    if (!box || !live) return;
    const stack = stacks(), from = redo ? stack.redo : stack.undo, to = redo ? stack.undo : stack.redo;
    const current = snapshot(box);
    while (from.length && from.at(-1).md === current.md) from.pop(); // bước không đổi gì thì bỏ qua
    const target = from.pop();
    if (!target) return;
    to.push(current); burst = null;
    liveShow(box, target.md, target.line, target.offset, target.col);
  };
  // Trước khi gõ / xoá: đầu mỗi đợt gõ thì chụp lại bản trước.
  panel.addEventListener('beforeinput', event => {
    const box = event.target.closest?.('[data-live]');
    if (!box || !live) return;
    if (event.inputType === 'historyUndo' || event.inputType === 'historyRedo') { event.preventDefault(); undoStep(event.inputType === 'historyRedo'); return; }
    const selection = document.getSelection();
    const block = selection.rangeCount ? blockOf(selection.getRangeAt(0).startContainer) : null;
    const now = Date.now();
    if (!burst || burst.block !== block || now - burst.time > 1000 || !/^insertText|^insertComposition/.test(event.inputType) !== burst.deleting) {
      undoPush(snapshot(box));
      burst = { block, deleting: !/^insertText|^insertComposition/.test(event.inputType) };
    }
    burst.time = now;
  });
  panel.addEventListener('mousedown', event => { if (event.target.closest?.('[data-fmt], [data-table-op]')) event.preventDefault(); }); // giữ vùng chọn trong khung
  panel.addEventListener('click', event => {
    const button = event.target.closest?.('[data-fmt]'); if (button) fmtApply(button.dataset.fmt);
    const op = event.target.closest?.('[data-table-op]'); if (op) { const box = panel.querySelector('[data-live]'); const cell = tableMenuCell || (box && caretCell(box)); closeTableMenu(); if (box && cell) tableOp(box, cell, op.dataset.tableOp); }
  });
  // Chuột phải vào ô bảng: menu các lệnh bảng (cùng lệnh với công cụ ở thanh dưới).
  panel.addEventListener('contextmenu', event => {
    const cell = event.target.closest?.('[data-live] [data-cell]');
    if (!cell) return;
    event.preventDefault();
    closeTableMenu();
    tableMenuCell = cell;
    document.body.insertAdjacentHTML('beforeend', `<div class="lesson-table-menu" role="menu" aria-label="Lệnh bảng" data-table-menu>${tableOpButtons('lesson-table-menu-item')}</div>`);
    const menu = document.body.lastElementChild;
    menu.querySelectorAll('button').forEach(button => button.setAttribute('role', 'menuitem'));
    menu.style.left = `${Math.min(event.clientX, innerWidth - menu.offsetWidth - 8)}px`;
    menu.style.top = `${Math.min(event.clientY, innerHeight - menu.offsetHeight - 8)}px`;
    menu.addEventListener('mousedown', e => e.preventDefault());
    menu.addEventListener('click', e => {
      const op = e.target.closest('[data-table-op]'); if (!op) return;
      const box = panel.querySelector('[data-live]'), key = tableMenuCell?.dataset.cell;
      closeTableMenu();
      const target = box?.querySelector(`[data-cell="${key}"]`); // khung có thể vừa vẽ lại (lưu khi rời khung): tìm lại ô theo vị trí
      if (target) tableOp(box, target, op.dataset.tableOp);
    });
    menu.addEventListener('keydown', e => {
      const items = [...menu.querySelectorAll('button')], at = items.indexOf(document.activeElement);
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeTableMenu(); cell.closest('[data-live]')?.focus(); }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(at + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus(); }
    });
    setTimeout(() => document.addEventListener('pointerdown', outsideTableMenu, true), 0);
  });
  // Dán vào ô bảng: chỉ chữ thường, gộp thành một dòng trong ô (không tràn ra ngoài phá khung bảng).
  panel.addEventListener('paste', event => {
    const box = event.target.closest?.('[data-live]');
    if (!box || !caretCell(box)) return;
    event.preventDefault();
    const text = (event.clipboardData?.getData('text/plain') || '').replace(/\s*\n\s*/g, ' ').replace(/\t/g, ' ');
    if (!text) return;
    if (cellsClear(box) === 'mixed') return;
    undoPush(snapshot(box));
    document.execCommand('insertText', false, text);
    live.dirty = true; liveLater();
  });
  panel.addEventListener('compositionstart', event => { if (live && event.target.closest?.('[data-live]')) live.composing = true; });
  panel.addEventListener('compositionend', event => { if (live && event.target.closest?.('[data-live]')) { live.composing = false; live.dirty = true; liveLater(); } });
  // Bấm ra ngoài khung: lưu ngay, vẽ lại riêng khung cho gọn (khối mới có số dòng thật). Rời cửa sổ thì chỉ lưu, giữ dấu nháy.
  // Bấm vào công thức ở ô câu hỏi: hiện ô chữ để sửa.
  const openMath = view => {
    const field = [view.previousElementSibling, view.nextElementSibling].find(el => el?.matches('textarea[data-qa-field]'));
    if (!field) return;
    view.hidden = true; field.hidden = false; fit(field); field.focus();
  };
  panel.addEventListener('click', event => { const view = event.target.closest?.('[data-qa-math]'); if (view && !event.target.closest('a')) { event.preventDefault(); openMath(view); } }); // preventDefault: lựa chọn nằm trong <label>, không cho bấm nhầm sang nút đáp án
  panel.addEventListener('keydown', event => { if ((event.key === 'Enter' || event.key === ' ') && event.target.matches?.('[data-qa-math]')) { event.preventDefault(); openMath(event.target); } });
  // 0.6.92: bấm vào một câu (hoặc vào ô của câu) thì khung trái cuộn tới và tô phần nguồn của câu đó.
  panel.addEventListener('focusin', event => { const card = event.target.closest?.('[data-qa-card]'); if (card) lookAt(card.dataset.qaCard, Number(card.dataset.qaI)); });
  panel.addEventListener('click', event => { const card = event.target.closest?.('[data-qa-card]'); if (card && !event.target.closest('button')) { pickCard(card, false); lookAt(card.dataset.qaCard, Number(card.dataset.qaI)); } });
  // 0.7.2 (anh chốt): tab Câu hỏi — phím ↓ chọn câu tiếp theo, ↑ câu trước: tô câu đang chọn, cuộn tới giữa khung, khung trái tô phần nguồn.
  //   Đang gõ trong ô chữ / đang mở hộp khác thì phím mũi tên làm việc bình thường.
  const pickCard = (card, scroll = true) => {
    qaGap = -1;
    panel.querySelectorAll('.lesson-qa-card.is-picked').forEach(el => el.classList.remove('is-picked'));
    card.classList.add('is-picked');
    if (scroll) card.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };
  const onArrow = event => {
    if ((event.key !== 'ArrowDown' && event.key !== 'ArrowUp') || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
    if (STAGES[state.stage]?.id !== 'cards' || !root.isConnected || document.querySelector('[data-ask-confirm]')) return;
    const at = document.activeElement;
    if (at?.matches?.('input, textarea, select, [contenteditable=""], [contenteditable="true"]') || at?.isContentEditable) return;
    const cards = [...panel.querySelectorAll('.lesson-qa-cards > .lesson-qa-card')];
    if (!cards.length) return;
    const current = cards.findIndex(card => card.classList.contains('is-picked'));
    const down = event.key === 'ArrowDown';
    const next = current < 0 && qaGap >= 0 ? Math.max(0, Math.min(cards.length - 1, down ? qaGap : qaGap - 1))
      : current < 0 ? (down ? 0 : cards.length - 1) : Math.max(0, Math.min(cards.length - 1, current + (event.key === 'ArrowDown' ? 1 : -1)));
    event.preventDefault();
    pickCard(cards[next]);
    lookAt(cards[next].dataset.qaCard, Number(cards[next].dataset.qaI));
  };
  document.addEventListener('keydown', onArrow);
  // 0.7.13 (anh báo): Esc đóng hộp Soạn bài, kể cả khi đang gõ trong khung sửa — close() lưu phần đang sửa (Obsidian + Docs) trước khi đóng.
  //   Bắt ở window (capture) để Thư viện bên dưới không nhận phím. Bộ gõ đang soạn chữ, menu bảng hay hộp xác nhận đang mở thì để chúng tự xử lý Esc.
  let escClosing = false;
  const onEsc = event => {
    if (event.key !== 'Escape' || event.isComposing || !root.isConnected) return;
    if (document.querySelector('[data-ask-confirm], [data-table-menu]')) return;
    if (event.target !== document.body && !root.contains(event.target)) return;
    event.preventDefault(); event.stopPropagation();
    if (escClosing) return; // bấm Esc liên tiếp: chỉ đóng một lần
    escClosing = true;
    close().finally(() => { escClosing = false; });
  };
  window.addEventListener('keydown', onEsc, true);
  panel.addEventListener('focusout', event => {
    // Rời ô câu hỏi có công thức: ẩn ô chữ, vẽ lại công thức.
    const fieldName = event.target.dataset?.qaField;
    if (event.target.matches?.('textarea[data-qa-field]') && richField(event.target.value, fieldName)) {
      const view = [event.target.previousElementSibling, event.target.nextElementSibling].find(el => el?.matches('[data-qa-math]'))
        || event.target.insertAdjacentElement(event.target.parentElement.matches('.lesson-qa-choice') ? 'afterend' : 'beforebegin', Object.assign(document.createElement('div'), { className: viewClass(fieldName), tabIndex: 0, title: 'Bấm để sửa' }));
      view.dataset.qaMath = ''; view.innerHTML = viewHtml(event.target.value, fieldName); view.hidden = false; event.target.hidden = true;
      return;
    }
    const box = event.target.closest?.('[data-live]');
    if (keeping || !box || box.contains(event.relatedTarget)) return;
    liveSave();
    if (!document.hasFocus()) return;
    box.innerHTML = liveHtml(state.md[box.dataset.live]);
    liveRemember();
  });
  // Kéo câu đã lấy: đè tay kéo ⠿, kéo quá 6px là bắt đầu; thả ra thì lưu thứ tự mới vào bộ thẻ.
  let qaDrag = null;
  panel.addEventListener('pointerdown', event => {
    const grip = event.target.closest?.('[data-qa-grip]');
    if (!grip || event.button > 0) return;
    if (state.savedQuery.trim()) { state.error = 'Xoá ô tìm rồi mới kéo đổi thứ tự.'; draw(); return; }
    const item = grip.closest('[data-qa-card]');
    event.preventDefault();
    qaDrag = { item, from: Number(item.dataset.qaI), to: Number(item.dataset.qaI), startY: event.clientY, active: false, pointerId: event.pointerId };
  });
  panel.addEventListener('pointermove', event => {
    if (!qaDrag || event.pointerId !== qaDrag.pointerId) return;
    if (!qaDrag.active) {
      if (Math.abs(event.clientY - qaDrag.startY) < 6) return;
      qaDrag.active = true;
      qaDrag.item.classList.add('is-dragging');
      try { qaDrag.item.setPointerCapture(event.pointerId); } catch { /* bỏ qua */ }
    }
    event.preventDefault();
    const items = [...qaDrag.item.parentElement.children];
    const others = items.filter(item => item !== qaDrag.item);
    let to = others.findIndex(item => { const box = item.getBoundingClientRect(); return event.clientY < box.top + box.height / 2; });
    if (to < 0) to = others.length;
    qaDrag.to = to;
    items.forEach(item => item.classList.remove('drop-before', 'drop-after'));
    if (others[to]) others[to].classList.add('drop-before'); else others.at(-1)?.classList.add('drop-after');
    const work = panel.querySelector('.lesson-qa-work'); const box = work?.getBoundingClientRect();
    if (box && event.clientY < box.top + 30) work.scrollTop -= 10; else if (box && event.clientY > box.bottom - 30) work.scrollTop += 10;
  });
  const endQaDrag = () => {
    if (!qaDrag) return;
    const { active, from, to, item } = qaDrag;
    qaDrag = null;
    if (!active) return;
    item.classList.remove('is-dragging');
    item.parentElement?.querySelectorAll('.drop-before, .drop-after').forEach(el => el.classList.remove('drop-before', 'drop-after'));
    reorderSaved(from, to);
  };
  panel.addEventListener('pointerup', endQaDrag);
  panel.addEventListener('pointercancel', endQaDrag);
  panel.addEventListener('input', event => {
    if (live && event.target.closest?.('[data-live]')) { live.dirty = true; if (!live.composing) liveLater(); return; }
    if (event.target.matches?.('[data-lesson-edit]')) {
      state.md[event.target.dataset.lessonEdit] = event.target.value;
      state.editSaved = 'Đang sửa…';
      const line = panel.querySelector('[data-lesson-edit-status]'); if (line) line.textContent = state.editSaved;
      clearTimeout(editTimer);
      editTimer = setTimeout(() => saveEdit().catch(error => { state.editSaved = `Chưa lưu được: ${error?.message || error}`; const box = panel.querySelector('[data-lesson-edit-status]'); if (box) box.textContent = state.editSaved; }), 1000);
      return;
    }
    if (event.target.matches('[data-qa-prompt-text]')) { state.prompt = event.target.value; return; }
    if (event.target.matches('[data-qa-saved-search]')) { state.savedQuery = event.target.value; filterSaved(); return; } if (event.target.matches('[data-qa-field]')) { editField(event.target); if (event.target.matches('textarea')) fit(event.target); } });
  panel.addEventListener('change', event => {
    if (event.target.matches('[data-qa-field]')) {
      editField(event.target);
      // Đổi đáp án đúng: tô xanh lại ô của đáp án mới.
      // Đổi đáp án đúng: tô xanh lại ô của đáp án mới.
      if (event.target.dataset.qaField === 'correct') event.target.closest('.lesson-qa-choices')?.querySelectorAll('.lesson-qa-choice').forEach(choice => choice.classList.toggle('is-correct', choice.contains(event.target)));
      return;
    }
  });
  root.addEventListener('click', event => { if (event.target === root && !document.getSelection()?.toString()) close(); });

  // Chuột phải vào nút Soạn (0.6.81): soạn lại theo slide mới. File Nội dung + Chuẩn hoá cũ cất vào thư mục "Bản cũ …" (không xoá),
  //   về bước 1 để anh Nhập nội dung slide mới. Thẻ đã lưu trong Phòng học giữ nguyên.
  const redoLesson = async () => {
    if (!state.vault || !AUTO_STAGES.some(stage => has(stage.id))) { state.stage = 0; addNotice('Bài này chưa soạn. Anh Nhập nội dung slide rồi bấm Soạn bài.'); draw(); return; }
    if (!(await askConfirm('Soạn lại bài này theo slide mới? File Nội dung và Chuẩn hoá cũ được cất vào thư mục "Bản cũ" (không xoá). Thẻ đã lưu trong Phòng học giữ nguyên.', { ok: 'Soạn lại' }))) return;
    await work('Đang cất bản cũ…', async () => {
      let moved = 0;
      for (const [from, to] of redoMoves(folder)) if (await vaultRename(state.vault, from, to)) moved += 1;
      await sync();
      state.stage = 0;
      addNotice(`Đã cất ${moved} file cũ vào thư mục "Bản cũ". Anh Nhập (hoặc Dán) nội dung slide mới rồi bấm Soạn bài.`);
    });
  };
  // Mở lại thì đổi tên file cũ (nếu có), đọc 4 file từ Obsidian, đi tới bước xa nhất đã có.
  draw();
  await work('Đang mở…', async () => {
    state.vault = await readyVault();
    await migrate();
    savePlace(deck.deckId, place);
    rememberDeckFile(deck.deckId, flashcardFile(folder)); // khung sửa bộ thẻ vẫn đồng bộ với file "4. Flashcard" cũ
    await sync();
    await loadQaFile();
    await loadDeckCards();
    await loadTags();
    // 0.6.99: có Chuẩn hoá mà chưa có Docs / Docs mang tên theo quy tắc cũ / icon Doc chưa trỏ Docs → làm ngay, chạy ngầm.
    ensureLessonDoc({ session, lessonIndex, lessonName, place, driveUrl, docsKey, docsUrl: state.docsUrl, vault: state.vault, text: state.md.normalize || '' })
      .then(changed => { if (!changed) return; state.docs = readDocs(key); state.docsUrl = docEditUrl(state.docs.lesson); }).catch(() => {});
    state.qa.source = 'normalize';
    state.stage = Math.max(0, [...STAGES].map(stage => stage.id).findLastIndex(id => has(id) || (id === 'cards' && state.qa.passages.length)));
  });
  if (redo) await redoLesson();
}
