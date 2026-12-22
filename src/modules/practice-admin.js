// Cài đặt Phòng tập (Admin): thả ảnh / dán chữ vào "Câu hỏi", dán "Đáp án", bấm Tạo câu hỏi → Claude soạn
// câu trắc nghiệm, anh Bỏ hoặc Lưu từng câu. Tạo câu hỏi chỉ chạy trên app Mac (gọi Claude trên máy).
// Câu đã lưu: bấm bút chì để sửa nội dung, đáp án đúng, ảnh, mục. Không có phần giải thích (anh bỏ 2026-12-06).
import { escapeHtml } from './access-policy.js';
import { icon } from '../components/icons.js';
import { askConfirm } from './ask-confirm.js';
import { SHARP_IMAGE, compressImage } from './anki-image.js';
import { CHOICE_LETTERS, normalizeCard, validateCard } from './anki-cards.js';
import { ACCEPT_FILES, DEFAULT_PROMPT, PRACTICE_TOPICS, PROMPT_PLACEHOLDERS, cardImage, fileExtension, fileKind, isImageTopic, parsePracticeQuestions, pastedFile, practicePrompt, topicFullLabel, withImage } from './practice-questions.js';
import { DEFAULT_MODEL, MODELS } from './lesson-builder.js';
import { bigPackNotes } from './practice-packs.js';
import { deletePracticeQuestion, loadPracticeIndex, loadPracticeQuestions, practiceImageSrc, rebuildPracticePacks, savePracticeQuestion, setPracticeHidden, updatePracticeQuestion, uploadPracticeImage } from './practice-store.js';
import { isTauriApp, practiceClaude, practiceImage } from './tauri-app.js';

// Model Claude: anh chọn ở cạnh nút Tạo câu hỏi, máy nhớ lần chọn gần nhất.
const MODEL_KEY = 'myhome-practice-model';
const readModel = () => { try { const saved = localStorage.getItem(MODEL_KEY); return MODELS.some(model => model.id === saved) ? saved : DEFAULT_MODEL; } catch { return DEFAULT_MODEL; } };
const writeModel = id => { try { localStorage.setItem(MODEL_KEY, id); } catch { /* bỏ qua */ } };
// Prompt tạo câu hỏi anh tự sửa (anh dặn 2026-12-06): máy nhớ bản anh sửa; giống bản mẫu thì không lưu.
const PROMPT_KEY = 'myhome-practice-prompt';
const readPrompt = () => { try { return localStorage.getItem(PROMPT_KEY) || DEFAULT_PROMPT; } catch { return DEFAULT_PROMPT; } };
const writePrompt = text => { try { if (!text.trim() || text === DEFAULT_PROMPT) localStorage.removeItem(PROMPT_KEY); else localStorage.setItem(PROMPT_KEY, text); } catch { /* bỏ qua */ } };

const readBase64 = file => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
  reader.onerror = () => reject(new Error('Không đọc được file.'));
  reader.readAsDataURL(file);
});
// Ảnh thả vào → ảnh nén (≤ ~200 KB). HEIC/RAW/PDF nhờ máy Mac đổi sang JPEG trước.
async function toImage(file) {
  const kind = fileKind(file.name, file.type);
  if (!kind) throw new Error('File này không phải ảnh hoặc PDF.');
  if (kind === 'browser') return compressImage(file.type ? file : new File([file], file.name, { type: 'image/jpeg' }), SHARP_IMAGE);
  if (!isTauriApp()) throw new Error('File HEIC, RAW, PDF chỉ đọc được trên app Mac.');
  const jpeg = await practiceImage(fileExtension(file.name), await readBase64(file));
  const bytes = Uint8Array.from(atob(jpeg), char => char.charCodeAt(0));
  return compressImage(new File([bytes], 'anh.jpg', { type: 'image/jpeg' }), SHARP_IMAGE);
}

const cardView = card => {
  if (card.type === 'mcq') {
    const choices = card.choices.map((choice, at) => (choice ? `<li class="${at === card.correct ? 'is-correct' : ''}">${CHOICE_LETTERS[at]}. ${escapeHtml(choice)}</li>` : '')).join('');
    return `<p>${escapeHtml(card.question)}</p><ol class="practice-admin-choices">${choices}</ol>`;
  }
  return `<p>${escapeHtml(card.front)}</p><p class="practice-admin-back">${escapeHtml(card.back).replace(/\n/g, '<br>')}</p>`;
};
// Câu vừa tạo: bấm vào chữ là sửa được (ô nhập trông như chữ thường, bấm vào mới hiện khung). Chấm tròn = đáp án đúng.
const field = (index, name, value, label, extra = '') => `<textarea rows="1" spellcheck="false" class="practice-admin-edit${extra}" data-practice-admin-edit="${index}" data-field="${name}" aria-label="${label}" placeholder="${label}">${escapeHtml(value || '')}</textarea>`;
const editView = (card, index) => {
  if (card.type === 'mcq') {
    // Giống trắc nghiệm ở Phòng học: mỗi lựa chọn một khung, ô chữ cái A–D; bấm chữ cái để đặt làm đáp án đúng (khung xanh).
    const choices = card.choices.slice(0, 4).map((choice, at) => `<div class="practice-admin-edit-choice${at === card.correct ? ' is-correct' : ''}"><button type="button" class="practice-admin-letter" data-practice-admin-correct="${index}" data-at="${at}" title="Đặt làm đáp án đúng" aria-label="Đặt ${CHOICE_LETTERS[at]} làm đáp án đúng" aria-pressed="${at === card.correct}">${CHOICE_LETTERS[at]}</button>${field(index, `choice:${at}`, choice, `Lựa chọn ${CHOICE_LETTERS[at]}`)}</div>`).join('');
    return `${field(index, 'question', card.question, 'Câu hỏi', ' is-main')}<div class="practice-admin-edit-choices">${choices}</div>`;
  }
  return `${field(index, 'front', card.front, 'Mặt trước', ' is-main')}${field(index, 'back', card.back, 'Mặt sau', ' is-muted')}`;
};
const fitHeight = area => { area.style.height = 'auto'; area.style.height = `${area.scrollHeight + 2}px`; };
// Gắn sự kiện sửa cho các ô trong box: gõ chữ thì đổi thẻ, bấm chữ cái thì đổi đáp án đúng. cardAt(index) trả về thẻ đang sửa.
function bindEdit(box, cardAt) {
  box.querySelectorAll('[data-practice-admin-edit]').forEach(area => {
    fitHeight(area);
    area.addEventListener('input', () => {
      const card = cardAt(area.dataset.practiceAdminEdit);
      const [name, at] = area.dataset.field.split(':');
      if (name === 'choice') card.choices[Number(at)] = area.value; else card[name] = area.value;
      fitHeight(area);
    });
  });
  box.querySelectorAll('[data-practice-admin-correct]').forEach(button => button.addEventListener('click', () => {
    const at = Number(button.dataset.at);
    cardAt(button.dataset.practiceAdminCorrect).correct = at;
    button.closest('.practice-admin-edit-choices').querySelectorAll('.practice-admin-edit-choice').forEach((row, k) => {
      row.classList.toggle('is-correct', k === at);
      row.querySelector('button').setAttribute('aria-pressed', String(k === at));
    });
  }));
}
// Xem ảnh to (anh dặn 2026-12-07, 2026-12-09): bấm ảnh nhỏ thì ảnh hiện gần hết màn hình; bấm vào ảnh để xem cỡ gốc cho nét
// (cuộn được, chỗ bấm nằm giữa màn hình), bấm lần nữa thì thu lại; bấm vùng tối ngoài ảnh hoặc Esc để đóng (Esc không đóng hộp cài đặt).
function openImageView(src) {
  document.body.insertAdjacentHTML('beforeend', `<div class="practice-image-view" data-practice-image-view role="dialog" aria-modal="true" aria-label="Ảnh câu hỏi"><img src="${src}" alt="Ảnh câu hỏi"></div>`);
  const view = document.body.lastElementChild;
  const img = view.querySelector('img');
  const close = () => { view.remove(); document.removeEventListener('keydown', onKey, true); };
  const onKey = event => { if (event.key === 'Escape') { event.stopPropagation(); event.preventDefault(); close(); } };
  document.addEventListener('keydown', onKey, true);
  view.addEventListener('click', event => { if (event.target === view) close(); });
  img.addEventListener('click', event => {
    event.stopPropagation();
    const box = img.getBoundingClientRect();
    const ratioX = (event.clientX - box.left) / (box.width || 1);
    const ratioY = (event.clientY - box.top) / (box.height || 1);
    const full = view.classList.toggle('is-full');
    if (!full) { view.scrollTo(0, 0); return; }
    view.scrollLeft = img.offsetLeft + ratioX * img.offsetWidth - innerWidth / 2;
    view.scrollTop = img.offsetTop + ratioY * img.offsetHeight - innerHeight / 2;
  });
}
// Ảnh nhỏ của câu đã lưu: chỉ tải khi cuộn tới (57 câu thì không tải cùng lúc).
function loadThumbs(list) {
  const thumbs = [...list.querySelectorAll('[data-practice-admin-thumb]')];
  if (!thumbs.length) return;
  const fill = async thumb => {
    const data = await practiceImageSrc(thumb.dataset.practiceAdminThumb).catch(() => '');
    if (data && thumb.isConnected) { thumb.innerHTML = `<img src="${data}" alt="">`; thumb.disabled = false; }
    else if (thumb.isConnected) thumb.textContent = 'Lỗi ảnh';
  };
  const observer = new IntersectionObserver(entries => entries.forEach(entry => {
    if (!entry.isIntersecting) return;
    observer.unobserve(entry.target);
    fill(entry.target);
  }), { rootMargin: '300px' });
  thumbs.forEach(thumb => {
    observer.observe(thumb);
    thumb.addEventListener('click', () => { const img = thumb.querySelector('img'); if (img) openImageView(img.src); });
  });
}
const topicOptions = current => Object.entries(PRACTICE_TOPICS).map(([key, label]) => `<option value="${key}"${key === current ? ' selected' : ''}>${escapeHtml(label)}</option>`).join('');
const kindLabel = card => (card.type === 'mcq' ? 'Trắc nghiệm' : 'Thẻ lật');

export function openPracticeAdmin({ topic, uid = '', onSaved = () => {}, openSaved = false }) {
  document.querySelector('[data-practice-admin-dialog]')?.remove();
  const inApp = isTauriApp();
  // editing: câu đã lưu đang sửa { id, topic, card, imageId, newImage (ảnh mới chưa tải lên) }.
  // filterTitle: đang xem một bộ (bấm tên thẻ); showHidden: đang xem các bộ đã ẩn (anh dặn 2026-12-09).
  const state = { topic, image: null, imageId: '', items: [], busy: false, saved: [], error: '', editing: null, filterTitle: '', showHidden: false };
  const options = topicOptions(topic);
  document.body.insertAdjacentHTML('beforeend', `<div class="admin-dialog-backdrop" data-practice-admin-dialog>
    <section class="admin-dialog practice-admin" role="dialog" aria-modal="true" aria-labelledby="practice-admin-title">
      <header><div><span class="eyebrow ink">Admin</span><h2 id="practice-admin-title">Cài đặt Phòng tập</h2></div><button type="button" data-practice-admin-close aria-label="Đóng">×</button></header>
      <!-- Hai cột (anh dặn 2026-12-06): trái là Câu hỏi (ảnh/chữ), phải là Đáp án và các câu Claude soạn. Mỗi cột cuộn riêng. -->
      <div class="practice-admin-body">
        <div class="practice-admin-col">
          <label class="practice-admin-field">Mục<select data-practice-admin-topic>${options}</select></label>
          <div class="practice-admin-field">Câu hỏi
            <div class="practice-admin-drop" data-practice-admin-drop>
              <div class="practice-admin-image" data-practice-admin-image hidden></div>
              <textarea rows="3" data-practice-admin-question placeholder="Dán chữ, hoặc thả / dán ảnh (JPG, PNG, GIF, SVG, HEIC, RAW, PDF)"></textarea>
              <label class="text-btn practice-admin-pick">Chọn file…<input type="file" accept="${ACCEPT_FILES}" data-practice-admin-file hidden></label>
            </div>
          </div>
          <details class="practice-admin-prompt"><summary>Prompt tạo câu hỏi</summary>
            <textarea rows="16" spellcheck="false" data-practice-admin-prompt aria-label="Prompt tạo câu hỏi"></textarea>
            <p class="practice-admin-muted">Máy tự điền ${PROMPT_PLACEHOLDERS.join(', ')}. Phần định dạng kết quả luôn được thêm ở cuối. <button type="button" class="text-btn" data-practice-admin-prompt-reset>Khôi phục mặc định</button></p>
          </details>
        </div>
        <div class="practice-admin-col">
          <label class="practice-admin-field">Đáp án<textarea rows="6" data-practice-admin-answer placeholder="Dán câu trả lời"></textarea></label>
          <footer class="practice-admin-actions"><select class="practice-admin-model" data-practice-admin-model aria-label="Model Claude" title="Model Claude tạo câu hỏi">${MODELS.map(model => `<option value="${model.id}"${model.id === readModel() ? ' selected' : ''}>${escapeHtml(model.label)} · ${escapeHtml(model.power)}</option>`).join('')}</select><button type="button" class="primary-btn" data-practice-admin-generate${inApp ? '' : ' disabled title="Tạo câu hỏi chỉ chạy trên app Mac"'}>Tạo câu hỏi</button></footer>
          ${inApp ? '' : '<p class="admin-dialog-note">Tạo câu hỏi chỉ chạy trên app Mac (app gọi Claude ngay trên máy).</p>'}
          <p class="admin-dialog-error" data-practice-admin-error role="status"></p>
          <div data-practice-admin-items></div>
          <details class="practice-admin-saved" data-practice-admin-saved${openSaved ? ' open' : ''}><summary>Câu đã lưu</summary><div data-practice-admin-saved-list></div></details>
          <!-- Gói câu hỏi theo chương + ảnh ở Storage (0.6.51): chạy một lần khi chuyển sang cách mới, hoặc khi số câu lúc học bị lệch. -->
          <p class="practice-admin-muted practice-admin-repack"><button type="button" class="outline-btn" data-practice-admin-repack>Đóng gói lại câu hỏi</button><span data-practice-admin-repack-status>Gom câu theo chương và chuyển ảnh sang Storage để học tốn ít lượt đọc.</span></p>
          <!-- Gói gần chạm giới hạn 1 MB của một tài liệu Firestore (0.7.4): nhắc Admin, chưa tự tách. -->
          <div class="practice-admin-muted practice-admin-big" data-practice-admin-big role="status" hidden></div>
        </div>
      </div>
    </section>
  </div>`);
  const root = document.body.lastElementChild;
  // Gói lớn (số KB ghi trong mục lục khi lưu câu, Đóng gói lại, hoặc lịch đêm).
  const showBigPacks = () => loadPracticeIndex({ fresh: true }).then(index => {
    const box = root.querySelector('[data-practice-admin-big]');
    const notes = bigPackNotes(index);
    if (!box) return;
    box.hidden = !notes.length;
    box.innerHTML = notes.length ? `<p>Gói câu hỏi sắp chạm giới hạn 1 MB, nên tách chương:</p><ul>${notes.map(note => `<li>${escapeHtml(note)}</li>`).join('')}</ul>` : '';
  }).catch(() => {});
  showBigPacks();
  const $ = name => root.querySelector(`[data-practice-admin-${name}]`);
  // Esc = nút × (anh dặn 2026-12-07). Hộp hỏi xác nhận (Xoá…) đang mở thì Esc chỉ đóng hộp đó.
  const onKey = event => {
    if (!root.isConnected) { document.removeEventListener('keydown', onKey); return; }
    if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('[data-ask-confirm], [data-practice-image-view]')) { event.preventDefault(); close(); }
  };
  const close = () => { document.removeEventListener('keydown', onKey); root.remove(); };
  document.addEventListener('keydown', onKey);
  const setError = text => { $('error').textContent = text || ''; };

  const paintImage = () => {
    const box = $('image');
    box.hidden = !state.image;
    box.innerHTML = state.image ? `<img src="${state.image.dataUrl}" alt="Ảnh câu hỏi"><button type="button" class="icon-btn" data-practice-admin-image-remove aria-label="Bỏ ảnh" title="Bỏ ảnh">×</button>` : '';
    box.querySelector('[data-practice-admin-image-remove]')?.addEventListener('click', () => { state.image = null; state.imageId = ''; paintImage(); });
  };
  const takeFile = async file => {
    if (!file) return;
    setError('Đang đọc ảnh…');
    try { state.image = await toImage(file); state.imageId = ''; paintImage(); setError(''); } catch (error) { setError(error?.message || 'Không đọc được ảnh.'); }
  };

  const paintItems = () => {
    const box = $('items');
    if (!state.items.length) { box.innerHTML = ''; return; }
    box.innerHTML = `<div class="practice-admin-items-head"><strong>${state.items.length} câu</strong><button type="button" class="outline-btn" data-practice-admin-save-all>Lưu tất cả</button></div>
      <ol class="practice-admin-items">${state.items.map((item, index) => `<li class="practice-admin-item">
        <div class="practice-admin-item-head"><span class="lesson-qa-kind is-${item.card.type}">${kindLabel(item.card)}</span>${item.withImage && state.image ? '<span class="practice-admin-muted">kèm ảnh</span>' : ''}
          <span class="practice-admin-item-btns"><button type="button" class="outline-btn" data-practice-admin-drop-item="${index}">Bỏ</button><button type="button" class="primary-btn" data-practice-admin-save="${index}">Lưu</button></span></div>
        ${editView(item.card, index)}</li>`).join('')}</ol>`;
    bindEdit(box, index => state.items[Number(index)].card);
    box.querySelectorAll('[data-practice-admin-drop-item]').forEach(button => button.addEventListener('click', () => { state.items.splice(Number(button.dataset.practiceAdminDropItem), 1); paintItems(); }));
    box.querySelectorAll('[data-practice-admin-save]').forEach(button => button.addEventListener('click', () => saveItems([Number(button.dataset.practiceAdminSave)])));
    box.querySelector('[data-practice-admin-save-all]').addEventListener('click', () => saveItems(state.items.map((_, index) => index)));
  };

  // Câu đã lưu đang sửa: chọn mục (lỡ lưu nhầm mục thì đổi ở đây), đổi / bỏ ảnh, sửa chữ, bấm chữ cái để đổi đáp án đúng.
  const savedEditView = () => {
    const edit = state.editing;
    const image = edit.newImage ? `<img src="${edit.newImage.dataUrl}" alt="Ảnh câu hỏi">` : edit.imageId ? '<span class="practice-admin-muted" data-practice-admin-edit-img>Đang tải ảnh…</span>' : '<span class="practice-admin-muted">Không có ảnh</span>';
    return `<li class="practice-admin-item is-editing" data-practice-admin-editing>
      <div class="practice-admin-item-head"><select class="practice-admin-model" data-practice-admin-edit-topic aria-label="Mục">${topicOptions(edit.topic)}</select>
        <span class="practice-admin-item-btns"><button type="button" class="outline-btn" data-practice-admin-edit-cancel>Huỷ</button><button type="button" class="primary-btn" data-practice-admin-edit-save>Lưu</button></span></div>
      <div class="practice-admin-edit-image" data-practice-admin-edit-drop><div class="practice-admin-edit-image-box">${image}</div>
        <div class="practice-admin-edit-image-btns"><label class="text-btn practice-admin-pick">${edit.imageId || edit.newImage ? 'Đổi ảnh…' : 'Thêm ảnh…'}<input type="file" accept="${ACCEPT_FILES}" data-practice-admin-edit-file hidden></label>${edit.imageId || edit.newImage ? '<button type="button" class="text-btn" data-practice-admin-edit-noimage>Bỏ ảnh</button>' : ''}</div></div>
      ${editView(edit.card, 'saved')}</li>`;
  };
  const bindSavedEdit = list => {
    const row = list.querySelector('[data-practice-admin-editing]');
    if (!row) return;
    const edit = state.editing;
    bindEdit(row, () => edit.card);
    if (edit.imageId && !edit.newImage) practiceImageSrc(edit.imageId).then(data => {
      const holder = row.querySelector('[data-practice-admin-edit-img]');
      if (data && holder && state.editing === edit) holder.outerHTML = `<img src="${data}" alt="Ảnh câu hỏi">`;
    }).catch(() => {});
    const repaint = () => paintSaved({ reload: false });
    const takeEditFile = async file => {
      if (!file) return;
      setError('Đang đọc ảnh…');
      try { edit.newImage = await toImage(file); setError(''); repaint(); } catch (error) { setError(error?.message || 'Không đọc được ảnh.'); }
    };
    row.querySelector('[data-practice-admin-edit-topic]').addEventListener('change', event => { edit.topic = event.target.value; });
    row.querySelector('[data-practice-admin-edit-file]').addEventListener('change', event => { takeEditFile(event.target.files?.[0]); event.target.value = ''; });
    row.querySelector('[data-practice-admin-edit-noimage]')?.addEventListener('click', () => { edit.newImage = null; edit.imageId = ''; repaint(); });
    const dropBox = row.querySelector('[data-practice-admin-edit-drop]');
    dropBox.addEventListener('dragover', event => { event.preventDefault(); dropBox.classList.add('is-over'); });
    dropBox.addEventListener('dragleave', () => dropBox.classList.remove('is-over'));
    dropBox.addEventListener('drop', event => { event.preventDefault(); dropBox.classList.remove('is-over'); takeEditFile(event.dataTransfer?.files?.[0]); });
    row.querySelector('[data-practice-admin-edit-cancel]').addEventListener('click', () => { state.editing = null; setError(''); repaint(); });
    row.querySelector('[data-practice-admin-edit-save]').addEventListener('click', async event => {
      const card = normalizeCard({ ...edit.card, explanation: '' });
      const problem = validateCard(card);
      if (problem) { setError(problem); return; }
      if (isImageTopic(edit.topic) && !edit.imageId && !edit.newImage) { setError(`${topicFullLabel(edit.topic)} chỉ có câu kèm ảnh: thêm ảnh cho câu này.`); return; }
      const button = event.currentTarget;
      button.disabled = true; setError('Đang lưu…');
      try {
        let imageId = edit.imageId;
        if (edit.newImage) imageId = await uploadPracticeImage(edit.newImage);
        await updatePracticeQuestion(edit.id, edit.topic, withImage(card, imageId || ''), edit.fromTopic);
        state.editing = null; setError('');
        await paintSaved();
        onSaved();
      } catch (error) { setError(`Chưa lưu được: ${error?.message || 'lỗi không rõ'}`); button.disabled = false; }
    });
  };

  const paintSaved = async ({ reload = true } = {}) => {
    const list = $('saved-list');
    try {
      if (reload) state.saved = await loadPracticeQuestions(state.topic, { fresh: true });
      const shown = state.saved.filter(item => !item.hidden);
      const hidden = state.saved.filter(item => item.hidden);
      $('saved').querySelector('summary').textContent = `Câu đã lưu ở mục này (${shown.length}${hidden.length ? ` · ẩn ${hidden.length}` : ''})`;
      if (state.editing && !state.saved.some(item => item.id === state.editing.id)) state.editing = null;
      if (state.filterTitle && !shown.some(item => item.title === state.filterTitle)) state.filterTitle = '';
      if (!hidden.length) state.showHidden = false;
      const itemView = item => `<li class="practice-admin-item${cardImage(item.card) ? ' has-thumb' : ''}">${cardImage(item.card) ? `<button type="button" class="practice-admin-thumb" data-practice-admin-thumb="${escapeHtml(cardImage(item.card))}" aria-label="Xem ảnh to" title="Bấm để xem ảnh to" disabled>…</button>` : ''}<div class="practice-admin-item-body"><div class="practice-admin-item-head"><span class="lesson-qa-kind is-${item.card.type}">${kindLabel(item.card)}</span>${item.title ? `<button type="button" class="practice-admin-title${state.filterTitle === item.title ? ' is-active' : ''}" data-practice-admin-filter="${escapeHtml(item.title)}" title="Xem cả bộ câu của thẻ này">${escapeHtml(item.title)}</button>` : ''}${item.topic !== state.topic ? `<span class="practice-admin-muted">${escapeHtml(PRACTICE_TOPICS[item.topic] || '')}</span>` : ''}<span class="practice-admin-item-btns"><button type="button" class="icon-btn" data-practice-admin-edit-saved="${item.id}" aria-label="Sửa câu này" title="Sửa: nội dung, đáp án đúng, ảnh, mục">${icon('pencil', 16)}</button><button type="button" class="outline-btn" data-practice-admin-delete="${item.id}">Xoá</button></span></div>${cardView(item.card)}</div></li>`;
      // Thanh trên danh sách: đang lọc một bộ thì có nút Ẩn bộ này / Xem tất cả; có bộ đã ẩn thì có nút xem bộ đã ẩn.
      const filtered = state.filterTitle ? shown.filter(item => item.title === state.filterTitle) : shown;
      const bar = state.showHidden
        ? `<div class="practice-admin-filter"><b>Bộ đã ẩn</b><span class="practice-admin-muted">không ra khi làm bài</span><button type="button" class="outline-btn" data-practice-admin-show-all>‹ Quay lại</button></div>`
        : (state.filterTitle || hidden.length)
          ? `<div class="practice-admin-filter">${state.filterTitle ? `<b>${escapeHtml(state.filterTitle)}</b><span class="practice-admin-muted">${filtered.length} câu</span><button type="button" class="outline-btn" data-practice-admin-hide-set>Ẩn bộ này</button><button type="button" class="outline-btn" data-practice-admin-show-all>Xem tất cả</button>` : ''}${hidden.length ? `<button type="button" class="practice-admin-link" data-practice-admin-show-hidden>Bộ đã ẩn (${new Set(hidden.map(item => item.title)).size})</button>` : ''}</div>`
          : '';
      // Bộ đã ẩn: mỗi bộ một ô ảnh + tên + số câu + Hiện lại, không liệt kê câu hỏi.
      const sets = [...hidden.reduce((map, item) => map.set(item.title, [...(map.get(item.title) || []), item]), new Map())];
      const hiddenView = `<ul class="practice-admin-sets">${sets.map(([title, items]) => {
        const image = items.map(item => cardImage(item.card)).find(Boolean);
        return `<li class="practice-admin-set">${image ? `<button type="button" class="practice-admin-thumb" data-practice-admin-thumb="${escapeHtml(image)}" aria-label="Xem ảnh to" disabled>…</button>` : ''}<b>${escapeHtml(title || 'Không có tên thẻ')}</b><span class="practice-admin-muted">${items.length} câu</span><button type="button" class="outline-btn" data-practice-admin-unhide="${escapeHtml(title)}">Hiện lại</button></li>`;
      }).join('')}</ul>`;
      list.innerHTML = bar + (state.showHidden ? hiddenView
        : filtered.length ? `<ol class="practice-admin-items">${filtered.map(item => (state.editing?.id === item.id ? savedEditView() : itemView(item))).join('')}</ol>` : '<p class="practice-admin-muted">Chưa có câu nào.</p>');
      list.querySelectorAll('[data-practice-admin-filter]').forEach(button => button.addEventListener('click', () => {
        state.filterTitle = state.filterTitle === button.dataset.practiceAdminFilter ? '' : button.dataset.practiceAdminFilter;
        paintSaved({ reload: false });
        list.scrollIntoView({ block: 'start' });
      }));
      list.querySelector('[data-practice-admin-show-all]')?.addEventListener('click', () => { state.filterTitle = ''; state.showHidden = false; paintSaved({ reload: false }); });
      list.querySelector('[data-practice-admin-show-hidden]')?.addEventListener('click', () => { state.filterTitle = ''; state.showHidden = true; paintSaved({ reload: false }); });
      const setHidden = async (button, title, value) => {
        button.disabled = true;
        try {
          await setPracticeHidden(state.saved.filter(item => item.title === title), value);
          if (value) state.filterTitle = '';
          await paintSaved(); onSaved();
        } catch (error) { setError(`Chưa ${value ? 'ẩn' : 'hiện lại'} được: ${error?.message || 'lỗi không rõ'}`); button.disabled = false; }
      };
      list.querySelector('[data-practice-admin-hide-set]')?.addEventListener('click', event => setHidden(event.currentTarget, state.filterTitle, true));
      list.querySelectorAll('[data-practice-admin-unhide]').forEach(button => button.addEventListener('click', () => setHidden(button, button.dataset.practiceAdminUnhide, false)));
      list.querySelectorAll('[data-practice-admin-edit-saved]').forEach(button => button.addEventListener('click', () => {
        const item = state.saved.find(entry => entry.id === button.dataset.practiceAdminEditSaved);
        const card = normalizeCard(item.card);
        state.editing = { id: item.id, topic: item.topic, fromTopic: item.topic, card: { ...card, choices: [...card.choices] }, imageId: cardImage(card), newImage: null };
        paintSaved({ reload: false });
      }));
      bindSavedEdit(list);
      loadThumbs(list);
      list.querySelectorAll('[data-practice-admin-delete]').forEach(button => button.addEventListener('click', async () => {
        if (!await askConfirm('Xoá câu này khỏi Phòng tập?', { ok: 'Xoá' })) return;
        button.disabled = true;
        const item = state.saved.find(entry => entry.id === button.dataset.practiceAdminDelete);
        try { await deletePracticeQuestion(item.id, item.topic); await paintSaved(); onSaved(); } catch (error) { setError(`Chưa xoá được: ${error?.message || 'lỗi không rõ'}`); button.disabled = false; }
      }));
    } catch (error) { list.innerHTML = `<p class="practice-admin-muted">Chưa đọc được: ${escapeHtml(error?.message || 'lỗi không rõ')}</p>`; }
  };

  async function saveItems(indexes) {
    if (state.busy) return;
    // Câu anh đã sửa: kiểm lại trước khi lưu (vd lỡ xoá trắng mặt sau, hai lựa chọn trùng nhau).
    for (const index of indexes) {
      const problem = state.items[index] && validateCard(state.items[index].card);
      if (problem) { setError(`Câu ${index + 1}: ${problem}`); return; }
    }
    state.busy = true; setError('Đang lưu…');
    try {
      const needImage = indexes.some(index => state.items[index]?.withImage) && state.image;
      if (needImage && !state.imageId) state.imageId = await uploadPracticeImage(state.image);
      for (const index of [...indexes].sort((a, b) => b - a)) {
        const item = state.items[index];
        if (!item) continue;
        const card = normalizeCard(item.card);
        await savePracticeQuestion(state.topic, item.withImage && state.imageId ? withImage(card, state.imageId) : card, uid);
        state.items.splice(index, 1);
      }
      setError('');
      onSaved();
    } catch (error) { setError(String(error?.code || '').includes('permission') ? 'Chưa lưu được: máy chủ chưa cho phép ghi (luật phân quyền mới cần vài phút sau khi phát hành). Anh chờ chút rồi bấm Lưu lại, câu vẫn còn đây.' : `Chưa lưu được: ${error?.message || 'lỗi không rõ'}`); }
    state.busy = false;
    paintItems();
    paintSaved();
  }

  $('generate').addEventListener('click', async event => {
    const question = $('question').value.trim();
    const answer = $('answer').value.trim();
    if (!question && !state.image) { setError('Thả ảnh hoặc dán chữ vào ô Câu hỏi.'); return; }
    if (isImageTopic(state.topic) && !state.image) { setError(`${topicFullLabel(state.topic)} chỉ có câu kèm ảnh: thả ảnh vào ô Câu hỏi.`); return; }
    if (!answer) { setError('Dán câu trả lời vào ô Đáp án.'); return; }
    const button = event.currentTarget;
    button.disabled = true; button.textContent = 'Đang tạo…'; setError('');
    try {
      const prompt = practicePrompt({ topic: state.topic, question, answer, hasImage: Boolean(state.image), template: $('prompt').value });
      state.items = parsePracticeQuestions(await practiceClaude(prompt, state.image ? [state.image.dataUrl] : [], $('model').value));
      // Giải phẫu: câu nào cũng kèm ảnh.
      if (isImageTopic(state.topic)) state.items = state.items.map(item => ({ ...item, withImage: true }));
      paintItems();
    } catch (error) { setError(error?.message || 'Claude chưa tạo được câu hỏi.'); }
    button.disabled = false; button.textContent = 'Tạo câu hỏi';
  });

  const drop = $('drop');
  drop.addEventListener('dragover', event => { event.preventDefault(); drop.classList.add('is-over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('is-over'));
  drop.addEventListener('drop', event => { event.preventDefault(); drop.classList.remove('is-over'); takeFile(event.dataTransfer?.files?.[0]); });
  // Dán ảnh chụp màn hình hoặc file chép từ Finder (ảnh, PDF…) thì lấy file, không dán tên file thành chữ.
  $('question').addEventListener('paste', event => {
    const found = pastedFile(event.clipboardData);
    if (!found) return;
    event.preventDefault();
    if (found.file) takeFile(found.file);
    else setError(`Máy chỉ dán được tên file "${found.name}". Anh kéo thả file vào khung Câu hỏi hoặc bấm Chọn file…`);
  });
  $('model').addEventListener('change', event => writeModel(event.target.value));
  $('prompt').value = readPrompt();
  $('prompt').addEventListener('input', event => writePrompt(event.target.value));
  $('prompt-reset').addEventListener('click', () => { $('prompt').value = DEFAULT_PROMPT; writePrompt(DEFAULT_PROMPT); });
  $('file').addEventListener('change', event => { takeFile(event.target.files?.[0]); event.target.value = ''; });
  $('topic').addEventListener('change', event => { state.topic = event.target.value; state.editing = null; paintSaved(); });
  $('repack').addEventListener('click', async event => {
    const button = event.currentTarget;
    if (!await askConfirm('Đóng gói lại toàn bộ câu hỏi Phòng tập? Lần đầu đọc mọi câu và chuyển ảnh sang Storage (vài phút), lần sau chỉ ghi lại gói.', { ok: 'Đóng gói' })) return;
    button.disabled = true;
    const status = $('repack-status');
    try {
      const result = await rebuildPracticePacks(text => { status.textContent = text; });
      status.textContent = `Xong: ${result.questions} câu, ${result.packs} gói, chuyển ${result.moved} ảnh${result.missing ? `, ${result.missing} ảnh không tìm thấy` : ''}${result.failed ? `, ${result.failed} ảnh chưa chuyển được (bấm lại sau)` : ''}.`;
      await paintSaved(); onSaved(); showBigPacks();
    } catch (error) { status.textContent = `Chưa xong: ${error?.message || 'lỗi không rõ'} (bấm lại để làm tiếp, ảnh đã chuyển không chuyển lại).`; }
    button.disabled = false;
  });
  root.querySelectorAll('[data-practice-admin-close]').forEach(button => button.addEventListener('click', close));
  root.addEventListener('click', event => { if (event.target === root) close(); });
  paintSaved();
}
