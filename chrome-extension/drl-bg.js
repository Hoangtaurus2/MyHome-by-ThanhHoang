import { scanClubPage } from './drl-page.js';

// Quét sự kiện ĐRL (nút Cập nhật ở Phòng khách trên web, tài khoản Admin):
// web gửi { type: 'drl-scan-page', url, known } cho từng CLB; tiện ích mở trang CLB trong MỘT cửa sổ Facebook riêng
// (dùng đăng nhập Facebook thật của trình duyệt), chạy scanClubPage trong trang và trả kết quả. Xong web gửi 'drl-scan-end' để đóng cửa sổ.
const FACEBOOK = /^https:\/\/(www\.|m\.)?facebook\.com\//;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function scanTab() {
  const { drlTabId } = await chrome.storage.session.get('drlTabId');
  if (drlTabId) { try { return await chrome.tabs.get(drlTabId); } catch { /* cửa sổ đã đóng */ } }
  const win = await chrome.windows.create({ url: 'about:blank', focused: false, width: 1000, height: 820 });
  await chrome.storage.session.set({ drlTabId: win.tabs[0].id });
  return win.tabs[0];
}

// Chờ trang tải xong (tối đa 20 giây).
function loaded(tabId) {
  return new Promise(resolve => {
    const done = () => { clearTimeout(timer); chrome.tabs.onUpdated.removeListener(listen); resolve(); };
    const listen = (id, info) => { if (id === tabId && info.status === 'complete') done(); };
    const timer = setTimeout(done, 20000);
    chrome.tabs.onUpdated.addListener(listen);
  });
}

async function scanPage(url, known) {
  if (!FACEBOOK.test(String(url || ''))) throw new Error('Chỉ mở link Facebook.');
  const tab = await scanTab();
  const wait = loaded(tab.id);
  await chrome.tabs.update(tab.id, { url });
  await wait;
  await sleep(2500);
  const [run] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, world: 'MAIN', func: scanClubPage, args: [known || { links: [], times: [] }] });
  return run?.result || { error: 'Trang Facebook không trả kết quả.' };
}

async function endScan() {
  const { drlTabId } = await chrome.storage.session.get('drlTabId');
  await chrome.storage.session.remove('drlTabId');
  if (drlTabId) { const tab = await chrome.tabs.get(drlTabId).catch(() => null); if (tab) await chrome.windows.remove(tab.windowId).catch(() => {}); }
}

chrome.runtime.onMessageExternal.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'drl-scan-page') {
    scanPage(message.url, message.known).then(result => sendResponse({ ok: true, result }), error => sendResponse({ ok: false, error: String(error?.message || error) }));
    return true;
  }
  if (message?.type === 'drl-scan-end') { endScan().then(() => sendResponse({ ok: true })); return true; }
  // Nút Nhập sheet ở trang Lấy bài viết mới: web MyHome lấy kết quả quét gần nhất để ghi vào sheet.
  if (message?.type === 'drl-get-scan') { chrome.storage.local.get('drlScan').then(({ drlScan }) => sendResponse({ ok: true, scan: drlScan || null })); return true; }
});
