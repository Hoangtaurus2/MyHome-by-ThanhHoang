// Trang quét ĐRL (drl.html). Từ 1.6.0 (anh chốt 2026-12-25) chỉ app MyHome mở trang này, không còn quét tay:
//   drl.html?auto=1&job=… : job = danh sách CLB + giờ đăng các bài đã có (từ sổ DiemRenLuyen.json của app).
//   Mở lần lượt link từng CLB trong MỘT cửa sổ Facebook riêng (đăng nhập Facebook thật của trình duyệt), chạy scanClubPage (world MAIN):
//   quét tới khi gặp 2 bài cũ liên tiếp (không tính bài ghim), tối đa 20 bài mỗi CLB.
//   Xong (hoặc dừng) tự lưu JSON vào Tải về (app chuyển vào MyHome/Điểm rèn luyện/Lần quét) và báo bằng thông báo của máy.
import { postTime, scanClubPage } from './drl-page.js';
import { KNOWN_MAX, SPEED, clock, decodeJob, exportJson, fileName, postsFrom, weakPage } from './drl-core.js';

const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let running = false; let stopAsked = false;

// Dọn dữ liệu của bản quét tay cũ (≤ 1.5.x): cài đặt, ô tick, bài tiện ích tự nhớ, kết quả lần trước.
chrome.storage.local.remove(['drlSettings2', 'drlSkip', 'drlKnown', 'drlScan']).catch(() => {});

function progress(text, warn = false) { const box = $('[data-progress]'); box.textContent = text; box.classList.toggle('warn', warn); }
function setStatus(index, html, active = false, item = null) {
  const row = document.querySelector(`[data-club="${index}"]`); if (!row) return;
  row.classList.toggle('running', active);
  row.querySelector('.st').innerHTML = html;
  row.querySelector('.num-posts').textContent = item && item.status !== 'error' ? item.posts.length : '';
  row.querySelector('.num-drl').textContent = item && item.status !== 'error' ? item.posts.filter(post => post.hasKey).length : '';
  row.querySelector('.num-drl').classList.toggle('has', Boolean(item?.posts?.some(post => post.hasKey)));
}
const clubStatus = item => item.status === 'error' ? `<span class="st-bad" title="${esc(item.error)}">Lỗi</span>` : '<span class="st-ok">Đã xong</span>';

// ---- Cửa sổ quét ----
let scanTabId = null;
// Facebook chỉ tải thêm bài khi trang đang hiện. 1.5.0: Cốc Cốc mở kèm công tắc --disable-features=MacWebContentsOcclusion
// thì cửa sổ bị che vẫn tính là hiện, nên cửa sổ quét mở phía sau (không giành chuột, bàn phím); thu nhỏ xuống Dock thì vẫn bị ẩn.
async function openScanWindow() {
  // Sát lề trái, rộng 400px (anh chốt 2026-12-25; 200px thử Facebook thật 2026-12-23 vẫn tải bài đều nhưng anh thấy quá nhỏ).
  const bounds = { left: screen.availLeft || 0, top: screen.availTop || 0, width: 400, height: screen.availHeight };
  // Cửa sổ kiểu popup (không thanh tab, thanh địa chỉ): cửa sổ thường của Cốc Cốc không cho hẹp dưới ~880px.
  const win = await chrome.windows.create({ url: 'about:blank', focused: false, type: 'popup', ...bounds });
  scanTabId = win.tabs[0].id;
  // Cốc Cốc có lúc nới bề ngang khi tạo cửa sổ: đặt lại vài lần tới khi khớp; kích thước thật ghi vào data-scan-window (để kiểm tra).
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
// times: giờ đăng (giây) các bài đã có của CLB → dừng cuộn khi gặp 2 bài cũ liên tiếp.
async function scanOne(url, times) {
  if (!scanTabId || !(await chrome.tabs.get(scanTabId).catch(() => null))) await openScanWindow();
  const wait = loaded(scanTabId);
  await chrome.tabs.update(scanTabId, { url });
  await wait;
  await sleep(2500);
  const options = { max: KNOWN_MAX, scrollMin: SPEED.scrollMin * 1000, scrollMax: SPEED.scrollMax * 1000 };
  const run = chrome.scripting.executeScript({ target: { tabId: scanTabId }, world: 'MAIN', func: scanClubPage, args: [{ links: [], times: times.map(postTime) }, options] });
  // Quá 90 giây coi như trang không trả lời.
  const [result] = await Promise.race([run, sleep(90000).then(() => [{ result: { error: 'Trang không trả lời.' } }])]);
  return result?.result || { error: 'Trang không trả kết quả.' };
}

// ---- Quét tất cả CLB app gửi ----
async function runScan({ clubs, known }) {
  running = true; stopAsked = false; $('[data-stop]').hidden = false;
  const startedAt = Date.now(); const scan = { scannedAt: new Date().toISOString(), target: clubs.length, clubs: [] };
  let current = 0; let fresh = 0; let weak = 0; let stopNote = '';
  const tick = () => progress(`Đang quét: ${current}/${clubs.length} CLB\nThời gian: ${clock((Date.now() - startedAt) / 1000)}\nBài mới: ${fresh}`);
  const timer = setInterval(tick, 1000);
  try {
    for (const [index, club] of clubs.entries()) {
      if (stopAsked) { stopNote = 'Anh đã bấm Dừng.'; break; }
      if (index) await sleep((SPEED.gapMin + Math.random() * (SPEED.gapMax - SPEED.gapMin)) * 1000);
      if (stopAsked) { stopNote = 'Anh đã bấm Dừng.'; break; }
      current = index + 1; tick();
      setStatus(index, '<span class="st-run">Đang quét</span>', true);
      const times = known[club.stt] || [];
      let result = null;
      try { result = await scanOne(club.url, times); } catch (error) { result = { error: String(error?.message || error) }; }
      // Trang chỉ ra 1 bài: bỏ thu nhỏ cửa sổ quét (nếu có), chờ một chút rồi tải lại trang đó 1 lần.
      if (!result?.login && !result?.blocked && weakPage(result, KNOWN_MAX)) {
        setStatus(index, '<span class="st-run">Thử lại</span>', true);
        await showScanWindow(); await sleep(8000 + Math.random() * 7000);
        try { result = await scanOne(club.url, times); } catch (error) { result = { error: String(error?.message || error) }; }
      }
      if (result?.login) { setStatus(index, '<span class="st-bad">Cần đăng nhập Facebook</span>'); stopNote = 'Facebook đòi đăng nhập: anh đăng nhập Facebook trong Cốc Cốc rồi bấm Cập nhật trong app.'; break; }
      if (result?.blocked) { setStatus(index, '<span class="st-bad">Facebook tạm chặn</span>'); stopNote = `Facebook báo tạm chặn ở CLB ${club.stt}. Dừng quét, lát nữa bấm Cập nhật trong app.`; break; }
      const item = { ...club, status: result?.error ? 'error' : 'ok', error: result?.error || '', posts: postsFrom(result) };
      scan.clubs.push(item);
      fresh += item.posts.length;
      setStatus(index, clubStatus(item), false, item);
      // 2 trang liên tiếp không đọc được / ra quá ít bài → dừng ngay, báo anh.
      if (weakPage(result, KNOWN_MAX)) { weak += 1; if (weak >= 2) { stopNote = result?.visible === false ? `Cửa sổ quét bị thu nhỏ, hoặc Cốc Cốc chưa mở bằng biểu tượng "Cốc Cốc (quét ĐRL)" nên bị che là Facebook không tải bài: dừng ở CLB ${club.stt}. Tắt Cốc Cốc, mở lại bằng biểu tượng đó rồi bấm Cập nhật trong app.` : `Facebook đang hạn chế: dừng ở CLB ${club.stt}, lát nữa bấm Cập nhật trong app.`; break; } } else weak = 0;
    }
  } finally {
    clearInterval(timer);
    await closeScanWindow();
    running = false; $('[data-stop]').hidden = true;
  }
  scan.finishedAt = new Date().toISOString();
  scan.summary = { seconds: Math.round((Date.now() - startedAt) / 1000), note: stopNote };
  const posts = scan.clubs.reduce((sum, club) => sum + club.posts.length, 0);
  const keyed = scan.clubs.reduce((sum, club) => sum + club.posts.filter(post => post.hasKey).length, 0);
  const errors = scan.clubs.filter(club => club.status === 'error').length;
  progress(`Đã quét: ${scan.clubs.length}/${clubs.length} CLB\nThời gian: ${clock(scan.summary.seconds)}\nBài mới: ${posts}\nBài có key ĐRL: ${keyed}${errors ? `\nLỗi: ${errors} CLB (lần Cập nhật sau quét lại)` : ''}${stopNote ? `\n${stopNote}` : ''}`, Boolean(stopNote || errors));
  // Luôn lưu file (kể cả 0 bài) để app biết lần quét đã xong.
  exportScan(scan);
  announceDone(scan, posts, keyed, stopNote);
}

// Báo xong: thông báo của máy + tên tab, để anh biết khi đang làm việc khác.
function announceDone(scan, posts, keyed, note) {
  const title = note ? 'Quét ĐRL đã dừng' : 'Quét ĐRL xong';
  const message = `${scan.clubs.length}/${scan.target} CLB · ${posts} bài mới · ${keyed} bài có key ĐRL · app MyHome đang xử lý${note ? `\n${note}` : ''}`;
  document.title = `${note ? '⚠' : '✓'} ${title} · MyHome`;
  try { chrome.notifications.create({ type: 'basic', iconUrl: 'icon128.png', title, message, priority: 2 }, () => void chrome.runtime.lastError); } catch {}
}

// File JSON vào thư mục Tải về (app MyHome chuyển vào MyHome/Điểm rèn luyện/Lần quét rồi xử lý).
function exportScan(scan) {
  const url = URL.createObjectURL(new Blob([exportJson(scan)], { type: 'application/json' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: fileName(new Date(scan.finishedAt || scan.scannedAt)) });
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

$('[data-stop]').addEventListener('click', () => { stopAsked = true; progress(`${$('[data-progress]').textContent}\nĐang dừng sau trang hiện tại…`); });
window.addEventListener('beforeunload', event => { if (running) { event.preventDefault(); event.returnValue = ''; } });

const job = decodeJob(new URLSearchParams(location.search).get('job'));
if (!job) {
  progress('Quét ĐRL chạy từ app MyHome: Phòng khách › Sự kiện › Cập nhật.\nApp gửi danh sách CLB và các bài đã có trong sổ DiemRenLuyen.json.', true);
} else {
  history.replaceState(null, '', location.pathname);
  $('[data-club-card]').hidden = false;
  $('[data-club-count]').textContent = `· ${job.clubs.length} trang`;
  $('[data-clubs]').innerHTML = job.clubs.map((club, index) => `<tr data-club="${index}"><td>${esc(club.stt)}</td><td><a href="${esc(club.url)}" target="_blank" rel="noopener">${esc(club.name)}</a></td><td class="st"><span class="muted">Sẵn sàng</span></td><td class="num num-posts"></td><td class="num num-drl"></td></tr>`).join('');
  runScan(job);
}
