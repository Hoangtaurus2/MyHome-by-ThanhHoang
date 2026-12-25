// Quét ĐRL: phần đọc bài trong trang CLB (tiện ích MyHome dùng, scripts/build-extension.mjs tạo ra chrome-extension/drl-page.js)
// và phần nhận key ĐRL + nhờ Haiku điền điểm/tiêu chí/ngày (drl-import.js dùng khi anh bấm Cập nhật).
//   - Gặp 2 bài cũ liên tiếp thì dừng cuộn. Bài cũ = trùng mã link bài, hoặc trùng giờ đăng tới từng giây.
//   - Bài có key ĐRL (không phân biệt hoa thường, dấu) → Haiku; thiếu thông tin thì gắn cờ cần xem lại.
// Hàm thuần để test (tests/drl-scan.test.mjs).
import { parseCsv } from './drl-events.js';

export const MAX_POSTS = 20;

// Bỏ dấu, viết thường: "Điểm Rèn Luyện" → "diem ren luyen"; NFKD để chữ đậm trang trí (𝐃𝐑𝐋) cũng nhận ra key.
export const foldText = value => String(value || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();

// Key ĐRL (so trên chữ đã bỏ dấu, viết thường). Thà bắt dư để Haiku loại còn hơn sót.
const DRL_KEYS = [
  /\bdrl\b/, /\bd\.?\s?rl\b/, /diem\s*ren\s*luyen/, /diem\s*rl\b/, /ren\s*luyen/,
  /\btc\s?0?[1-5]\b/, /tieu\s*chi\s*0?[1-5]\b/, /cong\s*diem/, /\+\s?\d+(?:[.,]\d+)?\s*diem/
];
export const hasDrlKey = text => { const folded = foldText(text); return DRL_KEYS.some(key => key.test(folded)); };

// Giờ đăng (giây Unix) → "dd/mm/yyyy hh:mm:ss" giờ Việt Nam.
export function postTime(seconds) {
  if (!Number.isFinite(seconds)) return '';
  const iso = new Date(seconds * 1000 + 7 * 3600e3).toISOString();
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)} ${iso.slice(11, 19)}`;
}

// Chạy cả trong trang Facebook (chèn bằng toString), nên chỉ dùng biến bên trong hàm.
// posts: [{ u, t, m, pinned }] theo thứ tự hiện trên trang. known: { links, times } (times dạng "dd/mm/yyyy hh:mm:ss").
// Trả { posts: bài đã xét (ghim trước, còn lại mới → cũ, tối đa max), fresh: bài mới, done: đã đủ để dừng cuộn }.
export function scanOrder(posts, known, max = 20, oldInARow = 2) {
  const stamp = t => { const iso = new Date(t * 1000 + 7 * 3600e3).toISOString(); return iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) + ' ' + iso.slice(11, 19); };
  const key = u => { const p = String(u || '').match(/pfbid([0-9A-Za-z]{8})/); if (p) return p[1]; const id = String(u || '').match(/(?:reel|videos|posts|story_fbid=)\/?(\d{6,})/); return id ? id[1] : ''; };
  const isOld = post => (key(post.u) && known.links.includes(key(post.u))) || (Number.isFinite(post.t) && known.times.includes(stamp(post.t)));
  const list = posts.filter(post => Number.isFinite(post.t));
  // Bài ghim: Facebook có đánh dấu thì dùng; không thì là các bài đầu trang cũ hơn bài ngay sau nó.
  const flagged = list.some(post => post.pinned);
  let lead = 0;
  if (!flagged) while (lead + 1 < list.length && list[lead].t < list[lead + 1].t) lead += 1;
  const pinned = flagged ? list.filter(post => post.pinned) : list.slice(0, lead);
  const rest = list.filter(post => !pinned.includes(post)).sort((a, b) => b.t - a.t);
  const ordered = pinned.map(post => ({ ...post, pinned: true })).concat(rest.map(post => ({ ...post, pinned: false }))).slice(0, max);
  const fresh = []; let run = 0; let done = ordered.length >= max;
  for (const post of ordered) {
    if (isOld(post)) { if (!post.pinned && (run += 1) >= oldInARow) { done = true; break; } continue; }
    if (!post.pinned) run = 0;
    fresh.push(post);
  }
  return { posts: ordered, fresh, done };
}

// Chữ gửi Haiku: bài ngắn gửi cả bài; bài dài gửi phần đầu + các đoạn quanh chữ khoá ĐRL và ngày tháng ở phía sau (thông tin điểm hay nằm cuối bài).
export const HAIKU_HEAD = 2500;
const NEAR = 250;
export function haikuText(text, limit = 4000) {
  const value = String(text || '');
  if (value.length <= limit) return value;
  const folded = foldText(value);
  const marks = [];
  for (const key of [...DRL_KEYS, /\b\d{1,2}\s*\/\s*\d{1,2}\b/]) {
    const re = new RegExp(key.source, 'g'); let match;
    while ((match = re.exec(folded))) { if (match.index >= HAIKU_HEAD) marks.push(match.index); if (re.lastIndex === match.index) re.lastIndex += 1; }
  }
  const spans = [];
  marks.sort((a, b) => a - b).forEach(at => { const from = Math.max(HAIKU_HEAD, at - NEAR); const to = Math.min(value.length, at + NEAR); const last = spans[spans.length - 1]; if (last && from <= last[1]) last[1] = Math.max(last[1], to); else spans.push([from, to]); });
  let out = value.slice(0, HAIKU_HEAD);
  for (const [from, to] of spans) { if (out.length >= limit) break; out += ` … ${value.slice(from, to)}`; }
  return out.slice(0, limit);
}

export function haikuPrompt(posts, todayIso) {
  const today = `${todayIso.slice(8, 10)}/${todayIso.slice(5, 7)}/${todayIso.slice(0, 4)}`;
  return `Em đọc các bài Facebook của CLB sinh viên HIU (hôm nay ${today}) để lấy thông tin điểm rèn luyện (ĐRL).
Mỗi bài có số thứ tự i, ngày đăng và nội dung. Với MỖI bài trả về 1 object:
{"i": số thứ tự, "drl": true nếu bài cho điểm rèn luyện khi tham gia một hoạt động (hoặc báo trừ điểm), false nếu chỉ nhắc chung chung / tổng kết / không có hoạt động,
 "points": chỉ con số (vd "3", trừ điểm ghi "-5"; nhiều mức theo khoa/đối tượng thì lấy mức chung cho "các khoa còn lại", thường là mức thấp hơn), "criterion": "TC1".."TC5",
 "start": ngày bắt đầu dd/mm/yyyy, "end": ngày kết thúc hoặc hạn tham gia dd/mm/yyyy (1 ngày thì bằng start),
 "missing": các thông tin bài KHÔNG ghi trong số points, criterion, start (mảng, đủ thì [])}
Cách lấy ngày: bài ghi một khoảng thời gian (thời gian diễn ra, thời gian đăng ký / mở đơn / nhận bài, "từ 17/12 đến hết 25/12") thì start là ngày đầu, end là ngày cuối của khoảng đó; có cả thời gian diễn ra và thời gian đăng ký thì ưu tiên thời gian diễn ra. Năm thiếu thì lấy năm gần hôm nay nhất.
Chỉ ghi điều bài viết ra: bài không ghi rõ thì để "" và đưa vào missing. Bài drl=false thì các ô để "".
Trả về DUY NHẤT một mảng JSON, không thêm chữ nào khác.

Các bài:
${JSON.stringify(posts.map((post, i) => ({ i, posted: postTime(post.t).slice(0, 10), text: haikuText(post.m) })))}`;
}

const MISSING_LABEL = { points: 'số điểm', criterion: 'tiêu chí', start: 'ngày diễn ra' };
// Kết quả Haiku → mỗi bài { drl, points, criterion, start, end, ok, note }.
// Haiku lỗi / bỏ sót bài → { pending: true }: bài để chờ, lần Cập nhật sau gửi lại (không thành "cần điền").
export function parseHaiku(text, count) {
  const start = text.indexOf('['); const end = text.lastIndexOf(']');
  let items = [];
  try { items = start >= 0 && end > start ? JSON.parse(text.slice(start, end + 1)) : []; } catch { items = []; }
  return Array.from({ length: count }, (_, i) => {
    const item = (Array.isArray(items) ? items : []).find(entry => Number(entry?.i) === i);
    if (!item) return { pending: true };
    const pick = name => String(item[name] ?? '').trim();
    const filled = { drl: item.drl !== false, points: pick('points'), criterion: pick('criterion').toUpperCase(), start: pick('start'), end: pick('end') };
    if (!filled.drl) return { ...filled, points: '', criterion: '', start: '', end: '', ok: true, note: '' };
    return withMissing(filled);
  });
}
// Đánh dấu thiếu thông tin (sau khi Haiku điền / sau khi script bù ngày).
export function withMissing(filled) {
  const missing = Object.keys(MISSING_LABEL).filter(name => !filled[name]);
  return { ...filled, ok: !missing.length, note: missing.length ? `thiếu ${missing.map(name => MISSING_LABEL[name]).join(', ')}` : '' };
}

// Phần đọc bài chạy trong trang CLB: đọc dữ liệu gốc của bài (không đọc chữ trên màn hình), cuộn tới khi scanOrder báo đủ.
// Biến KNOWN, scanOrder, MAX (số bài tối đa), SCROLLS (số lần cuộn tối đa), scrollWait() (số ms nghỉ trước lần cuộn kế) do phần bọc ngoài cấp.
// Trả { posts: [{ u, t, m, pinned }] bài mới, seen, login, visible (trang có đang hiện trên màn hình) } hoặc { blocked }.
const PAGE_BODY = `if (/checkpoint/.test(location.pathname) || /tạm thời bị chặn|temporarily blocked/i.test(document.body.innerText.slice(0, 4000))) return { blocked: true };
window.__cap = []; window.__xs = new Set();
{ const o = XMLHttpRequest.prototype.open, sd = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (m, u) { this.__u = u; return o.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function () { this.addEventListener('load', () => { if (/graphql/.test(this.__u)) window.__cap.push(this.responseText); }); return sd.apply(this, arguments); };
  // Facebook có thể giữ sẵn hàm send gốc (bỏ qua bản vá ở trên): bắt thêm lúc Facebook ĐỌC chữ trả về (getter responseText/response).
  for (const name of ['responseText', 'response']) { const d = Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype, name); if (!d || !d.get) continue;
    Object.defineProperty(XMLHttpRequest.prototype, name, { configurable: true, get() { const v = d.get.call(this); try { if (typeof v === 'string' && /graphql/.test(this.responseURL || '')) { this.__t = v; window.__xs.add(this); } } catch (e) {} return v; } }); }
  // Facebook có lúc tải thêm bài bằng fetch thay cho XHR: bắt cả hai, nếu không chỉ đọc được bài có sẵn lúc mở trang.
  const f = window.fetch; window.fetch = function (input) { const u = String(input && input.url || input); return f.apply(this, arguments).then(res => { if (/graphql/.test(u)) res.clone().text().then(t => window.__cap.push(t)).catch(() => {}); return res; }); }; }
const clean = u => { if (/permalink\\.php|story\\.php/.test(u)) { const q = new URL(u).searchParams; return 'https://www.facebook.com/permalink.php?story_fbid=' + q.get('story_fbid') + '&id=' + q.get('id'); } return u.split('?')[0]; };
const parse = () => { const chunks = [];
  for (const s of [...document.querySelectorAll('script[type="application/json"]')].map(x => x.textContent).concat(window.__cap, [...window.__xs].map(x => x.__t || ''))) { for (const line of s.split('\\n')) { if (!line.trim()) continue; try { chunks.push(JSON.parse(line.replace(/^for \\(;;\\);/, ''))); } catch (e) {} } }
  function find(o, pred, d = 0) { if (!o || typeof o !== 'object' || d > 50) return; if (pred(o)) return o; for (const k in o) { const r = find(o[k], pred, d + 1); if (r !== undefined) return r; } }
  function findAll(o, pred, out, d = 0) { if (!o || typeof o !== 'object' || d > 50) return out; if (pred(o)) out.push(o); for (const k in o) findAll(o[k], pred, out, d + 1); return out; }
  const posts = {}; const re = /facebook\\.com\\/([^\\/]+\\/(posts|videos)\\/|permalink\\.php|story\\.php|reel\\/)/;
  function walk(o, st, d = 0) { if (!o || typeof o !== 'object' || d > 70) return; const isS = o.__typename === 'Story';
    if (isS && typeof o.url === 'string' && re.test(o.url) && !o.url.includes('comment_id')) { const root = st[0] || o; const u = clean(o.url); const ct = find(root, x => typeof x.creation_time === 'number'); const ms = [...new Set(findAll(root, x => x.message && typeof x.message.text === 'string' && x.message.text.length > 0, []).map(x => x.message.text))].join('\\n'); const p = posts[u] || (posts[u] = { u }); if (ct && !p.t) p.t = ct.creation_time; if (ms.length > (p.m || '').length) p.m = ms; if (find(root, x => x.is_pinned === true || x.pinned === true)) p.pinned = true; }
    if (isS) st.push(o); for (const k in o) walk(o[k], st, d + 1); if (isS) st.pop(); }
  chunks.forEach(c => walk(c, [])); return Object.values(posts); };
await new Promise(r => setTimeout(r, 1500));
let result = scanOrder(parse(), KNOWN, MAX);
for (let i = 0; i < SCROLLS && !result.done; i++) { window.scrollTo(0, document.body.scrollHeight); await new Promise(r => setTimeout(r, scrollWait())); result = scanOrder(parse(), KNOWN, MAX); }
const login = !result.posts.length && Boolean(document.querySelector('input[name="email"], input[name="pass"]'));
return ({ login, seen: result.posts.length, visible: document.visibilityState === 'visible', posts: result.fresh.map(p => ({ u: p.u, t: p.t, m: String(p.m || '').slice(0, 8000), pinned: p.pinned })) });`;

// Tiện ích MyHome (Cốc Cốc/Chrome): hàm chạy trong trang bằng chrome.scripting (world MAIN), trả kết quả trực tiếp.
// scripts/build-extension.mjs ghi ra chrome-extension/drl-page.js.
export function extensionPageSource() {
  return `// TỰ TẠO từ src/modules/drl-scan.js bằng scripts/build-extension.mjs — đừng sửa tay.
// OPTIONS: { max: số bài mỗi CLB, scrollMin, scrollMax: nghỉ ngẫu nhiên giữa 2 lần cuộn (ms) }.
export async function scanClubPage(KNOWN, OPTIONS) {
try {
const scanOrder = ${scanOrder.toString()};
const MAX = Math.max(1, Math.min(100, Number(OPTIONS && OPTIONS.max) || ${MAX_POSTS}));
const SCROLL_MIN = Math.max(300, Math.min(10000, Number(OPTIONS && OPTIONS.scrollMin) || 1300));
const SCROLL_MAX = Math.max(SCROLL_MIN, Math.min(10000, Number(OPTIONS && OPTIONS.scrollMax) || SCROLL_MIN));
const scrollWait = () => SCROLL_MIN + Math.random() * (SCROLL_MAX - SCROLL_MIN);
const SCROLLS = Math.min(60, Math.ceil(MAX / 2) + 10);
${PAGE_BODY}
} catch (error) { return { error: String(error && error.message || error) }; }
}

// Dùng ở trang điều khiển của tiện ích: đọc CSV trang Danh sách CLB của sheet ĐRL, nhận key ĐRL, ghi giờ đăng.
export ${parseCsv.toString()}
export const foldText = ${foldText.toString()};
const DRL_KEYS = [${DRL_KEYS.map(String).join(', ')}];
export const hasDrlKey = ${hasDrlKey.toString()};
export ${postTime.toString()}
`;
}
