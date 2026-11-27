// Học theo lv (anh dặn 2026-11-27): mỗi lần học xong bộ thẻ thì lên 1 lv, tối đa Lv 3.
//   Lv 0: câu hỏi và ý chọn giữ thứ tự gốc (1234, abcd).
//   Lv 1: câu hỏi giữ thứ tự, ý chọn đảo khi gặp lại câu (1bdac).
//   Lv 2: cả câu hỏi và ý chọn đều đảo (1324).
//   Lv 3: như Lv 2, các ý chọn trong suốt; rê chuột (web, app) hoặc chạm (điện thoại) thì hiện lại.
// Người dùng chọn lại được bất kỳ lv nào đã đạt (lưu trên máy, theo tài khoản và mục đang học).
export const MAX_LEVEL = 3;
export const LEVELS = [0, 1, 2, 3];
const LEVEL_KEY = 'myhome-study-level';

export const reachedLevel = completions => Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number(completions) || 0)));
export const shufflesChoices = level => level >= 1;
export const shufflesQuestions = level => level >= 2;
export const hidesChoices = level => level >= 3;

// Lv đang dùng: lv đã chọn (nếu còn hợp lệ), không thì lv cao nhất đã đạt.
export function pickLevel(saved, reached) {
  const value = Number(saved);
  return Number.isInteger(value) && value >= 0 && value <= reached ? value : reached;
}

export function shuffled(list, random = Math.random) {
  const result = [...list];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
}

// Thứ tự hàng câu hỏi theo lv: Lv 2+ xáo trộn, dưới Lv 2 trả về thứ tự gốc (theo số seq lúc bắt đầu học; câu bấm Lại thêm vào cuối giữ ở cuối).
export function orderQueue(entries, level, random = Math.random) {
  if (shufflesQuestions(level)) return shuffled(entries, random);
  const seq = entry => entry.seq ?? Infinity;
  return [...entries].sort((a, b) => seq(a) - seq(b));
}

const readAll = storage => {
  try { const value = JSON.parse(storage?.getItem(LEVEL_KEY) || '{}'); return value && typeof value === 'object' ? value : {}; } catch { return {}; }
};
export function savedLevel(uid, nodeId, storage = globalThis.localStorage) {
  return readAll(storage)[uid]?.[nodeId];
}
// level = null: bỏ lv đã chọn (vừa lên lv mới thì tự dùng lv mới).
export function saveLevel(uid, nodeId, level, storage = globalThis.localStorage) {
  if (!uid || !nodeId || !storage) return;
  const all = readAll(storage);
  const mine = { ...(all[uid] || {}) };
  if (level === null) delete mine[nodeId];
  else mine[nodeId] = level;
  all[uid] = mine;
  try { storage.setItem(LEVEL_KEY, JSON.stringify(all)); } catch { /* bỏ qua */ }
}

// Dãy nút "Lv 0 1 2 3" cạnh các ô thao tác dưới thẻ; lv chưa đạt thì khoá.
export function levelButtons(level, reached) {
  return `<span class="study-levels" role="group" aria-label="Chọn lv">${LEVELS.map(value => {
    const locked = value > reached;
    const tip = locked ? `Học xong bộ thẻ thêm ${value - reached} lần để mở Lv ${value}` : LEVEL_TIPS[value];
    return `<button type="button" class="study-ai-btn study-level-btn${value === level ? ' is-active' : ''}" data-study-level="${value}" aria-pressed="${value === level}"${locked ? ' disabled' : ''} aria-label="Lv ${value}: ${tip}" data-tip="${tip}">Lv${value}</button>`;
  }).join('')}</span>`;
}
const LEVEL_TIPS = ['Không đảo câu hỏi, ý chọn', 'Đảo ý chọn', 'Đảo câu hỏi và ý chọn', 'Ẩn ý chọn, rê chuột hoặc chạm để hiện'];
