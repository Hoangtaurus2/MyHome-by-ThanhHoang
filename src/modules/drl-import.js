// Nút "Cập nhật" sự kiện ĐRL trong app Mac (Admin), cách mới (chốt 2026-12-11):
//   1. Tìm file drl-….json mới nhất trong Tải về (tiện ích MyHome xuất). File đó chưa nhập → nhập.
//      Không có file / file mới nhất đã nhập → mở Cốc Cốc ở trang quét của tiện ích (tự chạy 5 bài · An toàn · tất cả CLB), chờ file mới.
//   2. Nhập: chỉ lấy bài có key ĐRL, bỏ bài đã có, Haiku điền số điểm / tiêu chí / ngày; bài Haiku nói không phải ĐRL thì bỏ.
//      Thiếu thông tin → cờ "cần điền" để anh điền tay.
// Nơi lưu (store) truyền vào: { keys(): Set khoá đã có, save(events), imported(): Set tên file đã nhập, markImported(name) }.
import { drlEventKey, isoFromVnDate, shortTitle, currentSemesterLabel } from './drl-events.js';
import { hasDrlKey, haikuPrompt, parseHaiku, postTime } from './drl-scan.js';

export const HAIKU = 'claude-haiku-5-5';
export const HAIKU_BATCH = 20;
export const WAIT_LIMIT_MS = 40 * 60 * 1000;
export const WAIT_STEP_MS = 5000;

// File JSON của tiện ích → bài có key ĐRL: { club, stt, link, time, text, pinned }.
export function keyPosts(scan) {
  return (scan?.clubs || []).flatMap(club => (club.posts || [])
    .filter(post => post.link && Number.isFinite(Number(post.time)) && hasDrlKey(post.text))
    .map(post => ({ club: club.name || '', stt: String(club.stt || ''), link: post.link, time: Number(post.time), text: String(post.text || ''), pinned: Boolean(post.pinned) })));
}

// Bỏ bài đã có trong cơ sở dữ liệu và bài trùng trong chính file (cùng khoá link).
export function freshPosts(posts, known) {
  const seen = new Set(known);
  return posts.filter(post => { const key = drlEventKey({ link: post.link }); if (seen.has(key)) return false; seen.add(key); return true; });
}

// Bài + kết quả Haiku → sự kiện (cột giống sheet). Ngày lưu dạng yyyy-mm-dd.
export function eventOf(post, filled, scannedIso) {
  const start = isoFromVnDate(filled.start); const end = isoFromVnDate(filled.end) || start;
  const posted = postTime(post.time);
  return {
    key: drlEventKey({ link: post.link }), club: post.club, stt: post.stt, link: post.link,
    postedAt: isoFromVnDate(posted), postedTime: posted, scannedAt: scannedIso,
    title: shortTitle(post.text), content: post.text, pinned: post.pinned,
    points: filled.points || '', criterion: filled.criterion || '', start, end,
    semester: (start || isoFromVnDate(posted)) ? currentSemesterLabel(start || isoFromVnDate(posted)).split(' ')[0] : '',
    rule: /^-/.test(filled.points || '') ? 'absent' : '',
    needsReview: !filled.ok, note: filled.note || ''
  };
}

// Haiku điền thông tin cho từng nhóm 20 bài. ask(prompt) trả chữ Haiku viết.
export async function fillWithHaiku(posts, todayIso, ask, onProgress = () => {}) {
  const out = [];
  for (let start = 0; start < posts.length; start += HAIKU_BATCH) {
    const batch = posts.slice(start, start + HAIKU_BATCH);
    onProgress(`Haiku đang đọc bài có key ĐRL: ${Math.min(start + HAIKU_BATCH, posts.length)}/${posts.length}`);
    let text = '';
    try { text = await ask(haikuPrompt(batch.map(post => ({ u: post.link, t: post.time, m: post.text })), todayIso)); } catch { text = ''; }
    parseHaiku(text, batch.length).forEach((filled, i) => out.push({ post: batch[i], filled }));
  }
  return out;
}

export function importReport({ file, keyed, fresh, saved, review, dropped }) {
  return [`Đã nhập file: ${file}`, `Bài có key ĐRL: ${keyed} (mới ${fresh})`, `Sự kiện ĐRL thêm vào: ${saved}`, `Cần điền: ${review}`, ...(dropped ? [`Haiku loại (không phải sự kiện ĐRL): ${dropped}`] : [])].join('\n');
}

// Nhập 1 file JSON vào nơi lưu.
export async function importScanFile({ file, store, ask, today = new Date(), onProgress = () => {} }) {
  let scan;
  try { scan = JSON.parse(file.content); } catch { throw new Error(`File ${file.name} không đọc được (không phải JSON của tiện ích).`); }
  const todayIso = new Date(today.getTime() + 7 * 3600e3).toISOString().slice(0, 10);
  const keyed = keyPosts(scan);
  const fresh = freshPosts(keyed, await store.keys());
  const filled = await fillWithHaiku(fresh, todayIso, ask, onProgress);
  const events = filled.filter(item => item.filled.drl).map(item => eventOf(item.post, item.filled, todayIso));
  onProgress('Đang lưu sự kiện…');
  if (events.length) await store.save(events);
  await store.markImported(file.name);
  return { events, message: importReport({ file: file.name, keyed: keyed.length, fresh: fresh.length, saved: events.length, review: events.filter(event => event.needsReview).length, dropped: filled.length - events.length }) };
}

// Toàn bộ nút Cập nhật. app: { latest(): file | null, openScanner() }.
export async function updateFromExtension({ app, store, ask, onProgress = () => {}, wait = ms => new Promise(resolve => setTimeout(resolve, ms)), now = () => Date.now() }) {
  onProgress('Đang tìm file quét trong Tải về…');
  const done = await store.imported();
  let file = await app.latest();
  if (!file || done.has(file.name)) {
    const browser = await app.openScanner();
    const startedAt = now();
    for (;;) {
      const seconds = Math.round((now() - startedAt) / 1000);
      onProgress(`Đã mở ${browser === 'CocCoc' ? 'Cốc Cốc' : browser}, tiện ích MyHome đang quét (5 bài · An toàn · tất cả CLB).\nĐang chờ file kết quả: ${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`);
      await wait(WAIT_STEP_MS);
      file = await app.latest();
      if (file && !done.has(file.name)) break;
      if (now() - startedAt > WAIT_LIMIT_MS) throw new Error('Chờ 40 phút chưa thấy file kết quả. Anh xem trang quét trong Cốc Cốc rồi bấm Cập nhật lại.');
    }
  }
  return importScanFile({ file, store, ask, onProgress });
}
