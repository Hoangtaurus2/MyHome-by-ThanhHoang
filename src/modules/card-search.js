// Tìm trong các bộ thẻ người dùng đọc được: nhóm theo bộ, có đoạn trích để tô chỗ khớp.
// Không phụ thuộc Firebase để kiểm thử được.
import { searchCards, searchKey } from './anki-cards.js';
import { stripFormat } from './anki-format.js';

const MAX_DECKS = 40;
const HITS_PER_DECK = 3;
const SNIPPET_CHARS = 70;

// Chữ đã bỏ dấu và, với mỗi ký tự của nó, vị trí tương ứng trong dòng gốc.
function foldLine(line) {
  let text = '';
  const origin = [];
  let position = 0;
  for (const character of line) {
    const part = /\s/.test(character) ? (text.endsWith(' ') ? '' : ' ') : searchKey(character);
    text += part;
    origin.push(...Array(part.length).fill(position));
    position += character.length;
  }
  return { text, origin };
}

const tail = text => (text.length > SNIPPET_CHARS ? `…${text.slice(-SNIPPET_CHARS)}` : text);
const head = text => (text.length > SNIPPET_CHARS ? `${text.slice(0, SNIPPET_CHARS)}…` : text);

// Tách dòng thành phần trước, chỗ khớp, phần sau; đọc thẳng được nên bỏ dấu định dạng.
export function splitMatch(line, query) {
  const plain = stripFormat(line).trim();
  const needle = searchKey(query);
  const { text, origin } = foldLine(plain);
  const start = text.indexOf(needle);
  if (start < 0) return { before: '', matched: '', after: head(plain) };
  const from = origin[start];
  const to = origin[start + needle.length] ?? plain.length;
  return { before: tail(plain.slice(0, from)), matched: plain.slice(from, to).trimEnd(), after: head(plain.slice(to)) };
}

const escapeText = value => String(value ?? '').replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]);

// Một dòng chữ (đã thoát HTML) với mọi chỗ khớp được tô <mark>, dùng cho khung xem trước.
export function highlightHtml(line, query) {
  const text = String(line ?? '');
  const needle = searchKey(query);
  const { text: folded, origin } = foldLine(text);
  let html = '';
  let at = 0;
  for (let start = needle ? folded.indexOf(needle) : -1; start >= 0; start = folded.indexOf(needle, start + needle.length)) {
    const from = origin[start];
    const to = origin[start + needle.length] ?? text.length;
    if (from < at) continue;
    html += `${escapeText(text.slice(at, from))}<mark>${escapeText(text.slice(from, to))}</mark>`;
    at = to;
  }
  return html + escapeText(text.slice(at));
}

// decks: [{ id, label, cards }]. Bộ khớp nhiều hơn lên trên, thẻ ẩn không bao giờ hiện.
export function searchDecks(decks, query) {
  const groups = (decks || []).flatMap(deck => {
    const found = searchCards((deck.cards || []).filter(card => !card.hidden), query);
    if (!found.length) return [];
    const hits = found.slice(0, HITS_PER_DECK).map(({ card, index, match }) => ({ cardId: card.id, number: index + 1, ...splitMatch(match, query) }));
    return [{ deckId: deck.id, label: deck.label, count: found.length, hits }];
  }).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'vi'));
  return { decks: groups.slice(0, MAX_DECKS), totalDecks: groups.length };
}

// Bộ nào được đưa vào tìm: chỉ Admin thấy bản nháp, mọi vai trò khác chỉ bộ đã đăng.
export const searchableEntries = (index, role) => Object.entries(index || {})
  .filter(([, meta]) => meta.cards > 0 && (role === 'admin' || meta.status === 'published'));
