// npm run local — chạy My Home hoàn toàn trên máy:
//   Firebase Emulator (Auth + Firestore + Functions + Storage, project demo-my-home-local)
//   + Vite ở chế độ "emulator" tại http://127.0.0.1:5173
// Không kết nối Firebase Dev hay Production. Dữ liệu thử lưu ở .emulator-data/ khi tắt (Ctrl+C).
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import net from 'node:net';
import { firestoreAlive, removeEmptyExportDirs } from './local-tools.mjs';

const PROJECT = 'demo-my-home-local';
const DATA_DIR = '.emulator-data';
const PORTS = { auth: 9099, firestore: 8080, functions: 5001, storage: 9199 };

const env = { ...process.env };
const homebrewJava = '/opt/homebrew/opt/openjdk@21';
if (!env.JAVA_HOME && existsSync(`${homebrewJava}/bin/java`)) {
  env.JAVA_HOME = homebrewJava;
  env.PATH = `${homebrewJava}/bin:${env.PATH}`;
}

// Firestore Emulator (Java) mặc định ít bộ nhớ, chạy nhiều ngày có thể tràn (OutOfMemoryError) → cho 6 GB (máy 16 GB; 4 GB vẫn tràn 2027-01-01).
// Tràn rồi thì bộ canh bên dưới tự khởi động lại.
if (!/-Xmx/.test(env.JAVA_TOOL_OPTIONS || '')) env.JAVA_TOOL_OPTIONS = `${env.JAVA_TOOL_OPTIONS || ''} -Xmx6g`.trim();

// Tính lại mỗi lần khởi động (cả khi tự khởi động lại) để nạp bản lưu mới nhất.
const emulatorArgs = () => {
  const args = ['emulators:start', '--project', PROJECT, '--only', 'auth,firestore,functions,storage', '--export-on-exit', DATA_DIR];
  if (existsSync(`${DATA_DIR}/firebase-export-metadata.json`)) args.push('--import', DATA_DIR);
  return args;
};
const clock = () => new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
const cleaned = removeEmptyExportDirs();
if (cleaned) console.log(`Đã dọn ${cleaned} thư mục firebase-export-* trống của lần chạy trước.`);

const portOpen = port => new Promise(resolve => {
  const socket = net.connect(port, '127.0.0.1');
  socket.once('connect', () => { socket.destroy(); resolve(true); });
  socket.once('error', () => resolve(false));
});

for (const [name, port] of Object.entries(PORTS)) {
  if (await portOpen(port)) {
    console.error(`Cổng ${port} (${name}) đang bị chiếm — thường do lần chạy trước tắt đột ngột còn sót tiến trình.`);
    console.error('Dọn rồi chạy lại bằng lệnh:');
    console.error('  lsof -ti :8080 -ti :9099 -ti :5001 -ti :9199 -ti :4000 -ti :4400 -ti :4500 -ti :9150 | xargs kill 2>/dev/null; sleep 2; cd ~/Projects-by-Hoang/MyHome-by-Hoang && npm run local');
    process.exit(1);
  }
}

// Emulator chạy ở nhóm tiến trình riêng và KHÔNG ghi thẳng ra cửa sổ Terminal:
// nếu Terminal bị đóng, Emulator không bị lỗi ghi (EIO) và vẫn kịp lưu dữ liệu.
const safeWrite = (stream, chunk) => { try { stream.write(chunk); } catch { /* Terminal đã đóng */ } };
process.stdout.on('error', () => {});
process.stderr.on('error', () => {});
let emulators = null;
let vite = null;
let stopping = false;
let restarting = false;
let lastSave = 'lúc khởi động';

function startEmulators() {
  console.log('▶ Khởi động Firebase Emulator (Auth, Firestore, Functions, Storage)…');
  const child = spawn('firebase', emulatorArgs(), { env, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  child.stdout.on('data', chunk => safeWrite(process.stdout, chunk));
  child.stderr.on('data', chunk => safeWrite(process.stderr, chunk));
  child.on('exit', code => {
    if (restarting || child !== emulators) return; // bộ canh đang khởi động lại / bản cũ đã bị thay, không tắt cả Local
    vite?.kill('SIGINT');
    if (!stopping) console.error(`Firebase Emulator đã dừng (mã ${code}).`);
    process.exit(code ?? 0);
  });
  child.on('error', error => {
    console.error(error.code === 'ENOENT' ? 'Không tìm thấy lệnh firebase. Cài bằng: npm install -g firebase-tools' : error.message);
    process.exit(1);
  });
  return child;
}

async function waitForPorts(open, seconds) {
  const deadline = Date.now() + seconds * 1000;
  while (Date.now() < deadline) {
    const ready = await Promise.all(Object.values(PORTS).map(portOpen));
    if (ready.every(state => state === open)) return true;
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  return false;
}

emulators = startEmulators();
if (!await waitForPorts(true, 120)) {
  console.error('Emulator chưa sẵn sàng sau 120 giây.');
  emulators.kill('SIGINT');
}

console.log('\n▶ Emulator sẵn sàng. Mở My Home local: http://127.0.0.1:5173');
console.log('  Bảng điều khiển Emulator: http://127.0.0.1:4000');
console.log('  Đăng nhập bằng "Tiếp tục với Google" → "Add new account" → email your-admin@gmail.com để làm Admin.');
console.log('  Tắt: Ctrl+C (dữ liệu thử được lưu vào .emulator-data/).\n');
vite = spawn('npx', ['vite', '--host', '127.0.0.1', '--mode', 'emulator', '--strictPort'], { env, stdio: 'inherit' });

// Lưu dữ liệu thử vào .emulator-data/ mỗi 10 phút: nếu cửa sổ bị đóng đột ngột hay Emulator hỏng thì chỉ mất tối đa 10 phút.
// Lưu hỏng thì báo ngay (trước đây hỏng âm thầm nhiều giờ) và dọn thư mục tạm trống nó để lại.
let saving = false;
const saveTimer = setInterval(() => {
  if (stopping || restarting || saving) return;
  saving = true;
  const save = spawn('firebase', ['emulators:export', DATA_DIR, '--project', PROJECT, '--force'], { env, stdio: 'ignore' });
  save.on('exit', code => {
    saving = false;
    removeEmptyExportDirs();
    if (code === 0) lastSave = `lúc ${clock()}`;
    else console.error(`⚠ ${clock()} Lưu dữ liệu Local bị lỗi (mã ${code}). Bản lưu gần nhất: ${lastSave}.`);
  });
}, 10 * 60_000);

// Bộ canh: mỗi phút hỏi Firestore; 3 lần liền không trả lời (thường do tràn bộ nhớ) thì tự khởi động lại Emulator
// từ bản lưu gần nhất. Web (Vite) vẫn chạy, chỉ cần tải lại trang.
let misses = 0;
const watchdog = setInterval(async () => {
  if (stopping || restarting) return;
  misses = await firestoreAlive(PORTS.firestore) ? 0 : misses + 1;
  if (misses < 3 || stopping) return;
  misses = 0;
  restarting = true;
  console.error(`\n⚠ ${clock()} Firestore Local không trả lời 3 phút liền (thường do tràn bộ nhớ). Tự khởi động lại từ bản lưu ${lastSave}…`);
  try { process.kill(-emulators.pid, 'SIGKILL'); } catch { /* đã tắt */ }
  await waitForPorts(false, 60);
  removeEmptyExportDirs();
  emulators = startEmulators();
  const ok = await waitForPorts(true, 180);
  restarting = false;
  console.error(ok ? `▶ ${clock()} Emulator đã chạy lại. Tải lại trang My Home.` : 'Emulator chưa chạy lại được sau 180 giây: tắt bằng Ctrl+C rồi chạy lại npm run local.');
}, 60_000);

const shutdown = () => {
  if (stopping) return;
  stopping = true;
  clearInterval(saveTimer);
  clearInterval(watchdog);
  console.log('\n■ Đang tắt, lưu dữ liệu thử…');
  vite?.kill('SIGINT');
  emulators.kill('SIGINT');
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
// Đóng cửa sổ Terminal (SIGHUP) cũng tắt êm để Emulator kịp lưu dữ liệu vào .emulator-data/.
process.on('SIGHUP', shutdown);
