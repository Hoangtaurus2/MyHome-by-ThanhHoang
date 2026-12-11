// Dãy nút hỏi AI ở màn thẻ Phòng học: gửi nội dung thẻ kèm lời dặn cho Gemini, Claude, Perplexity, DeepSeek, ChatGPT, Grok.
// App Mac: mở trong một cửa sổ Chrome riêng (mỗi lần một tab mới), tự dán + Enter.
// Web có cài tiện ích Chrome "MyHome" (thư mục chrome-extension): giống app Mac. Chưa cài: mở tab mới, trang nhận link thì tự điền, còn lại copy sẵn.
import { CHOICE_LETTERS } from './anki-cards.js';
import { isTauriApp } from './tauri-app.js';

const logo = name => new URL(`../assets/ai/${name}.svg`, import.meta.url).href;

// query: trang nhận câu hỏi qua link ?q= (web dùng được). App Mac luôn mở trang trống rồi dán + Enter, trừ trang tự gửi (autoSend).
export const AI_SITES = [
  { key: 'gemini', name: 'Gemini', home: 'https://gemini.google.com/app' },
  { key: 'claude', name: 'Claude', home: 'https://claude.ai/new', query: 'https://claude.ai/new?q=' },
  { key: 'perplexity', name: 'Perplexity', home: 'https://www.perplexity.ai/', query: 'https://www.perplexity.ai/search?q=', autoSend: true },
  { key: 'deepseek', name: 'DeepSeek', home: 'https://chat.deepseek.com/' },
  { key: 'chatgpt', name: 'ChatGPT', home: 'https://chatgpt.com/', query: 'https://chatgpt.com/?q=', autoSend: true },
  { key: 'grok', name: 'Grok', home: 'https://grok.com/', query: 'https://grok.com/?q=', autoSend: true }
];

export const AI_PROMPT = `Tôi là sinh viên đang ôn bài bằng thẻ học. Hãy giúp tôi HIỂU (không chỉ học thuộc) thẻ trên.
Trả lời bằng tiếng Việt, theo đúng thứ tự:
1. Đáp án đúng: ghi ngay một dòng ở đầu để tôi xem nhanh (trắc nghiệm: chữ cái + nội dung).
2. Ý chính: 1–2 câu.
3. Giải thích từng bước bằng lời đơn giản, học sinh lớp 8 cũng hiểu được. Thuật ngữ chuyên môn lần đầu xuất hiện thì giải nghĩa trong ngoặc.
4. Ví dụ thực tế hoặc so sánh với đời thường cho dễ hình dung.
5. Liên hệ lâm sàng hoặc ứng dụng (nếu có).
6. Một mẹo nhớ ngắn.
7. Kiểm tra đáp án: nếu đáp án trên thẻ sai, thiếu hoặc lỗi thời thì nói rõ và sửa; nếu đúng thì ghi "Đáp án trên thẻ chính xác".`;

export const AI_PROMPT_MCQ = '8. Từng phương án sai: vì sao sai, và nó sẽ đúng trong trường hợp nào (bẫy hay gặp).';
const AI_PROMPT_END = 'Bám sát câu hỏi, không lan man, khoảng 400 chữ.';

// Prompt mặc định (tiện ích MyHome cũng có bản này; anh sửa prompt trong tiện ích thì web dùng bản của tiện ích).
export const DEFAULT_PROMPTS = {
  flip: `${AI_PROMPT}\n${AI_PROMPT_END}`,
  mcq: `${AI_PROMPT}\n${AI_PROMPT_MCQ}\n${AI_PROMPT_END}`
};

// Bỏ dấu định dạng của thẻ (==tô sáng==, __gạch chân__…) để AI đọc chữ sạch; giữ xuống dòng và thụt lề.
const plain = value => String(value || '').replace(/(?<!_)__(?!_)(.+?)(?<!_)__(?!_)/g, '$1').replace(/==(.+?)==/g, '$1').replace(/~~(.+?)~~/g, '$1').replace(/\*\*(.+?)\*\*/g, '$1').trim();

// Nội dung gửi AI: thẻ ở trên, lời dặn ở dưới. Thẻ che ảnh không hỏi AI (AI không thấy ảnh) → trả về ''.
// Nội dung thẻ (chưa có prompt). Thẻ che ảnh không hỏi AI (AI không thấy ảnh) → null.
export function buildAiContent(current) {
  const { card, reverse } = current?.resolved || {};
  if (!card || card.type === 'occlusion') return null;
  if (card.type === 'mcq') {
    const order = current.order?.length ? current.order : card.choices.map((_, index) => index).filter(index => card.choices[index]);
    const choices = order.map((choice, position) => `${CHOICE_LETTERS[position]}. ${plain(card.choices[choice])}`).join('\n');
    return { kind: 'mcq', content: `Dạng thẻ: Trắc nghiệm\nCâu hỏi: ${plain(card.question)}\n${choices}\nĐáp án đúng: ${CHOICE_LETTERS[order.indexOf(card.correct)]}${card.explanation ? `\nGiải thích trên thẻ: ${plain(card.explanation)}` : ''}` };
  }
  const front = reverse ? card.back : card.front;
  const back = reverse ? card.front : card.back;
  return { kind: 'flip', content: `Dạng thẻ: Thẻ lật\nCâu hỏi: ${plain(front)}\nĐáp án trên thẻ:\n${plain(back)}` };
}

// Thẻ ở trên, prompt ở dưới (tiện ích MyHome ghép y như vậy trong chrome-extension/ask.js).
export function composeAiMessage({ kind, content }, prompts = null) {
  const rules = kind === 'mcq' ? prompts?.mcq || DEFAULT_PROMPTS.mcq : prompts?.flip || DEFAULT_PROMPTS.flip;
  return `${content}\n\n---\n${String(rules).trim()}`;
}

export function buildAiMessage(current, prompts = null) {
  const card = buildAiContent(current);
  return card ? composeAiMessage(card, prompts) : '';
}

// before: các nút đứng trước dãy logo (Copy · Dịch · Đọc).
export function aiButtons(before = '') {
  return `<div class="study-ai" role="group" aria-label="Hỏi AI">${before}${AI_SITES.map(site => `<button type="button" class="study-ai-btn" data-ai-ask="${site.key}" aria-label="Hỏi ${site.name}" data-tip="${site.name}"><img src="${logo(site.key)}" alt="" width="20" height="20"></button>`).join('')}</div>`;
}

// Link mở trên web: trang nhận ?q= thì kèm câu hỏi (link quá dài thì thôi, dùng bản đã copy).
export function webUrl(site, message) {
  if (!site.query) return site.home;
  const url = site.query + encodeURIComponent(message);
  return url.length <= 7000 ? url : site.home;
}

// Mã tiện ích cố định nhờ khoá "key" trong chrome-extension/manifest.json.
export const EXTENSION_ID = 'bpibfbdknfeffjhbbacdplobebgpmfpo';

// ping trả lời ngay; ask chỉ trả lời sau khi trang AI tải xong và đã dán + gửi (có khi vài chục giây) nên chờ lâu hơn.
export function askExtension(payload, timeout = 1500) {
  const runtime = typeof window !== 'undefined' ? window.chrome?.runtime : null;
  if (!runtime?.sendMessage) return Promise.resolve(null);
  return new Promise(resolve => {
    const timer = setTimeout(() => resolve(null), timeout);
    try {
      runtime.sendMessage(EXTENSION_ID, payload, response => {
        clearTimeout(timer);
        resolve(runtime.lastError ? null : response || null);
      });
    } catch { clearTimeout(timer); resolve(null); }
  });
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

// Đang gửi cho trang AI nào thì bấm lại (hoặc trang lỡ nhận cú bấm 2 lần) cũng không mở thêm tab trong 4 giây.
const pending = new Map();
const BUSY_MS = 4000;

// current: thẻ đang học. Trả về câu báo ngắn cho người dùng ('' nếu không cần báo).
export async function askAi(key, current) {
  const site = AI_SITES.find(item => item.key === key);
  const card = buildAiContent(current);
  if (!site || !card) return '';
  const busyKey = `${site.key}|${card.content}`;
  const now = Date.now();
  if (now - (pending.get(busyKey) || 0) < BUSY_MS) return '';
  pending.set(busyKey, now);
  return openAi(site, card);
}

async function openAi(site, card) {
  if (isTauriApp()) {
    const { invoke } = await import('@tauri-apps/api/core');
    // Có tiện ích MyHome trong Chrome: app chỉ chuyển nội dung thẻ, tiện ích ghép prompt anh đã lưu, mở tab và gửi.
    try {
      await invoke('ai_ask_extension', { payload: JSON.stringify({ site: site.key, ...card }) });
      return '';
    } catch { /* chưa cài tiện ích: app tự làm với prompt mặc định */ }
    const message = composeAiMessage(card);
    try {
      await invoke('ai_ask', { url: site.autoSend ? webUrl(site, message) : site.home, text: message, paste: !site.autoSend || webUrl(site, message) === site.home });
      return '';
    } catch (error) {
      const copied = await copyText(message);
      // Trang đã mở nhưng chưa được phép bấm phím: chỉ cần anh tự dán.
      if (String(error).includes('Trợ năng')) return `${site.name} đã mở nhưng app ${String(error)}. Nội dung đã copy, anh bấm ⌘V rồi Enter.`;
      // Không điều khiển được Chrome: mở bằng trình duyệt mặc định, nội dung đã copy sẵn.
      await invoke('open_link', { url: webUrl(site, message) }).catch(() => {});
      return `Không tự dán được vào ${site.name} (${String(error)}).${copied ? ' Nội dung đã copy, anh bấm ⌘V rồi Enter.' : ''}`;
    }
  }
  const extension = await askExtension({ type: 'ping' });
  const message = composeAiMessage(card, extension?.prompts);
  const auto = site.autoSend && webUrl(site, message) !== site.home;
  // Có tiện ích MyHome thì để tiện ích mở cửa sổ AI riêng và tự gửi. (Chưa cài thì window.chrome.runtime không có, trả về ngay.)
  if (extension) {
    // Tiện ích đã nhận lệnh thì trang AI đã mở: KHÔNG mở thêm tab trên web nữa (trước đây chờ 1,5 giây là bỏ cuộc nên mở 2 tab).
    const response = await askExtension({ type: 'ask', url: auto ? webUrl(site, message) : site.home, text: message, paste: !auto }, 60000);
    if (response?.ok && !/^no-input|^not-filled/.test(response.result || '')) return '';
    // Tiện ích báo lỗi (trang AI tự chuyển hướng giữa chừng…): trang thường vẫn đã mở, chỉ copy để anh dán, không mở thêm tab.
    await copyText(message);
    return response?.ok || response?.error ? `${site.name} đã mở nhưng chưa dán được. Nội dung đã copy, anh bấm ⌘V rồi Enter.` : '';
  }
  const copied = await copyText(message);
  const url = webUrl(site, message);
  window.open(url, '_blank', 'noopener');
  if (url !== site.home && site.autoSend) return '';
  if (url !== site.home) return copied ? `${site.name} đã điền sẵn câu hỏi, anh bấm Enter để gửi.` : '';
  return copied ? `Đã copy nội dung. Ở ${site.name} anh bấm ⌘V rồi Enter.` : `Trình duyệt chặn copy, ${site.name} chưa nhận được nội dung.`;
}
