// Trang "Lấy bài viết mới" (menu MyHome › Lấy bài viết mới): trung tâm điều khiển quét.
//   Quét      : mở lần lượt link từng CLB trong MỘT cửa sổ Facebook riêng (đăng nhập Facebook thật của trình duyệt),
//               chạy scanClubPage trong trang (world MAIN). Mặc định "Tới 2 bài cũ" (dừng khi gặp 2 bài cũ liên tiếp, tối đa 20),
//               hoặc N bài đầu (cả bài ghim). Xong tự xuất JSON vào Tải về và báo bằng thông báo của máy.
//   Quét lại  : chỉ quét các CLB báo lỗi / chưa quét tới, gộp vào lần quét trước.
//   Xuất      : lưu file JSON vào thư mục Tải về để app MyHome xử lý (quét xong cũng tự xuất).
//   drl.html?auto=1 (app mở): tự quét tất cả CLB · An toàn. Có &known= (giờ đăng các bài app đã lưu của từng CLB)
//               thì quét tới khi gặp 2 bài cũ liên tiếp (không tính bài ghim), tối đa 20 bài mỗi CLB; không có thì N bài như cài đặt.
// Kết quả quét lần gần nhất lưu trong tiện ích (drlScan), mở lại trang vẫn còn.
import { parseCsv, postTime, scanClubPage } from './drl-page.js';
import { CLUB_CSV, DEFAULTS, KNOWN_MAX, UNTIL_OLD, mergeKnown, rememberKnown, SHEET_URL, SPEEDS, speedOf, clock, clubsFrom, decodeKnown, estimateSeconds, exportJson, fileName, lastScanReport, mergeScan, postsFrom, retryClubs, weakPage } from './drl-core.js';

const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let settings = { ...DEFAULTS };
let clubs = [];
let skip = new Set(); // STT các CLB anh bỏ tick (không quét)
const picked = () => clubs.filter(club => !skip.has(club.stt));
let running = false; let stopAsked = false; let lastScan = null;
let appKnown = null; // { STT: [giờ đăng (giây)] } app gửi qua ?known=
let knownByClub = null; // bài đã biết của lần quét đang chạy: appKnown + tiện ích nhớ (drlKnown); null = quét N bài
const untilOld = () => settings.count === UNTIL_OLD;

$('[data-sheet]').href = SHEET_URL;

// ---- Tuỳ chọn (lưu trong tiện ích) ----
async function loadSettings() {
  const { drlSettings2 } = await chrome.storage.local.get('drlSettings2');
  // Mỗi lần mở trang: số bài về mặc định "Tới 2 bài cũ" (anh chốt 2026-12-23), tốc độ giữ như lần trước.
  settings = { ...DEFAULTS, ...(drlSettings2 || {}), count: DEFAULTS.count };
  fillDelays();
  if (![UNTIL_OLD, 2, 5, 10].includes(settings.count)) $('[data-n-custom]').value = settings.count;
  paint();
}
const save = () => chrome.storage.local.set({ drlSettings2: settings });
function fillDelays() {
  $('[data-scroll-min]').value = settings.scrollMin;
  $('[data-scroll-max]').value = settings.scrollMax;
  $('[data-gap-min]').value = settings.gapMin;
  $('[data-gap-max]').value = settings.gapMax;
}
function paint() {
  for (const chip of document.querySelectorAll('[data-n]')) chip.classList.toggle('on', Number(chip.dataset.n) === settings.count);
  $('.custom').classList.toggle('on', ![UNTIL_OLD, 2, 5, 10].includes(settings.count));
  const speed = speedOf(settings);
  for (const chip of document.querySelectorAll('[data-speed-key]')) chip.classList.toggle('on', chip.dataset.speedKey === speed);
  $('[data-speed-custom]').hidden = Boolean(speed);
  const count = clubs.length ? picked().length : 37;
  const total = estimateSeconds(settings, count);
  $('[data-estimate]').textContent = `Thời gian ước tính: khoảng ${clock(total)} cho ${count} CLB (${settings.count === UNTIL_OLD ? 'tới khi gặp 2 bài cũ, tối đa 20 bài' : `${settings.count} bài`} mỗi CLB).`;
}
$('[data-count]').addEventListener('click', event => {
  const chip = event.target.closest('[data-n]'); if (!chip) return;
  settings.count = Number(chip.dataset.n); $('[data-n-custom]').value = ''; save(); paint();
});
$('[data-speed]').addEventListener('click', event => {
  const chip = event.target.closest('[data-speed-key]'); if (!chip) return;
  Object.assign(settings, SPEEDS[chip.dataset.speedKey]); fillDelays(); save(); paint();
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
// Trạng thái: Sẵn sàng · Đang quét · Đã xong (lỗi thì "Lỗi", rê chuột xem lý do). item: kết quả CLB → cột Số bài, ĐRL.
function setStatus(index, html, active = false, item = null) {
  const row = document.querySelector(`[data-club="${index}"]`); if (!row) return;
  row.classList.toggle('running', active);
  row.querySelector('.st').innerHTML = html;
  row.querySelector('.num-posts').textContent = item && item.status !== 'error' ? item.posts.length : '';
  row.querySelector('.num-drl').textContent = item && item.status !== 'error' ? item.posts.filter(post => post.hasKey).length : '';
  row.querySelector('.num-drl').classList.toggle('has', Boolean(item?.posts?.some(post => post.hasKey)));
}
async function loadClubs() {
  try {
    const response = await fetch(CLUB_CSV, { cache: 'no-store' });
    clubs = clubsFrom(parseCsv(await response.text()));
    const { drlSkip } = await chrome.storage.local.get('drlSkip');
    skip = new Set((drlSkip || []).filter(stt => clubs.some(club => club.stt === stt)));
  } catch { clubs = []; }
  $('[data-club-count]').textContent = clubs.length ? `· ${clubs.length} trang` : '';
  $('[data-clubs]').innerHTML = clubs.length
    ? clubs.map((club, index) => `<tr data-club="${index}"${skip.has(club.stt) ? ' class="skip"' : ''}><td>${esc(club.stt)}</td><td><a href="${esc(club.url)}" target="_blank" rel="noopener">${esc(club.name)}</a></td><td class="pick"><input type="checkbox" data-pick="${esc(club.stt)}"${skip.has(club.stt) ? '' : ' checked'} aria-label="Quét ${esc(club.name)}"></td><td class="st"><span class="muted">Sẵn sàng</span></td><td class="num num-posts"></td><td class="num num-drl"></td></tr>`).join('')
    : '<tr><td colspan="6" class="st-bad">Chưa đọc được trang "Danh sách CLB" của sheet ĐRL.</td></tr>';
  paint();
  // Kết quả lần quét trước (nếu có): hiện lại trạng thái từng CLB.
  const { drlScan } = await chrome.storage.local.get('drlScan');
  if (drlScan?.clubs?.length) { lastScan = drlScan; drlScan.clubs.forEach(item => { const index = clubs.findIndex(club => club.stt === item.stt); if (index >= 0) setStatus(index, clubStatus(item), false, item); }); report(drlScan); }
  pickChanged();
}

// ---- Quét ----
let scanTabId = null;
// Facebook chỉ tải thêm bài khi trang đang hiện. 1.5.0: Cốc Cốc mở kèm công tắc --disable-features=MacWebContentsOcclusion
// thì cửa sổ bị che vẫn tính là hiện, nên cửa sổ quét mở phía sau (không giành chuột, bàn phím); thu nhỏ xuống Dock thì vẫn bị ẩn.
async function openScanWindow() {
  // Sát lề trái, rộng 400px (anh chốt 2026-12-25; 200px thử Facebook thật 2026-12-23 vẫn tải bài đều nhưng anh thấy quá nhỏ).
  const bounds = { left: screen.availLeft || 0, top: screen.availTop || 0, width: 400, height: screen.availHeight };
  // Cửa sổ kiểu popup (không thanh tab, thanh địa chỉ): cửa sổ thường của Cốc Cốc không cho hẹp dưới ~880px.
  const win = await chrome.windows.create({ url: 'about:blank', focused: false, type: 'popup', ...bounds });
  scanTabId = win.tabs[0].id;
  // Cốc Cốc có lúc nới bề ngang khi tạo cửa sổ: đặt lại kích thước sau khi mở.
  // Đặt lại vài lần tới khi khớp; kích thước thật ghi vào data-scan-window (để kiểm tra).
  for (const wait of [300, 700, 1500]) {
    await sleep(wait);
    const now = await chrome.windows.update(win.id, bounds).catch(error => ({ error: String(error?.message || error) }));
    document.documentElement.dataset.scanWindow = JSON.stringify({ want: bounds, got: now && { left: now.left, top: now.top, width: now.width, height: now.height, error: now.error } });
    if (now && now.left === bounds.left && now.width === bounds.width) break;
  }
}
// Chỉ bỏ thu nhỏ, không kéo lên trên các cửa sổ anh đang làm.
const showScanWindow = async () => { const tab = await chrome.tabs.get(scanTabId).catch(() => null); if (tab) await chrome.windows.update(tab.windowId, { state: 'normal' }).catch(() => {}); };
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
async function scanOne(url, stt) {
  if (!scanTabId || !(await chrome.tabs.get(scanTabId).catch(() => null))) await openScanWindow();
  const wait = loaded(scanTabId);
  await chrome.tabs.update(scanTabId, { url });
  await wait;
  await sleep(2500);
  // Quá 90 giây coi như trang không trả lời.
  // Có danh sách bài đã lưu: dừng khi gặp 2 bài cũ liên tiếp, trần KNOWN_MAX bài; không có thì N bài như cài đặt.
  const times = untilOld() ? ((knownByClub || {})[stt] || []).map(postTime) : [];
  const options = { max: untilOld() ? KNOWN_MAX : settings.count, scrollMin: settings.scrollMin * 1000, scrollMax: settings.scrollMax * 1000 };
  const run = chrome.scripting.executeScript({ target: { tabId: scanTabId }, world: 'MAIN', func: scanClubPage, args: [{ links: [], times }, options] });
  const [result] = await Promise.race([run, sleep(90000).then(() => [{ result: { error: 'Trang không trả lời.' } }])]);
  return result?.result || { error: 'Trang không trả kết quả.' };
}

function progress(text, warn = false) { const box = $('[data-progress]'); box.textContent = text; box.classList.toggle('warn', warn); }
const clubStatus = item => item.status === 'error' ? `<span class="st-bad" title="${esc(item.error)}">Lỗi</span>` : '<span class="st-ok">Đã xong</span>';
function buttons() {
  $('[data-start]').disabled = running || !picked().length;
  $('[data-retry]').disabled = running || !lastScan || !retryClubs(lastScan, picked()).length;
  document.querySelectorAll('[data-pick], [data-pick-all]').forEach(box => { box.disabled = running; });
  $('[data-export]').disabled = running || !lastScan?.clubs.length;
  $('[data-stop]').hidden = !running;
}
function report(scan) {
  const s = scan.summary || {};
  const posts = scan.clubs.reduce((sum, club) => sum + club.posts.length, 0);
  const keyed = scan.clubs.reduce((sum, club) => sum + club.posts.filter(post => post.hasKey).length, 0);
  const errors = scan.clubs.filter(club => club.status === 'error').length;
  // Lần quét đã quá 1 tiếng (mở lại trang): báo gọn lần quét gần nhất.
  const stale = lastScanReport(scan);
  if (stale) { progress(stale, false); return; }
  progress(`Đã quét: ${scan.clubs.length}/${scan.target || clubs.length} CLB\nThời gian: ${clock(s.seconds || 0)}\nBài mới: ${posts}\nBài có key ĐRL: ${keyed}${errors ? `\nLỗi: ${errors} CLB (bấm Quét lại)` : ''}${s.note ? `\n${s.note}` : ''}`, Boolean(s.note || errors));
}

// list: các CLB cần quét. retry = true: gộp vào lần quét trước.
async function runScan(list, retry = false) {
  if (running || !list.length) return;
  running = true; stopAsked = false; buttons();
  list.forEach(club => setStatus(clubs.indexOf(club), '<span class="muted">Sẵn sàng</span>'));
  // Tới 2 bài cũ: giờ đăng các bài đã biết = app gửi (nếu có) + tiện ích nhớ từ các lần quét trước.
  const { drlKnown } = await chrome.storage.local.get('drlKnown'); let known = drlKnown || {};
  knownByClub = untilOld() ? mergeKnown(appKnown, known) : null;
  const limit = untilOld() ? KNOWN_MAX : settings.count;
  const startedAt = Date.now(); const scan = { scannedAt: new Date().toISOString(), options: { ...settings }, target: list.length, clubs: [] };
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
      setStatus(index, '<span class="st-run">Đang quét</span>', true);
      let result = null;
      try { result = await scanOne(club.url, club.stt); } catch (error) { result = { error: String(error?.message || error) }; }
      // Trang chỉ ra 1 bài: đưa cửa sổ quét lên trên (có thể đang bị che), chờ một chút rồi tải lại trang đó 1 lần.
      if (!result?.login && !result?.blocked && weakPage(result, limit)) {
        setStatus(index, '<span class="st-run">Thử lại</span>', true);
        await showScanWindow(); await sleep(8000 + Math.random() * 7000);
        try { result = await scanOne(club.url, club.stt); } catch (error) { result = { error: String(error?.message || error) }; }
      }
      if (result?.login) { setStatus(index, '<span class="st-bad">Cần đăng nhập Facebook</span>'); stopNote = 'Facebook đòi đăng nhập: anh đăng nhập Facebook trong Cốc Cốc rồi bấm Quét lại.'; break; }
      if (result?.blocked) { setStatus(index, '<span class="st-bad">Facebook tạm chặn</span>'); stopNote = `Facebook báo tạm chặn ở CLB ${club.stt}. Dừng quét, lát nữa bấm Quét lại.`; break; }
      const item = { ...club, status: result?.error ? 'error' : 'ok', error: result?.error || '', posts: postsFrom(result) };
      scan.clubs.push(item);
      // Nhớ giờ đăng các bài mới nhất của CLB cho lần quét sau (cả khi đang quét N bài).
      if (item.status === 'ok' && item.posts.length) { known = { ...known, [club.stt]: rememberKnown(known[club.stt], item.posts) }; if (knownByClub) knownByClub[club.stt] = known[club.stt]; await chrome.storage.local.set({ drlKnown: known }); }
      fresh += item.posts.length;
      setStatus(index, clubStatus(item), false, item);
      // Facebook hạn chế: 2 trang liên tiếp không đọc được / ra quá ít bài → dừng ngay, báo anh.
      if (weakPage(result, limit)) { weak += 1; if (weak >= 2) { stopNote = result?.visible === false ? `Cửa sổ quét bị thu nhỏ, hoặc Cốc Cốc chưa mở bằng biểu tượng "Cốc Cốc (quét ĐRL)" nên bị che là Facebook không tải bài: dừng ở CLB ${club.stt}. Mở Cốc Cốc bằng biểu tượng đó (hoặc để cửa sổ quét hiện) rồi bấm Quét lại.` : `Facebook đang hạn chế: dừng ở CLB ${club.stt}, lát nữa bấm Quét lại.`; break; } } else weak = 0;
    }
  } finally {
    clearInterval(timer);
    await closeScanWindow();
    running = false;
  }
  scan.finishedAt = new Date().toISOString();
  const seconds = Math.round((Date.now() - startedAt) / 1000);
  lastScan = retry ? { ...mergeScan(lastScan, scan, clubs), target: lastScan.target } : scan;
  lastScan.summary = { seconds: retry ? (lastScan.summary?.seconds || 0) + seconds : seconds, note: stopNote };
  await chrome.storage.local.set({ drlScan: lastScan });
  report(lastScan);
  buttons();
  // Quét xong tự xuất JSON vào Tải về (app MyHome tìm file mới nhất ở đó).
  if (lastScan.clubs.length) exportScan(lastScan);
  announceDone(lastScan, stopNote);
}

// Báo xong: thông báo của máy + tên tab, để anh biết khi đang làm việc khác.
function announceDone(scan, note) {
  const posts = scan.clubs.reduce((sum, club) => sum + club.posts.length, 0);
  const keyed = scan.clubs.reduce((sum, club) => sum + club.posts.filter(post => post.hasKey).length, 0);
  const title = note ? 'Quét ĐRL đã dừng' : 'Quét ĐRL xong';
  const message = `${scan.clubs.length}/${scan.target || clubs.length} CLB · ${posts} bài mới · ${keyed} bài có key ĐRL${scan.clubs.length ? ' · đã lưu file vào Tải về' : ''}${note ? `\n${note}` : ''}`;
  document.title = `${note ? '⚠' : '✓'} ${title} · MyHome`;
  try { chrome.notifications.create({ type: 'basic', iconUrl: 'icon128.png', title, message, priority: 2 }, () => void chrome.runtime.lastError); } catch {}
}

// ---- Xuất: file JSON vào thư mục Tải về (app MyHome xử lý) ----
function exportScan(scan) {
  const url = URL.createObjectURL(new Blob([exportJson(scan)], { type: 'application/json' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: fileName(new Date(scan.finishedAt || scan.scannedAt)) });
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

$('[data-start]').addEventListener('click', () => runScan(picked()));
$('[data-retry]').addEventListener('click', () => runScan(retryClubs(lastScan, picked()), true));
// Ô tick cột Quét: chỉ quét các CLB được tick (bỏ tick lưu lại trong tiện ích).
function pickChanged() {
  chrome.storage.local.set({ drlSkip: [...skip] });
  clubs.forEach((club, index) => document.querySelector(`[data-club="${index}"]`)?.classList.toggle('skip', skip.has(club.stt)));
  const all = $('[data-pick-all]'); all.checked = !skip.size; all.indeterminate = skip.size > 0 && skip.size < clubs.length;
  paint(); buttons();
}
$('[data-clubs]').addEventListener('change', event => {
  const box = event.target.closest('[data-pick]'); if (!box) return;
  if (box.checked) skip.delete(box.dataset.pick); else skip.add(box.dataset.pick);
  pickChanged();
});
$('[data-pick-all]').addEventListener('change', event => {
  skip = event.target.checked ? new Set() : new Set(clubs.map(club => club.stt));
  document.querySelectorAll('[data-pick]').forEach(box => { box.checked = event.target.checked; });
  pickChanged();
});
$('[data-export]').addEventListener('click', () => lastScan && exportScan(lastScan));
$('[data-stop]').addEventListener('click', () => { stopAsked = true; progress(`${$('[data-progress]').textContent}\nĐang dừng sau trang hiện tại…`); });
window.addEventListener('beforeunload', event => { if (running) { event.preventDefault(); event.returnValue = ''; } });

// App MyHome mở trang với ?auto=1 (nút Cập nhật, chưa có file mới): tự quét tất cả CLB · Tới 2 bài cũ · An toàn.
const query = new URLSearchParams(location.search);
const auto = query.has('auto');
if (auto) appKnown = decodeKnown(query.get('known'));
loadSettings().then(loadClubs).then(() => {
  if (!auto || !clubs.length) return;
  history.replaceState(null, '', location.pathname);
  settings = { ...settings, ...DEFAULTS }; fillDelays();
  skip = new Set(); document.querySelectorAll('[data-pick]').forEach(box => { box.checked = true; });
  pickChanged(); save();
  runScan(clubs);
});
