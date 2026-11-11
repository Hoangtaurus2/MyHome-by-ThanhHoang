import assert from 'node:assert/strict';
import { AI_SITES, aiButtons, buildAiMessage, webUrl } from '../src/modules/ai-ask.js';

// Đúng thứ tự anh chọn, chỉ logo (tên ở nhãn nổi).
assert.deepEqual(AI_SITES.map(site => site.name), ['Gemini', 'Claude', 'Perplexity', 'DeepSeek', 'ChatGPT', 'Grok']);
const html = aiButtons();
assert.equal((html.match(/data-ai-ask=/g) || []).length, 6);
assert.match(html, /<img src="[^"]*gemini\.svg"/);
assert.doesNotMatch(html, />Gemini</, 'không in tên lên nút');

// Thẻ lật: nội dung thẻ ở trên, lời dặn ở dưới; đáp án đúng là mục 1.
const flip = buildAiMessage({ resolved: { card: { type: 'flip', front: 'Cung phản xạ?', back: 'Thụ thể\n→ ==neuron cảm giác==' } } });
assert.ok(flip.startsWith('Dạng thẻ: Thẻ lật\nCâu hỏi: Cung phản xạ?\nĐáp án trên thẻ:\nThụ thể\n→ neuron cảm giác\n\n---\n'));
assert.match(flip, /\n1\. Đáp án đúng:/);
assert.doesNotMatch(flip, /phương án sai/);
// Thẻ lật đảo chiều.
assert.match(buildAiMessage({ resolved: { card: { type: 'flip', front: 'A', back: 'B' }, reverse: true } }), /Câu hỏi: B\nĐáp án trên thẻ:\nA/);

// Trắc nghiệm: chữ cái theo thứ tự đang hiện trên màn hình.
const mcq = buildAiMessage({ order: [2, 0, 1, 3, 4], resolved: { card: { type: 'mcq', question: 'Neuron nào?', choices: ['cảm giác', 'vận động', 'liên hợp', 'Schwann', 'hình sao'], correct: 2, explanation: '' } } });
assert.match(mcq, /A\. liên hợp\nB\. cảm giác\nC\. vận động/);
assert.match(mcq, /Đáp án đúng: A\n/);
assert.match(mcq, /\n8\. Từng phương án sai/);

// Thẻ che ảnh không hỏi AI.
assert.equal(buildAiMessage({ resolved: { card: { type: 'occlusion', masks: [] } } }), '');

// Link web: trang có ?q= thì kèm câu hỏi, trang không có thì mở trang chủ.
const gemini = AI_SITES.find(site => site.key === 'gemini');
const chatgpt = AI_SITES.find(site => site.key === 'chatgpt');
assert.equal(webUrl(gemini, flip), 'https://gemini.google.com/app');
assert.ok(webUrl(chatgpt, flip).startsWith('https://chatgpt.com/?q=D%E1%BA%A1ng'));
console.log('PASS ai ask');

// Tiện ích Chrome: mã cố định khớp manifest, collector của tiện ích khớp nút dấu trang.
{
  const { readFileSync } = await import('node:fs');
  const { createHash } = await import('node:crypto');
  const { EXTENSION_ID } = await import('../src/modules/ai-ask.js');
  const manifest = JSON.parse(readFileSync(new URL('../chrome-extension/manifest.json', import.meta.url), 'utf8'));
  const id = createHash('sha256').update(Buffer.from(manifest.key, 'base64')).digest('hex').slice(0, 32).replace(/[0-9a-f]/g, c => 'abcdefghijklmnop'[parseInt(c, 16)]);
  assert.equal(id, EXTENSION_ID);
  assert.equal(manifest.name, 'MyHome');
  const { extensionCollector } = await import('../scripts/build-extension.mjs');
  assert.equal(readFileSync(new URL('../chrome-extension/hiu-collector.js', import.meta.url), 'utf8'), extensionCollector(), 'chạy node scripts/build-extension.mjs sau khi sửa collector.js');
  console.log('PASS chrome extension');
}

// Prompt lấy từ tiện ích thay prompt mặc định.
{
  const { DEFAULT_PROMPTS } = await import('../src/modules/ai-ask.js');
  const current = { resolved: { card: { type: 'flip', front: 'Q', back: 'A' } } };
  assert.ok(buildAiMessage(current).endsWith(DEFAULT_PROMPTS.flip));
  assert.ok(buildAiMessage(current, { flip: 'Giải thích ngắn.', mcq: 'x' }).endsWith('---\nGiải thích ngắn.'));
  const ext = await import('../chrome-extension/prompts.js');
  assert.deepEqual(ext.DEFAULT_PROMPTS, DEFAULT_PROMPTS, 'prompt mặc định của tiện ích khớp web');
  console.log('PASS prompts from extension');
}

// Web có tiện ích MyHome: tiện ích trả lời chậm (trang AI tải + dán mất vài giây) thì vẫn KHÔNG mở thêm tab thứ hai.
{
  const { askAi } = await import('../src/modules/ai-ask.js');
  const opened = [];
  globalThis.window = {
    open: url => opened.push(url),
    chrome: { runtime: { lastError: null, sendMessage: (_id, payload, reply) => setTimeout(() => reply(payload.type === 'ping' ? { ok: true, prompts: null } : { ok: true, result: 'sent' }), payload.type === 'ping' ? 0 : 2500) } }
  };
  const note = await askAi('gemini', { resolved: { card: { type: 'flip', front: 'A', back: 'B' } } });
  assert.equal(note, '');
  assert.deepEqual(opened, [], 'tiện ích đã mở trang AI, web không mở thêm tab');
  // Một cú bấm bị nhận 2 lần (hoặc bấm liền 2 lần): chỉ gửi tiện ích 1 lần.
  let asks = 0;
  window.chrome.runtime.sendMessage = (_id, payload, reply) => { if (payload.type === 'ask') asks += 1; setTimeout(() => reply(payload.type === 'ping' ? { ok: true } : { ok: false, error: 'Frame was removed' }), 10); };
  const twice = { resolved: { card: { type: 'flip', front: 'C', back: 'D' } } };
  await Promise.all([askAi('claude', twice), askAi('claude', twice)]);
  assert.equal(asks, 1);
  assert.deepEqual(opened, [], 'tiện ích báo lỗi thì cũng không mở thêm tab');
  delete globalThis.window;
  console.log('PASS extension slow reply opens one tab');
}
