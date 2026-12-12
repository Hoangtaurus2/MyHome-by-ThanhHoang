// Chạy trong app Mac, chỉ Admin: chọn kho Obsidian, mở ghi chú buổi học, xuất thẻ ra kho.
import { escapeHtml } from './access-policy.js';
import { canEditAnki, loadAnkiIndex, loadDeck } from './anki-store.js';
import { libraryData } from './curriculum-store.js';
import { STAGES, lessonFolder, oldLessonFolder, oldStageFile, stageFile } from './lesson-builder.js';
import { NOTE_TEMPLATE, deckFilePaths, deckToMarkdown, fillLessonNote, sessionNotePath, visibleCards } from './obsidian-vault.js';
import { currentEffectiveRole } from './role-preview.js';
import { saveVaultPath, vaultCheck, vaultCreate, vaultOpen, vaultPath, vaultRead, vaultWrite } from './tauri-app.js';

async function readyVault() {
  const vault = await vaultPath();
  if (!(await vaultCheck(vault))) throw new Error('Không thấy kho Obsidian. Vào menu tài khoản → Kho Obsidian để chọn lại đường dẫn.');
  return vault;
}

export async function openSessionInObsidian(session) {
  const vault = await readyVault();
  const file = sessionNotePath(session);
  if (!(await vaultRead(vault, file))) await vaultCreate(vault, file, fillLessonNote(await vaultRead(vault, NOTE_TEMPLATE), session));
  await vaultOpen(vault, file);
}

// Icon Obsidian của một bài: mở file Soạn bài xa nhất đã có (4 → 3 → 2 → 1); chưa soạn gì thì mở ghi chú buổi.
export async function openLessonInObsidian(session, lessonIndex = 0, lessonName = '') {
  const vault = await readyVault();
  // Bài chưa mở lại Soạn bài từ 0.6.62 còn nằm ở thư mục cũ (trong thư mục buổi): thử cả hai.
  const folders = [lessonFolder(session, lessonIndex, lessonName), oldLessonFolder(session, lessonIndex, lessonName)];
  // Icon Obsidian của bài mở file Chuẩn hoá (Docs của bài là file Dàn ý). Chưa có thì mở bước mới nhất đã có.
  // Bài chưa mở lại Soạn bài từ 0.5.96 còn tên file cũ: thử cả tên cũ.
  const normalize = STAGES.find(stage => stage.id === 'normalize');
  for (const stage of [normalize, ...[...STAGES].reverse()]) {
    for (const file of folders.flatMap(folder => [stageFile(folder, stage.id), oldStageFile(folder, stage.id)])) {
      if ((await vaultRead(vault, file))?.trim()) { await vaultOpen(vault, file); return; }
    }
  }
  await openSessionInObsidian(session);
}

// Nút Soạn: tạo "Soạn bài.md" trong thư mục Soạn bài của buổi (đã có thì chỉ mở, không ghi đè) rồi mở trong Obsidian.
export async function openLessonNoteInObsidian(session, lessonIndex = 0, title = '', { open = true } = {}) {
  const vault = await readyVault();
  const folder = lessonFolder(session, lessonIndex);
  const file = `${folder}/Soạn bài.md`;
  if (!(await vaultRead(vault, file))) {
    const head = [session.course?.name, session.lecturerName, [session.label, session.date].filter(Boolean).join(' - ')].filter(Boolean).join(' · ');
    await vaultCreate(vault, file, `# ${title || 'Soạn bài'}\n\n${head}\n\n${STAGES.map(stage => { const name = stage.file.replace(/\.md$/, ''); return `- [[${folder}/${name}|${name}]]`; }).join('\n')}\n`);
  }
  if (open) await vaultOpen(vault, file);
}

const courseNameOf = courseId => libraryData.flatMap(semester => semester.courses).find(course => course.id === courseId)?.name || '';

async function exportDecks(onProgress) {
  const vault = await readyVault();
  const index = await loadAnkiIndex();
  // Đang xem bằng Member/User thì Firestore chỉ cho đọc bộ đã đăng.
  const canReadDrafts = canEditAnki(currentEffectiveRole());
  const entries = Object.entries(index).filter(([, meta]) => meta.cards > 0 && (canReadDrafts || meta.status === 'published'));
  const paths = deckFilePaths(entries.map(([id, meta]) => ({ id, title: meta.title, number: meta.number, courseName: courseNameOf(meta.courseId) })));
  const result = { decks: 0, cards: 0, written: 0, failed: [] };
  for (const [position, [id, meta]] of entries.entries()) {
    onProgress(position + 1, entries.length);
    try {
      const cards = visibleCards((await loadDeck(id, meta.version))?.cards);
      if (!cards.length) continue;
      if (await vaultWrite(vault, paths.get(id), deckToMarkdown(cards))) result.written += 1;
      result.decks += 1;
      result.cards += cards.length;
    } catch (error) {
      result.failed.push(`${paths.get(id)}: ${error?.message || 'lỗi không rõ'}`);
    }
  }
  return result;
}

export async function openObsidianDialog() {
  document.querySelector('[data-obsidian-dialog]')?.remove();
  const path = await vaultPath();
  document.body.insertAdjacentHTML('beforeend', `<div class="drive-editor" role="dialog" aria-modal="true" aria-labelledby="obsidian-title" data-obsidian-dialog>
    <section class="drive-editor-panel backup-panel">
      <header><div><span class="eyebrow ink">Admin · App Mac</span><h2 id="obsidian-title">Kho Obsidian</h2><p>Thư mục kho trên máy. Ghi chú buổi học và thẻ xuất ra đều nằm ở đây.${canEditAnki(currentEffectiveRole()) ? '' : ' Đang xem bằng tài khoản thử nghiệm nên chỉ xuất bộ thẻ đã đăng; đổi sang Admin để xuất đủ.'}</p></div><button type="button" data-close-obsidian aria-label="Đóng">×</button></header>
      <label for="obsidian-path">Đường dẫn kho</label>
      <input id="obsidian-path" value="${escapeHtml(path)}" spellcheck="false" autocomplete="off">
      <div class="backup-actions">
        <button type="button" class="outline-btn" data-obsidian-save>Lưu đường dẫn</button>
        <button type="button" class="primary-btn" data-obsidian-export>Xuất thẻ ra Obsidian</button>
      </div>
      <div class="backup-result" data-obsidian-result role="status" aria-live="polite"></div>
    </section>
  </div>`);
  const root = document.body.lastElementChild;
  const result = root.querySelector('[data-obsidian-result]');
  const close = () => root.remove();
  root.querySelector('[data-close-obsidian]').addEventListener('click', close);
  root.addEventListener('click', event => { if (event.target === root) close(); });
  root.querySelector('[data-obsidian-save]').addEventListener('click', async () => {
    const value = root.querySelector('#obsidian-path').value.trim();
    if (!value) { saveVaultPath(''); root.querySelector('#obsidian-path').value = await vaultPath(); result.textContent = 'Đã trở về đường dẫn mặc định.'; return; }
    if (!(await vaultCheck(value))) { result.textContent = 'Thư mục này không phải kho Obsidian (không có thư mục .obsidian).'; return; }
    saveVaultPath(value);
    result.textContent = 'Đã lưu đường dẫn kho.';
  });
  root.querySelector('[data-obsidian-export]').addEventListener('click', async event => {
    const button = event.currentTarget; button.disabled = true; result.textContent = 'Đang đọc bộ thẻ…';
    try {
      const { decks, cards, written, failed } = await exportDecks((done, total) => { result.textContent = `Đang xuất bộ thẻ ${done}/${total}…`; });
      result.innerHTML = `<p class="backup-done">Đã xuất ${decks} bộ, ${cards} thẻ ✓</p><p class="backup-note">${written} file có thay đổi được ghi lại, ${decks - written} file giữ nguyên.</p>${failed.length ? `<p>${failed.length} bộ lỗi:</p><ul class="backup-summary">${failed.map(line => `<li>${escapeHtml(line)}</li>`).join('')}</ul>` : ''}`;
    } catch (error) {
      result.textContent = `Không xuất được: ${error?.message || 'lỗi không rõ'}`;
    } finally { button.disabled = false; }
  });
}
