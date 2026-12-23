// Nút "Cập nhật" sự kiện ĐRL trong app Mac (Admin). Anh chốt lại 2026-12-16:
//   1. Lấy file drl-….json mới nhất trong Tải về (tiện ích MyHome xuất). Giờ quét ghi trong file lệch giờ máy
//      quá 1 tiếng (hoặc chưa có file) → mở Cốc Cốc cho tiện ích quét lại, chờ file mới; dưới 1 tiếng → dùng file đó (nhập lại cũng không trùng).
//   2. Script: LƯU MỌI BÀI trong file (cả bài không có key). So trùng bằng tiêu đề rồi nội dung (≥ 80% là trùng, không so link),
//      với mọi bài đã quét + sự kiện đã có. Bài trùng mà đổi ngày/điểm = bài cập nhật.
//   3. Haiku chỉ đọc bài có key ĐRL còn lại (bài mới + bài cập nhật): điền số điểm / tiêu chí / ngày; bài Haiku nói không phải ĐRL thì ghi trạng thái loại.
//   4. So với sự kiện đã có / vừa thêm (nhiều CLB cùng đăng, anh chốt 2026-12-23, crossClubMatch): cùng tên + ngày + điểm + tiêu chí → trùng, bỏ qua.
//      Không chắc (thiếu thông tin, ngày lệch…) → Haiku kiểm từng cặp: co → bỏ qua; khac → lưu; chua_ro / lỗi → lưu, cờ "cần điền" + note "Nghi trùng:" kèm link.
//      Bài cập nhật thành sự kiện mới gắn tag "Cập nhật". Thiếu thông tin → cờ "cần điền" để anh điền tay.
// Nơi lưu (store) truyền vào: { events(): sự kiện đã có, posts(): bài đã quét (bản gọn), save(events), savePosts(posts), markImported(name) }.
import { crossClubMatch, drlEventKey, isoFromVnDate, shortTitle, currentSemesterLabel } from './drl-events.js';
import { hasDrlKey, haikuPrompt, parseHaiku, postTime } from './drl-scan.js';
import { compactPost, matchPost, POST_STATUS } from './drl-dedupe.js';

export const HAIKU = 'claude-haiku-5-5';
export const HAIKU_BATCH = 20;
export const WAIT_LIMIT_MS = 40 * 60 * 1000;
export const WAIT_STEP_MS = 5000;
// File quét cũ hơn 1 tiếng so với giờ máy → quét lại.
export const FRESH_MS = 60 * 60 * 1000;

// File JSON của tiện ích → mọi bài: { club, stt, link, time, text, pinned, hasKey }.
export function filePosts(scan) {
  return (scan?.clubs || []).flatMap(club => (club.posts || [])
    .filter(post => post.link && Number.isFinite(Number(post.time)) && String(post.text || '').trim())
    .map(post => ({ club: club.name || '', stt: String(club.stt || ''), link: post.link, time: Number(post.time), text: String(post.text || ''), pinned: Boolean(post.pinned), hasKey: hasDrlKey(post.text) })));
}
// Chỉ bài có key ĐRL.
export const keyPosts = scan => filePosts(scan).filter(post => post.hasKey);

// "16/12/2026 15:50:12" (giờ Việt Nam) → ms.
const vnMs = text => { const m = String(text || '').match(/^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})(?::(\d{2}))?/); return m ? Date.parse(`${m[3]}-${m[2]}-${m[1]}T${m[4]}:${m[5]}:${m[6] || '00'}+07:00`) : NaN; };
// Giờ quét của file (ms): "Thời gian quét" > "Xong" ở đầu file (tiện ích 1.3.1+); file cũ dùng scannedAt; không có thì giờ sửa file.
export function fileTime(file) {
  try { const scan = JSON.parse(file.content); for (const at of [vnMs(scan?.['Thời gian quét']?.['Xong']), Date.parse(scan?.scannedAt)]) if (Number.isFinite(at)) return at; } catch { /* file hỏng: dùng giờ sửa file */ }
  return Number(file?.modified) || 0;
}

// Sự kiện đã có → bản gọn để so trùng (bài gốc của sự kiện).
const eventAsPost = event => ({ ...compactPost({ stt: event.stt, time: 0, text: event.content || event.title || '' }, event.key), st: POST_STATUS.event, ev: event.key });

// Bước 2 (script): chia bài trong file thành trùng / mới / cập nhật, so với bài đã quét + sự kiện đã có và với bài đứng trước trong file.
export function sortPosts(posts, knownPosts, events) {
  const known = [...knownPosts, ...events.map(eventAsPost)];
  const items = [];
  for (const post of posts) {
    const item = { post, compact: compactPost(post, drlEventKey({ link: post.link })) };
    const match = matchPost(item.compact, known);
    item.kind = match.kind; item.of = match.of || null;
    if (match.kind === 'duplicate') item.compact.st = POST_STATUS.duplicate;
    else if (!post.hasKey) item.compact.st = POST_STATUS.plain;
    known.push(item.compact);
    items.push(item);
  }
  return items;
}

// Bài + kết quả Haiku → sự kiện (cột giống sheet). Ngày lưu dạng yyyy-mm-dd. updateOf: khoá sự kiện gốc khi là bài cập nhật.
export function eventOf(post, filled, scannedIso, updateOf = '') {
  const start = isoFromVnDate(filled.start); const end = isoFromVnDate(filled.end) || start;
  const posted = postTime(post.time);
  return {
    key: drlEventKey({ link: post.link }), club: post.club, stt: post.stt, link: post.link,
    postedAt: isoFromVnDate(posted), postedTime: posted, scannedAt: scannedIso,
    title: shortTitle(post.text), content: post.text, pinned: post.pinned,
    points: filled.points || '', criterion: filled.criterion || '', start, end,
    semester: (start || isoFromVnDate(posted)) ? currentSemesterLabel(start || isoFromVnDate(posted)).split(' ')[0] : '',
    rule: /^-/.test(filled.points || '') ? 'absent' : '',
    needsReview: !filled.ok, note: filled.note || '', updateOf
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

// Haiku kiểm các cặp nghi trùng (bài mới ↔ sự kiện đã có). pairs: [{ event, other }]. Trả [{ same: 'co'|'khac'|'chua_ro', reason }].
const pairSide = item => ({ ten: item.title, clb: item.club, bat_dau: item.start, ket_thuc: item.end, diem: item.points, tieu_chi: item.criterion, noi_dung: String(item.content || '').slice(0, 1500) });
export function samePrompt(pairs) {
  return `Em giúp anh kiểm các cặp bài Facebook của CLB sinh viên HIU. Mỗi cặp gồm "moi" (bài vừa quét) và "da_co" (sự kiện điểm rèn luyện đã lưu, có thể do CLB khác đăng).
Hai bài là cùng một sự kiện khi nói về cùng một hoạt động: cùng chương trình, cùng buổi / đợt, cùng thời gian và nơi tổ chức, dù CLB khác đăng lại hay viết lời khác.
Với MỖI cặp trả 1 object {"i": số thứ tự cặp, "same": "co" khi chắc chắn cùng một hoạt động, "khac" khi là hai hoạt động riêng (khác buổi, khác đợt, khác nội dung), "chua_ro" khi bài chưa đủ thông tin để kết luận, "ly_do": một câu ngắn}.
Trả về DUY NHẤT một mảng JSON.

Các cặp:
${JSON.stringify(pairs.map(({ event, other }, i) => ({ i, moi: pairSide(event), da_co: pairSide(other) })))}`;
}
export function parseSame(text, count) {
  const start = text.indexOf('['); const end = text.lastIndexOf(']');
  let items = [];
  try { items = start >= 0 && end > start ? JSON.parse(text.slice(start, end + 1)) : []; } catch { items = []; }
  return Array.from({ length: count }, (_, i) => {
    const item = (Array.isArray(items) ? items : []).find(entry => Number(entry?.i) === i);
    const same = ['co', 'khac'].includes(item?.same) ? item.same : 'chua_ro';
    return { same, reason: String(item?.ly_do || (item ? '' : 'Haiku chưa đọc được')).trim() };
  });
}
export async function checkSameWithHaiku(pairs, ask, onProgress = () => {}) {
  const out = [];
  for (let start = 0; start < pairs.length; start += HAIKU_BATCH) {
    const batch = pairs.slice(start, start + HAIKU_BATCH);
    onProgress(`Haiku đang kiểm bài nghi trùng: ${Math.min(start + HAIKU_BATCH, pairs.length)}/${pairs.length}`);
    let text = '';
    try { text = await ask(samePrompt(batch)); } catch { text = ''; }
    out.push(...parseSame(text, batch.length));
  }
  return out;
}
// Ghi chú nghi trùng: tên, CLB, link từng sự kiện ứng viên.
export const suspectNote = others => `Nghi trùng: ${others.map(other => [other.title || 'Sự kiện', other.club ? `(${other.club})` : '', other.link || ''].filter(Boolean).join(' ')).join(' · ')}`;

const vnClock = ms => { const iso = new Date(ms + 7 * 3600e3).toISOString(); return `${iso.slice(11, 16)} ${iso.slice(8, 10)}/${iso.slice(5, 7)}`; };
export function importReport({ file, scannedAt = 0, total, duplicate, plain, keyed, updates, saved, updated = 0, review, dropped, merged = 0, haikuSame = 0, suspects = 0 }) {
  return [
    `Đã nhập file: ${file}${scannedAt ? ` (quét lúc ${vnClock(scannedAt)})` : ''}`,
    `Bài trong file: ${total} · đã có: ${duplicate} · mới: ${total - duplicate}`,
    `Bài mới không có key ĐRL (chỉ lưu): ${plain}`,
    `Bài có key ĐRL gửi Haiku: ${keyed}${updates ? ` (có ${updates} bài cập nhật)` : ''}`,
    `Sự kiện ĐRL thêm vào: ${saved}${updated ? ` (${updated} sự kiện cập nhật)` : ''}`,
    `Cần điền: ${review}`,
    ...(dropped ? [`Haiku loại (không phải sự kiện ĐRL): ${dropped}`] : []),
    ...(merged ? [`Trùng sự kiện CLB khác (bỏ qua): ${merged}`] : []),
    ...(haikuSame ? [`Haiku xác nhận trùng: ${haikuSame}`] : []),
    ...(suspects ? [`Nghi trùng, anh cần xem: ${suspects}`] : [])
  ].join('\n');
}

// Nhập 1 file JSON vào nơi lưu.
export async function importScanFile({ file, store, ask, today = new Date(), onProgress = () => {} }) {
  let scan;
  try { scan = JSON.parse(file.content); } catch { throw new Error(`File ${file.name} không đọc được (không phải JSON của tiện ích).`); }
  const todayIso = new Date(today.getTime() + 7 * 3600e3).toISOString().slice(0, 10);
  onProgress('Đang so bài trong file với dữ liệu đã có…');
  const posts = filePosts(scan);
  const [knownPosts, existing] = await Promise.all([store.posts(), store.events()]);
  const items = sortPosts(posts, knownPosts, existing);
  const toHaiku = items.filter(item => item.kind !== 'duplicate' && item.post.hasKey);
  const filled = await fillWithHaiku(toHaiku.map(item => item.post), todayIso, ask, onProgress);
  const seen = [...existing]; const events = []; let merged = 0; let dropped = 0; let haikuSame = 0; let suspects = 0;
  const pending = [];
  const mergeInto = (item, other) => { item.compact.st = POST_STATUS.merged; item.compact.ev = other.key; };
  const keep = (item, event) => { item.compact.st = event.updateOf ? POST_STATUS.update : POST_STATUS.event; item.compact.ev = event.key; events.push(event); seen.push(event); };
  filled.forEach(({ filled: result }, i) => {
    const item = toHaiku[i];
    if (!result.drl) { item.compact.st = POST_STATUS.dropped; dropped += 1; return; }
    const updateOf = item.kind === 'update' ? (item.of?.ev || '') : '';
    const event = eventOf(item.post, result, todayIso, updateOf);
    // Bài cập nhật đã có sự kiện gốc riêng → không so trùng nữa.
    const match = updateOf ? { kind: 'none' } : crossClubMatch(event, seen);
    if (match.kind === 'same') { mergeInto(item, match.of); merged += 1; return; }
    if (match.kind === 'maybe') { pending.push({ item, event, candidates: match.candidates }); return; }
    keep(item, event);
  });
  // Cặp nghi trùng → Haiku kiểm (so với sự kiện đã có trước lần nhập này + bài đã giữ ở trên).
  if (pending.length) {
    const pairs = pending.flatMap(entry => entry.candidates.map(other => ({ event: entry.event, other })));
    const answers = await checkSameWithHaiku(pairs, ask, onProgress);
    let at = 0;
    for (const entry of pending) {
      const verdicts = entry.candidates.map(other => ({ other, ...answers[at++] }));
      const yes = verdicts.find(verdict => verdict.same === 'co');
      if (yes) { mergeInto(entry.item, yes.other); haikuSame += 1; continue; }
      const unsure = verdicts.filter(verdict => verdict.same === 'chua_ro').map(verdict => verdict.other);
      if (unsure.length) {
        const note = [entry.event.note, suspectNote(unsure)].filter(Boolean).join(' · ');
        Object.assign(entry.event, { needsReview: true, note });
        suspects += 1;
      }
      keep(entry.item, entry.event);
    }
  }
  onProgress('Đang lưu…');
  if (events.length) await store.save(events);
  const fresh = items.filter(item => item.kind !== 'duplicate').map(item => item.compact);
  if (fresh.length) await store.savePosts(fresh);
  await store.markImported?.(file.name);
  return {
    events,
    message: importReport({
      file: file.name, scannedAt: fileTime(file), total: items.length, duplicate: items.length - fresh.length,
      plain: items.filter(item => item.kind !== 'duplicate' && !item.post.hasKey).length,
      keyed: toHaiku.length, updates: toHaiku.filter(item => item.kind === 'update').length,
      saved: events.length, updated: events.filter(event => event.updateOf).length,
      review: events.filter(event => event.needsReview).length, dropped, merged, haikuSame, suspects
    })
  };
}

// Toàn bộ nút Cập nhật. app: { latest(): file { name, modified, content } | null, openScanner() }.
export async function updateFromExtension({ app, store, ask, onProgress = () => {}, wait = ms => new Promise(resolve => setTimeout(resolve, ms)), now = () => Date.now() }) {
  onProgress('Đang tìm file quét trong Tải về…');
  let file = await app.latest();
  // File quét chưa quá 1 tiếng → dùng luôn; cũ hơn hoặc chưa có → quét lại.
  if (!file || now() - fileTime(file) > FRESH_MS) {
    const browser = await app.openScanner();
    const startedAt = now();
    for (;;) {
      const seconds = Math.round((now() - startedAt) / 1000);
      onProgress(`File quét gần nhất đã cũ hơn 1 tiếng. Đã mở ${browser === 'CocCoc' ? 'Cốc Cốc' : browser}, tiện ích MyHome đang quét (5 bài · An toàn · tất cả CLB).\nĐang chờ file kết quả: ${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`);
      await wait(WAIT_STEP_MS);
      file = await app.latest();
      // File mới: quét bắt đầu sau khi mở Cốc Cốc (cho lệch 2 phút).
      if (file && fileTime(file) >= startedAt - 2 * 60 * 1000) break;
      if (now() - startedAt > WAIT_LIMIT_MS) throw new Error('Chờ 40 phút chưa thấy file kết quả. Anh xem trang quét trong Cốc Cốc rồi bấm Cập nhật lại.');
    }
  }
  return importScanFile({ file, store, ask, onProgress });
}
