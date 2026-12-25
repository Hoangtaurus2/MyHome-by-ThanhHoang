// Sổ ĐRL trên máy + toàn bộ nút "Cập nhật" sự kiện ĐRL (app Mac, Admin). Anh chốt 2026-12-25:
//   1. Bấm Cập nhật (Phòng khách › Sự kiện).
//   2. App tạo ~/MyHome/Điểm rèn luyện/ (có rồi thì thôi), đọc sổ DiemRenLuyen.json: danh sách CLB + mọi bài đã quét (nội dung đầy đủ).
//      Chưa có sổ → dựng từ danh sách CLB ban đầu (src/data/drl-clubs.js) + bài đã quét và tên file đã nhập trên database (bản cũ).
//   3. File quét còn sót trong Tải về / Lần quét mà sổ chưa nhập → nhập trước (không mất bài khi lần trước bị ngắt).
//   4. App mở Cốc Cốc, gửi tiện ích danh sách CLB đang hoạt động + giờ đăng 8 bài mới nhất mỗi CLB; tiện ích quét tới khi gặp 2 bài cũ liên tiếp.
//   5. Tiện ích lưu file vào Tải về; app chuyển sang Lần quét/ tên "16h20 25.12.2026.json".
//   6. drl-import.js: so với sổ, bài mới vào sổ; chỉ bài có key ĐRL gửi Haiku; sự kiện mới lên database (web đọc).
// Hàm thuần + updateDrl nhận app/remote truyền vào để test (tests/drl-book.test.mjs).
import { DRL_SEED_CLUBS } from '../data/drl-clubs.js';
import { encodeKnown, filePosts, importScanFile, scannerKnown } from './drl-import.js';
import { drlEventKey } from './drl-events.js';
import { compactPost, contentRatio, matchPost, POST_STATUS } from './drl-dedupe.js';

export const BOOK_VERSION = 2;
export const WAIT_STEP_MS = 5000;
export const WAIT_LIMIT_MS = 40 * 60 * 1000;
const FACEBOOK = /^https:\/\/(www\.)?facebook\.com\//;

const cleanClub = club => ({ stt: String(club?.stt || '').trim(), name: String(club?.name || '').trim(), url: String(club?.url || '').trim(), active: club?.active !== false, note: String(club?.note || '').trim() });

export function newBook({ clubs = DRL_SEED_CLUBS, posts = [], imported = [] } = {}) {
  return { 'Sổ': 'Điểm rèn luyện · MyHome', version: BOOK_VERSION, updatedAt: '', clubs: clubs.map(cleanClub), imported: [...new Set(imported)], filledFrom: [], posts: [...posts] };
}

// Trong file sổ, mỗi bài ghi tên ô và loại bằng chữ đầy đủ (anh dặn 2026-12-25: không viết tắt). Trong code vẫn dùng bản gọn
// của drl-dedupe.js ({ id, c, t, h, n, f, st, ev, link, x, p }); đổi qua lại khi đọc / ghi sổ.
export const STATUS_WORDS = {
  [POST_STATUS.plain]: 'Bài thường (không có từ khoá ĐRL)',
  [POST_STATUS.event]: 'Sự kiện ĐRL mới',
  [POST_STATUS.update]: 'Cập nhật sự kiện đã có',
  [POST_STATUS.dropped]: 'Haiku loại (không phải sự kiện ĐRL)',
  [POST_STATUS.duplicate]: 'Trùng bài đã có',
  [POST_STATUS.merged]: 'Cùng sự kiện, gộp vào sự kiện đã có'
};
const STATUS_CODES = Object.fromEntries(Object.entries(STATUS_WORDS).map(([code, word]) => [word, code]));
const pad = value => String(value).padStart(2, '0');
// Giây → "25/12/2026 10:00:48" (giờ Việt Nam) và ngược lại.
export function vnTimeText(seconds) {
  if (!(Number(seconds) > 0)) return '';
  const d = new Date(Number(seconds) * 1000 + 7 * 3600e3);
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}
export function vnTimeSeconds(text) {
  const m = String(text || '').match(/^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2}):(\d{2})$/);
  return m ? Date.UTC(+m[3], m[2] - 1, +m[1], m[4] - 7, +m[5], +m[6]) / 1000 : 0;
}
// Bài có nội dung đầy đủ thì không ghi bản so trùng (tính lại từ nội dung khi đọc); bài cũ chỉ còn bản so trùng thì giữ.
export function postToFile(post) {
  const keepCompare = !post.x;
  return Object.fromEntries(Object.entries({
    'Mã bài': post.id || '', 'CLB (STT)': String(post.c || ''), 'Giờ đăng': vnTimeText(post.t), 'Loại': STATUS_WORDS[post.st] || post.st || '',
    'Mã sự kiện': post.ev || '', 'Ghim': post.p ? true : undefined, 'Link': post.link || '', 'Nội dung': post.x || '',
    'Tiêu đề so trùng': keepCompare ? post.h || '' : undefined, 'Nội dung so trùng': keepCompare ? post.n || '' : undefined, 'Ngày và điểm trong bài': keepCompare ? post.f || '' : undefined
  }).filter(([, value]) => value !== undefined && value !== ''));
}
export function postFromFile(record) {
  if (!('Mã bài' in record || 'CLB (STT)' in record)) return record; // sổ bản 1 (bản gọn) vẫn đọc được
  const id = record['Mã bài'] || ''; const c = record['CLB (STT)'] || ''; const t = vnTimeSeconds(record['Giờ đăng']); const x = record['Nội dung'] || '';
  const compare = x ? compactPost({ stt: c, time: t, text: x }, id) : { id, c, t, h: record['Tiêu đề so trùng'] || '', n: record['Nội dung so trùng'] || '', f: record['Ngày và điểm trong bài'] || '' };
  const word = record['Loại'] || '';
  return Object.fromEntries(Object.entries({ ...compare, st: STATUS_CODES[word] || word || undefined, ev: record['Mã sự kiện'] || undefined, link: record['Link'] || undefined, x: x || undefined, p: record['Ghim'] ? 1 : undefined }).filter(([, value]) => value !== undefined));
}

export function parseBook(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('Sổ DiemRenLuyen.json bị hỏng (không phải JSON). Anh mở thư mục MyHome/Điểm rèn luyện, đổi tên file DiemRenLuyen.truoc.json thành DiemRenLuyen.json rồi bấm lại.'); }
  return { ...newBook({ clubs: [] }), ...data, version: BOOK_VERSION, clubs: (data.clubs || []).map(cleanClub), imported: Array.isArray(data.imported) ? data.imported : [], posts: Array.isArray(data.posts) ? data.posts.map(postFromFile) : [] };
}

export const bookText = (book, now = new Date()) => JSON.stringify({ ...book, updatedAt: now.toISOString(), posts: book.posts.map(postToFile) }, null, 1);

// CLB sẽ quét: đang hoạt động, có link Facebook.
export const activeClubs = book => book.clubs.filter(club => club.active && club.stt && FACEBOOK.test(club.url));

// Việc gửi tiện ích: CLB đang hoạt động + giờ đăng các bài mới nhất của từng CLB đó.
export function scanJob(book) {
  const clubs = activeClubs(book);
  const ids = new Set(clubs.map(club => club.stt));
  const known = scannerKnown(book.posts.filter(post => ids.has(String(post.c || ''))));
  return { clubs: clubs.map(({ stt, name, url }) => ({ stt, name, url })), known };
}
export const encodeJob = encodeKnown;

// Thêm bài mới vào sổ (bỏ trùng mã bài + giờ đăng).
// Cùng link (id) + cùng CLB là một bài, dù giờ đăng đọc ra lệch giữa các lần quét.
const postKey = post => post.id ? `${post.id}|${post.c}` : `|${post.t}|${post.c}`;
export function addPosts(book, records) {
  const seen = new Set(book.posts.map(postKey));
  for (const post of records) { const key = postKey(post); if (!seen.has(key)) { seen.add(key); book.posts.push(post); } }
}

// Nơi lưu cho importScanFile: bài + file đã nhập ở sổ, sự kiện ở database.
const bookStore = (book, remote) => ({
  events: remote.events,
  save: remote.save,
  posts: async () => book.posts,
  savePosts: async records => addPosts(book, records),
  markImported: async name => { if (!book.imported.includes(name)) book.imported.push(name); }
});

// Danh sách CLB (Admin sửa trong app): STT giữ nguyên để bài cũ vẫn gắn đúng CLB; CLB mới lấy STT lớn nhất + 1.
// Hộp Danh sách CLB: bài của 1 CLB (mới → cũ) và số bài có điểm rèn luyện.
// Tính vào Tổng: bài tạo / cập nhật / gộp sự kiện ĐRL, trừ bài recap và bài hỗ trợ truyền thông (HTTT) cho đơn vị khác (anh chốt 2026-12-25).
const foldWords = text => String(text || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[_#]+/g, ' ');
const MEDIA_SUPPORT = /ho tro truyen thong|\bhttt\b/;
const RECAP = /\brecap\b/;
export const isRecapOrSupport = post => { const text = foldWords(post.x || post.n || post.h); return MEDIA_SUPPORT.test(text) || RECAP.test(text); };
export const countsAsDrl = post => [POST_STATUS.event, POST_STATUS.update, POST_STATUS.merged].includes(post.st) && !isRecapOrSupport(post);
export const clubPosts = (book, stt) => book.posts.filter(post => String(post.c || '') === String(stt)).sort((a, b) => (Number(b.t) || 0) - (Number(a.t) || 0));
// Tổng của mỗi CLB = số bài ở thẻ Có ĐRL trong Xem (cùng cách bỏ bài lặp).
export function clubDrlTotals(book) {
  const totals = {};
  for (const stt of new Set(book.posts.filter(countsAsDrl).map(post => String(post.c || '')))) totals[stt] = clubPostsView(book, stt).filter(post => post.drl).length;
  return totals;
}
// Danh sách Xem (anh chốt 2026-12-25): chỉ 2 thẻ, Có ĐRL (= tính vào Tổng) và Không có ĐRL; thẻ chi tiết vẫn giữ trong sổ để sàng lọc.
// Cùng 1 bài có thể nằm nhiều lần trong sổ (bản cũ đọc giờ đăng lệch, link khác) → chỉ hiện 1 lần, ưu tiên bản có nội dung + link, rồi bản có ĐRL.
export function clubPostsView(book, stt) {
  const shown = [];
  const better = (a, b) => (countsAsDrl(a) - countsAsDrl(b)) || (Boolean(a.x) - Boolean(b.x)) || (Boolean(a.link) - Boolean(b.link));
  for (const post of clubPosts(book, stt)) {
    // Bản cũ hay bị cắt ("Xem thêm") nên nội dung chỉ giống ~75%: cùng tiêu đề dài (≥ 20 chữ) + giống ≥ 60% + đăng cách ≤ 3 ngày cũng là 1 bài.
    const of = (post.h || post.n) && (matchPost(post, shown).of || shown.find(other => post.h && post.h.length >= 20 && other.h === post.h && Math.abs((other.t || 0) - (post.t || 0)) <= 3 * 86400 && contentRatio(post.n, other.n) >= 0.6));
    if (of) { if (better(post, of) > 0) shown[shown.indexOf(of)] = post; continue; }
    shown.push(post);
  }
  return shown.map(post => ({ ...post, drl: countsAsDrl(post) }));
}
// Tên bài cho danh sách Xem (anh chốt 2026-12-25): bỏ nhãn ngôn ngữ ("[English below]"); GIỮ nhãn HTTT / hỗ trợ truyền thông / recap
// để anh biết bài đó là bài gì, và nối với tiêu đề thật phía sau. Dòng chỉ có nhãn thì nối sang dòng có chữ kế tiếp.
// Bài cũ chỉ còn bản so trùng (không dấu) thì lấy từ đó, bỏ "english below".
const LANG_TAG = /\[?\s*(?:english|vietnamese|tiếng việt|tiếng anh)\s+(?:below|bên dưới|ở dưới)\s*\]?/giu;
const TAG_ONLY = /^(?:\s*(?:\[[^\]\n]{1,40}\]|\|[^|\n]{1,40}\||#\S+|[-–:•]+))+\s*$/u;
const LEAD_WORDS = /^(?:english below|vietnamese below)\s*/;
// Mọi kiểu nhãn hỗ trợ truyền thông ("| HỖ TRỢ TRUYỀN THÔNG |", "[Hỗ trợ truyền thông]", "#Hỗ_trợ_truyền_thông", "[HTTT]") → "[HTTT]".
const MEDIA_WORDS = 'h[oỗô][\\s_]*tr[ợo][\\s_]*truy[eềê]n[\\s_]*th[oôố]ng';
const MEDIA_TAG = new RegExp(`\\[\\s*(?:${MEDIA_WORDS}|httt)\\s*\\]|\\|\\s*${MEDIA_WORDS}\\s*\\||#${MEDIA_WORDS}|^${MEDIA_WORDS}\\b`, 'giu');
const shortMedia = text => text.replace(MEDIA_TAG, '[HTTT]').replace(/(\[HTTT\]\s*)+/g, '[HTTT] ').trim();
export function postHeadline(post) {
  const lines = String(post.x || '').split('\n').map(line => line.replace(LANG_TAG, ' ').replace(/\s+/g, ' ').trim()).filter(line => /[\p{L}\p{N}]/u.test(line));
  if (lines.length) {
    let at = 0; const tags = [];
    while (at < lines.length - 1 && TAG_ONLY.test(lines[at])) tags.push(lines[at++]);
    return shortMedia([...tags, lines[at]].join(' ')).slice(0, 160);
  }
  let plain = String(post.h || '');
  for (let i = 0; i < 3 && LEAD_WORDS.test(plain); i += 1) plain = plain.replace(LEAD_WORDS, '');
  if (plain.length < 15 && post.n) { plain = String(post.n); for (let i = 0; i < 3 && LEAD_WORDS.test(plain); i += 1) plain = plain.replace(LEAD_WORDS, ''); plain = plain.slice(0, 100); }
  return shortMedia(plain.replace(/^ho tro truyen thong\b/, '[HTTT]')).slice(0, 160) || '(không có chữ)';
}

// STT mới = lớn hơn mọi STT đang có VÀ mọi STT bài trong sổ còn mang (CLB đã xoá), để bài cũ không gắn nhầm sang CLB mới.
export const nextStt = (clubs, used = []) => String(Math.max(0, ...clubs.map(club => Number(club.stt) || 0), ...used.map(stt => Number(stt) || 0)) + 1);
export function checkClubs(clubs) {
  const list = clubs.map(cleanClub);
  const bad = list.find(club => !club.name || !FACEBOOK.test(club.url));
  if (bad) throw new Error(`CLB ${bad.stt || ''} cần có tên và link Facebook (https://www.facebook.com/…).`);
  const stts = list.map(club => club.stt);
  if (new Set(stts).size !== stts.length) throw new Error('Có hai CLB trùng STT.');
  return list;
}

const sumMessages = (messages, title) => messages.length ? `${title}\n${messages.join('\n\n')}` : '';

// Bài cũ chép từ database chỉ có bản so trùng (không dấu, không link). File quét bản cũ (đã nhập trước đây) vẫn còn
// nội dung đầy đủ → điền lại nội dung + link cho các bài đó (không nhập lại, không gửi Haiku). Trả số bài đã điền.
export function fillFromScan(book, content) {
  let scan; try { scan = JSON.parse(content); } catch { return 0; }
  let filled = 0;
  for (const post of filePosts(scan)) {
    const id = drlEventKey({ link: post.link });
    const bare = book.posts.filter(item => item.c === post.stt && !item.x);
    const target = bare.find(item => item.id && item.id === id) || matchPost(compactPost(post, id), bare).of;
    if (!target) continue;
    Object.assign(target, { x: post.text, link: post.link, ...(post.pinned ? { p: 1 } : {}) });
    filled += 1;
  }
  return filled;
}

// Chưa có sổ: dựng từ danh sách CLB ban đầu + bài đã quét trên database, chuyển file quét trong Tải về vào Lần quét,
// file bản cũ đã nhập thì ghi là đã nhập và dùng để điền lại nội dung đầy đủ. Ghi sổ rồi trả về.
export async function seedBook({ app, remote, onProgress = () => {} }) {
  onProgress('Chưa có sổ ĐRL: đang dựng sổ từ danh sách CLB và các bài đã quét trước đây…');
  const [posts, imported] = await Promise.all([remote.legacyPosts().catch(() => []), remote.legacyImported().catch(() => [])]);
  const book = newBook({ posts });
  const done = new Set(imported);
  const moved = await app.collect();
  for (const file of moved) if (done.has(file.from)) book.imported.push(file.name);
  await fillBareFromScans(book, app);
  await app.writeBook(bookText(book));
  return book;
}

// Mỗi lần mở sổ: còn bài thiếu nội dung thì đọc các file trong Lần quét chưa dùng để điền (ghi tên vào book.filledFrom).
export async function fillBareFromScans(book, app) {
  if (!book.posts.some(post => !post.x)) return 0;
  const used = new Set(book.filledFrom || []);
  let filled = 0;
  for (const file of await app.scanFiles()) {
    if (used.has(file.name)) continue;
    filled += fillFromScan(book, await app.readScan(file.name).catch(() => ''));
    used.add(file.name);
  }
  book.filledFrom = [...used];
  return filled;
}

// Bấm Cập nhật, trước khi quét (anh chốt 2026-12-25): app.preflight() kiểm Cốc Cốc, tiện ích, Haiku, Tải về; ở đây thêm sổ ĐRL.
// Trả { ok, checks: [{ name, ok, text }] }; ok hết thì hỏi "Cập nhật ngay / Huỷ cập nhật".
export async function checkDrl({ app }) {
  const checks = await app.preflight().catch(error => [{ name: 'App', ok: false, text: `Không kiểm tra được: ${error?.message || error}` }]);
  let book;
  try {
    const { book: text } = await app.readBook();
    if (!text) book = { ok: true, text: 'Chưa có sổ: lần này app dựng sổ từ dữ liệu đã quét trước đây.' };
    else {
      const count = activeClubs(parseBook(text)).length;
      book = count ? { ok: true, text: `Sổ đọc được, ${count} CLB đang quét.` } : { ok: false, text: 'Sổ chưa có CLB nào đang quét: anh mở Danh sách CLB để tick.', fix: 'clubs' };
    }
  } catch (error) { book = { ok: false, text: `Không đọc được sổ: ${error?.message || error}`, fix: 'book-folder' }; }
  const all = [...checks, { name: 'Sổ ĐRL', ...book }];
  return { ok: all.every(check => check.ok), checks: all };
}

// Toàn bộ nút Cập nhật.
// app: { readBook() → { dir, book: chữ | null }, writeBook(chữ), collect() → [{ from, name, modified }] (chuyển file Tải về → Lần quét),
//        scanFiles() → [{ name, modified }], readScan(name) → chữ, openScanner(job) → tên trình duyệt, closeScanner() tắt Cốc Cốc }
// remote: { events(), save(events), legacyPosts(), legacyImported() }
// stopped(): true khi anh bấm Dừng lúc app đang chờ file kết quả.
export async function updateDrl({ app, remote, ask, onProgress = () => {}, wait = ms => new Promise(resolve => setTimeout(resolve, ms)), now = () => Date.now(), stopped = () => false }) {
  const clickedAt = now();
  onProgress('Đang mở sổ ĐRL (MyHome/Điểm rèn luyện)…');
  const { book: text } = await app.readBook();
  const book = text ? parseBook(text) : await seedBook({ app, remote, onProgress });
  const save = () => app.writeBook(bookText(book));

  // File quét mới trong Tải về → Lần quét (nhập ở bước dưới). Sổ có sẵn mà bài cũ thiếu nội dung → điền từ file quét.
  await app.collect();
  if (text && await fillBareFromScans(book, app)) await save();

  const importOne = async name => {
    let message;
    try {
      const content = await app.readScan(name);
      message = (await importScanFile({ file: { name, content }, store: bookStore(book, remote), ask, onProgress })).message;
    } catch (error) {
      // File hỏng: ghi là đã xem để lần sau không kẹt mãi ở file này.
      if (!book.imported.includes(name)) book.imported.push(name);
      message = `File ${name}: ${error?.message || error}`;
    }
    await save();
    return message;
  };

  const leftover = (await app.scanFiles()).filter(file => !book.imported.includes(file.name)).sort((a, b) => a.modified - b.modified);
  const earlier = [];
  for (const [index, file] of leftover.entries()) { onProgress(`Nhập file quét còn sót ${index + 1}/${leftover.length}: ${file.name}`); earlier.push(await importOne(file.name)); }

  const job = scanJob(book);
  if (!job.clubs.length) throw new Error('Sổ ĐRL chưa có CLB nào đang hoạt động. Anh mở Danh sách CLB để thêm.');
  onProgress('Đang mở Cốc Cốc…');
  const browser = await app.openScanner(encodeJob(job));
  const shown = browser === 'CocCoc' ? 'Cốc Cốc' : browser;
  for (;;) {
    const seconds = Math.round((now() - clickedAt) / 1000);
    onProgress(`Đã mở ${shown}, tiện ích MyHome đang quét ${job.clubs.length} CLB (tới khi gặp 2 bài cũ, tối đa 20 bài mỗi CLB).\nĐang chờ file kết quả: ${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`);
    await wait(WAIT_STEP_MS);
    if (stopped()) return { message: [`Đã dừng chờ. Tiện ích trong ${shown} vẫn quét tiếp nếu trang quét còn mở; file kết quả sẽ được nhập ở lần Cập nhật sau.`, sumMessages(earlier, 'Đã nhập file còn sót:')].filter(Boolean).join('\n\n') };
    const fresh = await app.collect();
    if (fresh.length) {
      // Có file kết quả = quét xong: tắt hẳn Cốc Cốc (anh muốn đóng hết sau khi cập nhật).
      if (browser === 'CocCoc' && app.closeScanner) await app.closeScanner().catch(() => {});
      const results = [];
      for (const file of fresh.sort((a, b) => a.modified - b.modified)) results.push(await importOne(file.name));
      return { message: [results.join('\n\n'), sumMessages(earlier, 'Trước đó đã nhập thêm file còn sót:')].filter(Boolean).join('\n\n') };
    }
    if (now() - clickedAt > WAIT_LIMIT_MS) throw new Error(`Chờ 40 phút chưa thấy file kết quả. Anh xem trang quét trong ${shown} rồi bấm Cập nhật lại.${earlier.length ? `\n\n${sumMessages(earlier, 'Đã nhập file còn sót:')}` : ''}`);
  }
}

// Mở sổ để sửa danh sách CLB (chưa có sổ thì dựng như nút Cập nhật). Trả { book, save(clubs) }.
export async function openClubList({ app, remote }) {
  const { book: text } = await app.readBook();
  const book = text ? parseBook(text) : await seedBook({ app, remote });
  if (text && await fillBareFromScans(book, app)) await app.writeBook(bookText(book));
  return {
    book,
    usedStt: [...new Set([...book.clubs.map(club => club.stt), ...book.posts.map(post => String(post.c || ''))])],
    save: async clubs => { book.clubs = checkClubs(clubs); await app.writeBook(bookText(book)); }
  };
}
