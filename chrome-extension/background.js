import { DEFAULT_PROMPTS } from './prompts.js';
import { SITES } from './sites.js';
import './drl-bg.js';

// Tiện ích "MyHome – Hỏi AI": trang MyHome gửi { type: 'ask', url, text, paste } tới đây.
// Mở trang AI trong một cửa sổ Chrome riêng (lần sau mở tab mới trong chính cửa sổ đó);
// paste = true thì chờ trang tải xong, dán nội dung vào ô chat và bấm gửi.
const AI_HOSTS = ['gemini.google.com', 'claude.ai', 'www.perplexity.ai', 'chat.deepseek.com', 'chatgpt.com', 'grok.com'];

chrome.runtime.onMessageExternal.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'ping') {
    loadPrompts().then(prompts => sendResponse({ ok: true, version: chrome.runtime.getManifest().version, prompts }));
    return true;
  }
  if (message?.type !== 'ask') return;
  ask(message).then(result => sendResponse({ ok: true, result }), error => sendResponse({ ok: false, error: String(error?.message || error) }));
  return true;
});

// Prompt anh sửa trong menu tiện ích (lưu ở máy), chưa sửa thì dùng mặc định.
export async function loadPrompts() {
  const { prompts } = await chrome.storage.local.get('prompts');
  return { flip: prompts?.flip?.trim() || DEFAULT_PROMPTS.flip, mcq: prompts?.mcq?.trim() || DEFAULT_PROMPTS.mcq };
}

async function openInAiWindow(url) {
  const { windowId } = await chrome.storage.session.get('windowId');
  if (windowId) {
    try {
      await chrome.windows.get(windowId);
      const old = await chrome.tabs.query({ windowId });
      const tab = await chrome.tabs.create({ windowId, url, active: true });
      // Cửa sổ AI chỉ giữ 1 tab: mở tab mới rồi đóng các tab AI cũ (câu trả lời cũ vẫn ở lịch sử của trang AI).
      await chrome.tabs.remove(old.map(item => item.id)).catch(() => {});
      await chrome.windows.update(windowId, { focused: true });
      return tab;
    } catch { /* cửa sổ đã đóng: mở cửa sổ mới */ }
  }
  const created = await chrome.windows.create({ url, focused: true });
  await chrome.storage.session.set({ windowId: created.id });
  return created.tabs[0];
}

function waitLoaded(tabId) {
  return new Promise(resolve => {
    const done = () => { chrome.tabs.onUpdated.removeListener(listener); clearTimeout(timer); resolve(); };
    const listener = (id, info) => { if (id === tabId && info.status === 'complete') done(); };
    const timer = setTimeout(done, 20000);
    chrome.tabs.onUpdated.addListener(listener);
    chrome.tabs.get(tabId).then(tab => { if (tab.status === 'complete') done(); }).catch(done);
  });
}

async function ask({ url, text, paste }) {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' || !AI_HOSTS.includes(parsed.hostname)) throw new Error('Trang AI không hợp lệ.');
  const tab = await openInAiWindow(url);
  if (!paste || !text) return 'opened';
  await waitLoaded(tab.id);
  const [result] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: fillAndSend, args: [String(text)] });
  return result?.result || 'sent';
}

// Thẻ từ app Mac: ghép prompt đã lưu (thẻ ở trên, prompt ở dưới), đóng tab ask.html, mở AI và gửi.
async function askCard(card, askTabId) {
  const site = SITES[card?.site];
  if (!site || !card.content) return;
  const prompts = await loadPrompts();
  const text = `${card.content}\n\n---\n${(card.kind === 'mcq' ? prompts.mcq : prompts.flip).trim()}`;
  const linked = site.query ? site.query + encodeURIComponent(text) : '';
  const auto = site.autoSend && linked.length <= 7000;
  chrome.tabs.remove(askTabId).catch(() => {});
  await ask({ url: auto ? linked : site.home, text, paste: !auto });
}

// Chạy trong trang AI: tìm ô chat, dán nội dung, bấm gửi.
async function fillAndSend(text) {
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const visible = el => el && el.getClientRects().length > 0 && !el.closest('[aria-hidden="true"]');
  // Ô chat quen biết trước (Gemini: Quill .ql-editor; Claude: ProseMirror), không có thì lấy ô gõ chữ hiện cuối cùng.
  const KNOWN = 'rich-textarea .ql-editor, .ql-editor[contenteditable="true"], .ProseMirror[contenteditable="true"], #prompt-textarea, textarea#chat-input';
  const findBox = () => [...document.querySelectorAll(KNOWN)].filter(visible)[0]
    || [...document.querySelectorAll('textarea, [contenteditable="true"]')].filter(visible).pop();
  let box = null;
  for (let i = 0; i < 80 && !(box = findBox()); i++) await sleep(250);
  if (!box) return 'no-input';
  await sleep(600);
  box = findBox() || box;
  box.focus();
  const current = () => (box.tagName === 'TEXTAREA' ? box.value : box.innerText).trim();
  if (box.tagName === 'TEXTAREA') {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(box, text);
    box.dispatchEvent(new Event('input', { bubbles: true }));
  } else if (box.classList.contains('ql-editor')) {
    // Gemini (Quill): gõ bằng insertText để Quill và Angular đều thấy chữ mới (dán giả không bật nút Gửi).
    const range = document.createRange();
    range.selectNodeContents(box);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    document.execCommand('insertText', false, text);
    box.dispatchEvent(new Event('input', { bubbles: true }));
  } else {
    const data = new DataTransfer();
    data.setData('text/plain', text);
    box.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    await sleep(200);
    if (!current()) document.execCommand('insertText', false, text);
  }
  if (!current()) return 'not-filled';
  const SEND = /send|gửi|submit/i;
  const NOT_SEND = /feedback|phản hồi|ý kiến|share|chia sẻ/i;
  const usable = el => visible(el) && !el.disabled && el.getAttribute('aria-disabled') !== 'true';
  const label = el => `${el.getAttribute('aria-label') || ''} ${el.getAttribute('data-testid') || ''} ${el.className?.baseVal ?? el.className ?? ''} ${el.querySelector('mat-icon')?.getAttribute('fonticon') || ''}`;
  const isSend = el => SEND.test(label(el)) && !NOT_SEND.test(label(el));
  // Nút Gửi gần ô chat nhất: tìm trong khung bao ô chat từ trong ra ngoài, ưu tiên nút nằm SAU ô chat
  // (tránh nhầm nút "Gửi ý kiến phản hồi" ở đầu trang).
  const sendButton = () => {
    for (let scope = box.parentElement, depth = 0; scope && depth < 10; scope = scope.parentElement, depth++) {
      const hits = [...scope.querySelectorAll('button, [role="button"]')].filter(el => usable(el) && isSend(el));
      const after = hits.find(el => box.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
      if (after || hits.length) return after || hits[hits.length - 1];
    }
    return null;
  };
  const pressEnter = () => { box.focus(); for (const type of ['keydown', 'keypress', 'keyup']) box.dispatchEvent(new KeyboardEvent(type, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true })); };
  // Ưu tiên nút Gửi; trang không có nút nhận diện được thì bấm Enter; Enter chưa ăn thì tìm nút thêm một lúc.
  for (let i = 0; i < 8; i++) { await sleep(250); const button = sendButton(); if (button) { button.click(); return 'sent'; } }
  pressEnter();
  await sleep(1200);
  if (!current()) return 'sent-enter';
  for (let i = 0; i < 16; i++) { await sleep(250); const button = sendButton(); if (button) { button.click(); return 'sent'; } }
  return 'sent-enter';
}

// ---- Lấy lịch HIU: bấm biểu tượng MyHome trên thanh công cụ ----
const HOME = 'https://thanhhoang.web.app';
const HIU = 'https://student.hiu.vn';
const TKB_URL = 'https://student.hiu.vn/lich-theo-tuan.html';
// Phiên lấy lịch đang chạy (giữ trong bộ nhớ: service worker còn thức suốt lúc trao đổi thư).
let hiu = null;

// Gửi một thư "giả như postMessage" vào trang (MAIN), có origin để trang kiểm tra nguồn.
function deliver(tabId, data, origin) {
  return chrome.scripting.executeScript({
    target: { tabId }, world: 'MAIN', args: [data, origin],
    func: (message, from) => window.dispatchEvent(new MessageEvent('message', { data: message, origin: from }))
  });
}

// Menu tiện ích › Cập nhật TKB.
async function runHiu(tab) {
  let hiuTab = tab;
  if (!/^https:\/\/([a-z0-9-]+\.)*hiu\.vn\//.test(tab.url || '')) {
    hiuTab = await chrome.tabs.create({ url: TKB_URL, active: false });
    await waitLoaded(hiuTab.id);
  }
  const home = await chrome.tabs.create({ url: `${HOME}/#living-room`, active: true, index: hiuTab.index + 1 });
  hiu = { hiuTabId: hiuTab.id, homeTabId: home.id, homeReady: false, queue: [] };
  const session = hiu;
  await chrome.scripting.executeScript({ target: { tabId: hiuTab.id }, files: ['hiu-bridge.js'] });
  await chrome.scripting.executeScript({ target: { tabId: hiuTab.id }, world: 'MAIN', files: ['hiu-shim.js', 'hiu-collector.js'] });
  await waitLoaded(home.id);
  await new Promise(resolve => setTimeout(resolve, 2000)); // chờ My Home gắn bộ nghe thư
  if (hiu !== session) return;
  session.homeReady = true;
  while (session.queue.length) await forward(session, session.queue.shift()).catch(() => {});
  await deliver(session.hiuTabId, { type: 'myhome-hiu-ready' }, HOME).catch(() => {});
}

async function forward(hiu, message) {
  await deliver(hiu.homeTabId, message, HIU);
  if (message?.type === 'myhome-hiu-timetable') {
    await deliver(hiu.hiuTabId, { type: 'myhome-hiu-received' }, HOME).catch(() => {});
    chrome.tabs.update(hiu.homeTabId, { active: true }).catch(() => {});
  }
}

chrome.runtime.onMessage.addListener((request, sender) => {
  if (request?.type === 'ask-card' && sender.tab?.id) { askCard(request.card, sender.tab.id).catch(error => console.error(error)); return; }
  if (request?.type === 'hiu-run') { runHiu(request.tab).catch(error => console.error(error)); return; }
  if (request?.type !== 'hiu-out') return;
  if (!hiu || sender.tab?.id !== hiu.hiuTabId) return;
  if (!hiu.homeReady) { hiu.queue.push(request.message); return; }
  forward(hiu, request.message).catch(() => {});
});
