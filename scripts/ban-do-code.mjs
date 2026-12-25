// Tạo docs/BAN-DO-CODE.md: bản đồ code để vào đúng file cần sửa mà không phải tìm lại từ đầu.
// Chạy: npm run map (sau khi thêm, xoá, đổi tên file hoặc hàm export). tests/ban-do-code.test.mjs báo khi bản đồ đã cũ.
// Phần "Muốn sửa" soạn tay ở TASKS bên dưới; phần còn lại tự đọc từ code (dòng chú thích đầu file, export, import, test).
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
export const MAP_FILE = 'docs/BAN-DO-CODE.md';
const read = path => readFileSync(join(root, path), 'utf8');
const M = 'src/modules/';

// Muốn sửa gì thì mở file nào. File đầu tiên là chỗ vào chính.
export const TASKS = [
  ['Khung app, menu Tài khoản, chuyển trang', ['src/main.js', `${M}account-menu.js`, `${M}account-display.js`]],
  ['Đăng nhập, tài khoản con, Guest', [`${M}auth.js`, 'src/firebase.js', `${M}managed-accounts.js`, 'functions/index.js']],
  ['Quyền của từng vai', ['docs/PHAN-QUYEN.md', 'firestore.rules', 'storage.rules', `${M}access-policy.js`]],
  ['Hạn mức User / Guest (thẻ, tra cứu, AI, phút Phòng tập)', [`${M}trial-usage.js`, `${M}practice-time.js`]],
  ['Phòng khách: lịch, thẻ buổi học, Deadline, Ghi chú', [`${M}living-room.js`, `${M}calendar-data.js`, `${M}calendar-store.js`, `${M}notes-store.js`]],
  ['Lịch HIU (đọc thời khoá biểu)', ['src/hiu/collector.js', `${M}hiu-import.js`, `${M}library-link.js`]],
  ['Học kỳ, tuần học', ['src/data/semester-calendar.js', `${M}semester-calendar.js`]],
  ['Sự kiện và phiếu điểm rèn luyện', [`${M}living-room.js`, `${M}drl-events.js`, `${M}drl-events-store.js`, `${M}drl-marks-store.js`, 'src/data/drl-criteria.js']],
  ['Quét và nhập sự kiện ĐRL (sổ ~/MyHome/Điểm rèn luyện)', [`${M}drl-book.js`, `${M}drl-import.js`, `${M}drl-scan.js`, `${M}drl-dedupe.js`, 'chrome-extension/drl.js', 'src-tauri/src/drl.rs', 'src/data/drl-clubs.js']],
  ['Thư viện: học phần, giảng viên, buổi học, link', [`${M}library.js`, `${M}curriculum-store.js`, `${M}lesson-plans.js`, `${M}library-resource-access.js`, `${M}course-order.js`]],
  ['Sách dịch', [`${M}translated-books.js`, `${M}translated-books-data.js`]],
  ['Ghi âm bài giảng', [`${M}lecture-recorder.js`]],
  ['Soạn bài (Nội dung → Chuẩn hoá → Câu hỏi)', [`${M}lesson-builder-dialog.js`, `${M}lesson-builder.js`, `${M}md-view.js`, 'src-tauri/src/lesson.rs', 'src-tauri/src/drive.rs']],
  ['Kho Obsidian', [`${M}obsidian-vault.js`, `${M}obsidian-dialog.js`, 'src-tauri/src/vault.rs']],
  ['Phòng học: cây bộ thẻ, màn học thẻ', [`${M}study-room.js`, `${M}anki-cards.js`, `${M}anki-view.js`, `${M}deck-flags.js`, `${M}card-hiding.js`]],
  ['Lịch ôn thẻ (Lại / Khó / Được / Dễ)', [`${M}anki-scheduler.js`]],
  ['Sửa thẻ, đề xuất và duyệt thẻ, lưu bộ thẻ', [`${M}anki-editor.js`, `${M}anki-store.js`, `${M}anki-format.js`, `${M}anki-image.js`]],
  ['Nút Copy, Dịch, Đọc, Hướng dẫn, hỏi AI ở thẻ', [`${M}card-tools.js`, `${M}card-guide.js`, `${M}ai-ask.js`, 'chrome-extension/background.js']],
  ['Giữ lửa, quà', [`${M}study-fire.js`, 'functions/src/fire-rules.js', `${M}critters.js`]],
  ['Bảng xếp hạng', ['functions/src/leaderboard-job.js', 'functions/src/fire-rules.js', `${M}study-proof.js`, `${M}leaderboard.js`]],
  ['Chống gian lận, khoá 24 giờ', [`${M}study-guard.js`, `${M}study-room.js`]],
  ['Giờ học, lịch sử học', [`${M}study-time.js`, `${M}study-today.js`, `${M}account-menu.js`]],
  ['Phòng tập: chọn bài, làm bài, tính nhẩm', [`${M}practice-room.js`, `${M}practice-quiz.js`, `${M}practice-math.js`]],
  ['Phòng tập: soạn câu hỏi (Admin), gói câu hỏi', [`${M}practice-admin.js`, `${M}practice-store.js`, `${M}practice-packs.js`, 'functions/src/practice-pack-strip.js', `${M}practice-questions.js`]],
  ['Phòng tập: đáp án qua máy chủ (gói không có đáp án)', [`${M}practice-answers.js`, 'functions/src/practice-answers.js', 'functions/src/practice-pack-job.js', 'functions/index.js']],
  ['Phòng tập: đề xuất sửa câu và duyệt', [`${M}practice-proposals.js`, `${M}practice-store.js`]],
  ['Thi đấu', [`${M}practice-battle.js`, `${M}battle-rules.js`, 'functions/src/battle-cleanup.js']],
  ['Tra cứu ⌘K', [`${M}search-palette.js`, `${M}card-search.js`, 'src-tauri/src/search.rs']],
  ['Quản trị người dùng, lượt đọc Firebase', [`${M}admin-users.js`, `${M}read-meter.js`, `${M}read-usage-view.js`]],
  ['Sao lưu / khôi phục dữ liệu', [`${M}data-backup.js`, `${M}backup-merge.js`, `${M}backup-dialog.js`]],
  ['Màu, font, nút, hiệu ứng', ['docs/DESIGN.md', 'src/styles.css', `${M}hover-text.js`, 'src/components/icons.js']],
  ['App Mac: lệnh Rust, bảo vệ CSP', ['src-tauri/src/lib.rs', 'src-tauri/tauri.conf.json', `${M}tauri-app.js`]],
  ['Tiện ích Chrome', ['chrome-extension/manifest.json', 'chrome-extension/popup.js', 'chrome-extension/background.js', 'scripts/build-extension.mjs']],
  ['Số phiên bản, nhật ký bản', ['src/data/changelog.js', 'package.json', `${M}app-info.js`, 'docs/nhat-ky-phat-trien.md']]
];

const GROUPS = [
  ['Khung app và dữ liệu', ['src', 'src/components', 'src/data', 'src/hiu'], /\.js$/],
  ['Phân hệ (src/modules)', ['src/modules'], /\.js$/],
  ['Cloud Functions', ['functions', 'functions/src'], /\.js$/],
  ['App Mac (Rust)', ['src-tauri/src'], /\.rs$/],
  ['Tiện ích Chrome', ['chrome-extension'], /\.js$/],
  ['Lệnh chạy trên máy', ['scripts'], /\.mjs$/]
];

const listFiles = (dirs, pattern) => dirs.flatMap(dir => readdirSync(join(root, dir), { withFileTypes: true })
  .filter(entry => entry.isFile() && pattern.test(entry.name)).map(entry => `${dir}/${entry.name}`)).sort();

// Mục đích của file: dòng chú thích nằm ngay đầu file (cho phép đứng sau các dòng import).
export function purposeOf(source) {
  const lines = source.replace(/^(?:import [^;]*;\n|\n)+/, '').split('\n');
  if (!lines[0].startsWith('//')) return '';
  const block = [];
  for (const line of lines) { if (!line.startsWith('//')) break; block.push(line.replace(/^\/\/\s?/, '').trim()); }
  const text = block.join(' ').replace(/\|/g, '/');
  if (text.length <= 170) return text;
  const stop = text.slice(0, 170).search(/[.;](?=\s[^.;]*$)/);
  return stop > 60 ? text.slice(0, stop + 1) : `${text.slice(0, 169).replace(/\s\S*$/, '')}…`;
}

export function exportsOf(source, file) {
  const names = [];
  if (file.endsWith('.rs')) for (const hit of source.matchAll(/#\[tauri::command[^\]]*\]\s*(?:pub )?(?:async )?fn (\w+)/g)) names.push(hit[1]);
  else {
    for (const hit of source.matchAll(/^export (?:async )?(?:function\*?|const|let|class) (\w+)/gm)) names.push(hit[1]);
    for (const hit of source.matchAll(/^export \{([^}]*)\}/gm)) names.push(...hit[1].split(',').map(name => name.trim().split(/\s+as\s+/).pop()).filter(Boolean));
  }
  return [...new Set(names)];
}

const importsOf = (source, file) => [...source.matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)]
  .map(hit => relative(root, join(root, dirname(file), hit[1])).split('\\').join('/'));

export function buildMap() {
  const groups = GROUPS.map(([title, dirs, pattern]) => [title, listFiles(dirs, pattern)]);
  const files = groups.flatMap(([, list]) => list);
  const usedBy = new Map(files.map(file => [file, []]));
  for (const file of files) for (const target of new Set(importsOf(read(file), file))) usedBy.get(target)?.push(file);
  const tests = new Map(files.map(file => [file, []]));
  for (const test of readdirSync(join(root, 'tests')).filter(name => name.endsWith('.mjs')).sort()) {
    const source = read(`tests/${test}`);
    for (const file of files) if (source.includes(file)) tests.get(file).push(test.replace(/(\.test)?\.mjs$/, ''));
  }
  const short = file => file.replace('src/modules/', '').replace(/^src\//, '');
  const some = (list, max) => list.length > max ? `${list.slice(0, max).join(', ')} và ${list.length - max} file khác` : list.join(', ');
  const out = ['# Bản đồ code My Home', '',
    '> File này TỰ TẠO bằng `npm run map` (scripts/ban-do-code.mjs), đừng sửa tay. Tra mục 1 để biết mở file nào, rồi tìm tên file ở mục 2 để xem hàm và test liên quan.', '',
    '## 1. Muốn sửa gì thì mở file nào', '', '| Việc | File (chỗ vào chính trước) |', '|---|---|',
    ...TASKS.map(([task, list]) => `| ${task} | ${list.map(file => `\`${file.replace(M, '')}\``).join(', ')} |`), '',
    'Tên file không ghi thư mục là nằm trong `src/modules/`.', '', '## 2. Từng file'];
  for (const [title, list] of groups) {
    out.push('', `### ${title}`);
    for (const file of list) {
      const source = read(file);
      const names = exportsOf(source, file);
      out.push('', `**${file}**: ${purposeOf(source)}`);
      if (names.length) out.push(`- ${file.endsWith('.rs') ? 'Lệnh' : 'Export'}: ${names.join(', ')}`);
      if (usedBy.get(file).length) out.push(`- Dùng ở: ${some(usedBy.get(file).map(short), 8)}`);
      if (tests.get(file).length) out.push(`- Test: ${some(tests.get(file), 8)}`);
    }
  }
  return `${out.join('\n')}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const lost = TASKS.flatMap(([, list]) => list).filter(file => !existsSync(join(root, file)));
  if (lost.length) throw new Error(`TASKS trỏ tới file không còn: ${lost.join(', ')}`);
  writeFileSync(join(root, MAP_FILE), buildMap());
  console.log(`Đã ghi ${MAP_FILE}`);
}
