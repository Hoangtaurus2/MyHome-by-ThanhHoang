// Hộp thoại Soạn bài (Admin, app Mac): chuỗi 4 bước Nội dung → Chuẩn hoá → Dàn ý → Flashcard.
// Mỗi bước là một file md trong kho Obsidian (bản chính, sửa trong Obsidian) và một Google Docs riêng để xem online.
// Rê chuột vào một bước: vòng chọn Obsidian · Docs. Nút "Soạn bài" chạy các bước còn thiếu tới khi có thẻ Anki để học; nút Slide mở slide của bài.
import { escapeHtml } from './access-policy.js';
import { askConfirm } from './ask-confirm.js';
import { loadDeckForEdit, saveDeck } from './anki-store.js';
import { openAnkiEditor } from './anki-editor.js';
import { updateDriveLinks } from './cloud-store.js';
import { semesterFolder } from './obsidian-vault.js';
import { MODELS, NORMALIZE_SKILL, CARDS_SKILL, STAGES, stageIndex, stageModel, stageFile, oldStageFile, renameStageLinks, stageDocKey, stageDocName, stampTime, fixOutlineLinks, outlinePrompt, cardsFromMarkdown, docHtml, driveFolderId, googleDocId, rememberDeckFile, modelFor, cardBatches, cardsBatchPrompt, parseBatchCards, flashcardMarkdown, flashcardProgress, stripFence, extractMarkdown, lessonFolder, noticeItems, normalizePrompt, slideDownloadUrl } from './lesson-builder.js';
import { driveFindDoc, driveSaveDoc, datalabKeys, moveDatalabKey, removeDatalabKey, lessonClaude, lessonDatalab, saveDatalabKey, lessonFetchSlide, openDriveFile, openLink, vaultCheck, vaultOpen, vaultPath, vaultRead, vaultRename, vaultWrite } from './tauri-app.js';

// Model chọn riêng cho từng bước, nhớ trên máy này. Mặc định: Chuẩn hoá Opus, Dàn ý và Flashcard Sonnet (khoá v2 để bỏ lựa chọn cũ).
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
const saveDocs = (folder, docs) => { try { localStorage.setItem(DOCS_KEY(folder), JSON.stringify(docs)); } catch { /* bỏ qua */ } };

async function readyVault() {
  const vault = await vaultPath();
  if (!(await vaultCheck(vault))) throw new Error('Không thấy kho Obsidian. Vào menu tài khoản → Kho Obsidian để chọn lại đường dẫn.');
  return vault;
}

export async function openLessonBuilder({ session, lessonIndex = 0, slideUrl, driveUrl = '', docsKey = '', docsUrl = '', heading, deck, editor, icons = {} }) {
  document.querySelector('[data-lesson-builder]')?.remove();
  const folder = lessonFolder(session, lessonIndex, heading.lesson);
  const lessonName = heading.lesson || deck.label;
  const state = { stage: 0, busy: '', running: '', error: '', notice: '', md: { extract: '', normalize: '', outline: '', cards: '' }, picked: new Set(), cards: null, current: null, vault: '', modeOpen: false, modeTarget: 'normalize', startedAt: 0, docs: readDocs(folder), times: readTimes(folder), stepStartedAt: 0, docsUrl };
  if (docsUrl && !state.docs.normalize) state.docs.normalize = docsUrl;
  document.body.insertAdjacentHTML('beforeend', `<div class="drive-editor lesson-builder" role="dialog" aria-modal="true" aria-labelledby="lesson-builder-title" data-lesson-builder><section class="drive-editor-panel lesson-builder-panel"></section></div>`);
  const root = document.body.lastElementChild;
  const panel = root.querySelector('section');
  document.body.classList.add('modal-open');
  const close = async () => {
    if (state.busy && !(await askConfirm('Đang chạy. Đóng luôn?', { ok: 'Đóng' }))) return;
    root.remove();
    if (!document.querySelector('.drive-editor')) document.body.classList.remove('modal-open');
  };

  const label = id => STAGES[stageIndex(id)].label;
  const pending = () => flashcardProgress(state.md.cards);
  const has = id => (id === 'cards' ? state.cards?.length : state.md[id]?.trim());
  // Dưới mỗi bước: đang chạy thì đếm giờ; xong thì ghi thời gian lần chạy gần nhất.
  const nodeStatus = id => {
    if (state.running === id) return `Đang chạy · ${clock(Date.now() - (state.stepStartedAt || Date.now()))}`;
    const progress = id === 'cards' && pending();
    if (progress) return `Dở ${progress.done}/${progress.total} đợt`;
    if (!has(id)) return 'Chưa có';
    const spent = state.times[id] ? ` · ${clock(state.times[id])}` : '';
    return id === 'cards' ? `${state.cards.length} thẻ${spent}` : `Xong${spent}`;
  };
  // Vòng chọn quanh mỗi bước (hiện khi rê chuột hoặc chọn bước): Obsidian và Docs của đúng bước đó.
  const RING = [
    { kind: 'obsidian', name: 'Obsidian', icon: () => icons.obsidian || '◆', angle: -125, tip: () => 'Mở file của bước này trong Obsidian' },
    { kind: 'docs', name: 'Docs', icon: () => icons.docs || '▤', angle: -55, tip: () => 'Mở Google Docs của bước này (xem online)' }
  ];
  const flow = () => `<ol class="lesson-flow">${STAGES.map((stage, index) => {
    const classes = ['lesson-node', index === state.stage && 'is-current', has(stage.id) && !(stage.id === 'cards' && pending()) && 'is-done', state.running === stage.id && 'is-running', STAGES[index + 1] && state.running === STAGES[index + 1].id && 'is-flowing'].filter(Boolean).join(' ');
    const ring = RING.map(item => `<button type="button" class="lesson-ring-btn is-${item.kind}" style="--a:${item.angle}deg" data-ring="${item.kind}" data-ring-stage="${stage.id}" title="${escapeHtml(item.tip())}" aria-label="${item.name} · ${stage.label}"${has(stage.id) || (stage.id === 'cards' && pending()) ? '' : ' disabled'}>${item.icon()}<span>${item.name}</span></button>`).join('');
    return `<li class="${classes}"><div class="lesson-ring">${ring}</div><button type="button" class="lesson-node-main" data-lesson-step="${index}" aria-label="Bước ${index + 1}: ${stage.label}">${index + 1}</button><strong>${stage.label}</strong><small data-node-status="${stage.id}">${escapeHtml(nodeStatus(stage.id))}</small></li>`;
  }).join('')}</ol>`;
  const mdStage = id => {
    const notices = id === 'normalize' ? noticeItems(state.md.normalize) : [];
    const noticeBox = notices.length ? `<fieldset class="lesson-notices"><legend>Cần lưu tâm: tick mục anh muốn học thêm</legend>${notices.map((item, index) => `<label><input type="checkbox" data-lesson-notice="${index}"${state.picked.has(item) ? ' checked' : ''}> ${escapeHtml(item)}</label>`).join('')}<button type="button" class="outline-btn" data-lesson-extend${state.picked.size && !state.busy ? '' : ' disabled'}>Bổ sung mục đã chọn</button></fieldset>` : '';
    const empty = { extract: 'Chưa có nội dung. Bấm "Soạn bài" để DataLab đọc file Slide đã gán rồi chạy tiếp các bước sau.', normalize: 'Chưa chuẩn hoá. Bấm "Soạn bài".', outline: 'Chưa có dàn ý. Bấm "Soạn bài" (dàn ý đọc bản đã chuẩn hoá).' }[id];
    return `<textarea class="lesson-md" data-lesson-md readonly spellcheck="false" title="Chỉ xem. Sửa trong Obsidian rồi bấm Cập nhật từ Obsidian." placeholder="${escapeHtml(empty)}">${escapeHtml(state.md[id])}</textarea>${noticeBox}`;
  };
  // Nút Mode: chọn model Claude cho bước đang xem (Chuẩn hoá, Dàn ý, Flashcard).
  const modePicker = target => {
    const current = modelFor(readModel(target));
    const list = state.modeOpen ? `<ul class="lesson-mode-list" role="listbox" aria-label="Chọn model">${MODELS.map(model => `<li><button type="button" role="option" aria-selected="${model.id === current.id}" class="${model.id === current.id ? 'is-current' : ''}" data-lesson-mode="${model.id}"><strong>${escapeHtml(model.label)}${model.id === current.id ? ' ✓' : ''}</strong><span>${escapeHtml(model.power)} · ${escapeHtml(model.speed)}</span><span>Hợp: ${escapeHtml(model.hint)}</span></button></li>`).join('')}</ul>` : '';
    return `<div class="lesson-mode"><button type="button" class="outline-btn" data-lesson-mode-toggle="${target}" aria-haspopup="listbox" aria-expanded="${state.modeOpen}"${state.busy ? ' disabled' : ''}>Mode: ${escapeHtml(current.label)} ▾</button>${list}</div>`;
  };
  const toolbar = () => {
    const stage = STAGES[state.stage];
    const busy = state.busy ? ' disabled' : '';
    const anki = stage.id === 'cards' ? `<button type="button" class="outline-btn" data-lesson-load${busy || (state.cards?.length && !pending() ? '' : ' disabled')}>Add Anki</button>` : '';
    return `<div class="lesson-toolbar"><span class="lesson-toolbar-title">${state.stage + 1}. ${stage.label}</span>${stage.id === 'extract' ? '' : modePicker(stage.id)}<button type="button" class="outline-btn" data-lesson-sync${busy} title="Đọc lại file đã sửa trong Obsidian và cập nhật Google Docs của các bước">Cập nhật từ Obsidian</button>${anki}<button type="button" class="outline-btn" data-lesson-slide${slideUrl ? '' : ' disabled title="Bài này chưa gán link Slide"'}>Slide</button><button type="button" class="primary-btn" data-lesson-all${busy} title="Chạy các bước còn thiếu, tới khi có thẻ Anki để học">Soạn bài</button></div>`;
  };
  const cardStage = () => {
    const progress = pending();
    const head = progress ? `<p class="lesson-compare">Đang dở: xong ${progress.done}/${progress.total} đợt (${state.cards?.length || 0} thẻ). Bấm "Soạn bài" để soạn tiếp.</p>`
      : state.cards ? `<p class="lesson-compare">${state.current?.cards?.length ? `Bộ trong Anki có ${state.current.cards.length} thẻ (v${state.current.version}), file Flashcard có ${state.cards.length} thẻ. Add Anki sẽ thay cả bộ, bộ cũ vào Lịch sử.` : `File Flashcard có ${state.cards.length} thẻ, chưa có trong Anki. Bấm Add Anki để nạp.`}</p>` : '';
    return state.cards ? `${head}<ol class="lesson-cards">${state.cards.map(card => `<li><strong>${escapeHtml(card.front)}</strong><pre>${escapeHtml(card.back)}</pre></li>`).join('')}</ol>` : `${head}<p class="lesson-empty">Chưa có thẻ. Bấm "Soạn bài" (soạn từng đợt 5 mục, có dàn ý kèm theo).</p>`;
  };
  const clock = ms => { const total = Math.floor(ms / 1000); return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`; };
  const statusText = () => state.busy ? `${state.busy}${state.startedAt ? ` · ${clock(Date.now() - state.startedAt)}` : ''}` : state.notice;
  const draw = () => {
    const id = STAGES[state.stage].id;
    panel.innerHTML = `<header><div><span class="eyebrow ink">Soạn bài · Admin</span><p class="lesson-heading-course">${escapeHtml(heading.course)}</p><p class="lesson-heading-lecturer">${escapeHtml(heading.lecturer)}</p><h2 id="lesson-builder-title">${escapeHtml(lessonName)}</h2><p class="lesson-heading-folder">Lưu trong Obsidian: ${escapeHtml(folder)}</p>
      <p class="lesson-heading-links"><button type="button" class="session-resource is-obsidian is-active" data-lesson-open-obsidian title="Mở thư mục bài này trong Obsidian" aria-label="Mở trong Obsidian">${icons.obsidian || ''}</button>${driveUrl ? `<button type="button" class="session-resource is-drive is-active" data-lesson-open-drive title="Mở thư mục Drive của giảng viên" aria-label="Mở Drive">${icons.drive || ''}</button>` : ''}</p></div><button type="button" data-lesson-close aria-label="Đóng">×</button></header>
      ${flow()}
      ${toolbar()}
      <div class="lesson-body">${id === 'cards' ? cardStage() : mdStage(id)}</div>
      <p class="lesson-status" role="status" aria-live="polite" data-lesson-status>${escapeHtml(statusText())}</p>
      ${state.error ? `<p class="anki-form-error" role="alert">${escapeHtml(state.error)}</p>` : ''}`;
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
    const saved = cardsFromMarkdown(state.md.cards);
    state.cards = saved.length ? saved : null;
    state.picked.clear();
  };
  // Bài soạn trước 0.5.96: đổi tên file theo thứ tự mới, sửa link trong file dàn ý trỏ sang tên mới của file Chuẩn hoá.
  const migrate = async () => {
    let renamed = 0;
    for (const stage of STAGES) if (await vaultRename(state.vault, oldStageFile(folder, stage.id), stageFile(folder, stage.id))) renamed += 1;
    const outline = await vaultRead(state.vault, stageFile(folder, 'outline'));
    if (outline && renameStageLinks(outline) !== outline) await vaultWrite(state.vault, stageFile(folder, 'outline'), renameStageLinks(outline));
    if (renamed) addNotice(`Đã đổi tên ${renamed} file của bài sang tên mới (1. Nội dung, 2. Chuẩn hoá, 3. Dàn ý, 4. Flashcard).`);
  };
  // Mỗi bước lưu thành một Google Docs trong thư mục Docs của giảng viên trên Drive. Lỗi Drive không làm hỏng việc chính.
  const pushDoc = async id => {
    const text = state.md[id];
    if (!text?.trim()) return;
    const parent = driveFolderId(driveUrl);
    if (!parent) { if (!state.error.includes('link thư mục Drive')) warn('Chưa lưu được Google Docs: giảng viên chưa có link thư mục Drive (bấm bút chì cạnh Drive để gán).'); return; }
    const before = state.busy;
    say(`Đang lưu Google Docs (${label(id)})…`);
    try {
      const url = await driveSaveDoc(parent, stageDocName(lessonName, id), stageDocKey(folder, id), docHtml(text));
      state.docs[id] = url;
      saveDocs(folder, state.docs);
      if (id === 'normalize') addNotice(await linkDoc(url));
    } catch (error) { warn(`Chưa lưu được Google Docs (${label(id)}): ${error?.message || error}`); }
    say(before);
  };
  // Docs của bước Chuẩn hoá gán vào icon Doc của bài (Thư viện). Icon đang trỏ Docs khác thì hỏi trước khi thay.
  const linkDoc = async url => {
    if (!docsKey || !url) return '';
    if (googleDocId(url) && googleDocId(url) === googleDocId(state.docsUrl)) return '';
    if (state.docsUrl && !(await askConfirm('Icon Doc của bài đang gán một link khác. Thay bằng Google Docs Chuẩn hoá vừa lưu?', { ok: 'Thay link' }))) return 'Giữ link Doc cũ ở icon Doc của bài.';
    await updateDriveLinks(links => ({ ...links, [docsKey]: url }));
    state.docsUrl = url;
    return 'Đã gán Google Docs Chuẩn hoá vào icon Doc của bài.';
  };
  const ask = (auto, id, message, ok) => (auto || !has(id) ? true : askConfirm(message, { ok }));

  // Bước 1 · Nội dung: DataLab đọc slide → md nguyên văn (không qua Claude).
  const runExtract = async ({ auto = false } = {}) => {
    const link = slideDownloadUrl(slideUrl);
    if (!link) throw new Error(slideUrl ? 'Link Slide là thư mục hoặc không phải file Google Drive. Gán link tới đúng file slide.' : 'Bài này chưa gán link Slide.');
    if (!(await ask(auto, 'extract', 'Chạy DataLab lại sẽ ghi đè file "1. Nội dung" trong Obsidian (DataLab tính tiền mỗi lần). Chạy tiếp?', 'Chạy lại'))) { addNotice('Đã huỷ, chưa chạy DataLab.'); return; }
    say('Đang tải file Slide…');
    const file = await lessonFetchSlide(link);
    say('DataLab đang đọc slide…');
    await write('extract', extractMarkdown(await lessonDatalab(file), heading));
    await sync();
    await pushDoc('extract');
  };
  // Bước 2 · Chuẩn hoá: một lần gọi Claude, chỉ đọc file 1 (hoặc bổ sung mục Cần lưu tâm vào file 2).
  const runNormalize = async ({ auto = false, extras = [] } = {}) => {
    await sync();
    if (!state.md.extract.trim()) throw new Error('File "1. Nội dung" trong Obsidian chưa có nội dung.');
    if (extras.length && !state.md.normalize.trim()) throw new Error('File "2. Chuẩn hoá" trong Obsidian chưa có nội dung.');
    if (!extras.length && !(await ask(auto, 'normalize', 'Chuẩn hoá lại sẽ ghi đè file "2. Chuẩn hoá" (kể cả phần anh đã sửa trong Obsidian). Dàn ý và Flashcard cũ vẫn giữ, muốn khớp bài mới thì chạy lại 2 bước đó. Chạy tiếp?', 'Chuẩn hoá lại'))) { addNotice('Đã huỷ, giữ nguyên file 2.'); return; }
    say(`Claude (${modelFor(readModel('normalize')).label}) chạy skill chuẩn hoá md${extras.length ? ' (bổ sung)' : ''}, có thể mất vài phút…`);
    const skill = await vaultRead(state.vault, NORMALIZE_SKILL);
    if (!skill?.trim()) throw new Error(`Không thấy skill chuẩn hoá trong kho Obsidian: ${NORMALIZE_SKILL}`);
    const text = stripFence(await lessonClaude(normalizePrompt(skill, extras.length ? state.md.normalize : state.md.extract, extras), readModel('normalize')));
    await write('normalize', `${stampTime(text.trim())}\n`);
    await sync();
    await pushDoc('normalize');
  };
  // Bước 3 · Dàn ý: Claude đọc file 2 (bản đã chuẩn hoá, kể cả phần anh sửa); app sửa link cho khớp tiêu đề thật của file 2.
  const runOutline = async ({ auto = false } = {}) => {
    await sync();
    if (!state.md.normalize.trim()) throw new Error('File "2. Chuẩn hoá" trong Obsidian chưa có nội dung.');
    if (!(await ask(auto, 'outline', 'Tạo lại sẽ ghi đè file "3. Dàn ý" (kể cả phần anh đã sửa trong Obsidian). Chạy tiếp?', 'Tạo lại'))) { addNotice('Đã huỷ, giữ nguyên file dàn ý.'); return; }
    const skill = await vaultRead(state.vault, NORMALIZE_SKILL);
    if (!skill?.trim()) throw new Error(`Không thấy skill chuẩn hoá trong kho Obsidian: ${NORMALIZE_SKILL}`);
    say(`Claude (${modelFor(readModel('outline')).label}) đang viết file "3. Dàn ý"…`);
    const raw = stripFence(await lessonClaude(outlinePrompt(skill, state.md.normalize), readModel('outline')));
    const result = fixOutlineLinks(raw, state.md.normalize, stageFile(folder, 'normalize').replace(/\.md$/, ''));
    await write('outline', `${stampTime(result.text.trim())}\n`);
    await sync();
    addNotice(`Dàn ý: ${result.kept + result.fixed} link ý lớn tới file Chuẩn hoá${result.fixed ? ` (app sửa lại ${result.fixed} link cho khớp tiêu đề)` : ''}${result.dropped ? `, ${result.dropped} chỗ không khớp tiêu đề nào nên để chữ thường` : ''}.`);
    await pushDoc('outline');
  };
  // Bước 4 · Flashcard: mỗi đợt gửi thông tin bài + cả dàn ý + 5 mục chính; xong đợt nào ghi ngay đợt đó vào Obsidian.
  const runCards = async ({ auto = false } = {}) => {
    await sync();
    if (!state.md.normalize.trim()) throw new Error('File "2. Chuẩn hoá" trong Obsidian chưa có nội dung.');
    if (!state.md.outline.trim()) throw new Error('Chưa có dàn ý. Chạy bước Dàn ý trước (Flashcard cần dàn ý để nắm tổng quát cả bài).');
    const batches = cardBatches(state.md.normalize);
    if (!batches.length) throw new Error('Bài chuẩn hoá không có mục chính "## …" nào để soạn thẻ.');
    const progress = pending();
    let start = 0;
    let cards = [];
    if (progress && progress.total === batches.length && progress.done < progress.total) {
      if (auto || await askConfirm(`Flashcard đang dở: đã xong ${progress.done}/${progress.total} đợt (${state.cards?.length || 0} thẻ). Soạn tiếp từ đợt ${progress.done + 1}?`, { ok: 'Soạn tiếp', cancel: 'Làm lại từ đầu' })) { start = progress.done; cards = state.cards || []; }
      else if (!(await askConfirm('Làm lại từ đầu sẽ ghi đè file "4. Flashcard". Chạy tiếp?', { ok: 'Làm lại' }))) { addNotice('Đã huỷ, giữ nguyên thẻ đang dở.'); return; }
    } else if (!(await ask(auto, 'cards', `Soạn lại sẽ ghi đè file "4. Flashcard" (${state.cards?.length || 0} thẻ, kể cả phần anh đã sửa trong Obsidian). Chạy tiếp?`, 'Soạn lại'))) { addNotice('Đã huỷ, giữ nguyên thẻ cũ.'); return; }
    const skill = await vaultRead(state.vault, CARDS_SKILL).catch(() => ''); // chưa có skill thì dùng quy tắc sẵn trong app
    const info = { semester: semesterFolder(session.semester), course: heading.course, lecturer: heading.lecturer, lesson: lessonName };
    const model = readModel('cards');
    for (let at = start; at < batches.length; at += 1) {
      say(`Claude (${modelFor(model).label}) soạn thẻ đợt ${at + 1}/${batches.length}…`);
      const raw = await lessonClaude(cardsBatchPrompt({ info, outline: state.md.outline, skill, sections: batches[at], batch: at + 1, total: batches.length }), model);
      let batchCards;
      try { batchCards = parseBatchCards(raw); } catch (error) {
        // Giữ nguyên kết quả thô để xem Claude trả gì; các đợt trước đã nằm trong file 4.
        const file = `${folder}/Lỗi Flashcard - đợt ${at + 1}.md`;
        await vaultWrite(state.vault, file, raw).catch(() => {});
        throw new Error(`Đợt ${at + 1}/${batches.length}: ${error.message} Kết quả thô lưu ở file "Lỗi Flashcard - đợt ${at + 1}" trong thư mục bài.${at ? ` ${at} đợt trước đã lưu trong file "4. Flashcard", bấm Soạn bài để soạn tiếp.` : ''}`);
      }
      cards = [...cards, ...batchCards];
      state.md.cards = flashcardMarkdown(cards, at + 1, batches.length);
      await write('cards', state.md.cards);
      state.cards = cards;
    }
    await sync();
    await pushDoc('cards');
    await addAnki({ auto });
  };
  const RUNNERS = { extract: runExtract, normalize: runNormalize, outline: runOutline, cards: runCards };
  // Nạp thẻ trong file "4. Flashcard" vào bộ thẻ của bài. Chạy tự động: bài chưa có thẻ thì nạp thẳng, đã có thì hỏi trước.
  const addAnki = async ({ auto = false } = {}) => {
    if (!state.cards?.length) throw new Error('File "4. Flashcard" trong Obsidian chưa có thẻ.');
    if (pending()) throw new Error('Flashcard còn dở, soạn xong các đợt rồi mới Add Anki.');
    const old = state.current?.cards?.length || 0;
    if ((old || !auto) && !(await askConfirm(old ? `Thay ${old} thẻ cũ trong Anki bằng ${state.cards.length} thẻ mới (lấy từ Obsidian)? Bộ cũ vẫn nằm trong Lịch sử.` : `Nạp ${state.cards.length} thẻ (lấy từ Obsidian) vào Anki của bài này?`, { ok: 'Add Anki' }))) { addNotice('Chưa nạp vào Anki.'); return false; }
    say('Đang nạp thẻ vào Anki…');
    const meta = { courseId: deck.courseId, lecturerId: deck.lecturerId, slug: deck.slug, number: deck.number, date: deck.date, title: deck.title };
    await saveDeck(deck.deckId, meta, state.cards, state.current?.status || 'draft', { uid: editor.uid, name: editor.name });
    state.current = await loadDeckForEdit(deck.deckId);
    addNotice(`Đã nạp ${state.cards.length} thẻ vào Anki của bài.`);
    return true;
  };
  // Soạn bài: đi lần lượt 4 bước, bỏ qua bước đã có file (Flashcard dở thì soạn tiếp), xong thì có thẻ Anki để học.
  const runAll = async () => {
    await sync();
    let ran = 0;
    for (const stage of STAGES) {
      if (has(stage.id) && !(stage.id === 'cards' && pending())) continue;
      state.stage = stageIndex(stage.id); state.running = stage.id; state.stepStartedAt = Date.now(); draw();
      await RUNNERS[stage.id]({ auto: true });
      state.times[stage.id] = Date.now() - state.stepStartedAt;
      saveTimes(folder, state.times);
      ran += 1;
    }
    state.running = '';
    if (!state.current?.cards?.length && state.cards?.length && !pending() && !ran) await addAnki({ auto: true });
    state.stage = stageIndex('cards');
    addNotice(ran ? `Đã chạy ${ran} bước còn thiếu.` : 'Cả 4 bước đã có. Muốn làm lại bước nào thì xoá file của bước đó trong Obsidian rồi bấm Soạn bài.');
  };
  const openStageDoc = async id => {
    let url = state.docs[id];
    if (!url) url = await driveFindDoc(stageDocKey(folder, id));
    if (!url) throw new Error(`Bước ${label(id)} chưa có Google Docs. Bấm "Cập nhật từ Obsidian" để tạo.`);
    state.docs[id] = url;
    saveDocs(folder, state.docs);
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
    if (target.matches('[data-lesson-open-obsidian]')) {
      // Mở file của bước xa nhất đã có nội dung (chưa có gì thì mở file bước 1).
      work('Đang mở Obsidian…', () => vaultOpen(state.vault, stageFile(folder, [...STAGES].reverse().find(stage => has(stage.id))?.id || 'extract')));
      return;
    }
    if (target.matches('[data-lesson-open-drive]')) { openLink(driveUrl).catch(() => {}); return; }
    if (target.matches('[data-lesson-step]')) { state.stage = Number(target.dataset.lessonStep); state.error = ''; state.modeOpen = false; draw(); return; }
    if (target.matches('[data-ring]')) {
      const id = target.dataset.ringStage;
      const kind = target.dataset.ring;
      state.stage = stageIndex(id);
      if (kind === 'obsidian') { work('Đang mở Obsidian…', () => vaultOpen(state.vault, stageFile(folder, id))); return; }
      if (kind === 'docs') { work('Đang mở Google Docs…', () => openStageDoc(id)); return; }
    }
    // Cập nhật từ Obsidian: đọc lại 4 file, lưu lại Google Docs của các bước đã có.
    if (target.matches('[data-lesson-sync]')) { work('Đang cập nhật từ Obsidian…', async () => { await sync(); for (const stage of STAGES) await pushDoc(stage.id); addNotice('Đã đọc lại từ Obsidian và cập nhật Google Docs.'); }); return; }
    if (target.matches('[data-lesson-slide]')) { openDriveFile(slideUrl).catch(() => {}); return; }
    if (target.matches('[data-lesson-all]')) { work('Đang soạn bài…', runAll, { timed: true }); return; }
    if (target.matches('[data-lesson-extend]')) { work('Đang đọc file từ Obsidian…', () => runNormalize({ extras: [...state.picked] }), { timed: true }); return; }
    if (target.matches('[data-lesson-load]')) {
      work('Đang nạp thẻ vào Anki…', async () => {
        await sync();
        if (!(await addAnki())) return;
        root.remove();
        openAnkiEditor({ deckId: deck.deckId, meta: { courseId: deck.courseId, lecturerId: deck.lecturerId, slug: deck.slug, number: deck.number, date: deck.date, title: deck.title, label: deck.label }, uid: editor.uid, name: editor.name, role: editor.role });
      });
    }
  });
  panel.addEventListener('change', event => {
    const box = event.target.closest('[data-lesson-notice]');
    if (!box) return;
    const item = noticeItems(state.md.normalize)[Number(box.dataset.lessonNotice)];
    if (box.checked) state.picked.add(item); else state.picked.delete(item);
    panel.querySelector('[data-lesson-extend]').disabled = !state.picked.size;
  });
  root.addEventListener('click', event => { if (event.target === root) close(); });

  // Mở lại thì đổi tên file cũ (nếu có), đọc 4 file từ Obsidian, đi tới bước xa nhất đã có.
  draw();
  await work('Đang mở…', async () => {
    state.vault = await readyVault();
    await migrate();
    rememberDeckFile(deck.deckId, stageFile(folder, 'cards'));
    await sync();
    state.current = await loadDeckForEdit(deck.deckId);
    state.stage = Math.max(0, [...STAGES].map(stage => stage.id).findLastIndex(id => has(id) || (id === 'cards' && pending())));
  });
}

// Menu tài khoản → Key DataLab (Admin, app Mac). Nhiều key: key 1 hết lượt thì app tự dùng key 2, 3…
// Key chỉ đi một chiều xuống máy; danh sách chỉ hiện 4 kí tự cuối.
export async function openDatalabKeyDialog() {
  document.querySelector('[data-datalab-dialog]')?.remove();
  document.body.insertAdjacentHTML('beforeend', `<div class="drive-editor" role="dialog" aria-modal="true" aria-labelledby="datalab-title" data-datalab-dialog>
    <section class="drive-editor-panel backup-panel">
      <header><div><span class="eyebrow ink">Admin · App Mac</span><h2 id="datalab-title">Key DataLab</h2><p>Dùng cho chặng 1 của Soạn bài. App dùng key 1 trước, hết lượt thì tự chuyển sang key 2, 3… Key cất trên máy này, không lên database. Lấy key ở datalab.to/app/keys.</p></div><button type="button" data-close-datalab aria-label="Đóng">×</button></header>
      <ol class="datalab-keys" data-datalab-list></ol>
      <label for="datalab-key">Dán key mới để thêm vào cuối danh sách</label>
      <input id="datalab-key" type="password" spellcheck="false" autocomplete="off">
      <div class="backup-actions"><button type="button" class="primary-btn" data-datalab-save>Thêm key</button></div>
      <div class="backup-result" data-datalab-result role="status" aria-live="polite"></div>
    </section>
  </div>`);
  const root = document.body.lastElementChild;
  const result = root.querySelector('[data-datalab-result]');
  const list = root.querySelector('[data-datalab-list]');
  const close = () => root.remove();
  const render = async () => {
    const keys = await datalabKeys();
    list.innerHTML = keys.length ? keys.map((tail, index) => `<li><span>Key ${index + 1} <code>${escapeHtml(tail)}</code></span><span>${index ? `<button type="button" class="outline-btn" data-key-up="${index}" aria-label="Đưa lên">↑</button>` : ''}<button type="button" class="outline-btn" data-key-remove="${index}">Xoá</button></span></li>`).join('') : '<li class="admin-muted">Chưa có key nào.</li>';
  };
  await render();
  root.querySelector('[data-close-datalab]').addEventListener('click', close);
  root.addEventListener('click', event => { if (event.target === root) close(); });
  list.addEventListener('click', async event => {
    const up = event.target.closest('[data-key-up]');
    const remove = event.target.closest('[data-key-remove]');
    try {
      if (up) await moveDatalabKey(Number(up.dataset.keyUp), true);
      if (remove) {
        if (!(await askConfirm(`Xoá key ${Number(remove.dataset.keyRemove) + 1}?`, { ok: 'Xoá' }))) return;
        await removeDatalabKey(Number(remove.dataset.keyRemove));
      }
      if (up || remove) { result.textContent = ''; await render(); }
    } catch (error) { result.innerHTML = `<p class="backup-error">${escapeHtml(error?.message || 'Không sửa được danh sách key.')}</p>`; }
  });
  root.querySelector('[data-datalab-save]').addEventListener('click', async event => {
    const button = event.currentTarget;
    const field = root.querySelector('#datalab-key');
    if (!field.value.trim()) { result.innerHTML = '<p class="backup-error">Anh chưa dán key.</p>'; field.focus(); return; }
    button.disabled = true; button.textContent = 'Đang lưu…'; result.textContent = '';
    try {
      await saveDatalabKey(field.value);
      field.value = '';
      result.innerHTML = '<p class="backup-done">Đã thêm key ✓</p>';
      await render();
    } catch (error) {
      result.innerHTML = `<p class="backup-error">${escapeHtml(error?.message || 'Không lưu được key.')}</p>`;
    }
    button.disabled = false; button.textContent = 'Thêm key';
  });
}
