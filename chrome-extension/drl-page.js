// TỰ TẠO từ src/modules/drl-scan.js bằng scripts/build-extension.mjs — đừng sửa tay.
// OPTIONS: { max: số bài mỗi CLB, scrollMin, scrollMax: nghỉ ngẫu nhiên giữa 2 lần cuộn (ms) }.
export async function scanClubPage(KNOWN, OPTIONS) {
try {
const scanOrder = function scanOrder(posts, known, max = 20, oldInARow = 2) {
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
};
const MAX = Math.max(1, Math.min(100, Number(OPTIONS && OPTIONS.max) || 20));
const SCROLL_MIN = Math.max(300, Math.min(10000, Number(OPTIONS && OPTIONS.scrollMin) || 1300));
const SCROLL_MAX = Math.max(SCROLL_MIN, Math.min(10000, Number(OPTIONS && OPTIONS.scrollMax) || SCROLL_MIN));
const scrollWait = () => SCROLL_MIN + Math.random() * (SCROLL_MAX - SCROLL_MIN);
const SCROLLS = Math.min(60, Math.ceil(MAX / 2) + 10);
if (/checkpoint/.test(location.pathname) || /tạm thời bị chặn|temporarily blocked/i.test(document.body.innerText.slice(0, 4000))) return { blocked: true };
window.__cap = []; window.__xs = new Set();
{ const o = XMLHttpRequest.prototype.open, sd = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (m, u) { this.__u = u; return o.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function () { this.addEventListener('load', () => { if (/graphql/.test(this.__u)) window.__cap.push(this.responseText); }); return sd.apply(this, arguments); };
  // Facebook có thể giữ sẵn hàm send gốc (bỏ qua bản vá ở trên): bắt thêm lúc Facebook ĐỌC chữ trả về (getter responseText/response).
  for (const name of ['responseText', 'response']) { const d = Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype, name); if (!d || !d.get) continue;
    Object.defineProperty(XMLHttpRequest.prototype, name, { configurable: true, get() { const v = d.get.call(this); try { if (typeof v === 'string' && /graphql/.test(this.responseURL || '')) { this.__t = v; window.__xs.add(this); } } catch (e) {} return v; } }); }
  // Facebook có lúc tải thêm bài bằng fetch thay cho XHR: bắt cả hai, nếu không chỉ đọc được bài có sẵn lúc mở trang.
  const f = window.fetch; window.fetch = function (input) { const u = String(input && input.url || input); return f.apply(this, arguments).then(res => { if (/graphql/.test(u)) res.clone().text().then(t => window.__cap.push(t)).catch(() => {}); return res; }); }; }
const clean = u => { if (/permalink\.php|story\.php/.test(u)) { const q = new URL(u).searchParams; return 'https://www.facebook.com/permalink.php?story_fbid=' + q.get('story_fbid') + '&id=' + q.get('id'); } return u.split('?')[0]; };
const parse = () => { const chunks = [];
  for (const s of [...document.querySelectorAll('script[type="application/json"]')].map(x => x.textContent).concat(window.__cap, [...window.__xs].map(x => x.__t || ''))) { for (const line of s.split('\n')) { if (!line.trim()) continue; try { chunks.push(JSON.parse(line.replace(/^for \(;;\);/, ''))); } catch (e) {} } }
  function find(o, pred, d = 0) { if (!o || typeof o !== 'object' || d > 50) return; if (pred(o)) return o; for (const k in o) { const r = find(o[k], pred, d + 1); if (r !== undefined) return r; } }
  function findAll(o, pred, out, d = 0) { if (!o || typeof o !== 'object' || d > 50) return out; if (pred(o)) out.push(o); for (const k in o) findAll(o[k], pred, out, d + 1); return out; }
  const posts = {}; const re = /facebook\.com\/([^\/]+\/(posts|videos)\/|permalink\.php|story\.php|reel\/)/;
  function walk(o, st, d = 0) { if (!o || typeof o !== 'object' || d > 70) return; const isS = o.__typename === 'Story';
    if (isS && typeof o.url === 'string' && re.test(o.url) && !o.url.includes('comment_id')) { const root = st[0] || o; const u = clean(o.url); const ct = find(root, x => typeof x.creation_time === 'number'); const ms = [...new Set(findAll(root, x => x.message && typeof x.message.text === 'string' && x.message.text.length > 0, []).map(x => x.message.text))].join('\n'); const p = posts[u] || (posts[u] = { u }); if (ct && !p.t) p.t = ct.creation_time; if (ms.length > (p.m || '').length) p.m = ms; if (find(root, x => x.is_pinned === true || x.pinned === true)) p.pinned = true; }
    if (isS) st.push(o); for (const k in o) walk(o[k], st, d + 1); if (isS) st.pop(); }
  chunks.forEach(c => walk(c, [])); return Object.values(posts); };
await new Promise(r => setTimeout(r, 1500));
let result = scanOrder(parse(), KNOWN, MAX);
for (let i = 0; i < SCROLLS && !result.done; i++) { window.scrollTo(0, document.body.scrollHeight); await new Promise(r => setTimeout(r, scrollWait())); result = scanOrder(parse(), KNOWN, MAX); }
const login = !result.posts.length && Boolean(document.querySelector('input[name="email"], input[name="pass"]'));
return ({ login, seen: result.posts.length, visible: document.visibilityState === 'visible', posts: result.fresh.map(p => ({ u: p.u, t: p.t, m: String(p.m || '').slice(0, 8000), pinned: p.pinned })) });
} catch (error) { return { error: String(error && error.message || error) }; }
}

// Dùng ở trang điều khiển của tiện ích: đọc CSV trang Danh sách CLB của sheet ĐRL, nhận key ĐRL, ghi giờ đăng.
export function parseCsv(text) {
  const rows = []; let row = []; let cell = ''; let quoted = false;
  const source = String(text || '').replace(/^﻿/, '');
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') { cell += '"'; i += 1; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') { row.push(cell); cell = ''; }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[i + 1] === '\n') i += 1;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += char;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(cells => cells.some(value => value.trim()));
}
export const foldText = value => String(value || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
const DRL_KEYS = [/\bdrl\b/, /\bd\.?\s?rl\b/, /diem\s*ren\s*luyen/, /diem\s*rl\b/, /ren\s*luyen/, /\btc\s?0?[1-5]\b/, /tieu\s*chi\s*0?[1-5]\b/, /cong\s*diem/, /\+\s?\d+(?:[.,]\d+)?\s*diem/];
export const hasDrlKey = text => { const folded = foldText(text); return DRL_KEYS.some(key => key.test(folded)); };
export function postTime(seconds) {
  if (!Number.isFinite(seconds)) return '';
  const iso = new Date(seconds * 1000 + 7 * 3600e3).toISOString();
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)} ${iso.slice(11, 19)}`;
}
