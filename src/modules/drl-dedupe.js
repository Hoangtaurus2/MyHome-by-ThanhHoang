// So trùng bài quét ĐRL bằng script (không tốn token), anh chốt 2026-12-16:
//   • KHÔNG so link (cùng một bài mà mỗi lần quét link có thể khác).
//   • So tiêu đề (dòng đầu của bài) trước; tiêu đề gần giống thì so nội dung; nội dung giống ≥ 80% là trùng → bỏ qua.
//   • Bài trùng ≥ 80% nhưng ngày hoặc số điểm khác bài gốc = bài cập nhật → tạo sự kiện mới, gắn tag "Cập nhật".
// Bài đã quét lưu gọn: { id, c: STT CLB, t: giờ đăng (giây), h: tiêu đề chuẩn hoá, n: nội dung chuẩn hoá, f: ngày + điểm trong bài, st: trạng thái, ev: khoá sự kiện }.
export const SAME_RATIO = 0.8;
export const STORED_TEXT = 1500;
// Trạng thái bài: k không có key · e sự kiện · u sự kiện cập nhật · x Haiku loại · d trùng bài đã có · g gộp vào sự kiện đã có (sau Haiku) · c cần điền.
export const POST_STATUS = { plain: 'k', event: 'e', update: 'u', dropped: 'x', duplicate: 'd', merged: 'g' };

// NFKD: chữ đậm / nghiêng trang trí (𝐍𝐔𝐂, 𝑨) về chữ thường; chữ Việt bình thường cho kết quả như NFD trước đây.
const fold = value => String(value || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
// Chuẩn hoá: bỏ dấu, link, hashtag, emoji, kí tự lạ, khoảng trắng thừa.
export const normalizeText = text => fold(text).replace(/https?:\/\/\S+|www\.\S+/g, ' ').replace(/#\S+/g, ' ').replace(/[^a-z0-9/]+/g, ' ').replace(/\s+/g, ' ').trim();
// Tiêu đề = dòng đầu có chữ của bài (bài Facebook không có tiêu đề riêng).
export function titleOf(text) {
  const line = String(text || '').split('\n').map(normalizeText).find(value => value.replace(/[^a-z]/g, '').length >= 4) || '';
  return line.slice(0, 120);
}

const words = text => String(text || '').split(' ').filter(word => word.length > 1 || /\d/.test(word));
// Tiêu đề gần giống: ≥ 80% từ của tiêu đề ngắn hơn có trong tiêu đề kia, hoặc tiêu đề này chứa tiêu đề kia.
export function titleSimilar(a, b) {
  if (!a || !b) return false;
  if (a === b || a.includes(b) || b.includes(a)) return true;
  const left = new Set(words(a)); const right = new Set(words(b));
  if (!left.size || !right.size) return false;
  const shared = [...left].filter(word => right.has(word)).length;
  return shared / Math.min(left.size, right.size) >= SAME_RATIO;
}
// Nội dung giống nhau: tỉ lệ cụm 3 từ của bài ngắn hơn có trong bài kia (bài chia sẻ thêm lời vẫn tính là giống).
const grams = text => { const list = words(text); const out = new Set(); for (let i = 0; i + 2 < list.length; i += 1) out.add(`${list[i]} ${list[i + 1]} ${list[i + 2]}`); if (!out.size && list.length) out.add(list.join(' ')); return out; };
export function contentRatio(a, b) {
  const left = grams(a); const right = grams(b);
  if (!left.size || !right.size) return 0;
  const [small, big] = left.size <= right.size ? [left, right] : [right, left];
  let shared = 0; small.forEach(gram => { if (big.has(gram)) shared += 1; });
  return shared / small.size;
}

// Ngày (dd/mm) và số điểm nhắc trong bài, để nhận bài cập nhật (đổi ngày, đổi điểm).
export function factsOf(text) {
  const folded = fold(text);
  const dates = [...folded.matchAll(/\b(\d{1,2})\s*[/.-]\s*(\d{1,2})(?:\s*[/.-]\s*\d{2,4})?\b/g)]
    .map(match => [Number(match[1]), Number(match[2])]).filter(([d, m]) => d >= 1 && d <= 31 && m >= 1 && m <= 12).map(([d, m]) => `${d}/${m}`);
  const points = [...folded.matchAll(/([+-]?\s?\d+(?:[.,]\d+)?)\s*(?:diem|d\b|drl)/g)].map(match => match[1].replace(/\s/g, '').replace(',', '.'));
  return [...new Set(dates)].sort().join(' ') + '|' + [...new Set(points)].sort().join(' ');
}
const factsDiffer = (a, b) => {
  const [dateA = '', pointA = ''] = String(a || '').split('|'); const [dateB = '', pointB = ''] = String(b || '').split('|');
  return (dateA && dateB && dateA !== dateB) || (pointA && pointB && pointA !== pointB);
};

// Bài trong file → bản gọn để so và lưu.
export const compactPost = (post, id = '') => ({ id, c: String(post.stt || ''), t: Number(post.time) || 0, h: titleOf(post.text), n: normalizeText(post.text).slice(0, STORED_TEXT), f: factsOf(post.text) });

// So 1 bài với các bài đã có. Trả { kind: 'new' } | { kind: 'duplicate', of } | { kind: 'update', of }.
// Bài cũ cùng tiêu đề + nội dung ≥ 80%: ngày/điểm giống → trùng; khác → cập nhật (lấy bài gốc giống nhất).
export function matchPost(item, known) {
  let best = null; let bestRatio = 0;
  for (const other of known) {
    if (!titleSimilar(item.h, other.h)) continue;
    const ratio = contentRatio(item.n, other.n);
    if (ratio >= SAME_RATIO && ratio > bestRatio) { best = other; bestRatio = ratio; }
  }
  if (!best) return { kind: 'new' };
  const sameAsSome = known.some(other => other !== best && titleSimilar(item.h, other.h) && contentRatio(item.n, other.n) >= SAME_RATIO && !factsDiffer(item.f, other.f));
  return factsDiffer(item.f, best.f) && !sameAsSome ? { kind: 'update', of: best } : { kind: 'duplicate', of: best };
}

// Kho bài đã quét của 1 CLB: gộp bài cũ + bài mới (bỏ trùng id + giờ), bỏ bài đăng cũ hơn ~6 tháng (tài liệu Firestore tối đa 1 MB).
export const KEEP_POST_DAYS = 183;
export function keptPosts(old, added, nowMs = Date.now()) {
  const cutoff = nowMs / 1000 - KEEP_POST_DAYS * 86400;
  const seen = new Set(); const out = [];
  for (const post of [...old, ...added]) {
    const id = `${post.id}|${post.t}`;
    if (seen.has(id) || (Number(post.t) > 0 && Number(post.t) < cutoff)) continue;
    seen.add(id); out.push(post);
  }
  return out;
}
