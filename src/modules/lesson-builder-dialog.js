// Hộp thoại Soạn bài (Admin, app Mac): ba chặng, mỗi chặng chạy xong thì dừng cho anh xem, sửa, duyệt.
// Bản md của chặng 1 và 2 lưu trong kho Obsidian; chặng 3 nạp thẳng vào bộ thẻ của bài (bản cũ vào lịch sử).
import { escapeHtml } from './access-policy.js';
import { loadDeckForEdit, saveDeck } from './anki-store.js';
import { openAnkiEditor } from './anki-editor.js';
import { STAGES, cardsPrompt, extractPrompt, lessonFolder, noticeItems, normalizePrompt, parseCards, slideDownloadUrl, stageFile } from './lesson-builder.js';
import { lessonClaude, lessonFetchSlide, vaultCheck, vaultOpen, vaultPath, vaultRead, vaultWrite } from './tauri-app.js';

async function readyVault() {
  const vault = await vaultPath();
  if (!(await vaultCheck(vault))) throw new Error('Không thấy kho Obsidian. Vào menu tài khoản → Kho Obsidian để chọn lại đường dẫn.');
  return vault;
}

export async function openLessonBuilder({ session, lessonTitle, slideUrl, deck, editor }) {
  document.querySelector('[data-lesson-builder]')?.remove();
  const folder = lessonFolder(session, lessonTitle);
  const state = { stage: 0, busy: '', error: '', md: { extract: '', normalize: '' }, picked: new Set(), cards: null, current: null, vault: '' };
  document.body.insertAdjacentHTML('beforeend', `<div class="drive-editor lesson-builder" role="dialog" aria-modal="true" aria-labelledby="lesson-builder-title" data-lesson-builder><section class="drive-editor-panel lesson-builder-panel"></section></div>`);
  const root = document.body.lastElementChild;
  const panel = root.querySelector('section');
  document.body.classList.add('modal-open');
  const close = () => {
    if (state.busy && !confirm('Claude đang chạy. Đóng luôn?')) return;
    root.remove();
    if (!document.querySelector('.drive-editor')) document.body.classList.remove('modal-open');
  };

  const stepper = () => `<ol class="lesson-steps">${STAGES.map((stage, index) => `<li><button type="button" data-lesson-step="${index}" class="${index === state.stage ? 'is-current' : ''}${index < state.stage ? ' is-done' : ''}"${index > state.stage ? ' disabled' : ''}>${index + 1}. ${stage.label}</button></li>`).join('')}</ol>`;
  const mdStage = id => {
    const notices = id === 'normalize' ? noticeItems(state.md.normalize) : [];
    const noticeBox = notices.length ? `<fieldset class="lesson-notices"><legend>Cần lưu tâm: tick mục anh muốn học thêm</legend>${notices.map((item, index) => `<label><input type="checkbox" data-lesson-notice="${index}"${state.picked.has(item) ? ' checked' : ''}> ${escapeHtml(item)}</label>`).join('')}<button type="button" class="outline-btn" data-lesson-extend${state.picked.size && !state.busy ? '' : ' disabled'}>Bổ sung mục đã chọn</button></fieldset>` : '';
    const empty = id === 'extract' ? 'Bấm "Chạy" để đọc file Slide đã gán và chuyển sang md.' : 'Bấm "Chạy" để chuẩn hoá bản md của chặng 1.';
    return `<textarea class="lesson-md" data-lesson-md spellcheck="false" placeholder="${empty}">${escapeHtml(state.md[id])}</textarea>${noticeBox}
      <footer><button type="button" class="outline-btn" data-lesson-run${state.busy ? ' disabled' : ''}>${state.md[id] ? 'Chạy lại' : 'Chạy'}</button>
      ${state.md[id] ? `<button type="button" class="outline-btn" data-lesson-obsidian>Mở trong Obsidian</button><button type="button" class="primary-btn" data-lesson-next${state.busy ? ' disabled' : ''}>Duyệt, sang chặng ${state.stage + 2}</button>` : ''}</footer>`;
  };
  const cardStage = () => {
    const list = state.cards ? `<p class="lesson-compare">${state.current?.cards?.length ? `Bộ hiện có ${state.current.cards.length} thẻ (v${state.current.version}) → bộ mới ${state.cards.length} thẻ. Nạp sẽ thay cả bộ, bộ cũ vào Lịch sử.` : `Bộ mới ${state.cards.length} thẻ.`}</p>
      <ol class="lesson-cards">${state.cards.map(card => `<li><strong>${escapeHtml(card.front)}</strong><pre>${escapeHtml(card.back)}</pre></li>`).join('')}</ol>` : '<p class="lesson-empty">Bấm "Soạn thẻ" để tạo thẻ lật từ bản md đã chuẩn hoá.</p>';
    return `${list}<footer><button type="button" class="outline-btn" data-lesson-run${state.busy ? ' disabled' : ''}>${state.cards ? 'Soạn lại' : 'Soạn thẻ'}</button>
      ${state.cards ? `<button type="button" class="primary-btn" data-lesson-load${state.busy ? ' disabled' : ''}>Nạp bộ thẻ</button>` : ''}</footer>`;
  };
  const draw = () => {
    const id = STAGES[state.stage].id;
    panel.innerHTML = `<header><div><span class="eyebrow ink">Soạn bài · Admin</span><h2 id="lesson-builder-title">${escapeHtml(deck.label)}${lessonTitle ? `: ${escapeHtml(lessonTitle)}` : ''}</h2><p>${escapeHtml(folder)}</p></div><button type="button" data-lesson-close aria-label="Đóng">×</button></header>
      ${stepper()}
      <div class="lesson-body">${id === 'cards' ? cardStage() : mdStage(id)}</div>
      <p class="lesson-status" role="status" aria-live="polite">${escapeHtml(state.busy)}</p>
      ${state.error ? `<p class="anki-form-error" role="alert">${escapeHtml(state.error)}</p>` : ''}`;
  };
  const keepEdits = () => {
    const field = panel.querySelector('[data-lesson-md]');
    const id = STAGES[state.stage].id;
    if (field && id !== 'cards') state.md[id] = field.value;
  };
  const save = async id => { if (state.md[id].trim()) await vaultWrite(state.vault, stageFile(folder, id), `${state.md[id].trim()}\n`); };
  const work = async (message, task) => {
    keepEdits();
    state.busy = message; state.error = ''; draw();
    try { await task(); } catch (error) { state.error = error?.message || 'Lỗi không rõ.'; }
    state.busy = ''; draw();
  };

  const runExtract = async () => {
    const link = slideDownloadUrl(slideUrl);
    if (!link) throw new Error(slideUrl ? 'Link Slide là thư mục hoặc không phải file Google Drive. Gán link tới đúng file slide.' : 'Bài này chưa gán link Slide.');
    state.busy = 'Đang tải file Slide…'; draw();
    const file = await lessonFetchSlide(link);
    if (!file.endsWith('.pdf')) throw new Error('File PowerPoint cần DataLab (chưa cài). Tạm thời gán bản PDF hoặc Google Slides.');
    state.busy = 'Claude đang đọc slide, có thể mất vài phút…'; draw();
    state.md.extract = await lessonClaude(extractPrompt(file, { title: lessonTitle, label: deck.label }));
    await save('extract');
  };
  const runNormalize = async extras => {
    if (!state.md.extract.trim()) throw new Error('Chặng 1 chưa có nội dung.');
    state.md.normalize = await lessonClaude(normalizePrompt(extras.length ? state.md.normalize : state.md.extract, extras));
    state.picked.clear();
    await save('normalize');
  };
  const runCards = async () => {
    if (!state.md.normalize.trim()) throw new Error('Chặng 2 chưa có nội dung.');
    state.cards = parseCards(await lessonClaude(cardsPrompt(state.md.normalize)));
  };
  const loadCards = async () => {
    const old = state.current?.cards?.length || 0;
    if (!confirm(old ? `Thay ${old} thẻ cũ bằng ${state.cards.length} thẻ mới? Bộ cũ vẫn nằm trong Lịch sử.` : `Nạp ${state.cards.length} thẻ mới?`)) return;
    const meta = { courseId: deck.courseId, lecturerId: deck.lecturerId, slug: deck.slug, number: deck.number, date: deck.date, title: deck.title };
    await saveDeck(deck.deckId, meta, state.cards, state.current?.status || 'draft', { uid: editor.uid, name: editor.name });
    root.remove();
    openAnkiEditor({ deckId: deck.deckId, meta: { ...meta, label: deck.label }, uid: editor.uid, name: editor.name, role: editor.role });
  };

  panel.addEventListener('click', event => {
    const target = event.target.closest('button');
    if (!target || target.disabled) return;
    if (target.matches('[data-lesson-close]')) { close(); return; }
    if (target.matches('[data-lesson-step]')) { keepEdits(); state.stage = Number(target.dataset.lessonStep); state.error = ''; draw(); return; }
    if (target.matches('[data-lesson-obsidian]')) { work('Đang mở Obsidian…', async () => { await save(STAGES[state.stage].id); await vaultOpen(state.vault, stageFile(folder, STAGES[state.stage].id)); }); return; }
    if (target.matches('[data-lesson-next]')) { work('Đang lưu…', async () => { await save(STAGES[state.stage].id); state.stage += 1; }); return; }
    if (target.matches('[data-lesson-extend]')) { work('Claude đang bổ sung…', () => runNormalize([...state.picked])); return; }
    if (target.matches('[data-lesson-load]')) { work('Đang nạp bộ thẻ…', loadCards); return; }
    if (target.matches('[data-lesson-run]')) {
      const id = STAGES[state.stage].id;
      if (id === 'extract') work('Đang chuẩn bị…', runExtract);
      else if (id === 'normalize') work('Claude đang chuẩn hoá bài, có thể mất vài phút…', () => runNormalize([]));
      else work('Claude đang soạn thẻ, có thể mất vài phút…', runCards);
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

  // Mở lại thì nạp bản md đã lưu, đi tới chặng xa nhất đã có.
  draw();
  await work('Đang mở…', async () => {
    state.vault = await readyVault();
    state.md.extract = (await vaultRead(state.vault, stageFile(folder, 'extract'))) || '';
    state.md.normalize = (await vaultRead(state.vault, stageFile(folder, 'normalize'))) || '';
    state.current = await loadDeckForEdit(deck.deckId);
    state.stage = state.md.normalize ? 2 : state.md.extract ? 1 : 0;
  });
}
