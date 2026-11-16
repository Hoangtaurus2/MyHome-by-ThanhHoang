// Ba nút Copy · Dịch · Đọc nằm trước dãy logo AI ở màn thẻ Phòng học (mọi vai dùng được, không tính lượt).
// Copy: chép nội dung thẻ (trắc nghiệm: câu hỏi + các lựa chọn, đã lật thì kèm đáp án đúng; thẻ lật: mặt trước + mặt sau).
// Dịch: thay chữ ngay trên thẻ, từng phần dịch riêng nên giữ bố cục; bấm lại về bản gốc. Thẻ tiếng Việt → tiếng Anh, còn lại → tiếng Việt.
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
  return isVietnamese(main || Object.values(fields).join('\n')) ? 'en' : 'vi';
};

// Google Dịch bản miễn phí (không cần khoá). Dịch từng dòng để giữ xuống dòng, thụt lề và gạch đầu dòng.
const ENDPOINT = 'https://translate.googleapis.com/translate_a/single?client=gtx&dt=t&sl=auto';
async function googleTranslate(text, target, fetcher) {
  const response = await fetcher(`${ENDPOINT}&tl=${target}&q=${encodeURIComponent(text)}`);
  if (!response.ok) throw new Error(`Google Dịch trả lỗi ${response.status}`);
  const data = await response.json();
  return (data?.[0] || []).map(part => part?.[0] || '').join('');
}

// Tách phần đầu dòng (thụt lề, "- ", "→ ", "1. ", "a) ") để giữ nguyên, chỉ dịch phần chữ.
const LINE_HEAD = /^(\s*(?:[-–•→+*>]\s+|\d+[.)]\s+|[a-zA-Z][.)]\s+)?)(.*)$/;
const SEPARATOR = '\n';

// Tách một dòng thành từng câu (sau . ? ! … và khoảng trắng); câu ngắn giữ nguyên.
export function splitSentences(text) {
  const parts = String(text || '').split(/(?<=[.?!…]["”’')\]]*)\s+(?=["“‘(\[]?[A-ZÀ-Ỹ0-9])/u).map(item => item.trim()).filter(Boolean);
  return parts.length ? parts : [String(text || '').trim()];
}

// Chỗ trống "___" của câu điền từ: gửi Google dạng "[___]" (đo 2026-11-16: để "___" trần thì Google tự điền từ vào), dịch xong trả lại "___".
export const protectBlanks = text => String(text).replace(/_{2,}/g, '[___]');
export const restoreBlanks = text => String(text).replace(/[[(]\s*_+\s*[\])]/g, '___');

// Dịch cả thẻ: mỗi câu dịch riêng để câu gốc và câu dịch khớp nhau (pairs), vẫn giữ thụt lề, đầu dòng và dòng trống.
// result[key]: chữ dịch đủ (dòng nào ra dòng đó); result.pairs[key]: [{ head, sentences: [{ src, dst }] }] theo từng dòng (dòng trống: null).
export async function translateCard(card, { fetcher = (...args) => fetch(...args) } = {}) {
  const fields = translatableFields(card);
  const target = translateTarget(fields);
  const entries = Object.entries(fields);
  // Gom mọi câu của cả thẻ vào một lần gọi (ít lượt, nhanh).
  const pieces = [];
  const layout = entries.map(([key, value]) => ({
    key,
    lines: String(value).split('\n').map(line => {
      const [, head, body] = line.match(LINE_HEAD);
      if (!body.trim()) return { blank: line };
      return { head, sentences: splitSentences(body).map(src => { pieces.push(protectBlanks(src)); return { src, index: pieces.length - 1 }; }) };
    })
  }));
  // Gom theo ngôn ngữ: câu tiếng Việt một lần gọi, câu còn lại một lần gọi. Gộp chung thì Google có khi nhận cả khối là
  // tiếng Việt (vd giải thích tiếng Việt dài hơn câu hỏi tiếng Anh) và trả nguyên văn, không dịch.
  const translated = [];
  const groups = [[], []];
  pieces.forEach((piece, index) => groups[isVietnamese(piece) ? 1 : 0].push(index));
  await Promise.all(groups.filter(group => group.length).map(async group => {
    const list = group.map(index => pieces[index]);
    let out = (await googleTranslate(list.join(SEPARATOR), target, fetcher)).split(SEPARATOR);
    // Google gộp/tách câu khác đi thì dịch từng câu một cho chắc.
    if (out.length !== list.length) out = await Promise.all(list.map(piece => googleTranslate(piece, target, fetcher)));
    group.forEach((index, position) => { translated[index] = out[position]; });
  }));
  const result = { target, choices: {}, pairs: {} };
  for (const { key, lines } of layout) {
    const rows = lines.map(line => line.blank !== undefined ? null : { head: line.head, sentences: line.sentences.map(item => ({ src: item.src, dst: restoreBlanks(translated[item.index] || '').trim() })) });
    const text = lines.map((line, index) => line.blank !== undefined ? line.blank : `${line.head}${rows[index].sentences.map(item => item.dst).join(' ')}`).join('\n');
    result.pairs[key] = rows;
    if (key.startsWith('choices.')) result.choices[Number(key.slice(8))] = text;
    else result[key] = text;
  }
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
