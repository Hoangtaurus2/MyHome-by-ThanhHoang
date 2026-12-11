// Nút "Cập nhật" sự kiện ĐRL kiểu mới (Admin, chỉ app Mac). Luật quét ở drl-scan.js.
//   1. Đọc "Danh sách CLB" (STT, Tên trang, Link, Trạng thái).
//   2. Mỗi CLB: đọc trang tính của CLB (tên = STT) → bài đã có; mở fanpage, script lấy bài mới (không tốn token).
//      Bài không có key ghi ngay vào trang của CLB; bài có key để dành cho Haiku.
//   3. Haiku điền điểm/tiêu chí/ngày cho bài có key (gộp 20 bài mỗi lần gọi). Thiếu thông tin → cột Cờ "Cần xem lại".
//   4. Ghi bài có key vào trang của CLB; sự kiện ĐRL đủ thông tin ghi thêm vào trang tổng cho lịch trên web.
import { DRL_CLUB_SHEET, parseCsv, rowsToEvents, sheetCsvUrl } from './drl-events.js';
import { CLUB_COLUMNS, clubPageScript, clubRow, doneReport, hasDrlKey, haikuPrompt, knownPosts, parseHaiku, postTime, scanningReport, WEAK_IN_A_ROW, weakPage } from './drl-scan.js';
import { dropReposts, postScript, ROW_HEADER } from './drl-update.js';
import { drlScanPage, drlWriteTab, lessonClaude } from './tauri-app.js';

export const DRL_EVENT_TAB = 'Sự kiện ĐRL';
const HAIKU = 'claude-haiku-5-5';
// Anh chốt 2026-12-11: trước mắt chỉ dùng script, bài có key gắn cờ "Có key ĐRL" để anh xem; chưa gọi Haiku.
const USE_HAIKU = false;
const KEY_FLAG = { drl: false, ok: true, flag: 'Có key ĐRL' };
const HAIKU_BATCH = 20;

async function sheetRows(name) {
  const response = await fetch(sheetCsvUrl(name), { cache: 'no-store' });
  const text = response.ok ? await response.text() : '';
  if (!response.ok || /^\s*</.test(text)) throw new Error(`Chưa đọc được trang "${name}" của sheet.`);
  return parseCsv(text);
}
// Trang của CLB chưa có thì Google trả trang đầu tiên của file: chỉ nhận khi đúng hàng tiêu đề của data CLB.
async function clubRows(tab) {
  try { const rows = await sheetRows(tab); return rows[0]?.join('|') === CLUB_COLUMNS.join('|') ? rows : [CLUB_COLUMNS]; } catch { return [CLUB_COLUMNS]; }
}
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

export async function runDrlScan({ onProgress = () => {}, today = new Date() } = {}) {
  const todayIso = new Date(today.getTime() + 7 * 3600e3).toISOString().slice(0, 10);
  onProgress('Đang đọc danh sách CLB…');
  const [header = [], ...body] = await sheetRows(DRL_CLUB_SHEET);
  const col = name => header.findIndex(cell => cell.trim() === name);
  const [sttCol, nameCol, linkCol, stateCol] = ['STT', 'Tên trang', 'Link', 'Trạng thái'].map(col);
  const clubs = body.filter(row => String(row[sttCol] || '').trim() && /^https:\/\/(www\.)?facebook\.com\//.test(row[linkCol] || '') && (stateCol < 0 || /hoạt động/i.test(row[stateCol] || 'hoạt động')))
    .map(row => ({ tab: String(row[sttCol]).trim(), name: row[nameCol] || row[linkCol], url: row[linkCol] }));

  const startedAt = Date.now(); let current = 0; let fresh = 0; let scanned = 0;
  const tick = () => onProgress(scanningReport(current, clubs.length, Date.now() - startedAt, fresh));
  const clock = setInterval(tick, 1000);
  const pending = []; const failed = []; let weak = 0; let stoppedAt = 0;
  try {
    for (const [index, club] of clubs.entries()) {
      // Nghỉ ngẫu nhiên 0–5 giây trước khi mở trang kế (trang đầu mở ngay).
      if (index) await wait(Math.random() * 5000);
      current = index + 1; tick();
      let result;
      try { result = JSON.parse(await drlScanPage(club.url, clubPageScript(knownPosts(await clubRows(club.tab))))); } catch { result = null; }
      // Facebook hạn chế (2 trang liên tiếp không đọc được / chỉ ra ≤ 1 bài): dừng ngay, báo anh, không chờ tiếp.
      if (weakPage(result)) { weak += 1; if (weak >= WEAK_IN_A_ROW) { stoppedAt = current; break; } } else weak = 0;
      if (!result) { failed.push(club.name); continue; }
      if (result.blocked) throw new Error(`Facebook báo tạm chặn ở trang ${club.name}. Em dừng quét, các CLB đã quét xong vẫn được lưu.`);
      if (result.login) throw new Error('Cần đăng nhập Facebook trong cửa sổ vừa mở, rồi bấm Cập nhật lại.');
      if (result.error) { failed.push(club.name); continue; }
      const posts = result.posts || [];
      const plain = posts.filter(post => !hasDrlKey(post.m));
      posts.filter(post => hasDrlKey(post.m)).forEach(post => pending.push({ club, post }));
      // Xong CLB nào ghi ngay bài không có key của CLB đó (bài có key ghi sau khi Haiku điền).
      await drlWriteTab(club.tab, CLUB_COLUMNS, plain.map(post => clubRow(post, todayIso)));
      fresh += posts.length; scanned += 1;
    }
  } finally { clearInterval(clock); }

  // Reel: chữ trong trang có thể lẫn giữa các reel, mở riêng từng reel có key để đọc đúng.
  for (const item of pending.filter(entry => /\/reel\//.test(entry.post.u))) {
    onProgress('Đang đọc lại reel…');
    try { const result = JSON.parse(await drlScanPage(item.post.u, postScript())); if (result.m) item.post.m = result.m; } catch { /* giữ chữ đọc từ trang */ }
  }

  let drl = 0; let review = 0;
  const eventRows = [];
  if (!USE_HAIKU) pending.forEach(item => { item.filled = KEY_FLAG; });
  for (let start = 0; USE_HAIKU && start < pending.length; start += HAIKU_BATCH) {
    const batch = pending.slice(start, start + HAIKU_BATCH);
    onProgress(`Haiku đang đọc bài có điểm rèn luyện: ${Math.min(start + HAIKU_BATCH, pending.length)}/${pending.length}`);
    let text = '';
    try { text = await lessonClaude(haikuPrompt(batch.map(item => item.post), todayIso), HAIKU); } catch { text = ''; }
    const filled = parseHaiku(text, batch.length);
    batch.forEach((item, i) => { item.filled = filled[i]; });
  }
  const byClub = new Map();
  for (const item of pending) {
    const row = clubRow(item.post, todayIso, item.filled);
    if (!byClub.has(item.club.tab)) byClub.set(item.club.tab, []);
    byClub.get(item.club.tab).push(row);
    if (!USE_HAIKU) { drl += 1; review += 1; continue; }
    if (!item.filled.ok) review += 1;
    else if (item.filled.drl) {
      drl += 1;
      // Trang tổng (lịch trên web) giữ cột cũ: Ngày quét · CLB · Link bài · Ngày đăng · Nội dung · Số điểm · Tiêu chí · Bắt đầu · Kết thúc · Học kì.
      eventRows.push([row[0], item.club.name, item.post.u, postTime(item.post.t).slice(0, 10), item.post.m || '', row[4], row[5], row[2], row[3], row[6]]);
    }
  }
  onProgress('Đang ghi vào sheet…');
  for (const [tab, rows] of byClub) await drlWriteTab(tab, CLUB_COLUMNS, rows);
  let skipped = 0;
  if (eventRows.length) {
    let existing = [];
    try { const rows = await sheetRows(DRL_EVENT_TAB); if (rows[0]?.join('|') === ROW_HEADER.join('|')) existing = rowsToEvents(rows); } catch { existing = []; }
    const kept = dropReposts(eventRows, existing); skipped = kept.skipped;
    await drlWriteTab(DRL_EVENT_TAB, ROW_HEADER, kept.rows);
    drl = kept.rows.length;
  }
  return {
    added: drl, skipped, failed,
    message: doneReport({ clubs: scanned, total: clubs.length, elapsedMs: Date.now() - startedAt, fresh, drl, review, keyed: USE_HAIKU ? null : pending.length, stoppedAt })
  };
}
