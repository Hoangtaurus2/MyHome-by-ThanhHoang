// Tách hình khỏi các chương Sách dịch đã tải lên (0.7.58), hiện chỉ chạy trên Local (Firebase Emulator).
// Cách dùng: node scripts/tach-hinh-chuong.mjs <mã chương> [mã chương…]
// Mỗi chương: lưu bản gốc vào sao-luu/tach-hinh-goc/<mã>.html (để quay về; chạy lại thì tách từ bản gốc này), tách hình ≥ 16 KB ra books/<mã>/<số>.jpg
// (giữ nguyên byte, quyền đọc minRole như file chương), tải lại HTML nhẹ, rồi cập nhật dung lượng + version trong mục lục.
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { splitChapterImages, chapterImagePath, chapterPath } from '../src/modules/translated-books-data.js';

process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8080';
process.env.FIREBASE_STORAGE_EMULATOR_HOST ||= '127.0.0.1:9199';
const require = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getStorage } = require('firebase-admin/storage');

const ids = process.argv.slice(2);
if (!ids.length) { console.error('Cần mã chương, ví dụ: node scripts/tach-hinh-chuong.mjs ch_3cbdr5ymuhoj'); process.exit(1); }

initializeApp({ projectId: 'demo-my-home-local', storageBucket: 'demo-my-home-local.appspot.com' });
const bucket = getStorage().bucket();
const catalogRef = getFirestore().doc('translatedBooks/catalog');
const backupDir = new URL('../sao-luu/tach-hinh-goc/', import.meta.url);
mkdirSync(backupDir, { recursive: true });

const catalog = (await catalogRef.get()).data();
const chapters = catalog.shelves.flatMap(shelf => shelf.books.flatMap(book => book.chapters));

for (const id of ids) {
  const chapter = chapters.find(item => item.id === id);
  if (!chapter) { console.error(`${id}: không có trong mục lục`); continue; }
  const file = bucket.file(chapterPath(id));
  const backup = new URL(`${id}.html`, backupDir);
  const [[meta]] = await Promise.all([file.getMetadata()]);
  const bytes = existsSync(backup) ? readFileSync(backup) : (await file.download())[0];
  const minRole = meta.metadata?.minRole || 'member';
  const { html, images } = splitChapterImages(bytes.toString('utf8'));
  if (!images.length) { console.log(`${id} (${chapter.title}): không còn hình lớn để tách, bỏ qua`); continue; }
  if (!existsSync(backup)) writeFileSync(backup, bytes);
  const [old] = await bucket.getFiles({ prefix: `books/${id}/` });
  await Promise.all(old.map(item => item.delete()));
  const options = type => ({ contentType: type, resumable: false, metadata: { cacheControl: 'private, max-age=0', metadata: { minRole } } });
  for (let i = 0; i < images.length; i += 6) {
    await Promise.all(images.slice(i, i + 6).map(image => bucket.file(chapterImagePath(id, image.name)).save(Buffer.from(image.bytes), options(image.type))));
  }
  const page = Buffer.from(html, 'utf8');
  await file.save(page, options('text/html'));
  const size = page.length + images.reduce((sum, image) => sum + image.bytes.length, 0);
  Object.assign(chapter, { size, version: Date.now() });
  console.log(`${id} (${chapter.title}): ${(bytes.length / 1e6).toFixed(1)} MB → HTML ${(page.length / 1e3).toFixed(0)} KB + ${images.length} hình (${((size - page.length) / 1e6).toFixed(1)} MB), quyền ${minRole}`);
}
await catalogRef.update({ shelves: catalog.shelves });
