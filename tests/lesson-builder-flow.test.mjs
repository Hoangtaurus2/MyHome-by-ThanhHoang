import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CARD_BATCH, STAGE_MODELS, cardBatches, cardsBatchPrompt, docHtml, flashcardMarkdown, flashcardProgress, lessonDocKey, lessonDocKeyOf, lessonSections, oldStageFile, parseBatchCards, renameStageLinks, stageDocKey, stageDocName, stageFile, stageModel } from '../src/modules/lesson-builder.js';

// Tên file cũ → mới (app tự đổi khi mở lại Soạn bài).
// Bước 4 là Bộ câu hỏi (file mới); file "4. Flashcard" cũ giữ nguyên, không đổi tên sang file mới.
assert.equal(oldStageFile('K/Bài', 'cards'), '');
assert.equal(stageFile('K/Bài', 'cards'), 'K/Bài/4. Bộ câu hỏi.md');
assert.equal(oldStageFile('K/Bài', 'normalize'), 'K/Bài/2. Chuẩn hoá md.md');
assert.equal(renameStageLinks('- **[[K/Bài/2. Chuẩn hoá md#I. A|A]]** và [[2. Chuẩn hoá md]] [[K/1. File → md|x]]'), '- **[[K/Bài/2. Chuẩn hoá#I. A|A]]** và [[2. Chuẩn hoá]] [[K/1. Nội dung|x]]');
assert.equal(renameStageLinks('[[Ghi chú 2. Chuẩn hoá md khác]]'), '[[Ghi chú 2. Chuẩn hoá md khác]]');

// Model mặc định: Chuẩn hoá Opus, còn lại Sonnet; anh chọn khác thì theo anh.
assert.deepEqual(STAGE_MODELS, { normalize: 'claude-opus-5-5', cards: 'claude-sonnet-5-5' });
assert.equal(stageModel('normalize'), 'claude-opus-5-5');
assert.equal(stageModel('cards'), 'claude-sonnet-5-5');
assert.equal(stageModel('cards', 'claude-haiku-5-5'), 'claude-haiku-5-5');

// Mỗi bước một Docs riêng; Chuẩn hoá giữ mã cũ để cập nhật đúng Docs đã có.
assert.equal(stageDocKey('K/Bài', 'normalize'), lessonDocKey('K/Bài'));
// 0.6.77: Docs của bài (Chuẩn hoá) giữ mã của Docs Tổng quan cũ.
assert.equal(lessonDocKeyOf('K/Bài'), stageDocKey('K/Bài', 'outline'));
assert.notEqual(lessonDocKeyOf('K/Bài'), stageDocKey('K/Bài', 'normalize'));
assert.match(stageDocKey('K/Bài', 'cards'), /^l[0-9a-f]{16}$/);
assert.equal(stageDocName('B4 – LT4: Tự chủ', 'normalize'), 'B4 – LT4: Tự chủ - 2. Chuẩn hoá');
const html = docHtml('<!-- myhome-flashcard: 1/2 -->\n- **[[K/Bài/2. Chuẩn hoá#I. A|Tổng quan]]**');
assert.match(html, /<b>Tổng quan<\/b>/);
assert.doesNotMatch(html, /\[\[|myhome-flashcard/);

// Chia bài chuẩn hoá thành đợt 5 mục chính; bỏ Cần lưu tâm, Tài liệu tham khảo.
const lesson = `# Bài\n- Học phần: X\n\n${Array.from({ length: 12 }, (_, i) => `## M${i + 1}\n### 1. Ý\n- a${i}`).join('\n\n')}\n\n## Cần lưu tâm\n- [ ] a\n\n## Tài liệu tham khảo\n- sách`;
assert.equal(lessonSections(lesson).intro, '# Bài\n- Học phần: X');
assert.equal(lessonSections(lesson).sections.length, 12);
const batches = cardBatches(lesson);
assert.equal(CARD_BATCH, 5);
assert.deepEqual(batches.map(batch => batch.length), [5, 5, 2]);
assert.match(batches[1][0], /^## M6/);

// Lời nhắc một đợt: thông tin bài, cả dàn ý, chỉ các mục của đợt.
const prompt = cardsBatchPrompt({ info: { semester: 'Học kì IV', course: 'Khoa học thần kinh', lecturer: 'TS. Giảng Viên Ly', lesson: 'B4 Tự chủ' }, outline: '- **[[K/2. Chuẩn hoá#I. A|Đại cương]]**', sections: batches[1], batch: 2, total: 3 });
assert.match(prompt, /- Học kì: Học kì IV\n- Học phần: Khoa học thần kinh\n- Giảng viên: TS\. Giảng Viên Ly\n- Bài: B4 Tự chủ/);
assert.match(prompt, /<dan-y>\n- \*\*Đại cương\*\*\n<\/dan-y>/);
assert.match(prompt, /đợt 2\/3: chỉ soạn thẻ cho 5 mục dưới đây \(M6; M7; M8; M9; M10\)/);
assert.doesNotMatch(prompt, /## M5|## M11/);
assert.match(prompt, /## M10\n### 1\. Ý\n- a9$/);

// Đọc thẻ dạng md; lỡ trả JSON vẫn đọc; không có thẻ thì báo lỗi.
assert.deepEqual(parseBatchCards('```md\n## Hệ tự chủ: gồm những phần nào?\n- Giao cảm\n- Phó giao cảm\n\n## Synap: định nghĩa?\n- Chỗ nối\n```').map(card => card.front), ['Hệ tự chủ: gồm những phần nào?', 'Synap: định nghĩa?']);
assert.equal(parseBatchCards('[{"front":"a","back":"b"}]').length, 1);
assert.throws(() => parseBatchCards('Xin lỗi, bài quá dài.'), /Không đọc được thẻ/);

// File Flashcard đang dở mang dấu tiến độ; xong hết thì không còn dấu.
const cards = [{ front: 'A?', back: '- a' }];
assert.deepEqual(flashcardProgress(flashcardMarkdown(cards, 2, 5)), { done: 2, total: 5 });
assert.equal(flashcardProgress(flashcardMarkdown(cards, 5, 5)), null);
assert.equal(flashcardMarkdown(cards, 5, 5), '## A?\n\n- a\n');

// Hộp Soạn bài: chuỗi 4 bước, nút Obsidian · Docs · Slide, nút Soạn bài; Chuẩn hoá không tự gọi Dàn ý.
const dialog = readFileSync(new URL('../src/modules/lesson-builder-dialog.js', import.meta.url), 'utf8');
assert.match(dialog, /kind: 'obsidian'[\s\S]*kind: 'docs'/);
assert.doesNotMatch(dialog, /kind: '(?:slide|run)'/);
assert.match(dialog, /data-ring-stage[\s\S]*\$\{slide\}<\/span>/); // icon Slide nằm ngay sau Obsidian · Docs
// 0.7.1: ↻ Cập nhật đứng đầu hàng (trước Obsidian), không còn trong thanh công cụ; sáng khi có sửa chưa đẩy Docs.
assert.match(dialog, /lesson-stage-links">\$\{sync\}\$\{RING\.map/);
assert.doesNotMatch(dialog.slice(dialog.indexOf('const toolbar = '), dialog.indexOf('const toolbar = ') + 1500), /data-lesson-sync/);
assert.match(dialog, /const isDirty = \(\) => Boolean\(stageDirty\.size \|\| live\?\.dirty\)/);
assert.match(dialog, /const liveLater = \(\) => \{ if \(!live\) return; markDirty\(\);/);
// Tự lưu Docs: ngừng gõ 5 giây thì dựng lại Docs (không vẽ lại hộp), không chạy chồng, lỗi thì vẫn sáng.
{
  const auto = dialog.slice(dialog.indexOf('const autoDoc = () => {'), dialog.indexOf('const dirtyAdd = '));
  assert.match(auto, /\}, 5000\)/);
  assert.match(auto, /if \(live\?\.dirty \|\| state\.busy \|\| docRun\) \{ autoDoc\(\); return; \}/);
  assert.match(auto, /pushDoc\(id, \{ quiet: true \}\)\) === false\) stageDirty\.add\(id\)/);
  assert.match(dialog, /const dirtyAdd = id => \{ stageDirty\.add\(id\); markDirty\(\); autoDoc\(\); \};/);
  assert.match(dialog, /if \(!quiet\) say\(`Đang lưu Google Docs/);
}
// Bấm ↻: lưu chữ đang sửa → đọc lại Obsidian → dựng lại Docs; Docs lỗi thì vẫn sáng.
{
  const handler = dialog.slice(dialog.indexOf("if (target.matches('[data-lesson-sync]'))"), dialog.indexOf("if (target.matches('[data-lesson-sync]'))") + 700);
  assert.match(handler, /await liveSave\(\)[\s\S]*await sync\(\)[\s\S]*stageDirty\.clear\(\)[\s\S]*pushDoc\(stage\.id\)\) === false\) stageDirty\.add[\s\S]*markDirty\(\)/);
}
assert.match(dialog, /class="primary-btn" data-lesson-all\$\{busy\}[^>]*>\$\{mainButton\(stage\.id\)\.label\}</);
// 0.6.91: nút chính theo bước — Nội dung "Chuẩn hoá", Chuẩn hoá "Tạo câu hỏi", Bộ câu hỏi "Soạn bài".
assert.match(dialog, /extract: \{ label: 'Chuẩn hoá'/);
assert.match(dialog, /normalize: \{ label: 'Tạo câu hỏi'/);
assert.match(dialog, /\{ label: 'Soạn bài'/);
// 0.6.77: bỏ hẳn bước Tổng quan; Chuẩn hoá xong thì cập nhật Google Docs của bài.
assert.doesNotMatch(dialog, /outlinePrompt|runOutline|OVERVIEW_SKILL/);
assert.match(dialog.slice(dialog.indexOf('const runNormalize'), dialog.indexOf('const RUNNERS')), /await pushDoc\('normalize'\)/);
assert.match(dialog, /const RUNNERS = \{ extract: runExtract, normalize: runNormalize \};/);
// Tag khi nạp (0.6.76): hàng chọn tag ở bước Chuẩn hoá (bộ Ôn luyện) và Bộ câu hỏi (bộ của bài); gợi ý Lượng giá / Củng cố, bộ đã có tag thì hiện sẵn.
assert.match(dialog, /tags: \{ main: 'cung-co', practice: 'luong-gia' \}/);
assert.match(dialog, /if \(id === 'normalize'\) return `\$\{tagRow\('practice'\)\}/);
assert.match(dialog, /const work = tagRow\('main'\) \+ add/);
assert.match(dialog.slice(dialog.indexOf('const savePractice'), dialog.indexOf('const runNormalize')), /keepTag\('practice'\)/);
assert.match(dialog, /if \(saved\[which\]\) state\.tags\[which\] = saved\[which\]/);
console.log('lesson-builder-flow: ok');

// 0.7.2: số thứ tự câu chỉ hiện (đếm bằng CSS), phím ↑ ↓ chọn câu; Phòng học thu gọn khung hướng dẫn.
{
  const { readFileSync: read } = await import('node:fs');
  const dialogSrc = read(new URL('../src/modules/lesson-builder-dialog.js', import.meta.url), 'utf8');
  const css = read(new URL('../src/styles.css', import.meta.url), 'utf8');
  const study = read(new URL('../src/modules/study-room.js', import.meta.url), 'utf8');
  assert.match(dialogSrc, /<span class="lesson-qa-no" aria-hidden="true"><\/span><span class="lesson-qa-kind/);
  assert.match(css, /\.lesson-qa-no::before \{ content: counter\(qa-no\); \}/);
  assert.match(dialogSrc, /event\.key !== 'ArrowDown' && event\.key !== 'ArrowUp'/);
  assert.match(dialogSrc, /input, textarea, select/);
  assert.match(dialogSrc, /document\.removeEventListener\('keydown', onArrow\)/);
  assert.match(study, /<details class="study-explain-fold"\$\{open \? ' open' : ''\} data-explain-fold><summary><span class="study-explain-hint">Hướng dẫn\$\{open \? '' : ' \(bấm để mở\)'\}/);
  assert.equal((study.match(/explainOpen: false/g) || []).length, 2);
}
console.log('lesson-builder-flow 0.7.2: ok');
