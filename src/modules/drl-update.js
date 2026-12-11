// Nút "Cập nhật" sự kiện ĐRL (Admin, chỉ app Mac):
//   1. Đọc tab "Danh sách CLB" + "Dữ liệu script" (CSV công khai) → bài đã có, mốc quét.
//   2. Mở từng fanpage trong cửa sổ Facebook riêng của app (đăng nhập 1 lần), chạy script đọc dữ liệu bài
//      (không tốn token), lọc bài mới có nhắc ĐRL. Reel mở riêng để đọc đúng chữ.
//   3. Chỉ các bài mới đó gửi Claude (Sonnet, claude -p trên Mac) điền 10 cột rồi ghi tiếp vào sheet.
// Cách đọc giống skill quet-drl-clb; script trả kết quả bằng cách chuyển tới https://myhome-drl.invalid/r?d=… (Rust chặn lại).
import { DRL_CLUB_SHEET, DRL_DATA_SHEET, isRepost, isoFromVnDate, parseCsv, rowsToEvents, sheetCsvUrl, shortTitle } from './drl-events.js';
import { drlAppendRows, drlScanPage, lessonClaude } from './tauri-app.js';

const FIRST_DAY = '2026-11-01';
const RESULT_URL = 'https://myhome-drl.invalid/r?d=';

async function sheetRows(name) {
  const response = await fetch(sheetCsvUrl(name), { cache: 'no-store' });
  const text = response.ok ? await response.text() : '';
  if (!response.ok || /^\s*</.test(text)) throw new Error(`Chưa đọc được tab "${name}" của sheet.`);
  return parseCsv(text);
}

// Khoá bài đã có: 8 kí tự sau "pfbid", hoặc dãy số id (reel, video, permalink).
export function knownKey(link) {
  const pfbid = String(link || '').match(/pfbid([0-9A-Za-z]{8})/);
  if (pfbid) return pfbid[1];
  const id = String(link || '').match(/(?:reel|videos|posts|story_fbid=)\/?(\d{6,})/);
  return id ? id[1] : '';
}
const addDays = (iso, days) => { const date = new Date(`${iso}T00:00:00Z`); date.setUTCDate(date.getUTCDate() + days); return date.toISOString().slice(0, 10); };

export function scanPlan(dataRows, today = new Date()) {
  const [header = [], ...body] = dataRows;
  const col = name => header.findIndex(cell => cell.trim() === name);
  const link = col('Link bài'); const content = col('Nội dung'); const scanned = col('Ngày quét');
  const known = [...new Set(body.map(row => knownKey(row[link])).filter(Boolean))];
  const skip = [...new Set(body.map(row => shortTitle(row[content] || '', 40)).filter(title => title.length >= 12).map(title => title.slice(0, 28).toLowerCase()))];
  const last = body.map(row => isoFromVnDate(row[scanned])).filter(Boolean).sort().pop();
  const since = last ? [addDays(last, -3), FIRST_DAY].sort().pop() : FIRST_DAY;
  return { known, skip, since, today: today.toISOString().slice(0, 10) };
}

// Script quét một fanpage (giống skill), trả { n, oldest, login, blocked, drl:[{ u, d, m }] }.
export function pageScript({ known, skip, since }) {
  return `(async () => {
const done = out => { location.href = ${JSON.stringify(RESULT_URL)} + encodeURIComponent(JSON.stringify(out)); };
try {
const KNOWN = ${JSON.stringify(known)}; const SKIP = ${JSON.stringify(skip)}; const since = Date.parse(${JSON.stringify(since)});
if (/checkpoint/.test(location.pathname) || /tạm thời bị chặn|temporarily blocked/i.test(document.body.innerText.slice(0, 4000))) return done({ blocked: true });
window.__cap = [];
{ const o = XMLHttpRequest.prototype.open, sd = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (m, u) { this.__u = u; return o.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function () { this.addEventListener('load', () => { if (/graphql/.test(this.__u)) window.__cap.push(this.responseText); }); return sd.apply(this, arguments); }; }
const clean = u => { if (/permalink\\.php|story\\.php/.test(u)) { const q = new URL(u).searchParams; return 'https://www.facebook.com/permalink.php?story_fbid=' + q.get('story_fbid') + '&id=' + q.get('id'); } return u.split('?')[0]; };
const parse = () => { const chunks = [];
  for (const s of [...document.querySelectorAll('script[type="application/json"]')].map(x => x.textContent).concat(window.__cap)) { for (const line of s.split('\\n')) { if (!line.trim()) continue; try { chunks.push(JSON.parse(line.replace(/^for \\(;;\\);/, ''))); } catch (e) {} } }
  function find(o, pred, d = 0) { if (!o || typeof o !== 'object' || d > 50) return; if (pred(o)) return o; for (const k in o) { const r = find(o[k], pred, d + 1); if (r !== undefined) return r; } }
  function findAll(o, pred, out, d = 0) { if (!o || typeof o !== 'object' || d > 50) return out; if (pred(o)) out.push(o); for (const k in o) findAll(o[k], pred, out, d + 1); return out; }
  const posts = {}; const re = /facebook\\.com\\/([^\\/]+\\/(posts|videos)\\/|permalink\\.php|story\\.php|reel\\/)/;
  function walk(o, st, d = 0) { if (!o || typeof o !== 'object' || d > 70) return; const isS = o.__typename === 'Story';
    if (isS && typeof o.url === 'string' && re.test(o.url) && !o.url.includes('comment_id')) { const root = st[0] || o; const u = clean(o.url); const ct = find(root, x => typeof x.creation_time === 'number'); const ms = [...new Set(findAll(root, x => x.message && typeof x.message.text === 'string' && x.message.text.length > 20, []).map(x => x.message.text))].join('\\n'); const p = posts[u] || (posts[u] = {}); if (ct && !p.t) p.t = ct.creation_time; if (ms.length > (p.m || '').length) p.m = ms; }
    if (isS) st.push(o); for (const k in o) walk(o[k], st, d + 1); if (isS) st.pop(); }
  chunks.forEach(c => walk(c, [])); return posts; };
await new Promise(r => setTimeout(r, 1500));
let posts = {};
for (let i = 0; i < 20; i++) { window.scrollTo(0, document.body.scrollHeight); await new Promise(r => setTimeout(r, 1300)); posts = parse(); const ts = Object.values(posts).map(p => p.t).filter(Boolean); if (ts.length > 3 && Math.min(...ts) * 1000 < since) break; }
const fd = t => new Date(t * 1000 + 7 * 3600e3).toISOString().slice(0, 10);
const all = Object.entries(posts).filter(([u, p]) => p.t * 1000 >= since);
const ts = Object.values(posts).map(p => p.t).filter(Boolean);
const D = /[đĐ][rR][lL]|\\bDRL\\b|[đĐ]i[ểỂ]m r[èÈ]n luy[ệỆ]n|Đ\\s?I\\s?Ể\\s?M\\s?R\\s?È\\s?N|\\bTC\\s?0?\\d\\b|ti[êÊ]u ch[íÍ]\\s?0?\\d/i;
const login = !ts.length && Boolean(document.querySelector('input[name="email"], input[name="pass"]'));
done({ n: all.length, oldest: ts.length ? fd(Math.min(...ts)) : null, login, drl: all.filter(([u, p]) => D.test(p.m || '') && !KNOWN.some(k => u.includes(k)) && !SKIP.some(s => p.m.slice(0, 400).toLowerCase().includes(s))).map(([u, p]) => ({ u, d: fd(p.t), m: p.m.slice(0, 2500) })) });
} catch (error) { done({ error: String(error && error.message || error) }); }
})();`;
}

// Mở riêng 1 bài (reel): lấy đoạn chữ dài nhất có nhắc ĐRL.
export const postScript = () => `(async () => {
const done = out => { location.href = ${JSON.stringify(RESULT_URL)} + encodeURIComponent(JSON.stringify(out)); };
try {
await new Promise(r => setTimeout(r, 2500));
const texts = new Set();
for (const s of document.querySelectorAll('script[type="application/json"]')) { const m = s.textContent.match(/"text":"((?:[^"\\\\]|\\\\.){40,})"/g) || []; m.forEach(x => { try { texts.add(JSON.parse('{' + x + '}').text); } catch (e) {} }); }
const t = [...texts].sort((a, b) => b.length - a.length).find(x => /[đĐ][rR][lL]|[đĐ]i[ểỂ]m r[èÈ]n|Quyền lợi|QUYỀN LỢI/.test(x)) || '';
done({ m: t.slice(0, 2500) });
} catch (error) { done({ error: String(error && error.message || error) }); }
})();`;

const vnDate = iso => { const [y, m, d] = String(iso).split('-'); return `${d}/${m}/${y}`; };

export function claudePrompt(posts, todayIso, known = []) {
  return `Em là trợ lí điền bảng sự kiện điểm rèn luyện (ĐRL) của sinh viên HIU. Hôm nay là ${vnDate(todayIso)}.
Dưới đây là các bài Facebook mới (JSON: club, link, posted, text). Với mỗi bài thật sự cho điểm rèn luyện khi tham gia một hoạt động (hoặc cảnh báo trừ điểm), tạo một dòng 10 ô theo thứ tự:
Ngày quét · CLB · Link bài · Ngày đăng · Nội dung · Số điểm · Tiêu chí · Bắt đầu · Kết thúc · Học kì
- Ngày viết dd/mm/yyyy. Ngày quét = ${vnDate(todayIso)}. Ngày đăng = posted.
- Nội dung: 1–3 câu: TÊN SỰ KIỆN viết như bài, việc phải làm, thời gian, địa điểm, quyền lợi ĐRL, link đăng ký nếu có.
- Số điểm: chỉ con số (vd 3; trừ điểm ghi -5; nhiều mức thì ghi mức cao nhất và nói rõ trong Nội dung). Tiêu chí: TC1…TC5.
- Bắt đầu / Kết thúc: ngày diễn ra hoặc hạn tham gia; tin hoặc sự kiện 1 ngày thì Bắt đầu = Kết thúc.
- Học kì: theo bài ghi (HKI, HKII, HKIII); bài không ghi thì theo ngày diễn ra: đến 03/12/2026 là HKI, từ 04/12/2026 là HKII.
- Bỏ bài chỉ nhắc ĐRL chung chung, tổng kết, không có hoạt động mới để lấy điểm. Nhiều bài cùng một sự kiện thì gộp 1 dòng, giữ link bài của trang tổ chức.
- Bài đăng lại / nhắc lại một sự kiện đã có trong bảng (danh sách bên dưới: tên, bắt đầu, kết thúc, số điểm, tiêu chí) thì BỎ, không tạo dòng.
Trả về DUY NHẤT một mảng JSON các dòng (mỗi dòng là mảng 10 chuỗi), không thêm chữ nào khác. Không có bài nào đạt thì trả [].

Sự kiện đã có trong bảng:
${JSON.stringify(known)}

Bài mới:
${JSON.stringify(posts)}`;
}

// Bỏ dòng mới là bài đăng lại của sự kiện đã có (hoặc của dòng mới đứng trước nó).
export const ROW_HEADER = ['Ngày quét', 'CLB', 'Link bài', 'Ngày đăng', 'Nội dung', 'Số điểm', 'Tiêu chí', 'Bắt đầu', 'Kết thúc', 'Học kì'];
export function dropReposts(rows, existing) {
  const seen = [...existing]; const kept = [];
  for (const row of rows) {
    const [event] = rowsToEvents([ROW_HEADER, row]);
    if (isRepost(event, seen)) continue;
    kept.push(row); seen.push(event);
  }
  return { rows: kept, skipped: rows.length - kept.length };
}

export function parseClaudeRows(text) {
  const start = text.indexOf('['); const end = text.lastIndexOf(']');
  if (start < 0 || end < start) throw new Error('Claude không trả danh sách sự kiện.');
  const rows = JSON.parse(text.slice(start, end + 1));
  return (Array.isArray(rows) ? rows : []).filter(row => Array.isArray(row) && row.length >= 9 && /^https?:\/\//.test(String(row[2] || '')))
    .map(row => Array.from({ length: 10 }, (_, index) => String(row[index] ?? '').trim()));
}

// Dòng tiến trình khi quét: số trang + thời gian đã chạy mm:ss + số bài mới nhắc ĐRL (không ghi tên CLB).
export function scanProgress(done, total, elapsedMs, found = 0) {
  const seconds = Math.floor(elapsedMs / 1000);
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0'); const ss = String(seconds % 60).padStart(2, '0');
  return `Đang quét: ${done}/${total} CLB\nThời gian: ${mm}:${ss}\nBài mới: ${found}`;
}

export async function runDrlUpdate({ onProgress = () => {} } = {}) {
  onProgress('Đang đọc danh sách CLB và dữ liệu đã có…');
  const [clubRows, dataRows] = await Promise.all([sheetRows(DRL_CLUB_SHEET), sheetRows(DRL_DATA_SHEET)]);
  const [clubHeader = [], ...clubBody] = clubRows;
  const nameCol = clubHeader.findIndex(cell => cell.trim() === 'Tên trang'); const linkCol = clubHeader.findIndex(cell => cell.trim() === 'Link'); const stateCol = clubHeader.findIndex(cell => cell.trim() === 'Trạng thái');
  const clubs = clubBody.filter(row => /^https:\/\/(www\.)?facebook\.com\//.test(row[linkCol] || '') && (stateCol < 0 || /hoạt động/i.test(row[stateCol] || 'hoạt động')))
    .map(row => ({ name: row[nameCol] || row[linkCol], url: row[linkCol] }));
  const plan = scanPlan(dataRows);
  const found = []; const failed = [];
  // Đồng hồ chạy từng giây trong lúc quét các trang.
  const startedAt = Date.now(); let current = 0;
  const tick = () => onProgress(scanProgress(current, clubs.length, Date.now() - startedAt, found.length));
  const clock = setInterval(tick, 1000);
  try {
    for (const [index, club] of clubs.entries()) {
      // Nghỉ ngẫu nhiên 0–5 giây trước khi mở trang kế (trang đầu mở ngay).
      if (index) await new Promise(resolve => setTimeout(resolve, Math.random() * 5000));
      current = index + 1; tick();
      let result;
      try { result = JSON.parse(await drlScanPage(club.url, pageScript(plan))); } catch { failed.push(club.name); continue; }
      if (result.blocked) throw new Error(`Facebook báo tạm chặn ở trang ${club.name}. Em dừng quét; ${found.length} bài mới chưa ghi.`);
      if (result.login) throw new Error('Cần đăng nhập Facebook trong cửa sổ vừa mở, rồi bấm Cập nhật lại.');
      if (result.error) { failed.push(club.name); continue; }
      for (const post of result.drl || []) {
        found.push({ club: club.name, link: post.u, posted: vnDate(post.d), text: post.m });
        const key = knownKey(post.u); if (key) plan.known.push(key);
      }
    }
  } finally { clearInterval(clock); }
  // Reel: chữ trong trang có thể lẫn giữa các reel, mở riêng từng reel để đọc đúng.
  for (const post of found.filter(item => /\/reel\//.test(item.link))) {
    onProgress('Đang đọc lại reel…');
    try { const result = JSON.parse(await drlScanPage(post.link, postScript())); if (result.m) post.text = result.m; } catch { /* giữ chữ đọc từ trang */ }
  }
  const failNote = failed.length ? ` Không đọc được: ${failed.join(', ')}.` : '';
  if (!found.length) return { added: 0, note: failNote.trim(), message: `Đã quét ${clubs.length} trang, không có sự kiện ĐRL mới.${failNote}` };
  onProgress(`Có ${found.length} bài mới nhắc ĐRL, đang nhờ Claude điền bảng…`);
  // Sự kiện đã có (còn trong khoảng quét) đưa cho Claude để bỏ bài đăng lại; code lọc thêm lần nữa trước khi ghi.
  const existing = rowsToEvents(dataRows);
  const known = existing.filter(event => event.end >= plan.since).map(event => [shortTitle(event.content, 60), vnDate(event.start), vnDate(event.end), event.points, event.criterion]);
  const { rows, skipped } = dropReposts(parseClaudeRows(await lessonClaude(claudePrompt(found, plan.today, known), 'claude-sonnet-5-5')), existing);
  if (rows.length) { onProgress('Đang ghi vào sheet…'); await drlAppendRows(rows); }
  const names = rows.map(row => shortTitle(row[4], 50)).join('; ');
  return { added: rows.length, skipped, note: failNote.trim(), message: rows.length ? `Đã thêm ${rows.length} sự kiện: ${names}.${failNote}` : `Đã quét ${clubs.length} trang, ${found.length} bài nhắc ĐRL nhưng không có sự kiện mới.${failNote}` };
}
