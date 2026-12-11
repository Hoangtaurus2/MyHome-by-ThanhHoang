// Trang "Lấy bài viết mới" (menu MyHome › Lấy bài viết mới › Danh sách CLB): trung tâm điều khiển quét.
// Bấm Quét: mở lần lượt link từng CLB trong MỘT cửa sổ Facebook riêng (đăng nhập Facebook thật của trình duyệt),
// chạy scanClubPage trong trang (world MAIN), lấy N bài đầu (cả bài ghim). Xong tự xuất JSON / Excel vào thư mục Tải về.
// Phần xử lý file (ghi sheet, Haiku) do app MyHome làm.
import { parseCsv, scanClubPage } from './drl-page.js';
import { CLUB_CSV, DEFAULTS, SHEET_URL, clock, clubsFrom, estimateSeconds, exportJson, exportRows, fileStamp, postsFrom, weakPage } from './drl-core.js';
import { xlsx } from './xlsx.js';

const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let settings = { ...DEFAULTS };
let clubs = [];
let running = false; let stopAsked = false; let lastScan = null;

$('[data-sheet]').href = SHEET_URL;

// ---- Tuỳ chọn (lưu trong tiện ích) ----
async function loadSettings() {
  const { drlSettings } = await chrome.storage.local.get('drlSettings');
  settings = { ...DEFAULTS, ...(drlSettings || {}) };
  $('[data-scroll]').value = settings.scrollSec;
  $('[data-gap-min]').value = settings.gapMin;
  $('[data-gap-max]').value = settings.gapMax;
  if (![2, 5, 10].includes(settings.count)) $('[data-n-custom]').value = settings.count;
  paint();
}
const save = () => chrome.storage.local.set({ drlSettings: settings });
function paint() {
  for (const chip of document.querySelectorAll('[data-n]')) chip.classList.toggle('on', Number(chip.dataset.n) === settings.count);
  $('.custom').classList.toggle('on', ![2, 5, 10].includes(settings.count));
  for (const chip of document.querySelectorAll('[data-format]')) chip.classList.toggle('on', chip.dataset.format === settings.format);
  const total = estimateSeconds(settings, clubs.length || 37);
  $('[data-estimate]').textContent = `Thời gian ước tính: khoảng ${clock(total)} cho ${clubs.length || 37} CLB (${settings.count} bài mỗi CLB).`;
}
$('[data-count]').addEventListener('click', event => {
  const chip = event.target.closest('[data-n]'); if (!chip) return;
  settings.count = Number(chip.dataset.n); $('[data-n-custom]').value = ''; save(); paint();
});
$('[data-n-custom]').addEventListener('input', event => {
  const n = Math.round(Number(event.target.value));
  if (n >= 1 && n <= 100) { settings.count = n; save(); paint(); }
});
$('[data-export]').addEventListener('click', event => {
  const chip = event.target.closest('[data-format]'); if (!chip) return;
  settings.format = chip.dataset.format; save(); paint();
});
const numberInput = (selector, key, min, max) => $(selector).addEventListener('input', event => {
  const value = Number(event.target.value);
  if (Number.isFinite(value) && value >= min && value <= max) { settings[key] = value; save(); paint(); }
});
numberInput('[data-scroll]', 'scrollSec', 0.3, 10);
numberInput('[data-gap-min]', 'gapMin', 0, 120);
numberInput('[data-gap-max]', 'gapMax', 0, 120);

// ---- Danh sách CLB ----
function setStatus(index, html, active = false) {
  const row = document.querySelector(`[data-club="${index}"]`); if (!row) return;
  row.classList.toggle('running', active);
  row.lastElementChild.innerHTML = html;
}
async function loadClubs() {
  try {
    const response = await fetch(CLUB_CSV, { cache: 'no-store' });
    clubs = clubsFrom(parseCsv(await response.text()));
  } catch { clubs = []; }
  $('[data-club-count]').textContent = clubs.length ? `· ${clubs.length} trang` : '';
  $('[data-clubs]').innerHTML = clubs.length
    ? clubs.map((club, index) => `<tr data-club="${index}"><td>${esc(club.stt)}</td><td><a href="${esc(club.url)}" target="_blank" rel="noopener">${esc(club.name)}</a></td><td class="muted">Chờ</td></tr>`).join('')
    : '<tr><td colspan="3" class="st-bad">Chưa đọc được trang "Danh sách CLB" của sheet ĐRL.</td></tr>';
  paint();
}

// ---- Quét ----
let scanTabId = null;
async function openScanWindow() {
  const win = await chrome.windows.create({ url: 'about:blank', focused: false, width: 1000, height: 820 });
  scanTabId = win.tabs[0].id;
}
async function closeScanWindow() {
  if (!scanTabId) return;
  const tab = await chrome.tabs.get(scanTabId).catch(() => null);
  if (tab) await chrome.windows.remove(tab.windowId).catch(() => {});
  scanTabId = null;
}
function loaded(tabId) {
  return new Promise(resolve => {
    const done = () => { clearTimeout(timer); chrome.tabs.onUpdated.removeListener(listen); resolve(); };
    const listen = (id, info) => { if (id === tabId && info.status === 'complete') done(); };
    const timer = setTimeout(done, 20000);
    chrome.tabs.onUpdated.addListener(listen);
  });
}
async function scanOne(url) {
  if (!scanTabId || !(await chrome.tabs.get(scanTabId).catch(() => null))) await openScanWindow();
  const wait = loaded(scanTabId);
  await chrome.tabs.update(scanTabId, { url });
  await wait;
  await sleep(2500);
  // Quá 90 giây coi như trang không trả lời.
  const run = chrome.scripting.executeScript({ target: { tabId: scanTabId }, world: 'MAIN', func: scanClubPage, args: [{ links: [], times: [] }, { max: settings.count, scrollMs: settings.scrollSec * 1000 }] });
  const [result] = await Promise.race([run, sleep(90000).then(() => [{ result: { error: 'Trang không trả lời.' } }])]);
  return result?.result || { error: 'Trang không trả kết quả.' };
}

function progress(text, warn = false) { const box = $('[data-progress]'); box.textContent = text; box.classList.toggle('warn', warn); }

async function startScan() {
  if (running || !clubs.length) return;
  running = true; stopAsked = false;
  $('[data-start]').disabled = true; $('[data-stop]').hidden = false; $('[data-export-now]').disabled = true;
  clubs.forEach((_, index) => setStatus(index, '<span class="muted">Chờ</span>'));
  const startedAt = Date.now(); const scan = { scannedAt: new Date().toISOString(), options: { ...settings }, clubs: [] };
  let current = 0; let fresh = 0; let weak = 0; let stopNote = '';
  const tick = () => progress(`Đang quét: ${current}/${clubs.length} CLB\nThời gian: ${clock((Date.now() - startedAt) / 1000)}\nBài mới: ${fresh}`);
  const timer = setInterval(tick, 1000);
  try {
    for (const [index, club] of clubs.entries()) {
      if (stopAsked) { stopNote = 'Anh đã bấm Dừng.'; break; }
      if (index) { const gap = settings.gapMin + Math.random() * Math.max(0, settings.gapMax - settings.gapMin); await sleep(gap * 1000); }
      if (stopAsked) { stopNote = 'Anh đã bấm Dừng.'; break; }
      current = index + 1; tick();
      setStatus(index, 'Đang quét…', true);
      let result = null;
      try { result = await scanOne(club.url); } catch (error) { result = { error: String(error?.message || error) }; }
      if (result?.login) { setStatus(index, '<span class="st-bad">Cần đăng nhập Facebook</span>'); stopNote = 'Facebook đòi đăng nhập: anh đăng nhập Facebook trong Cốc Cốc rồi bấm Quét lại.'; break; }
      if (result?.blocked) { setStatus(index, '<span class="st-bad">Facebook tạm chặn</span>'); stopNote = `Facebook báo tạm chặn ở CLB ${club.stt}. Dừng quét.`; break; }
      const posts = postsFrom(result);
      scan.clubs.push({ ...club, status: result?.error ? 'error' : 'ok', error: result?.error || '', posts });
      fresh += posts.length;
      const keyed = posts.filter(post => post.hasKey).length;
      setStatus(index, result?.error ? `<span class="st-bad">Lỗi: ${esc(result.error).slice(0, 60)}</span>` : `<span class="st-ok">${posts.length} bài${keyed ? ` · ${keyed} có key ĐRL` : ''}</span>`);
      // Facebook hạn chế: 2 trang liên tiếp không đọc được / ra quá ít bài → dừng ngay, báo anh.
      if (weakPage(result, settings.count)) { weak += 1; if (weak >= 2) { stopNote = `Facebook đang hạn chế: dừng ở CLB ${club.stt}, quét lại sau.`; break; } } else weak = 0;
    }
  } finally {
    clearInterval(timer);
    await closeScanWindow();
    running = false;
    $('[data-start]').disabled = false; $('[data-stop]').hidden = true;
  }
  const keyed = scan.clubs.reduce((sum, club) => sum + club.posts.filter(post => post.hasKey).length, 0);
  const errors = scan.clubs.filter(club => club.status === 'error').length;
  scan.summary = { clubs: scan.clubs.length, total: clubs.length, posts: fresh, keyed, errors, seconds: Math.round((Date.now() - startedAt) / 1000), note: stopNote };
  lastScan = scan;
  progress(`Đã quét: ${scan.clubs.length}/${clubs.length} CLB\nThời gian: ${clock(scan.summary.seconds)}\nBài mới: ${fresh}\nBài có key ĐRL: ${keyed}${errors ? `\nKhông đọc được: ${errors} CLB` : ''}${stopNote ? `\n${stopNote}` : ''}`, Boolean(stopNote));
  if (scan.clubs.length) { exportScan(scan); $('[data-export-now]').disabled = false; }
}

// ---- Xuất file vào thư mục Tải về ----
function download(name, blob) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
function exportScan(scan) {
  const name = `myhome-drl-${fileStamp(new Date(scan.scannedAt))}`;
  if (settings.format === 'json' || settings.format === 'both') download(`${name}.json`, new Blob([exportJson(scan)], { type: 'application/json' }));
  if (settings.format === 'xlsx' || settings.format === 'both') download(`${name}.xlsx`, new Blob([xlsx(exportRows(scan))], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
}

$('[data-start]').addEventListener('click', () => startScan());
$('[data-stop]').addEventListener('click', () => { stopAsked = true; progress(`${$('[data-progress]').textContent}\nĐang dừng sau trang hiện tại…`); });
$('[data-export-now]').addEventListener('click', () => lastScan && exportScan(lastScan));
window.addEventListener('beforeunload', event => { if (running) { event.preventDefault(); event.returnValue = ''; } });

loadSettings().then(loadClubs);
