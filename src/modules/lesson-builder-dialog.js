// Hộp thoại Soạn bài (Admin, app Mac): ba chặng, mỗi chặng chạy xong thì dừng cho anh xem, sửa, duyệt.
// 3 chặng là 3 file md trong kho Obsidian: chạy xong ghi vào Obsidian, sửa trong Obsidian, app chỉ hiển thị; chặng 3 nạp vào bộ thẻ của bài.
import { escapeHtml } from './access-policy.js';
import { askConfirm } from './ask-confirm.js';
import { loadDeckForEdit, saveDeck } from './anki-store.js';
import { openAnkiEditor } from './anki-editor.js';
import { updateDriveLinks } from './cloud-store.js';
import { MODELS, NORMALIZE_SKILL, CARDS_SKILL, STAGES, stampTime, fixOutlineLinks, outlinePrompt, cardsFromMarkdown, docHtml, driveFolderId, googleDocId, rememberDeckFile, lessonDocKey, modelFor, cardsPrompt, cardsToMarkdown, stripFence, extractMarkdown, lessonFolder, noticeItems, normalizePrompt, parseCards, slideDownloadUrl, stageFile } from './lesson-builder.js';
import { driveSaveDoc, datalabKeys, moveDatalabKey, removeDatalabKey, lessonClaude, lessonDatalab, saveDatalabKey, lessonFetchSlide, openDriveFile, openLink, vaultCheck, vaultOpen, vaultPath, vaultRead, vaultWrite } from './tauri-app.js';

// Model chọn riêng cho từng chặng, nhớ trên máy này.
const MODEL_KEY = stageId => `myhome-lesson-model-${stageId}`;
const readModel = stageId => { try { return modelFor(localStorage.getItem(MODEL_KEY(stageId))).id; } catch { return modelFor().id; } };
const writeModel = (stageId, id) => { try { localStorage.setItem(MODEL_KEY(stageId), id); } catch { /* bỏ qua */ } };

async function readyVault() {
  const vault = await vaultPath();
  if (!(await vaultCheck(vault))) throw new Error('Không thấy kho Obsidian. Vào menu tài khoản → Kho Obsidian để chọn lại đường dẫn.');
  return vault;
}

export async function openLessonBuilder({ session, lessonIndex = 0, slideUrl, driveUrl = '', docsKey = '', docsUrl = '', heading, deck, editor, icons = {} }) {
  document.querySelector('[data-lesson-builder]')?.remove();
  const folder = lessonFolder(session, lessonIndex, heading.lesson);
  // App chỉ hiển thị: nội dung thật nằm ở 3 file trong kho Obsidian. Chạy xong thì ghi vào Obsidian, sửa trong Obsidian,
  // bấm "Cập nhật từ Obsidian" để app đọc lại. Chặng sau luôn đọc file chặng trước từ Obsidian rồi mới chạy.
  const state = { stage: 0, busy: '', error: '', md: { extract: '', normalize: '', outline: '' }, picked: new Set(), cards: null, current: null, vault: '', modeOpen: false, modeTarget: 'normalize', notice: '', startedAt: 0, docsUrl };
  document.body.insertAdjacentHTML('beforeend', `<div class="drive-editor lesson-builder" role="dialog" aria-modal="true" aria-labelledby="lesson-builder-title" data-lesson-builder><section class="drive-editor-panel lesson-builder-panel"></section></div>`);
  const root = document.body.lastElementChild;
  const panel = root.querySelector('section');
  document.body.classList.add('modal-open');
  const close = async () => {
    if (state.busy && !(await askConfirm('Đang chạy. Đóng luôn?', { ok: 'Đóng' }))) return;
    root.remove();
    if (!document.querySelector('.drive-editor')) document.body.classList.remove('modal-open');
  };

  const has = id => (id === 'cards' ? state.cards?.length : state.md[id]?.trim());
  const stepper = () => `<ol class="lesson-steps">${STAGES.map((stage, index) => `<li><button type="button" data-lesson-step="${index}" class="${index === state.stage ? 'is-current' : ''}${index !== state.stage && has(stage.id) ? ' is-done' : ''}">${index + 1}. ${stage.label}</button></li>`).join('')}</ol>`;
  const mdStage = id => {
    const notices = id === 'normalize' ? noticeItems(state.md.normalize) : [];
    const noticeBox = notices.length ? `<fieldset class="lesson-notices"><legend>Cần lưu tâm: tick mục anh muốn học thêm</legend>${notices.map((item, index) => `<label><input type="checkbox" data-lesson-notice="${index}"${state.picked.has(item) ? ' checked' : ''}> ${escapeHtml(item)}</label>`).join('')}<button type="button" class="outline-btn" data-lesson-extend${state.picked.size && !state.busy ? '' : ' disabled'}>Bổ sung mục đã chọn</button></fieldset>` : '';
    const empty = id === 'extract' ? 'Bấm "Chạy DataLab" để đọc file Slide đã gán và chuyển sang md.' : id === 'outline' ? 'Nút "Chuẩn hoá" ở chặng 1 tạo file này ngay sau file "2. Chuẩn hoá md". Đã có file 2 thì bấm "Tạo lại dàn ý".' : 'Ở chặng 1, chọn Mode rồi bấm "Chuẩn hoá".';
    return `<textarea class="lesson-md" data-lesson-md readonly spellcheck="false" title="Chỉ xem. Sửa trong Obsidian rồi bấm Cập nhật từ Obsidian." placeholder="${escapeHtml(empty)}">${escapeHtml(state.md[id])}</textarea>${noticeBox}`;
  };
  // Nút Mode: chọn model Claude cho lần chạy kế tiếp (chặng 2 hoặc 3).
  const modePicker = target => {
    const current = modelFor(readModel(target));
    const list = state.modeOpen ? `<ul class="lesson-mode-list" role="listbox" aria-label="Chọn model">${MODELS.map(model => `<li><button type="button" role="option" aria-selected="${model.id === current.id}" class="${model.id === current.id ? 'is-current' : ''}" data-lesson-mode="${model.id}"><strong>${escapeHtml(model.label)}${model.id === current.id ? ' ✓' : ''}</strong><span>${escapeHtml(model.power)} · ${escapeHtml(model.speed)}</span><span>Hợp: ${escapeHtml(model.hint)}</span></button></li>`).join('')}</ul>` : '';
    return `<div class="lesson-mode"><button type="button" class="outline-btn" data-lesson-mode-toggle="${target}" aria-haspopup="listbox" aria-expanded="${state.modeOpen}"${state.busy ? ' disabled' : ''}>Mode: ${escapeHtml(current.label)} ▾</button>${list}</div>`;
  };
  const obsidianButtons = () => `<button type="button" class="outline-btn" data-lesson-slide${slideUrl ? '' : ' disabled title="Bài này chưa gán link Slide"'}>Mở Slide</button><button type="button" class="outline-btn" data-lesson-obsidian${state.busy ? ' disabled' : ''}>Mở Obsidian</button><button type="button" class="outline-btn" data-lesson-sync${state.busy ? ' disabled' : ''}>Cập nhật từ Obsidian</button><button type="button" class="outline-btn" data-lesson-docs${state.busy ? ' disabled' : ''} title="Lưu bản chuẩn hoá thành Google Docs và gán vào icon Doc của bài">Add Docs</button>`;
  const actions = id => {
    const busy = state.busy ? ' disabled' : '';
    if (id === 'extract') return `<button type="button" class="outline-btn" data-lesson-datalab${busy}>Chạy DataLab</button>${obsidianButtons()}${modePicker('normalize')}<button type="button" class="primary-btn" data-lesson-normalize${busy}>Chuẩn hoá</button>`;
    if (id === 'outline') return `${obsidianButtons()}${modePicker('normalize')}<button type="button" class="primary-btn" data-lesson-outline${busy}>Tạo lại dàn ý</button>`;
    if (id === 'normalize') return `${obsidianButtons()}${modePicker('cards')}<button type="button" class="primary-btn" data-lesson-cards${busy}>Soạn thẻ</button>`;
    // Chặng 3: "Tạo thẻ" = Claude soạn (lại) thẻ vào file Obsidian; "Add Anki" = nạp thẻ trong file đó vào bộ thẻ của bài.
    return `${obsidianButtons()}${modePicker('cards')}<button type="button" class="outline-btn" data-lesson-cards${busy}>Tạo thẻ</button><button type="button" class="primary-btn" data-lesson-load${busy || (state.cards?.length ? '' : ' disabled')}>Add Anki</button>`;
  };
  const cardStage = () => state.cards ? `<p class="lesson-compare">${state.current?.cards?.length ? `Bộ hiện có ${state.current.cards.length} thẻ (v${state.current.version}) → bộ mới ${state.cards.length} thẻ. Add Anki sẽ thay cả bộ, bộ cũ vào Lịch sử.` : `Bộ mới ${state.cards.length} thẻ, chưa có trong Anki. Bấm Add Anki để nạp.`}</p>
      <ol class="lesson-cards">${state.cards.map(card => `<li><strong>${escapeHtml(card.front)}</strong><pre>${escapeHtml(card.back)}</pre></li>`).join('')}</ol>` : '<p class="lesson-empty">Ở chặng 2, chọn Mode rồi bấm "Soạn thẻ".</p>';
  const draw = () => {
    const id = STAGES[state.stage].id;
    panel.innerHTML = `<header><div><span class="eyebrow ink">Soạn bài · Admin</span><p class="lesson-heading-course">${escapeHtml(heading.course)}</p><p class="lesson-heading-lecturer">${escapeHtml(heading.lecturer)}</p><h2 id="lesson-builder-title">${escapeHtml(heading.lesson || deck.label)}</h2><p class="lesson-heading-folder">Lưu trong Obsidian: ${escapeHtml(folder)}</p>
      <p class="lesson-heading-links"><button type="button" class="session-resource is-obsidian is-active" data-lesson-open-obsidian title="Mở thư mục bài này trong Obsidian" aria-label="Mở trong Obsidian">${icons.obsidian || ''}</button>${driveUrl ? `<button type="button" class="session-resource is-drive is-active" data-lesson-open-drive title="Mở thư mục Drive của giảng viên" aria-label="Mở Drive">${icons.drive || ''}</button>` : ''}</p></div><button type="button" data-lesson-close aria-label="Đóng">×</button></header>
      ${stepper()}
      <div class="lesson-toolbar">${actions(id)}</div>
      <div class="lesson-body">${id === 'cards' ? cardStage() : mdStage(id)}</div>
      <p class="lesson-status" role="status" aria-live="polite" data-lesson-status>${escapeHtml(statusText())}</p>
      ${state.error ? `<p class="anki-form-error" role="alert">${escapeHtml(state.error)}</p>` : ''}`;
  };
  const write = async (id, text) => { if (text.trim()) await vaultWrite(state.vault, stageFile(folder, id), text); };
  // Đọc lại 3 file từ Obsidian (bản Obsidian là bản chính).
  const sync = async () => {
    state.md.extract = (await vaultRead(state.vault, stageFile(folder, 'extract'))) || '';
    state.md.normalize = (await vaultRead(state.vault, stageFile(folder, 'normalize'))) || '';
    state.md.outline = (await vaultRead(state.vault, stageFile(folder, 'outline'))) || '';
    const saved = cardsFromMarkdown(await vaultRead(state.vault, stageFile(folder, 'cards')));
    state.cards = saved.length ? saved : null;
    state.picked.clear();
  };
  // Bản chuẩn hoá cũng lưu thành Google Docs trong thư mục Drive của giảng viên (thư mục con Docs). Lỗi Drive không làm hỏng việc chính.
  const pushDoc = async () => {
    if (!state.md.normalize.trim()) return;
    const parent = driveFolderId(driveUrl);
    if (!parent) { state.error = 'Chưa lưu được Google Docs: giảng viên chưa có link thư mục Drive (bấm bút chì cạnh Drive để gán).'; return; }
    state.busy = 'Đang lưu Google Docs trên Drive…'; draw();
    try {
      const url = await driveSaveDoc(parent, `${heading.lesson || deck.label} - Chuẩn hoá`, lessonDocKey(folder), docHtml(state.md.normalize));
      state.notice = [state.notice, await linkDoc(url)].filter(Boolean).join(' ');
    } catch (error) { state.error = `Chưa lưu được Google Docs: ${error?.message || error}`; }
  };
  // Gán link Google Docs vừa lưu vào icon Doc của bài (Thư viện). Icon đang trỏ Docs khác thì hỏi trước khi thay.
  const linkDoc = async url => {
    const saved = 'Đã lưu Google Docs vào thư mục Docs trên Drive của giảng viên';
    if (!docsKey || !url) return `${saved}.`;
    if (googleDocId(url) && googleDocId(url) === googleDocId(state.docsUrl)) return `${saved}, icon Doc của bài đã mở đúng Docs này.`;
    if (state.docsUrl && !(await askConfirm('Icon Doc của bài đang gán một link khác. Thay bằng Google Docs vừa lưu?', { ok: 'Thay link' }))) return `${saved}, giữ link Doc cũ.`;
    await updateDriveLinks(links => ({ ...links, [docsKey]: url }));
    state.docsUrl = url;
    return `${saved} và gán vào icon Doc của bài.`;
  };
  // Đồng hồ cho việc chạy lâu (DataLab, Chuẩn hoá, Soạn thẻ): đếm mỗi giây để biết app không treo, xong thì báo tổng thời gian.
  const clock = ms => { const total = Math.floor(ms / 1000); return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`; };
  const statusText = () => state.busy ? `${state.busy}${state.startedAt ? ` · ${clock(Date.now() - state.startedAt)}` : ''}` : state.notice;
  const work = async (message, task, { timed = false } = {}) => {
    state.busy = message; state.error = ''; state.notice = ''; state.startedAt = timed ? Date.now() : 0; draw();
    const ticker = timed ? setInterval(() => { const line = panel.querySelector('[data-lesson-status]'); if (line) line.textContent = statusText(); }, 1000) : null;
    let failed = false;
    try { await task(); } catch (error) { failed = true; state.error = error?.message || 'Lỗi không rõ.'; }
    if (ticker) clearInterval(ticker);
    if (timed) {
      const spent = `${failed ? 'Dừng' : 'Xong'} sau ${clock(Date.now() - state.startedAt)}.`;
      state.notice = state.notice ? `${spent} ${state.notice}` : spent;
    }
    state.busy = ''; state.startedAt = 0; draw();
  };

  const runExtract = async () => {
    const link = slideDownloadUrl(slideUrl);
    if (!link) throw new Error(slideUrl ? 'Link Slide là thư mục hoặc không phải file Google Drive. Gán link tới đúng file slide.' : 'Bài này chưa gán link Slide.');
    if (state.md.extract.trim() && !(await askConfirm('Chạy DataLab lại sẽ ghi đè file "1. File → md" trong Obsidian (DataLab tính tiền mỗi lần). Chạy tiếp?', { ok: 'Chạy lại' }))) { state.notice = 'Đã huỷ, chưa chạy DataLab.'; return; }
    state.busy = 'Đang tải file Slide…'; draw();
    const file = await lessonFetchSlide(link);
    state.busy = 'DataLab đang đọc slide…'; draw();
    const raw = await lessonDatalab(file);
    await write('extract', extractMarkdown(raw, heading));
    await sync();
    state.stage = 0;
  };
  const runNormalize = async extras => {
    await sync();
    if (!state.md.extract.trim()) throw new Error('File "1. File → md" trong Obsidian chưa có nội dung.');
    if (extras.length && !state.md.normalize.trim()) throw new Error('File "2. Chuẩn hoá md" trong Obsidian chưa có nội dung.');
    if (!extras.length && (state.md.normalize.trim() || state.md.outline.trim()) && !(await askConfirm('Chuẩn hoá lại sẽ ghi đè file "2. Chuẩn hoá md" và "4. Dàn ý & tổng kết" (kể cả phần anh đã sửa trong Obsidian). Chạy tiếp?', { ok: 'Chuẩn hoá lại' }))) { state.notice = 'Đã huỷ, giữ nguyên file 2 và file 4.'; return; }
    state.busy = `Claude (${modelFor(readModel('normalize')).label}) chạy skill chuẩn hoá md${extras.length ? ' (bổ sung)' : ''}, có thể mất vài phút…`; draw();
    const skill = await vaultRead(state.vault, NORMALIZE_SKILL);
    if (!skill?.trim()) throw new Error(`Không thấy skill chuẩn hoá trong kho Obsidian: ${NORMALIZE_SKILL}`);
    const text = stripFence(await lessonClaude(normalizePrompt(skill, extras.length ? state.md.normalize : state.md.extract, extras), readModel('normalize')));
    await write('normalize', `${stampTime(text.trim())}\n`);
    await sync();
    state.stage = 1;
    // Ngay sau file 2: viết file "4. Dàn ý & tổng kết" (lỗi ở bước này không làm mất file 2 vừa ghi).
    try { await buildOutline(skill); } catch (error) { state.error = `Đã ghi file 2, nhưng chưa tạo được file dàn ý: ${error?.message || error}. Bấm chặng 4 → "Tạo lại dàn ý".`; }
    await pushDoc();
  };
  // Claude viết file dàn ý từ bản chuẩn hoá; app sửa link cho khớp tiêu đề thật của file 2 (đường dẫn đầy đủ để không nhầm bài khác).
  const buildOutline = async skill => {
    state.busy = `Claude (${modelFor(readModel('normalize')).label}) đang viết file "4. Dàn ý & tổng kết"…`; draw();
    const raw = stripFence(await lessonClaude(outlinePrompt(skill, state.md.normalize), readModel('normalize')));
    const target = stageFile(folder, 'normalize').replace(/\.md$/, '');
    const result = fixOutlineLinks(raw, state.md.normalize, target);
    await write('outline', `${stampTime(result.text.trim())}\n`);
    await sync();
    state.notice = `File dàn ý: ${result.kept + result.fixed} link ý lớn tới file chuẩn hoá${result.fixed ? ` (app sửa lại ${result.fixed} link cho khớp tiêu đề)` : ''}${result.dropped ? `, ${result.dropped} chỗ không khớp tiêu đề nào nên để chữ thường` : ''}.`;
  };
  const runOutline = async () => {
    await sync();
    if (!state.md.normalize.trim()) throw new Error('File "2. Chuẩn hoá md" trong Obsidian chưa có nội dung.');
    if (state.md.outline.trim() && !(await askConfirm('Tạo lại sẽ ghi đè file "4. Dàn ý & tổng kết" (kể cả phần anh đã sửa trong Obsidian). Chạy tiếp?', { ok: 'Tạo lại' }))) { state.notice = 'Đã huỷ, giữ nguyên file dàn ý.'; return; }
    const skill = await vaultRead(state.vault, NORMALIZE_SKILL);
    if (!skill?.trim()) throw new Error(`Không thấy skill chuẩn hoá trong kho Obsidian: ${NORMALIZE_SKILL}`);
    await buildOutline(skill);
    state.stage = 3;
  };
  const runCards = async () => {
    await sync();
    if (!state.md.normalize.trim()) throw new Error('File "2. Chuẩn hoá md" trong Obsidian chưa có nội dung.');
    if (state.stage === 2 && state.cards?.length && !(await askConfirm(`Claude soạn lại thẻ sẽ ghi đè file "3. Md → Anki" (${state.cards.length} thẻ, kể cả phần anh đã sửa trong Obsidian). Chạy tiếp?`, { ok: 'Tạo lại thẻ' }))) { state.notice = 'Đã huỷ, giữ nguyên thẻ cũ.'; return; }
    state.busy = `Claude (${modelFor(readModel('cards')).label}) đang soạn thẻ, có thể mất vài phút…`; draw();
    const cardsSkill = await vaultRead(state.vault, CARDS_SKILL).catch(() => ''); // chưa có skill thì dùng quy tắc sẵn trong app
    const cards = parseCards(await lessonClaude(cardsPrompt(state.md.normalize, state.md.outline, cardsSkill), readModel('cards')));
    if (cards.length) await write('cards', cardsToMarkdown(cards));
    await sync();
    state.stage = 2;
  };
  const loadCards = async () => {
    await sync();
    if (!state.cards?.length) throw new Error('File "3. Md → Anki" trong Obsidian chưa có thẻ.');
    draw();
    const old = state.current?.cards?.length || 0;
    if (!(await askConfirm(old ? `Thay ${old} thẻ cũ trong Anki bằng ${state.cards.length} thẻ mới (lấy từ Obsidian)? Bộ cũ vẫn nằm trong Lịch sử.` : `Nạp ${state.cards.length} thẻ (lấy từ Obsidian) vào Anki của bài này?`, { ok: 'Add Anki' }))) return;
    const meta = { courseId: deck.courseId, lecturerId: deck.lecturerId, slug: deck.slug, number: deck.number, date: deck.date, title: deck.title };
    await saveDeck(deck.deckId, meta, state.cards, state.current?.status || 'draft', { uid: editor.uid, name: editor.name });
    root.remove();
    openAnkiEditor({ deckId: deck.deckId, meta: { ...meta, label: deck.label }, uid: editor.uid, name: editor.name, role: editor.role });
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
      // Mở file của chặng xa nhất đã có nội dung (chưa có gì thì mở file chặng 1).
      work('Đang mở Obsidian…', () => vaultOpen(state.vault, stageFile(folder, [...STAGES].reverse().find(stage => has(stage.id))?.id || 'extract')));
      return;
    }
    if (target.matches('[data-lesson-open-drive]')) { openLink(driveUrl).catch(() => {}); return; }
    if (target.matches('[data-lesson-step]')) { state.stage = Number(target.dataset.lessonStep); state.error = ''; state.modeOpen = false; draw(); return; }
    if (target.matches('[data-lesson-obsidian]')) {
      const id = STAGES[state.stage].id;
      if (!has(id)) { state.error = 'Chặng này chưa có file trong Obsidian. Chạy chặng trước đã.'; draw(); return; }
      work('Đang mở Obsidian…', () => vaultOpen(state.vault, stageFile(folder, id)));
      return;
    }
    // Cập nhật từ Obsidian: đọc lại 3 file, lưu bản chuẩn hoá thành Google Docs và gán vào icon Doc của bài.
    if (target.matches('[data-lesson-sync]')) { work('Đang cập nhật từ Obsidian…', async () => { await sync(); await pushDoc(); }); return; }
    if (target.matches('[data-lesson-docs]')) {
      work('Đang lưu Google Docs…', async () => {
        await sync();
        if (!state.md.normalize.trim()) throw new Error('File "2. Chuẩn hoá md" trong Obsidian chưa có nội dung.');
        await pushDoc();
      });
      return;
    }
    if (target.matches('[data-lesson-slide]')) { openDriveFile(slideUrl).catch(() => {}); return; }
    if (target.matches('[data-lesson-datalab]')) { work('Đang chuẩn bị…', runExtract, { timed: true }); return; }
    if (target.matches('[data-lesson-normalize]')) { work('Đang đọc file từ Obsidian…', () => runNormalize([]), { timed: true }); return; }
    if (target.matches('[data-lesson-extend]')) { work('Đang đọc file từ Obsidian…', () => runNormalize([...state.picked]), { timed: true }); return; }
    if (target.matches('[data-lesson-outline]')) { work('Đang đọc file từ Obsidian…', runOutline, { timed: true }); return; }
    if (target.matches('[data-lesson-cards]')) { work('Đang đọc file từ Obsidian…', runCards, { timed: true }); return; }
    if (target.matches('[data-lesson-load]')) { work('Đang nạp thẻ vào Anki…', loadCards); }
  });
  panel.addEventListener('change', event => {
    const box = event.target.closest('[data-lesson-notice]');
    if (!box) return;
    const item = noticeItems(state.md.normalize)[Number(box.dataset.lessonNotice)];
    if (box.checked) state.picked.add(item); else state.picked.delete(item);
    panel.querySelector('[data-lesson-extend]').disabled = !state.picked.size;
  });
  root.addEventListener('click', event => { if (event.target === root) close(); });

  // Mở lại thì đọc 3 file từ Obsidian, đi tới chặng xa nhất đã có.
  draw();
  await work('Đang mở…', async () => {
    state.vault = await readyVault();
    rememberDeckFile(deck.deckId, stageFile(folder, 'cards'));
    await sync();
    state.current = await loadDeckForEdit(deck.deckId);
    state.stage = state.cards ? 2 : state.md.normalize ? 1 : 0;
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
