// Trang "Lấy bài viết mới" (menu MyHome › Lấy bài viết mới): trung tâm điều khiển quét.
//   Quét      : mở lần lượt link từng CLB trong MỘT cửa sổ Facebook riêng (đăng nhập Facebook thật của trình duyệt),
//               chạy scanClubPage trong trang (world MAIN), lấy N bài đầu (cả bài ghim) theo cài đặt.
//   Quét lại  : chỉ quét các CLB báo lỗi / chưa quét tới, gộp vào lần quét trước.
//   Xuất      : lưu file JSON vào thư mục Tải về để app MyHome xử lý.
//   Nhập sheet: mở web MyHome (?drl-import), web lấy kết quả từ tiện ích, bỏ bài đã có rồi ghi bài mới vào trang của từng CLB.
// Kết quả quét lần gần nhất lưu trong tiện ích (drlScan), mở lại trang vẫn còn.
import { parseCsv, scanClubPage } from './drl-page.js';
import { CLUB_CSV, DEFAULTS, SHEET_URL, clock, clubsFrom, estimateSeconds, exportJson, fileStamp, mergeScan, postsFrom, retryClubs, weakPage } from './drl-core.js';

const HOME = 'https://thanhhoang.web.app';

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
  $('[data-scroll-min]').value = settings.scrollMin;
  $('[data-scroll-max]').value = settings.scrollMax;
  $('[data-gap-min]').value = settings.gapMin;
  $('[data-gap-max]').value = settings.gapMax;
  if (![2, 5, 10].includes(settings.count)) $('[data-n-custom]').value = settings.count;
  paint();
}
const save = () => chrome.storage.local.set({ drlSettings: settings });
function paint() {
  for (const chip of document.querySelectorAll('[data-n]')) chip.classList.toggle('on', Number(chip.dataset.n) === settings.count);
  $('.custom').classList.toggle('on', ![2, 5, 10].includes(settings.count));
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
const numberInput = (selector, key, min, max) => $(selector).addEventListener('input', event => {
  const value = Number(event.target.value);
  if (Number.isFinite(value) && value >= min && value <= max) { settings[key] = value; save(); paint(); }
});
numberInput('[data-scroll-min]', 'scrollMin', 0.3, 10);
numberInput('[data-scroll-max]', 'scrollMax', 0.3, 10);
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
  // Kết quả lần quét trước (nếu có): hiện lại trạng thái từng CLB.
  const { drlScan } = await chrome.storage.local.get('drlScan');
  if (drlScan?.clubs?.length) { lastScan = drlScan; drlScan.clubs.forEach(item => { const index = clubs.findIndex(club => club.stt === item.stt); if (index >= 0) setStatus(index, clubStatus(item)); }); report(drlScan); }
  buttons();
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
  const options = { max: settings.count, scrollMin: settings.scrollMin * 1000, scrollMax: settings.scrollMax * 1000 };
  const run = chrome.scripting.executeScript({ target: { tabId: scanTabId }, world: 'MAIN', func: scanClubPage, args: [{ links: [], times: [] }, options] });
  const [result] = await Promise.race([run, sleep(90000).then(() => [{ result: { error: 'Trang không trả lời.' } }])]);
  return result?.result || { error: 'Trang không trả kết quả.' };
}

function progress(text, warn = false) { const box = $('[data-progress]'); box.textContent = text; box.classList.toggle('warn', warn); }
const clubStatus = item => item.status === 'error' ? `<span class="st-bad">Lỗi: ${esc(item.error).slice(0, 60)}</span>` : `<span class="st-ok">${item.posts.length} bài${item.posts.some(post => post.hasKey) ? ` · ${item.posts.filter(post => post.hasKey).length} có key ĐRL` : ''}</span>`;
function buttons() {
  $('[data-start]').disabled = running || !clubs.length;
  $('[data-retry]').disabled = running || !lastScan || !retryClubs(lastScan, clubs).length;
  $('[data-export]').disabled = running || !lastScan?.clubs.length;
  $('[data-import]').disabled = running || !lastScan?.clubs.some(club => club.posts.length);
  $('[data-stop]').hidden = !running;
}
function report(scan) {
  const s = scan.summary || {};
  const posts = scan.clubs.reduce((sum, club) => sum + club.posts.length, 0);
  const keyed = scan.clubs.reduce((sum, club) => sum + club.posts.filter(post => post.hasKey).length, 0);
  const errors = scan.clubs.filter(club => club.status === 'error').length;
  progress(`Đã quét: ${scan.clubs.length}/${clubs.length} CLB\nThời gian: ${clock(s.seconds || 0)}\nBài mới: ${posts}\nBài có key ĐRL: ${keyed}${errors ? `\nLỗi: ${errors} CLB (bấm Quét lại)` : ''}${s.note ? `\n${s.note}` : ''}`, Boolean(s.note || errors));
}

// list: các CLB cần quét. retry = true: gộp vào lần quét trước.
async function runScan(list, retry = false) {
  if (running || !list.length) return;
  running = true; stopAsked = false; buttons();
  list.forEach(club => setStatus(clubs.indexOf(club), '<span class="muted">Chờ</span>'));
  const startedAt = Date.now(); const scan = { scannedAt: new Date().toISOString(), options: { ...settings }, clubs: [] };
  let current = 0; let fresh = 0; let weak = 0; let stopNote = '';
  const tick = () => progress(`Đang ${retry ? 'quét lại' : 'quét'}: ${current}/${list.length} CLB\nThời gian: ${clock((Date.now() - startedAt) / 1000)}\nBài mới: ${fresh}`);
  const timer = setInterval(tick, 1000);
  try {
    for (const [order, club] of list.entries()) {
      const index = clubs.indexOf(club);
      if (stopAsked) { stopNote = 'Anh đã bấm Dừng.'; break; }
      if (order) { const gap = settings.gapMin + Math.random() * Math.max(0, settings.gapMax - settings.gapMin); await sleep(gap * 1000); }
      if (stopAsked) { stopNote = 'Anh đã bấm Dừng.'; break; }
      current = order + 1; tick();
      setStatus(index, 'Đang quét…', true);
      let result = null;
      try { result = await scanOne(club.url); } catch (error) { result = { error: String(error?.message || error) }; }
      if (result?.login) { setStatus(index, '<span class="st-bad">Cần đăng nhập Facebook</span>'); stopNote = 'Facebook đòi đăng nhập: anh đăng nhập Facebook trong Cốc Cốc rồi bấm Quét lại.'; break; }
      if (result?.blocked) { setStatus(index, '<span class="st-bad">Facebook tạm chặn</span>'); stopNote = `Facebook báo tạm chặn ở CLB ${club.stt}. Dừng quét, lát nữa bấm Quét lại.`; break; }
      const item = { ...club, status: result?.error ? 'error' : 'ok', error: result?.error || '', posts: postsFrom(result) };
      scan.clubs.push(item);
      fresh += item.posts.length;
      setStatus(index, clubStatus(item));
      // Facebook hạn chế: 2 trang liên tiếp không đọc được / ra quá ít bài → dừng ngay, báo anh.
      if (weakPage(result, settings.count)) { weak += 1; if (weak >= 2) { stopNote = `Facebook đang hạn chế: dừng ở CLB ${club.stt}, lát nữa bấm Quét lại.`; break; } } else weak = 0;
    }
  } finally {
    clearInterval(timer);
    await closeScanWindow();
    running = false;
  }
  const seconds = Math.round((Date.now() - startedAt) / 1000);
  lastScan = retry ? mergeScan(lastScan, scan, clubs) : scan;
  lastScan.summary = { seconds: retry ? (lastScan.summary?.seconds || 0) + seconds : seconds, note: stopNote };
  await chrome.storage.local.set({ drlScan: lastScan });
  report(lastScan);
  buttons();
}

// ---- Xuất: file JSON vào thư mục Tải về (app MyHome xử lý) ----
function exportScan(scan) {
  const url = URL.createObjectURL(new Blob([exportJson(scan)], { type: 'application/json' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: `myhome-drl-${fileStamp(new Date(scan.scannedAt))}.json` });
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// ---- Nhập sheet: web MyHome (tài khoản Admin) lấy kết quả từ tiện ích ('drl-get-scan') rồi ghi vào sheet ----
async function importSheet() {
  await chrome.storage.local.set({ drlScan: lastScan });
  await chrome.tabs.create({ url: `${HOME}/?drl-import=1#living-room` });
  progress(`${$('[data-progress]').textContent}\nĐã mở web MyHome để nhập vào sheet, xem kết quả ở trang đó.`);
}

$('[data-start]').addEventListener('click', () => runScan(clubs));
$('[data-retry]').addEventListener('click', () => runScan(retryClubs(lastScan, clubs), true));
$('[data-export]').addEventListener('click', () => lastScan && exportScan(lastScan));
$('[data-import]').addEventListener('click', () => lastScan && importSheet());
$('[data-stop]').addEventListener('click', () => { stopAsked = true; progress(`${$('[data-progress]').textContent}\nĐang dừng sau trang hiện tại…`); });
window.addEventListener('beforeunload', event => { if (running) { event.preventDefault(); event.returnValue = ''; } });

loadSettings().then(loadClubs);
