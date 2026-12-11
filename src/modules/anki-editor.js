// Trình soạn bộ thẻ của một buổi học (Admin/Mod), mở từ nút Anki trong Thư viện.
// Ba dạng: trắc nghiệm 5 lựa chọn, thẻ lật, che ảnh. Mỗi lần "Lưu thẻ" là lưu cả bộ (1 tài liệu).
// Mod chỉ ẩn thẻ (không xoá); Admin xoá được và xem/khôi phục Lịch sử bộ thẻ.
import { pasteImageField, pasteImageSlots, pasteImageTarget, CARD_TYPE_LABELS, CHOICE_LETTERS, MCQ_CHOICES, DEFAULT_TEMPLATES, TEMPLATE_GAP, applyTemplate, canDeleteAnki, cardPreview, cleanTemplates, deckItemIds, emptyCard, moveCard, normalizeCard, searchCards, templateFromCard, validateCard } from './anki-cards.js';
import { icon } from '../components/icons.js';
import { listDeckHistory, loadDeckForEdit, loadTemplates, moveDeck, restoreDeckVersion, saveDeck, saveTemplates, uploadImage } from './anki-store.js';
import { clipboardImageFile, compressImage } from './anki-image.js';
import { TYPE_SHORT, cardDetail, escapeText, hydrateImages, imageTag, occlusionStage } from './anki-view.js';
import { attachRichFields, formatToolbar } from './anki-format.js';
import { askConfirm } from './ask-confirm.js';
import { isTauriApp, vaultPath, vaultRead, vaultWrite } from './tauri-app.js';
import { cardsFromMarkdown, cardsToMarkdown, deckFile, flipCardsForVault, mergeFlipCards } from './lesson-builder.js';

const MIN_MASK = 1.5;
const HISTORY_LABELS = { edit: 'Sửa thẻ', hide: 'Ẩn/hiện thẻ', review: 'Duyệt đề xuất', restore: 'Khôi phục' };
const formatTime = value => { const date = value?.toDate?.(); return date ? date.toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : ''; };

function imageField(name, id, label, preview = true) {
  return `<div class="anki-image-field" data-image-field="${name}">
    <span class="anki-field-label">${label}</span>
    ${id && preview ? `<div class="anki-image-preview">${imageTag(id, label)}</div>` : ''}
    <div class="anki-image-actions"><label class="outline-btn anki-small-btn">${id ? 'Đổi ảnh' : 'Chọn ảnh'}<input type="file" accept="image/*" data-image-input="${name}" hidden></label>${id ? `<button type="button" class="anki-link-btn" data-image-remove="${name}">Bỏ ảnh</button>` : ''}<small data-image-status="${name}">hoặc dán ảnh (Ctrl+V)</small></div>
  </div>`;
}

// Danh sách mẫu của dạng thẻ đang soạn (nút "Mẫu" ở góc trên bên phải).
function templateMenu(templates, type) {
  const items = templates.filter(item => item.type === type);
  const preview = item => String(item.fields.front ?? item.fields.question ?? item.fields.title ?? '').split('\n')[0];
  return `<div class="anki-template-menu" data-template-menu role="menu">
    ${items.length ? items.map(item => `<div class="anki-template-item"><button type="button" role="menuitem" data-template-apply="${item.id}"><strong>${escapeText(item.name)}</strong><small>${escapeText(preview(item))}</small></button><button type="button" class="anki-link-btn" data-template-delete="${item.id}" aria-label="Xoá mẫu ${escapeText(item.name)}">×</button></div>`).join('') : `<p class="anki-template-empty">Chưa có mẫu cho dạng ${CARD_TYPE_LABELS[type].toLowerCase()}.</p>`}
    <button type="button" class="anki-template-save" data-template-save>+ Lưu thẻ đang soạn làm mẫu</button>
  </div>`;
}

// Nút cuối form: thẻ chưa lưu thì "Bỏ thẻ"; thẻ đã lưu thì Xoá (chỉ Admin).
// Bỏ nút "Ẩn thẻ" (anh dặn 2026-11-25, chỉ dùng Ẩn bộ thẻ ở Phòng học); thẻ đã ẩn từ trước vẫn có "Hiện lại thẻ".
function formActions(card, saved, canDelete) {
  const hide = saved && card.hidden ? '<button type="button" class="outline-btn" data-anki-hide>Hiện lại thẻ</button>' : '';
  const remove = !saved ? '<button type="button" class="outline-btn" data-anki-delete title="Cmd/Ctrl + Delete">Bỏ thẻ <kbd>⌘⌫</kbd></button>'
    : canDelete ? '<button type="button" class="outline-btn" data-anki-delete title="Cmd/Ctrl + Delete">Xoá thẻ <kbd>⌘⌫</kbd></button>' : '';
  return `<div class="anki-form-actions">${remove}${hide}<button type="submit" class="primary-btn" title="Cmd/Ctrl + Enter">Lưu thẻ <kbd>⌘↵</kbd></button></div>`;
}

function cardForm(card, selectedMask, menu = '', { saved = false, canDelete = false } = {}) {
  if (!card) return '<div class="anki-form-empty"><strong>Chưa chọn thẻ</strong><p>Bấm một dạng thẻ bên trái để thêm thẻ mới, hoặc chọn thẻ có sẵn để sửa.</p></div>';
  const head = `<div class="anki-form-type"><span class="anki-type-dot is-${card.type}">${TYPE_SHORT[card.type]}</span><strong>${CARD_TYPE_LABELS[card.type]}</strong><div class="anki-template-wrap"><button type="button" class="outline-btn anki-template-btn" data-template-open aria-haspopup="menu" aria-expanded="${menu ? 'true' : 'false'}">Mẫu</button>${menu}</div></div>`;
  let body = '';
  if (card.type === 'mcq') {
    body = `<label class="anki-field is-grow"><span class="anki-field-head"><span class="anki-field-label">Câu hỏi</span>${formatToolbar()}</span><textarea name="question" rows="3" maxlength="2000" data-rich>${escapeText(card.question)}</textarea></label>
      ${imageField('image', card.image, 'Ảnh kèm câu hỏi (tuỳ chọn)')}
      <fieldset class="anki-choices"><legend class="anki-field-label">4–5 lựa chọn (E để trống nếu đề chỉ có A–D) · chọn đáp án đúng</legend>${Array.from({ length: MCQ_CHOICES }, (_, index) => `<label class="anki-choice-row${card.correct === index ? ' is-correct' : ''}"><input type="radio" name="correct" value="${index}"${card.correct === index ? ' checked' : ''} aria-label="Đáp án đúng là ${CHOICE_LETTERS[index]}"><b>${CHOICE_LETTERS[index]}</b><input type="text" name="choice-${index}" maxlength="500" value="${escapeText(card.choices[index])}" aria-label="Lựa chọn ${CHOICE_LETTERS[index]}"></label>`).join('')}</fieldset>
      <label class="anki-check"><input type="checkbox" name="keepOrder"${card.keepOrder ? ' checked' : ''}> Giữ nguyên thứ tự A–E khi học (ví dụ có lựa chọn "Tất cả đều đúng")</label>
      <label class="anki-field"><span class="anki-field-head"><span class="anki-field-label">Giải thích (tuỳ chọn)</span>${formatToolbar()}</span><textarea name="explanation" rows="2" maxlength="2000" data-rich placeholder="Gõ chữ, hoặc dán ảnh (⌘V / Ctrl+V)">${escapeText(card.explanation)}</textarea></label>
      ${['explanationImage', 'explanationImage2'].map((name, index) => card[name] ? imageField(name, card[name], `Ảnh giải thích${index ? ' 2' : ''}`) : `<small class="anki-hint" data-image-status="${name}"></small>`).join('')}`;
  } else if (card.type === 'occlusion') {
    body = `<label class="anki-field"><span class="anki-field-label">Tên ảnh (tuỳ chọn)</span><input type="text" name="title" maxlength="300" value="${escapeText(card.title)}" placeholder="Ví dụ: Xương vai mặt trước"></label>
      ${card.image ? `<p class="anki-hint">Kéo chuột (hoặc ngón tay) trên ảnh để vẽ ô che. Kéo ô để dời, kéo góc dưới phải để chỉnh cỡ.</p>${occlusionStage(card, { editing: true, selected: selectedMask })}` : ''}
      ${imageField('image', card.image, card.image ? 'Ảnh' : 'Ảnh cần che', false)}
      ${card.masks.length ? `<ol class="occ-mask-list">${card.masks.map((mask, index) => `<li class="${mask.id === selectedMask ? 'is-selected' : ''}" data-mask-row="${mask.id}"><b>${index + 1}</b><input type="text" data-mask-label="${mask.id}" maxlength="200" value="${escapeText(mask.label)}" placeholder="Đáp án ô ${index + 1}" aria-label="Đáp án ô ${index + 1}"><button type="button" class="anki-link-btn" data-mask-remove="${mask.id}" aria-label="Xoá ô ${index + 1}">Xoá</button></li>`).join('')}</ol>` : ''}
      <label class="anki-field"><span class="anki-field-label">Khi học</span><select name="mode"><option value="all"${card.mode === 'all' ? ' selected' : ''}>Che hết, hỏi từng ô</option><option value="one"${card.mode === 'one' ? ' selected' : ''}>Chỉ che ô đang hỏi</option></select></label>`;
  } else {
    body = `<label class="anki-field is-grow"><span class="anki-field-head"><span class="anki-field-label">Mặt trước</span>${formatToolbar()}</span><textarea name="front" rows="3" maxlength="2000" data-rich>${escapeText(card.front)}</textarea></label>
      ${imageField('frontImage', card.frontImage, 'Ảnh mặt trước (tuỳ chọn)')}
      <label class="anki-field is-grow"><span class="anki-field-head"><span class="anki-field-label">Mặt sau</span>${formatToolbar()}</span><textarea name="back" rows="3" maxlength="2000" data-rich>${escapeText(card.back)}</textarea></label>
      ${imageField('backImage', card.backImage, 'Ảnh mặt sau (tuỳ chọn)')}
      <label class="anki-check"><input type="checkbox" name="reverse"${card.reverse ? ' checked' : ''}> Tạo thêm thẻ đảo chiều (hỏi mặt sau, trả lời mặt trước)</label>`;
  }
  const hiddenNote = card.hidden ? '<p class="anki-hint anki-hidden-note">Thẻ này đang ẩn: Member không thấy khi học. Bấm "Hiện lại thẻ" để dùng lại.</p>' : '';
  return `${head}${hiddenNote}${body}<p class="anki-form-error" data-anki-error role="alert"></p>
    ${formActions(card, saved, canDelete)}`;
}

//   moveTargets: các bài khác trong cùng buổi [{ deckId, slug, title, cards }] — Admin chuyển bộ thẻ sang bài đó.
export async function openAnkiEditor({ deckId, meta, legacyUrl = '', uid = '', name = '', role = '', moveTargets = [], onClose = () => {} }) {
  const editor = { uid, name };
  const canDelete = canDeleteAnki(role);
  const canSyncObsidian = canDelete && isTauriApp();
  document.querySelector('[data-anki-editor]')?.remove();
  const state = { cards: [], status: 'draft', selected: '', draft: null, dirty: false, busy: false, mask: '', loaded: false, message: '', searching: false, query: '', templates: null, templateMenu: false, obsidianMenu: false, moveMenu: false };
  document.body.insertAdjacentHTML('beforeend', `<div class="drive-editor anki-editor" role="dialog" aria-modal="true" aria-labelledby="anki-editor-title" data-anki-editor><section class="anki-editor-panel"><p class="anki-loading">Đang mở bộ thẻ…</p></section></div>`);
  const root = document.body.lastElementChild;
  const panel = root.querySelector('.anki-editor-panel');
  document.body.classList.add('modal-open');

  const close = async () => {
    if (state.dirty && !(await askConfirm('Thẻ đang sửa chưa được lưu. Đóng luôn?', { ok: 'Đóng' }))) return;
    root.remove();
    document.removeEventListener('paste', onPaste);
    document.removeEventListener('keydown', onKey);
    if (!document.querySelector('.drive-editor')) document.body.classList.remove('modal-open');
    onClose();
  };
  const setError = message => { const target = panel.querySelector('[data-anki-error]'); if (target) target.textContent = message; };
  const setStatus = message => { state.message = message; const target = panel.querySelector('[data-anki-message]'); if (target) target.textContent = message; };

  const hiddenTag = card => card.hidden ? '<span class="anki-hidden-tag">Ẩn</span>' : '';
  // Danh sách thẻ: bình thường thì kéo thả để đổi thứ tự; khi tìm kiếm chỉ hiện thẻ có chữ khớp.
  const listHtml = () => {
    if (state.searching && state.query.trim()) {
      const found = searchCards(state.cards, state.query);
      return found.length
        ? `<ol class="is-search">${found.map(({ card, index, match }) => `<li><button type="button" data-anki-select="${card.id}" class="${card.id === state.selected ? 'is-current' : ''}"><span class="anki-card-number">${index + 1}</span><span class="anki-type-dot is-${card.type}">${TYPE_SHORT[card.type]}</span><span class="anki-card-preview">${escapeText(cardPreview(card))}${match !== cardPreview(card) ? `<small>${escapeText(match)}</small>` : ''}</span>${hiddenTag(card)}</button></li>`).join('')}</ol>`
        : '<p class="anki-list-empty">Không có thẻ nào khớp.</p>';
    }
    return state.cards.length
      ? `<ol data-anki-sortable>${state.cards.map((card, index) => `<li data-anki-index="${index}"><button type="button" data-anki-select="${card.id}" class="${card.id === state.selected ? 'is-current' : ''}" title="Đè chuột rồi kéo để đổi thứ tự"><span class="anki-card-number">${index + 1}</span><span class="anki-type-dot is-${card.type}">${TYPE_SHORT[card.type]}</span><span class="anki-card-preview">${escapeText(cardPreview(card))}</span>${hiddenTag(card)}</button></li>`).join('')}</ol>`
      : '<p class="anki-list-empty">Chưa có thẻ nào.</p>';
  };
  // Vẽ lại mà vẫn giữ vị trí cuộn của danh sách thẻ (bấm thẻ 16 không bị nhảy lên đầu).
  const listScroll = () => panel.querySelector('[data-anki-list] ol')?.scrollTop || 0;
  const restoreListScroll = top => { const list = panel.querySelector('[data-anki-list] ol'); if (list) list.scrollTop = top; };
  const drawList = () => { const box = panel.querySelector('[data-anki-list]'); const top = listScroll(); if (box) box.innerHTML = listHtml(); restoreListScroll(top); };

  // Đồng bộ với file "4. Flashcard" trong Obsidian (Admin, app Mac): chọn chiều Obsidian → Anki hoặc Anki → Obsidian.
  const obsidianSync = () => `<div class="lesson-mode anki-obsidian"><button type="button" class="outline-btn" data-anki-obsidian-toggle aria-haspopup="menu" aria-expanded="${state.obsidianMenu}"${state.busy ? ' disabled' : ''}>Đồng bộ Obsidian ▾</button>${state.obsidianMenu ? `<ul class="lesson-mode-list anki-obsidian-list" role="menu">
      <li><button type="button" role="menuitem" data-anki-obsidian="pull"><strong>Lấy từ Obsidian → Anki</strong><span>Đọc file "4. Flashcard" của bài, thay các thẻ lật trong bộ này. Bộ cũ vào Lịch sử.</span></button></li>
      <li><button type="button" role="menuitem" data-anki-obsidian="push"><strong>Đẩy từ Anki → Obsidian</strong><span>Ghi các thẻ lật đang có ở đây đè lên file "4. Flashcard" trong Obsidian.</span></button></li>
    </ul>` : ''}</div>`;
  // Chuyển bộ thẻ sang bài khác trong buổi (Admin): dùng khi đổi thứ tự bài, để bộ thẻ đi theo đúng bài.
  const moveMenu = () => `<div class="lesson-mode anki-obsidian"><button type="button" class="outline-btn" data-anki-move-toggle aria-haspopup="menu" aria-expanded="${state.moveMenu}"${state.busy || state.dirty ? ' disabled' : ''}>Chuyển sang bài… ▾</button>${state.moveMenu ? `<ul class="lesson-mode-list anki-obsidian-list" role="menu">
      ${moveTargets.map((spot, index) => `<li><button type="button" role="menuitem" data-anki-move="${index}"><strong>${escapeText(spot.title || 'Chưa có tên bài')}</strong><span>${spot.cards ? `Đã có bộ ${spot.cards} thẻ: hai bộ đổi chỗ cho nhau.` : 'Chưa có bộ thẻ: chuyển bộ này sang.'}</span></button></li>`).join('')}
    </ul>` : ''}</div>`;
  const moveTo = async spot => {
    const here = meta.title || 'bài này';
    const question = spot.cards
      ? `Đổi chỗ bộ thẻ của "${here}" với bộ ${spot.cards} thẻ của "${spot.title}"? Tiến độ học của mọi người đi theo bộ thẻ.`
      : `Chuyển bộ thẻ này từ "${here}" sang "${spot.title}"? Tiến độ học của mọi người đi theo bộ thẻ.`;
    if (!(await askConfirm(question, { ok: spot.cards ? 'Đổi chỗ' : 'Chuyển' }))) return;
    state.busy = true; draw(); setStatus('Đang chuyển bộ thẻ…');
    try {
      const result = await moveDeck({ deckId, slug: meta.slug, title: meta.title, courseId: meta.courseId, lecturerId: meta.lecturerId }, spot, editor);
      state.busy = false; state.dirty = false;
      await close();
      return result;
    } catch (error) {
      state.busy = false; draw(); setStatus(''); setError(`Không chuyển được bộ thẻ: ${error?.message || error}`);
    }
  };
  const syncObsidian = async direction => {
    const file = deckFile(deckId);
    if (!file) { setStatus('Chưa biết file Obsidian của bộ này: mở Soạn bài (cây đũa) của bài một lần rồi thử lại.'); return; }
    if (state.dirty) { setStatus('Lưu thẻ đang sửa trước đã.'); return; }
    const vault = await vaultPath();
    if (direction === 'pull') {
      const cards = cardsFromMarkdown(await vaultRead(vault, file));
      if (!cards.length) { setStatus('File "4. Flashcard" trong Obsidian chưa có thẻ.'); return; }
      const flips = state.cards.filter(card => card.type === 'flip').length;
      if (!(await askConfirm(`Thay ${flips} thẻ lật trong bộ này bằng ${cards.length} thẻ lấy từ Obsidian? Thẻ trắc nghiệm / che ảnh giữ nguyên, bộ cũ vào Lịch sử.`, { ok: 'Lấy từ Obsidian' }))) return;
      state.draft = null; state.selected = '';
      if (await persist(mergeFlipCards(state.cards, cards), state.status)) setStatus(`Đã lấy ${cards.length} thẻ từ Obsidian.`);
      return;
    }
    const { cards, skipped } = flipCardsForVault(state.cards);
    if (!cards.length) { setStatus('Bộ này chưa có thẻ lật để đẩy sang Obsidian.'); return; }
    if (!(await askConfirm(`Ghi ${cards.length} thẻ lật đè lên file "4. Flashcard" trong Obsidian?${skipped ? ` (${skipped} thẻ ẩn / trắc nghiệm / che ảnh không ghi được sang md.)` : ''}`, { ok: 'Đẩy sang Obsidian' }))) return;
    state.busy = true; setStatus('Đang ghi sang Obsidian…');
    try { await vaultWrite(vault, file, cardsToMarkdown(cards)); setStatus(`Đã đẩy ${cards.length} thẻ sang Obsidian.`); }
    catch (error) { setStatus(''); setError(`Không ghi được sang Obsidian: ${error?.message || error}`); }
    state.busy = false;
  };

  const draw = () => {
    const top = listScroll();
    const count = state.cards.filter(card => !card.hidden).length;
    const hiddenCount = state.cards.length - count;
    const items = deckItemIds(state.cards).length;
    const published = state.status === 'published';
    panel.innerHTML = `<header class="anki-editor-head">
        <div class="anki-editor-title"><span class="eyebrow ink">Bộ thẻ</span><span class="anki-status-chip is-${state.status}">${published ? 'Đã đăng' : 'Nháp'}</span><h2 id="anki-editor-title">${/^muc-/.test(meta.slug || '') ? 'Mục' : 'Buổi'} ${escapeText(meta.number)}. ${escapeText(meta.title || 'Chưa có tên bài giảng')}</h2><p>${escapeText(String(meta.label || '').replaceAll(' · ', ' • '))}</p></div>
        <button type="button" class="anki-close" data-anki-close aria-label="Đóng">×</button>
      </header>
      <div class="anki-editor-body">
        <aside class="anki-card-list" aria-label="Danh sách thẻ">
          <div data-anki-list>${listHtml()}</div>
          ${state.draft && !state.cards.some(card => card.id === state.draft.id) ? `<p class="anki-list-new"><span class="anki-type-dot is-${state.draft.type}">${TYPE_SHORT[state.draft.type]}</span> Thẻ mới (chưa lưu)</p>` : ''}
          <div class="anki-add-row" aria-label="Thêm thẻ">${Object.entries(CARD_TYPE_LABELS).map(([type, label]) => `<button type="button" class="anki-add-btn is-${type}" data-anki-add="${type}">+ ${label}</button>`).join('')}</div>
          ${state.searching
            ? `<label class="anki-search">${icon('search', 16)}<input type="search" data-anki-search value="${escapeText(state.query)}" placeholder="Tìm câu hỏi, đáp án…" aria-label="Tìm trong bộ thẻ"><button type="button" data-anki-search-close aria-label="Xoá và đóng tìm kiếm">×</button></label>`
            : `<button type="button" class="anki-add-btn anki-search-open" data-anki-search-open>${icon('search', 16)} Tìm kiếm</button>`}
        </aside>
        <form class="anki-card-form" data-anki-form novalidate>${cardForm(state.draft, state.mask, state.templateMenu && state.draft ? templateMenu(state.templates || [], state.draft.type) : '', { saved: Boolean(state.draft && state.cards.some(card => card.id === state.draft.id)), canDelete })}</form>
      </div>
      <footer class="anki-editor-foot">
        <span>${count} thẻ${hiddenCount ? ` (+${hiddenCount} ẩn)` : ''} · ${items} câu hỏi${legacyUrl ? ` · <a href="${escapeText(legacyUrl)}" target="_blank" rel="noopener noreferrer">File Anki gốc</a>` : ''}</span>
        <span class="anki-message" data-anki-message role="status">${escapeText(state.message)}</span>
        ${canDelete ? '<button type="button" class="outline-btn" data-anki-history>Lịch sử</button>' : ''}
        ${canDelete && moveTargets.length && state.cards.length ? moveMenu() : ''}
        ${canSyncObsidian ? obsidianSync() : ''}
        ${published && !canDelete ? '' : `<button type="button" class="${published ? 'outline-btn' : 'primary-btn'}" data-anki-publish${state.busy ? ' disabled' : ''}>${published ? 'Ẩn khỏi Member' : 'Đăng cho Member'}</button>`}
      </footer>`;
    hydrateImages(panel);
    restoreListScroll(top);
    bindStage();
  };

  // Mẫu thẻ: điền nhanh phần chữ, con trỏ đặt ở chỗ "…" để gõ tiếp.
  const useTemplate = async id => {
    const template = (state.templates || []).find(item => item.id === id);
    if (!template || !state.draft) return;
    readForm();
    const hasText = Object.keys(template.fields).some(field => [].concat(state.draft[field] || '').some(value => String(value).trim()));
    if (hasText && !(await askConfirm('Thay chữ đang có bằng mẫu này?', { ok: 'Thay' }))) return;
    state.draft = applyTemplate(state.draft, template);
    state.dirty = true; state.templateMenu = false;
    draw();
    const field = [...panel.querySelectorAll('[data-anki-form] textarea, [data-anki-form] input[type="text"]')].find(input => input.value.includes(TEMPLATE_GAP));
    if (field) { const at = field.value.indexOf(TEMPLATE_GAP); field.focus(); field.setSelectionRange(at, at + TEMPLATE_GAP.length); }
    else panel.querySelector('[data-anki-form] textarea')?.focus();
  };
  const storeTemplates = async next => {
    try { state.templates = await saveTemplates(next, uid); setStatus('Đã lưu mẫu.'); }
    catch { setStatus('Không lưu được mẫu. Kiểm tra mạng rồi thử lại.'); }
    draw();
  };
  const saveAsTemplate = async () => {
    if (!state.draft) return;
    readForm();
    const name = prompt('Tên mẫu (ví dụ: Cơ: NU-BT-TK-CN)', cardPreview(state.draft).slice(0, 60));
    if (!name?.trim()) return;
    state.templateMenu = true;
    await storeTemplates([...(state.templates || []), templateFromCard(state.draft, name.trim())]);
  };
  const removeTemplate = async id => {
    const template = (state.templates || []).find(item => item.id === id);
    if (!template || !(await askConfirm(`Xoá mẫu "${template.name}"?`, { ok: 'Xoá' }))) return;
    readForm();
    await storeTemplates(state.templates.filter(item => item.id !== id));
  };

  // Đang soạn dở mà bấm thẻ khác: mở cửa sổ xem thẻ đó (chỉ đọc) để so sánh, thẻ đang soạn giữ nguyên.
  const closePeek = () => root.querySelector('[data-anki-peek]')?.remove();
  const openPeek = card => {
    closePeek();
    const number = state.cards.findIndex(item => item.id === card.id) + 1;
    root.insertAdjacentHTML('beforeend', `<div class="anki-peek" data-anki-peek role="dialog" aria-modal="true" aria-labelledby="anki-peek-title">
      <section class="anki-peek-box">
        <header><div><span class="anki-type-dot is-${card.type}">${TYPE_SHORT[card.type]}</span><h3 id="anki-peek-title">Thẻ ${number} · ${CARD_TYPE_LABELS[card.type]}</h3></div><button type="button" class="anki-close" data-peek-close aria-label="Đóng">×</button></header>
        <div class="anki-peek-body">${cardDetail(card)}</div>
        <footer><span>Thẻ đang soạn vẫn được giữ nguyên.</span><div><button type="button" class="outline-btn" data-peek-open="${card.id}">Mở thẻ này để sửa</button><button type="button" class="primary-btn" data-peek-close>Quay lại soạn</button></div></footer>
      </section>
    </div>`);
    const peek = root.lastElementChild;
    hydrateImages(peek);
    peek.addEventListener('click', async event => {
      if (event.target === peek || event.target.closest('[data-peek-close]')) return closePeek();
      const open = event.target.closest('[data-peek-open]');
      if (open && (await askConfirm('Bỏ thẻ đang soạn để mở thẻ này?', { ok: 'Mở thẻ' }))) { closePeek(); state.dirty = false; selectCard(state.cards.find(item => item.id === open.dataset.peekOpen)); }
    });
    peek.querySelector('[data-peek-close].primary-btn')?.focus();
  };

  // Lịch sử bộ thẻ (Admin): mỗi dòng là bộ thẻ ngay trước một lần sửa; bấm Khôi phục để quay lại bản đó.
  const closeHistory = () => root.querySelector('[data-anki-history-box]')?.remove();
  const historyRow = entry => {
    const visible = (entry.cards || []).filter(card => !card.hidden);
    const preview = visible.slice(0, 3).map(card => `<li>${escapeText(cardPreview(card))}</li>`).join('');
    return `<li class="anki-history-item"><div><strong>Phiên bản ${escapeText(entry.version)}</strong><span>${escapeText(formatTime(entry.savedAt))} · ${escapeText(entry.savedByName || entry.savedBy || '')}</span></div>
      <p>Trước lần "${escapeText(HISTORY_LABELS[entry.action] || 'Sửa thẻ')}" · ${visible.length} thẻ${entry.cards.length > visible.length ? ` (+${entry.cards.length - visible.length} ẩn)` : ''} · ${entry.status === 'published' ? 'Đã đăng' : 'Nháp'}</p>
      ${preview ? `<ol>${preview}</ol>` : ''}<button type="button" class="outline-btn" data-history-restore="${escapeText(entry.id)}">Khôi phục bản này</button></li>`;
  };
  const openHistory = async () => {
    if (state.dirty) { setStatus('Lưu thẻ đang sửa trước đã.'); return; }
    closeHistory();
    root.insertAdjacentHTML('beforeend', `<div class="anki-peek" data-anki-history-box role="dialog" aria-modal="true" aria-labelledby="anki-history-title">
      <section class="anki-peek-box anki-history-box"><header><div><h3 id="anki-history-title">Lịch sử bộ thẻ</h3></div><button type="button" class="anki-close" data-history-close aria-label="Đóng">×</button></header>
      <div class="anki-peek-body" data-history-list><p class="anki-loading">Đang tải lịch sử…</p></div></section></div>`);
    const box = root.lastElementChild;
    let entries = [];
    box.addEventListener('click', async event => {
      if (event.target === box || event.target.closest('[data-history-close]')) return closeHistory();
      const restore = event.target.closest('[data-history-restore]');
      const entry = restore && entries.find(item => item.id === restore.dataset.historyRestore);
      if (!entry || state.busy || !(await askConfirm(`Khôi phục bộ thẻ về phiên bản ${entry.version}? Bản đang có sẽ được cất vào lịch sử.`, { ok: 'Khôi phục' }))) return;
      state.busy = true; restore.disabled = true;
      try {
        const deck = await restoreDeckVersion(deckId, entry, editor);
        Object.assign(state, { cards: deck.cards, status: deck.status, draft: null, selected: '', dirty: false, busy: false });
        closeHistory(); setStatus(`Đã khôi phục phiên bản ${entry.version}.`); draw();
      } catch {
        state.busy = false; restore.disabled = false;
        window.alert('Không khôi phục được. Kiểm tra mạng rồi thử lại.');
      }
    });
    try {
      entries = await listDeckHistory(deckId);
      const list = box.querySelector('[data-history-list]');
      if (list) list.innerHTML = entries.length ? `<ul class="anki-history-list">${entries.map(historyRow).join('')}</ul>` : '<p class="anki-list-empty">Chưa có lịch sử. Lịch sử bắt đầu được ghi từ lần sửa tiếp theo.</p>';
    } catch {
      const list = box.querySelector('[data-history-list]');
      if (list) list.innerHTML = '<p class="anki-list-empty">Không tải được lịch sử.</p>';
    }
  };

  const readForm = () => {
    const form = panel.querySelector('[data-anki-form]');
    const card = state.draft;
    if (!form || !card) return;
    const value = name => form.elements[name]?.value ?? '';
    if (card.type === 'mcq') {
      card.question = value('question');
      card.choices = Array.from({ length: MCQ_CHOICES }, (_, index) => value(`choice-${index}`));
      card.correct = Number(form.querySelector('input[name="correct"]:checked')?.value || 0);
      card.keepOrder = form.elements.keepOrder?.checked === true;
      card.explanation = value('explanation');
    } else if (card.type === 'occlusion') {
      card.title = value('title');
      card.mode = value('mode') === 'one' ? 'one' : 'all';
      form.querySelectorAll('[data-mask-label]').forEach(input => { const mask = card.masks.find(item => item.id === input.dataset.maskLabel); if (mask) mask.label = input.value; });
    } else {
      card.front = value('front');
      card.back = value('back');
      card.reverse = form.elements.reverse?.checked === true;
    }
  };

  const persist = async (cards, status, done, action = 'edit') => {
    // Chưa đọc được bộ thẻ thì không ghi, tránh đè mất thẻ đang có.
    if (state.loadFailed) { setError('Chưa đọc được bộ thẻ nên chưa lưu được. Đóng rồi mở lại.'); return false; }
    state.busy = true;
    setStatus('Đang lưu…');
    try {
      const deck = await saveDeck(deckId, meta, cards, status, editor, action);
      state.cards = deck.cards; state.status = deck.status;
      state.busy = false;
      done?.();
      setStatus(status === 'published' ? 'Đã lưu · Member học được ngay.' : 'Đã lưu bản nháp.');
      draw();
      return true;
    } catch {
      state.busy = false;
      setStatus('');
      setError('Không lưu được. Kiểm tra mạng rồi thử lại.');
      const publish = panel.querySelector('[data-anki-publish]');
      if (publish) publish.disabled = false;
      return false;
    }
  };

  const selectCard = async card => {
    if (state.dirty && !(await askConfirm('Thẻ đang sửa chưa được lưu. Bỏ thay đổi?', { ok: 'Bỏ thay đổi' }))) return;
    state.draft = card ? structuredClone(card) : null;
    state.selected = card?.id || '';
    state.dirty = false; state.mask = '';
    draw();
    panel.querySelector('[data-anki-form] textarea, [data-anki-form] input[type="text"]')?.focus();
  };

  const addImage = async (name, file) => {
    const status = panel.querySelector(`[data-image-status="${name}"]`);
    try {
      if (status) status.textContent = 'Đang nén ảnh…';
      const compressed = await compressImage(file);
      if (status) status.textContent = `Đang tải lên (${Math.round(compressed.dataUrl.length * 0.75 / 1024)} KB)…`;
      const id = await uploadImage(compressed, deckId, uid);
      readForm();
      state.draft[name] = id;
      if (state.draft.type === 'occlusion' && name === 'image') state.draft.masks = [];
      state.dirty = true;
      draw();
    } catch (error) {
      if (status) status.textContent = error?.message?.startsWith('Ảnh') || error?.message?.startsWith('Chỉ') || error?.message?.startsWith('Không đọc') ? error.message : 'Không tải được ảnh. Thử lại.';
    }
  };

  // Vẽ / dời / chỉnh cỡ ô che trên ảnh, toạ độ theo % để co giãn theo màn hình.
  function bindStage() {
    const stage = panel.querySelector('[data-occ-stage].is-editing');
    if (!stage || state.draft?.type !== 'occlusion') return;
    const point = event => {
      const box = stage.getBoundingClientRect();
      return { x: Math.min(100, Math.max(0, (event.clientX - box.left) / box.width * 100)), y: Math.min(100, Math.max(0, (event.clientY - box.top) / box.height * 100)) };
    };
    let action = null;
    stage.addEventListener('pointerdown', event => {
      if (event.button > 0) return;
      event.preventDefault();
      readForm();
      const start = point(event);
      const handle = event.target.closest('[data-mask-handle]');
      const maskEl = event.target.closest('[data-mask-id]');
      if (handle) {
        const mask = state.draft.masks.find(item => item.id === handle.dataset.maskHandle);
        action = { kind: 'resize', mask, start, origin: { ...mask } };
      } else if (maskEl) {
        const mask = state.draft.masks.find(item => item.id === maskEl.dataset.maskId);
        action = { kind: 'move', mask, start, origin: { ...mask } };
      } else {
        const mask = { id: `m${Date.now().toString(36).slice(-5)}`, x: start.x, y: start.y, w: 0, h: 0, label: '' };
        state.draft.masks.push(mask);
        action = { kind: 'draw', mask, start, origin: { ...mask } };
      }
      state.mask = action.mask.id;
      stage.setPointerCapture(event.pointerId);
      stage.querySelectorAll('.occ-mask').forEach(item => item.classList.toggle('is-selected', item.dataset.maskId === state.mask));
    });
    stage.addEventListener('pointermove', event => {
      if (!action) return;
      const now = point(event);
      const { mask, start, origin } = action;
      if (action.kind === 'draw') {
        mask.x = Math.min(start.x, now.x); mask.y = Math.min(start.y, now.y);
        mask.w = Math.abs(now.x - start.x); mask.h = Math.abs(now.y - start.y);
      } else if (action.kind === 'move') {
        mask.x = Math.min(100 - origin.w, Math.max(0, origin.x + now.x - start.x));
        mask.y = Math.min(100 - origin.h, Math.max(0, origin.y + now.y - start.y));
      } else {
        mask.w = Math.max(MIN_MASK, Math.min(100 - origin.x, origin.w + now.x - start.x));
        mask.h = Math.max(MIN_MASK, Math.min(100 - origin.y, origin.h + now.y - start.y));
      }
      let element = stage.querySelector(`[data-mask-id="${mask.id}"]`);
      if (!element) {
        stage.insertAdjacentHTML('beforeend', `<div class="occ-mask is-editing is-selected" data-mask-id="${mask.id}"><span>${state.draft.masks.length}</span><i class="occ-handle" data-mask-handle="${mask.id}" aria-hidden="true"></i></div>`);
        element = stage.lastElementChild;
      }
      element.style.cssText = `left:${mask.x}%;top:${mask.y}%;width:${mask.w}%;height:${mask.h}%`;
    });
    const finish = () => {
      if (!action) return;
      const { mask, kind } = action;
      action = null;
      if (kind === 'draw' && (mask.w < MIN_MASK || mask.h < MIN_MASK)) {
        state.draft.masks = state.draft.masks.filter(item => item.id !== mask.id);
        state.mask = '';
      }
      state.dirty = true;
      draw();
      if (kind === 'draw' && state.mask) panel.querySelector(`[data-mask-label="${state.mask}"]`)?.focus();
    };
    stage.addEventListener('pointerup', finish);
    stage.addEventListener('pointercancel', finish);
  }

  panel.addEventListener('click', async event => {
    const target = event.target;
    if (target.closest('[data-anki-close]')) return close();
    if (dragJustEnded) { dragJustEnded = false; if (target.closest('[data-anki-select]')) return; }
    if (target.closest('[data-template-open]')) { readForm(); state.templateMenu = !state.templateMenu; if (state.templateMenu && !state.templates) state.templates = cleanTemplates(DEFAULT_TEMPLATES); draw(); return; }
    const applyButton = target.closest('[data-template-apply]');
    if (applyButton) return useTemplate(applyButton.dataset.templateApply);
    const deleteButton = target.closest('[data-template-delete]');
    if (deleteButton) return removeTemplate(deleteButton.dataset.templateDelete);
    if (target.closest('[data-template-save]')) return saveAsTemplate();
    if (state.templateMenu && !target.closest('[data-template-menu]')) { readForm(); state.templateMenu = false; draw(); }
    if (target.closest('[data-anki-search-open]')) { readForm(); state.searching = true; draw(); panel.querySelector('[data-anki-search]')?.focus(); return; }
    if (target.closest('[data-anki-search-close]')) { readForm(); state.searching = false; state.query = ''; draw(); return; }
    const add = target.closest('[data-anki-add]');
    if (add) return selectCard(emptyCard(add.dataset.ankiAdd));
    const select = target.closest('[data-anki-select]');
    if (select) {
      const card = state.cards.find(item => item.id === select.dataset.ankiSelect);
      if (state.dirty && card && card.id !== state.draft?.id) { readForm(); return openPeek(card); }
      return selectCard(card);
    }
    const removeImage = target.closest('[data-image-remove]');
    if (removeImage) { readForm(); state.draft[removeImage.dataset.imageRemove] = ''; if (state.draft.type === 'occlusion') state.draft.masks = []; state.dirty = true; return draw(); }
    const removeMask = target.closest('[data-mask-remove]');
    if (removeMask) { readForm(); state.draft.masks = state.draft.masks.filter(mask => mask.id !== removeMask.dataset.maskRemove); state.mask = ''; state.dirty = true; return draw(); }
    const maskRow = target.closest('[data-mask-row]');
    if (maskRow && !target.closest('button')) { state.mask = maskRow.dataset.maskRow; panel.querySelectorAll('.occ-mask').forEach(item => item.classList.toggle('is-selected', item.dataset.maskId === state.mask)); panel.querySelectorAll('[data-mask-row]').forEach(item => item.classList.toggle('is-selected', item === maskRow)); return; }
    if (target.closest('[data-anki-history]')) return openHistory();
    if (target.closest('[data-anki-move-toggle]')) { readForm(); state.moveMenu = !state.moveMenu; state.obsidianMenu = false; draw(); return; }
    const move = target.closest('[data-anki-move]');
    if (move) { state.moveMenu = false; draw(); await moveTo(moveTargets[Number(move.dataset.ankiMove)]); return; }
    if (target.closest('[data-anki-obsidian-toggle]')) { readForm(); state.obsidianMenu = !state.obsidianMenu; state.moveMenu = false; draw(); return; }
    const sync = target.closest('[data-anki-obsidian]');
    if (sync) {
      readForm(); state.obsidianMenu = false; draw();
      try { await syncObsidian(sync.dataset.ankiObsidian); } catch (error) { state.busy = false; setStatus(''); setError(`Không đồng bộ được với Obsidian: ${error?.message || error}`); }
      return;
    }
    if (target.closest('[data-anki-hide]')) {
      if (!state.draft || state.busy) return;
      if (state.dirty) { setError('Lưu thẻ đang sửa trước đã.'); return; }
      const hidden = !state.draft.hidden;
      const cards = state.cards.map(card => card.id === state.draft.id ? normalizeCard({ ...card, hidden }) : card);
      await persist(cards, state.status, () => { state.draft = structuredClone(cards.find(card => card.id === state.draft.id)); state.dirty = false; }, 'hide');
      return;
    }
    if (target.closest('[data-anki-delete]')) {
      if (!state.draft) return;
      const saved = state.cards.some(card => card.id === state.draft.id);
      if (!saved) { state.dirty = false; return selectCard(null); }
      if (!canDelete) return;
      if (!(await askConfirm('Xoá hẳn thẻ này khỏi bộ thẻ? (Vẫn khôi phục được trong Lịch sử.)', { ok: 'Xoá' }))) return;
      const cards = state.cards.filter(card => card.id !== state.draft.id);
      await persist(cards, state.status, () => { state.draft = null; state.selected = ''; state.dirty = false; });
      return;
    }
    if (target.closest('[data-anki-publish]')) {
      if (state.busy) return;
      const next = state.status === 'published' ? 'draft' : 'published';
      // Chỉ Admin đưa bộ đã đăng về Nháp (luật Firestore cũng chặn Mod).
      if (next === 'draft' && !canDelete) return;
      if (next === 'published' && !state.cards.length) { setStatus('Thêm và lưu ít nhất một thẻ trước khi đăng.'); return; }
      if (state.dirty) { setStatus('Lưu thẻ đang sửa trước đã.'); return; }
      target.closest('[data-anki-publish]').disabled = true;
      await persist(state.cards, next);
    }
  });
  panel.addEventListener('input', event => {
    if (event.target.matches('[data-anki-search]')) { state.query = event.target.value; drawList(); return; }
    if (!event.target.closest('[data-anki-form]')) return;
    state.dirty = true;
    if (event.target.name === 'correct') { readForm(); panel.querySelectorAll('.anki-choice-row').forEach((row, index) => row.classList.toggle('is-correct', index === state.draft.correct)); }
  });
  // Kéo thả đổi thứ tự: đè chuột lên thẻ, kéo quá 6px thì bắt đầu kéo; thả ra là lưu thứ tự mới.
  let drag = null;
  let dragJustEnded = false;
  panel.addEventListener('pointerdown', event => {
    const item = event.target.closest('[data-anki-sortable] > li');
    if (!item || event.button > 0 || state.busy) return;
    drag = { item, from: Number(item.dataset.ankiIndex), to: Number(item.dataset.ankiIndex), startY: event.clientY, active: false, pointerId: event.pointerId };
  });
  panel.addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (!drag.active) {
      if (Math.abs(event.clientY - drag.startY) < 6) return;
      drag.active = true;
      drag.item.classList.add('is-dragging');
      drag.item.closest('ol').classList.add('is-sorting');
      try { drag.item.setPointerCapture(event.pointerId); } catch { /* bỏ qua */ }
    }
    event.preventDefault();
    const items = [...drag.item.closest('ol').children];
    const others = items.filter(item => item !== drag.item);
    let to = others.findIndex(item => { const box = item.getBoundingClientRect(); return event.clientY < box.top + box.height / 2; });
    if (to < 0) to = others.length;
    drag.to = to;
    items.forEach(item => item.classList.remove('drop-before', 'drop-after'));
    if (others[to]) others[to].classList.add('drop-before'); else others.at(-1)?.classList.add('drop-after');
    const list = drag.item.closest('ol'); const box = list.getBoundingClientRect();
    if (event.clientY < box.top + 24) list.scrollTop -= 8; else if (event.clientY > box.bottom - 24) list.scrollTop += 8;
  });
  const endDrag = async () => {
    if (!drag) return;
    const { active, from, to } = drag;
    drag = null;
    if (!active) return;
    dragJustEnded = true;
    setTimeout(() => { dragJustEnded = false; }, 0);
    if (from === to) { drawList(); return; }
    readForm();
    await persist(moveCard(state.cards, from, to), state.status);
  };
  panel.addEventListener('pointerup', endDrag);
  panel.addEventListener('pointercancel', endDrag);

  panel.addEventListener('change', event => {
    const input = event.target.closest('[data-image-input]');
    if (input?.files?.[0]) addImage(input.dataset.imageInput, input.files[0]);
  });
  panel.addEventListener('submit', async event => {
    event.preventDefault();
    if (!state.draft || state.busy) return;
    readForm();
    const card = normalizeCard(state.draft);
    const problem = validateCard(card);
    if (problem) return setError(problem);
    const index = state.cards.findIndex(item => item.id === card.id);
    const cards = index >= 0 ? state.cards.map(item => item.id === card.id ? card : item) : [...state.cards, card];
    await persist(cards, state.status, () => { state.draft = structuredClone(card); state.selected = card.id; state.dirty = false; });
  });
  const onPaste = event => {
    if (!state.draft || !root.isConnected) return;
    const file = clipboardImageFile(event.clipboardData);
    if (!file) return;
    event.preventDefault();
    // Dán vào ô Giải thích thì ảnh gắn vào phần giải thích; ô khác thì ảnh câu hỏi / mặt trước.
    const name = pasteImageTarget(pasteImageSlots(state.draft.type, document.activeElement?.name), slot => state.draft[slot])
      || (state.draft.type === 'flip' ? (document.activeElement?.name === 'back' ? 'backImage' : 'frontImage') : 'image');
    addImage(name, file);
  };
  const onKey = event => {
    if (event.key === 'Escape') { event.preventDefault(); if (root.querySelector('[data-anki-history-box]')) closeHistory(); else if (root.querySelector('[data-anki-peek]')) closePeek(); else if (state.templateMenu) { readForm(); state.templateMenu = false; draw(); } else close(); return; }
    // Cmd/Ctrl + Enter = Lưu thẻ; Cmd/Ctrl + Delete (hoặc Backspace) = Xoá thẻ đang làm.
    if ((event.metaKey || event.ctrlKey) && state.draft && !root.querySelector('[data-anki-peek]')) {
      if (event.key === 'Enter') { event.preventDefault(); panel.querySelector('[data-anki-form]')?.requestSubmit(); return; }
      if (event.key === 'Backspace' || event.key === 'Delete') { event.preventDefault(); panel.querySelector('[data-anki-delete]')?.click(); return; }
    }
    if ((event.key === 'Delete' || event.key === 'Backspace') && state.mask && state.draft?.type === 'occlusion' && !event.target.closest('input, textarea, select')) {
      event.preventDefault(); readForm();
      state.draft.masks = state.draft.masks.filter(mask => mask.id !== state.mask); state.mask = ''; state.dirty = true; draw();
    }
  };
  attachRichFields(panel);
  document.addEventListener('paste', onPaste);
  document.addEventListener('keydown', onKey);
  root.addEventListener('click', event => { if (event.target === root) close(); });

  loadTemplates().then(items => { state.templates = items; if (state.templateMenu) draw(); }).catch(() => { state.templates = state.templates || cleanTemplates(DEFAULT_TEMPLATES); });
  try {
    const deck = await loadDeckForEdit(deckId);
    state.cards = deck?.cards || [];
    state.status = deck?.status || 'draft';
  } catch {
    state.loadFailed = true;
    state.message = 'Không đọc được bộ thẻ. Kiểm tra mạng rồi mở lại.';
  }
  state.loaded = true;
  if (!root.isConnected) return;
  draw();
}
