// Ba nút Copy · Dịch · Đọc nằm trước dãy logo AI ở màn thẻ Phòng học (mọi vai dùng được, không tính lượt).
// Copy: chép nội dung thẻ (trắc nghiệm: câu hỏi + các lựa chọn, đã lật thì kèm đáp án đúng; thẻ lật: mặt trước + mặt sau).
// Dịch: chỉ thẻ tiếng Anh (sang tiếng Việt); thẻ tiếng Việt bỏ phần dịch. Bản làm sẵn bằng Gemini ở card-guide.js, chưa có thì dùng Google.
// Đọc: đọc phần đang bôi đen bằng giọng có sẵn của máy; không bôi đen thì đọc câu hỏi (+ các lựa chọn). Đang đọc bấm lại thì dừng.
import { CHOICE_LETTERS } from './anki-cards.js';

const svg = path => `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
const ICONS = {
  copy: svg('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>'),
  translate: svg('<path d="M4 5h9M8.5 3v2M6 5c.6 3.2 2.6 5.8 5.5 7.3M11 5c-.7 3.6-3 6.6-6.5 8.2"/><path d="m12.5 21 4-10 4 10M14 17.5h5"/>'),
  guide: svg('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1.1 2V16h5v-.2c.1-.8.5-1.5 1.1-2A6 6 0 0 0 12 3z"/>'),
  read: svg('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>')
};
export const CARD_TOOLS = [
  { key: 'copy', label: 'Copy' },
  { key: 'translate', label: 'Dịch' },
  { key: 'guide', label: 'Hướng dẫn làm bài' },
  { key: 'read', label: 'Đọc' }
];

// guide: tài khoản dùng được nút Hướng dẫn (Gemini: Member, Mod, Admin); User, Guest không thấy nút này. Nút Dịch (Google) mọi vai dùng.
export function cardToolButtons({ translated = false, guided = false, speaking = false, translating = false, guide = true } = {}) {
  return `<span class="study-tools" role="group" aria-label="Công cụ thẻ">${CARD_TOOLS.filter(tool => guide || tool.key !== 'guide').map(tool => {
    const active = (tool.key === 'translate' && translated) || (tool.key === 'guide' && guided) || (tool.key === 'read' && speaking);
    const busy = tool.key === 'translate' && translating;
    const tip = tool.key === 'read' && speaking ? 'Dừng đọc' : tool.label;
    return `<button type="button" class="study-ai-btn study-tool-btn${active ? ' is-active' : ''}${busy ? ' is-busy' : ''}" data-card-tool="${tool.key}" aria-label="${tip}" aria-pressed="${active}" data-tip="${tip}">${ICONS[tool.key]}</button>`;
  }).join('')}</span>`;
}

// Bỏ dấu định dạng của thẻ (==tô sáng==, __gạch chân__, **đậm**…); giữ xuống dòng và thụt lề.
export const plainText = value => String(value || '').replace(/(?<!_)__(?!_)(.+?)(?<!_)__(?!_)/g, '$1').replace(/==(.+?)==/g, '$1').replace(/~~(.+?)~~/g, '$1').replace(/\*\*(.+?)\*\*/g, '$1').replace(/(^|[^*])\*([^*\n]+)\*/g, '$1$2').trim();

const mcqOrder = (current, card) => current.order?.length ? current.order : card.choices.map((_, index) => index).filter(index => card.choices[index]);

// Nội dung chép. Thẻ che ảnh: chỉ có tiêu đề (nút đang ẩn ở thẻ này).
export function cardCopyText(current) {
  const { card, reverse } = current?.resolved || {};
  if (!card) return '';
  if (card.type === 'mcq') {
    const order = mcqOrder(current, card);
    const lines = [plainText(card.question), ...order.map((choice, position) => `${CHOICE_LETTERS[position]}. ${plainText(card.choices[choice])}`)];
    if (current.revealed) {
      lines.push('', `Đáp án đúng: ${CHOICE_LETTERS[order.indexOf(card.correct)]}. ${plainText(card.choices[card.correct])}`);
      if (card.explanation) lines.push(plainText(card.explanation));
    }
    return lines.join('\n');
  }
  if (card.type === 'occlusion') return plainText(card.title);
  const front = reverse ? card.back : card.front;
  const back = reverse ? card.front : card.back;
  return `${plainText(front)}\n\n${plainText(back)}`;
}

// Đọc khi không bôi đen: câu hỏi (trắc nghiệm kèm các lựa chọn). Mặt sau chỉ đọc khi đã lật.
export function cardSpeechText(current, texts = null) {
  const { card, reverse } = current?.resolved || {};
  if (!card) return '';
  const pick = (field, fallback) => texts?.[field] ?? fallback;
  if (card.type === 'mcq') {
    const order = mcqOrder(current, card);
    return [plainText(pick('question', card.question)), ...order.map((choice, position) => `${CHOICE_LETTERS[position]}. ${plainText(texts?.choices?.[choice] ?? card.choices[choice])}`)].join('\n');
  }
  if (card.type === 'occlusion') return plainText(card.title);
  const [frontKey, backKey] = reverse ? ['back', 'front'] : ['front', 'back'];
  const front = plainText(pick(frontKey, card[frontKey]));
  return current.revealed ? `${front}\n${plainText(pick(backKey, card[backKey]))}` : front;
}

// Có chữ cái riêng của tiếng Việt thì coi là tiếng Việt.
const VIETNAMESE = /[ăâđêôơưàáạảãằắặẳẵầấậẩẫèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;
export const isVietnamese = text => VIETNAMESE.test(String(text || ''));

// Thẻ tiếng Việt hay tiếng Anh (anh chốt 2026-11-17): đếm số từ, từ 20% số từ có dấu tiếng Việt trở lên là tiếng Việt.
// Câu tiếng Anh có kèm vài chữ Việt "(chọn từ đúng)" vẫn là tiếng Anh; "Cơ nhị đầu (biceps brachii)" là tiếng Việt.
export const VIETNAMESE_SHARE = 0.2;
const WORDS = /[\p{L}\p{N}]+/gu;
export function vietnameseShare(text) {
  const words = String(text || '').match(WORDS) || [];
  return words.length ? words.filter(word => VIETNAMESE.test(word)).length / words.length : 0;
}
export const isVietnameseText = text => vietnameseShare(text) >= VIETNAMESE_SHARE;
// Ngôn ngữ của thẻ: chỉ xét câu hỏi + các lựa chọn (thẻ lật: mặt đang hỏi), không xét giải thích. 'vi' thì bỏ phần dịch.
export function cardLanguage(card, reverse = false) {
  if (!card) return 'en';
  const main = card.type === 'mcq' ? [card.question, ...(card.choices || [])].join('\n') : card.type === 'flip' ? (reverse ? card.back : card.front) : card.title;
  return isVietnameseText(plainText(main)) ? 'vi' : 'en';
}

// Các phần cần dịch của thẻ (chữ gốc, còn định dạng). Trả về { key: text } với key 'question', 'choices.N', 'explanation', 'front', 'back'.
export function translatableFields(card) {
  if (!card) return {};
  const fields = {};
  const add = (key, value) => { if (String(value || '').trim()) fields[key] = value; };
  if (card.type === 'mcq') {
    add('question', card.question);
    (card.choices || []).forEach((choice, index) => add(`choices.${index}`, choice));
    add('explanation', card.explanation);
  } else if (card.type === 'flip') {
    add('front', card.front);
    add('back', card.back);
  }
  return fields;
}

// Chiều dịch theo phần chính của thẻ (câu hỏi + lựa chọn, hoặc mặt trước): có chữ tiếng Việt → dịch sang tiếng Anh.
// Không tính phần giải thích: thẻ Anh văn thường có giải thích tiếng Việt nhưng vẫn cần dịch sang tiếng Việt.
export const translateTarget = fields => {
  const main = Object.entries(fields).filter(([key]) => key !== 'explanation' && key !== 'back').map(([, value]) => value).join('\n');
  return isVietnameseText(main || Object.values(fields).join('\n')) ? 'en' : 'vi';
};

// ---- Dịch: Google Dịch miễn phí trước, Google tạm chặn thì dự phòng MyMemory ----
// Google Dịch bản miễn phí (translate.googleapis.com, client=gtx) là cổng KHÔNG chính thức, không công bố hạn mức.
// Gọi dồn dập thì Google chặn tạm theo địa chỉ IP: trả 429 hoặc chuyển sang trang kiểm tra google.com/sorry.
// Trang đó không có CORS nên WebKit (app Mac, Safari) chỉ báo "Load failed", Chrome báo "Failed to fetch" (đo 2026-11-16).
// Thường mở lại sau vài phút đến khoảng một giờ. Trong lúc đó em nghỉ gọi Google GOOGLE_COOLDOWN và dịch bằng MyMemory.
// MyMemory (api.mymemory.translated.net) là API công khai có CORS: không khoá thì 5.000 ký tự/ngày theo IP, mỗi lần ≤ 500 byte.
const ENDPOINT = 'https://translate.googleapis.com/translate_a/single?client=gtx&dt=t&sl=auto';
const MYMEMORY = 'https://api.mymemory.translated.net/get';
const GOOGLE_COOLDOWN = 10 * 60 * 1000;
const BLOCK_KEY = 'myhome.googleTranslateBlockedUntil';
const CACHE_KEY = 'myhome.translateCache';
const CACHE_SIZE = 200;

export class TranslateError extends Error {
  constructor(message, { kind = 'error', retryAt = 0, status = 0 } = {}) {
    super(message);
    Object.assign(this, { name: 'TranslateError', kind, retryAt, status });
  }
}

const safeStorage = () => { try { return globalThis.localStorage || null; } catch { return null; } };
let memoryBlockedUntil = 0;
export function googleBlockedUntil(storage = safeStorage()) {
  let saved = 0;
  try { saved = Number(storage?.getItem(BLOCK_KEY)) || 0; } catch { /* không đọc được */ }
  return Math.max(saved, memoryBlockedUntil);
}
function markGoogleBlocked(storage, now) {
  memoryBlockedUntil = now + GOOGLE_COOLDOWN;
  try { storage?.setItem(BLOCK_KEY, String(memoryBlockedUntil)); } catch { /* bỏ qua */ }
}
export function clearGoogleBlock(storage = safeStorage()) {
  memoryBlockedUntil = 0;
  try { storage?.removeItem(BLOCK_KEY); } catch { /* bỏ qua */ }
}

// "N giây" / "N phút" / "N giờ M phút".
export function waitText(ms) {
  const seconds = Math.max(1, Math.ceil(ms / 1000));
  if (seconds < 60) return `${seconds} giây`;
  const minutes = Math.ceil(seconds / 60);
  if (minutes < 60) return `${minutes} phút`;
  const hours = Math.floor(minutes / 60);
  return minutes % 60 ? `${hours} giờ ${minutes % 60} phút` : `${hours} giờ`;
}

async function googleTranslate(text, target, fetcher) {
  let response;
  try { response = await fetcher(`${ENDPOINT}&tl=${target}&q=${encodeURIComponent(text)}`); }
  catch (error) { throw new TranslateError(`Google Dịch không trả lời (${error?.message || error})`, { kind: 'blocked' }); }
  if ([403, 429, 503].includes(response.status)) throw new TranslateError(`Google Dịch báo ${response.status}`, { kind: 'blocked', status: response.status });
  if (!response.ok) throw new TranslateError(`Google Dịch trả lỗi ${response.status}`, { status: response.status });
  let data;
  try { data = await response.json(); } catch { throw new TranslateError('Google Dịch trả về trang lạ', { kind: 'blocked' }); }
  return (data?.[0] || []).map(part => part?.[0] || '').join('');
}

// Cắt chữ dài thành các đoạn ≤ 450 byte ở khoảng trắng (MyMemory nhận tối đa 500 byte mỗi lần).
const byteLength = text => new TextEncoder().encode(text).length;
export function chunkText(text, limit = 450) {
  if (byteLength(text) <= limit) return [text];
  const chunks = [];
  let currentChunk = '';
  for (const word of String(text).split(/(\s+)/)) {
    if (currentChunk && byteLength(currentChunk + word) > limit) { chunks.push(currentChunk.trim()); currentChunk = ''; }
    currentChunk += word;
  }
  if (currentChunk.trim()) chunks.push(currentChunk.trim());
  return chunks;
}
const decodeEntities = text => String(text).replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code))).replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
// "NEXT AVAILABLE IN  10 HOURS 22 MINUTES 05 SECONDS" → số mili giây.
export function myMemoryWait(details) {
  const text = String(details || '').toUpperCase();
  const read = unit => Number(text.match(new RegExp(`(\\d+)\\s*${unit}`))?.[1] || 0);
  return ((read('HOUR') * 60 + read('MINUTE')) * 60 + read('SECOND')) * 1000;
}

async function myMemoryTranslate(text, target, fetcher, now) {
  const source = isVietnamese(text) ? 'vi' : 'en';
  if (source === target) return text;
  const out = [];
  for (const chunk of chunkText(text)) {
    let response;
    try { response = await fetcher(`${MYMEMORY}?langpair=${source}%7C${target}&q=${encodeURIComponent(chunk)}`); }
    catch (error) { throw new TranslateError(`MyMemory không trả lời (${error?.message || error})`); }
    let data = null;
    try { data = await response.json(); } catch { /* trả về trang lạ */ }
    const status = Number(data?.responseStatus || response.status);
    const translated = data?.responseData?.translatedText || '';
    if (status === 429 || /MYMEMORY WARNING/i.test(translated)) {
      const wait = myMemoryWait(data?.responseDetails || translated);
      throw new TranslateError('MyMemory đã hết 5.000 ký tự miễn phí hôm nay', { kind: 'quota', retryAt: wait ? now + wait : 0, status: 429 });
    }
    if (!response.ok || status !== 200 || !translated) throw new TranslateError(`MyMemory trả lỗi ${status || response.status}`, { status });
    out.push(decodeEntities(translated));
  }
  return out.join(' ');
}

// Lưu bản dịch đã có (theo nội dung thẻ) để mở lại thẻ không phải gọi lại.
const memoryCache = new Map();
const cacheKey = (fields, target) => `${target}|${JSON.stringify(fields)}`;
function cacheGet(key, storage) {
  if (memoryCache.has(key)) return memoryCache.get(key);
  try { const saved = JSON.parse(storage?.getItem(CACHE_KEY) || '{}')[key]; if (saved) memoryCache.set(key, saved); return saved; } catch { return undefined; }
}
function cachePut(key, value, storage) {
  memoryCache.set(key, value);
  try {
    const saved = JSON.parse(storage?.getItem(CACHE_KEY) || '{}');
    saved[key] = value;
    const keys = Object.keys(saved);
    keys.slice(0, Math.max(0, keys.length - CACHE_SIZE)).forEach(old => delete saved[old]);
    storage?.setItem(CACHE_KEY, JSON.stringify(saved));
  } catch { /* hết chỗ hoặc bị chặn thì chỉ nhớ trong phiên */ }
}

// Tách phần đầu dòng (thụt lề, "- ", "→ ", "1. ", "a) ") để giữ nguyên, chỉ dịch phần chữ.
const LINE_HEAD = /^(\s*(?:[-–•→+*>]\s+|\d+[.)]\s+|[a-zA-Z][.)]\s+)?)(.*)$/;
const SEPARATOR = '\n';

// Tách một dòng thành từng câu (sau . ? ! … và khoảng trắng); câu ngắn giữ nguyên.
export function splitSentences(text) {
  const parts = String(text || '').split(/(?<=[.?!…]["”’')\]]*)\s+(?=["“‘(\[]?[A-ZÀ-Ỹ0-9])/u).map(item => item.trim()).filter(Boolean);
  return parts.length ? parts : [String(text || '').trim()];
}
// Kiểu 3 (anh chốt 2026-11-17): mỗi dấu phẩy, chấm phẩy cũng xuống dòng, để dòng gốc và dòng dịch tương ứng từng đoạn ngắn
// (dấu câu, chỗ trống ___ nằm cùng một dòng ở cả hai bên). Chỉ cắt khi sau dấu là khoảng trắng (1,000 không bị cắt).
export function splitClauses(text) {
  return splitSentences(text).flatMap(sentence => sentence.split(/(?<=[,;])\s+/u).map(item => item.trim()).filter(Boolean));
}

// Chỗ trống "___" của câu điền từ: gửi Google dạng "[___]" (đo 2026-11-16: để "___" trần thì Google tự điền từ vào), dịch xong trả lại "___".
export const protectBlanks = text => String(text).replace(/_{2,}/g, '[___]');
export const restoreBlanks = text => String(text).replace(/[[(]\s*_+\s*[\])]/g, '___');

// Google: câu tiếng Việt một lần gọi, câu còn lại một lần gọi. Gộp chung thì Google có khi nhận cả khối là
// tiếng Việt (vd giải thích tiếng Việt dài hơn câu hỏi tiếng Anh) và trả nguyên văn, không dịch.
// Google gộp/tách câu khác đi thì dịch lần lượt từng câu (không gọi dồn cùng lúc, dễ bị chặn).
async function translateWithGoogle(pieces, target, fetcher) {
  const translated = [];
  const groups = [[], []];
  pieces.forEach((piece, index) => groups[isVietnamese(piece) ? 1 : 0].push(index));
  for (const group of groups.filter(item => item.length)) {
    const list = group.map(index => pieces[index]);
    let out = (await googleTranslate(list.join(SEPARATOR), target, fetcher)).split(SEPARATOR);
    if (out.length !== list.length) {
      out = [];
      for (const piece of list) out.push(await googleTranslate(piece, target, fetcher));
    }
    group.forEach((index, position) => { translated[index] = out[position]; });
  }
  return translated;
}
async function translateWithMyMemory(pieces, target, fetcher, now) {
  const translated = [];
  for (const [index, piece] of pieces.entries()) translated[index] = await myMemoryTranslate(piece, target, fetcher, now);
  return translated;
}

// Câu báo lỗi cuối cùng cho anh (cả hai cách đều không dịch được).
export function translateErrorMessage(error, { now = Date.now(), storage = safeStorage() } = {}) {
  const blocked = googleBlockedUntil(storage);
  const google = blocked > now
    ? `Google Dịch đang tạm chặn máy này vì gọi nhiều (thường mở lại sau vài phút đến khoảng một giờ, em thử lại Google sau ${waitText(blocked - now)})`
    : 'Google Dịch không trả lời';
  if (error?.kind === 'quota') return `${google}; dịch dự phòng MyMemory cũng đã hết 5.000 ký tự miễn phí hôm nay${error.retryAt > now ? `, mở lại sau ${waitText(error.retryAt - now)}` : ''}.`;
  return `${google}; dịch dự phòng cũng chưa được (${error?.message || error}).`;
}

// Bố cục dịch của thẻ tiếng Anh: từng dòng, từng câu (giữ thụt lề, đầu dòng, dòng trống).
// Phần nào đã là tiếng Việt (vd giải thích, mặt sau thẻ từ vựng) thì không dịch.
// pieces: các câu cần dịch theo thứ tự (chữ gốc, chưa che "___").
export function translationLayout(card) {
  const fields = Object.fromEntries(Object.entries(translatableFields(card)).filter(([, value]) => !isVietnameseText(plainText(value))));
  const pieces = [];
  const layout = Object.entries(fields).map(([field, value]) => ({
    key: field,
    lines: String(value).split('\n').map(line => {
      const [, head, body] = line.match(LINE_HEAD);
      if (!body.trim()) return { blank: line };
      return { head, sentences: splitClauses(body).map(src => { pieces.push(src); return { src, index: pieces.length - 1 }; }) };
    })
  }));
  return { fields, layout, pieces };
}
// Ghép câu đã dịch vào bố cục. result[key]: chữ dịch đủ; result.pairs[key]: [{ head, sentences: [{ src, dst }] }] (dòng trống: null).
export function assembleTranslation(layout, translated, provider, target = 'vi') {
  const result = { target, provider, choices: {}, pairs: {} };
  for (const { key: field, lines } of layout) {
    const rows = lines.map(line => line.blank !== undefined ? null : { head: line.head, sentences: line.sentences.map(item => ({ src: item.src, dst: restoreBlanks(translated[item.index] || '').trim() })) });
    const text = lines.map((line, index) => line.blank !== undefined ? line.blank : `${line.head}${rows[index].sentences.map(item => item.dst).join(' ')}`).join('\n');
    result.pairs[field] = rows;
    if (field.startsWith('choices.')) result.choices[Number(field.slice(8))] = text;
    else result[field] = text;
  }
  return result;
}

// Dịch thẻ tiếng Anh sang tiếng Việt bằng Google (dự phòng MyMemory) khi thẻ chưa có bản làm sẵn bằng Gemini.
// Thẻ tiếng Việt không gọi hàm này (anh chốt 2026-11-17: thẻ tiếng Việt bỏ phần dịch).
// result.provider: 'google' | 'mymemory'. forceGoogle: bỏ qua thời gian nghỉ (anh bấm Thử lại).
export async function translateCard(card, { fetcher = (...args) => fetch(...args), storage = safeStorage(), now = () => Date.now(), forceGoogle = false, useCache = true } = {}) {
  const { fields, layout, pieces: raw } = translationLayout(card);
  const target = 'vi';
  const key = cacheKey(fields, target);
  const cached = useCache ? cacheGet(key, storage) : undefined;
  if (cached) return cached;
  const pieces = raw.map(protectBlanks);
  let translated = pieces.length ? null : [];
  let provider = 'google';
  let googleError = null;
  if (!translated && (forceGoogle || googleBlockedUntil(storage) <= now())) {
    try { translated = await translateWithGoogle(pieces, target, fetcher); clearGoogleBlock(storage); }
    catch (error) {
      googleError = error;
      if (error?.kind === 'blocked') markGoogleBlocked(storage, now());
      else throw new TranslateError(`${error.message}.`, { status: error.status });
    }
  }
  if (!translated) {
    try { translated = await translateWithMyMemory(pieces, target, fetcher, now()); provider = 'mymemory'; }
    catch (error) { throw new TranslateError(translateErrorMessage(error, { now: now(), storage }), { kind: error?.kind || 'error', retryAt: error?.retryAt || 0, status: error?.status || googleError?.status || 0 }); }
  }
  const result = assembleTranslation(layout, translated, provider, target);
  if (useCache) cachePut(key, result, storage);
  return result;
}

// ---- Đọc to bằng giọng Google Dịch (anh thấy giọng máy nghe tệ); Google không trả lời thì dùng giọng máy ----
const TTS = 'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob';
const MAX_CHUNK = 180;
const synth = () => (typeof window !== 'undefined' ? window.speechSynthesis : null);
export const canSpeak = () => typeof Audio !== 'undefined' || Boolean(synth());

// Chia đoạn đọc: theo dòng, dòng dài thì theo câu/dấu phẩy, mỗi đoạn ≤ 180 ký tự (giới hạn của Google).
export function speechChunks(text) {
  const chunks = [];
  for (const line of String(text || '').split(/\n+/).map(item => item.trim()).filter(Boolean)) {
    let rest = line;
    while (rest.length > MAX_CHUNK) {
      const head = rest.slice(0, MAX_CHUNK);
      const cut = Math.max(head.lastIndexOf('. '), head.lastIndexOf('? '), head.lastIndexOf('! '), head.lastIndexOf('; '), head.lastIndexOf(', '));
      const at = cut > 40 ? cut + 1 : head.lastIndexOf(' ') > 40 ? head.lastIndexOf(' ') : MAX_CHUNK;
      chunks.push(rest.slice(0, at).trim());
      rest = rest.slice(at).trim();
    }
    if (rest) chunks.push(rest);
  }
  return chunks.map(chunk => ({ text: chunk, lang: isVietnamese(chunk) ? 'vi' : 'en' }));
}
export const ttsUrl = ({ text, lang }) => `${TTS}&tl=${lang}&q=${encodeURIComponent(text)}`;

let playing = null; // { audios, stopped }

// Google chặn khi có Referer: chỉ tắt Referer lúc tải âm thanh (Firebase cần Referer nên không tắt cho cả trang).
function loadAudio(url) {
  const meta = document.createElement('meta');
  meta.name = 'referrer';
  meta.content = 'no-referrer';
  document.head.append(meta);
  const audio = new Audio();
  audio.preload = 'auto';
  audio.src = url;
  audio.load();
  meta.remove();
  return audio;
}

function speakWithMachine(chunks, onEnd) {
  const engine = synth();
  if (!engine) { onEnd(); return; }
  engine.cancel();
  let left = chunks.length;
  for (const chunk of chunks) {
    const utterance = new SpeechSynthesisUtterance(chunk.text);
    utterance.lang = chunk.lang === 'vi' ? 'vi-VN' : 'en-US';
    const done = () => { left -= 1; if (left === 0) onEnd(); };
    utterance.onend = done;
    utterance.onerror = done;
    engine.speak(utterance);
  }
}

// Đọc text; onEnd gọi khi đọc xong hoặc bị dừng. Trả về false nếu không có gì để đọc.
export function speak(text, onEnd = () => {}) {
  stopSpeaking();
  const chunks = speechChunks(text);
  if (!chunks.length || typeof document === 'undefined') return false;
  const current = { audios: [], stopped: false };
  playing = current;
  const finish = () => { if (playing === current) playing = null; if (!current.stopped) { current.stopped = true; onEnd(); } };
  const fallback = from => { if (current.stopped || playing !== current) return; current.audios.forEach(audio => audio.pause()); speakWithMachine(chunks.slice(from), finish); };
  current.audios = chunks.map(chunk => loadAudio(ttsUrl(chunk)));
  const playAt = index => {
    if (current.stopped || playing !== current) return;
    if (index >= current.audios.length) return finish();
    const audio = current.audios[index];
    audio.onended = () => playAt(index + 1);
    audio.onerror = () => fallback(index);
    audio.play().catch(() => fallback(index));
  };
  playAt(0);
  return true;
}

export function stopSpeaking() {
  if (playing) {
    const current = playing;
    playing = null;
    current.stopped = true;
    current.audios.forEach(audio => { audio.onended = null; audio.onerror = null; audio.pause(); });
  }
  synth()?.cancel();
}

// Chép vào bộ nhớ tạm; trình duyệt chặn thì dùng cách cũ (execCommand).
export async function copyToClipboard(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* thử cách cũ */ }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch { return false; }
}
