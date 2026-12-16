// Quan trọng / Tạm dừng / Ẩn cho cây Bộ thẻ (Phòng học), anh chốt 2026-11-25.
// Admin bấm bánh răng ở một dòng (học kỳ, học phần, giảng viên, bài): cờ áp cho dòng đó và mọi dòng con, mọi người dùng theo.
// Lưu ở shared/deckFlags { nodes: { [nodeId]: { important, paused, hidden } } }.
//   Quan trọng: nền vàng + ngôi sao cạnh tên.
//   Tạm dừng: dòng mờ, ba cột "–", không cộng lên dòng cha, học dòng cha thì bỏ qua (bấm thẳng vào thì vẫn học như thường).
//   Ẩn: gom vào mục "Đã ẩn" cuối cây, không cộng lên dòng cha, học dòng cha thì bỏ qua.
export const FLAG_KEYS = ['important', 'paused', 'hidden'];
export const FLAG_LABELS = { important: 'Quan trọng', paused: 'Tạm dừng', hidden: 'Ẩn' };

const cleanFlags = flags => (flags && typeof flags === 'object' && !Array.isArray(flags) ? flags : {});

// Cờ thực tế của mọi dòng: { important, paused, hidden, from: { key: id dòng đặt cờ } } (kế thừa từ dòng cha gần nhất).
export function effectiveFlags(tree, flags = {}) {
  const saved = cleanFlags(flags);
  const byId = new Map(tree.map(node => [node.id, node]));
  const result = new Map();
  const resolve = node => {
    if (result.has(node.id)) return result.get(node.id);
    const parent = node.parentId && byId.get(node.parentId) ? resolve(byId.get(node.parentId)) : null;
    const own = cleanFlags(saved[node.id]);
    const entry = { from: {} };
    for (const key of FLAG_KEYS) {
      if (parent?.[key]) { entry[key] = true; entry.from[key] = parent.from[key]; }
      else if (own[key] === true) { entry[key] = true; entry.from[key] = node.id; }
      else entry[key] = false;
    }
    result.set(node.id, entry);
    return entry;
  };
  tree.forEach(resolve);
  return result;
}

// Bộ thẻ có được tính / đưa vào lượt học của dòng `nodeId` không.
// Mở thẳng một bộ tạm dừng / một bộ trong mục "Đã ẩn" thì vẫn học như thường.
export function deckCounts(effective, deckNodeId, fromNodeId = '') {
  const flags = effective.get(deckNodeId);
  if (!flags) return true;
  if (flags.paused && !effective.get(fromNodeId)?.paused) return false;
  if (flags.hidden && !effective.get(fromNodeId)?.hidden) return false;
  return true;
}

// Dòng đầu tiên bị ẩn (không tính dòng con của dòng đã ẩn): xếp vào mục "Đã ẩn".
export const hiddenRoots = (tree, effective) => tree.filter(node => effective.get(node.id)?.from.hidden === node.id);

// Đường dẫn ngắn của dòng ẩn (tên các dòng cha, bỏ tên Trường), ví dụ "HK IV › Anh văn II".
export function parentTrail(tree, node) {
  const names = [];
  for (let id = node.parentId; id; id = tree.find(item => item.id === id)?.parentId) {
    const parent = tree.find(item => item.id === id);
    if (parent && parent.level > 0) names.unshift(parent.name);
  }
  return names.join(' › ');
}

// Bật/tắt một cờ (trả về bản cờ mới, bỏ dòng không còn cờ nào).
export function toggleFlag(flags, nodeId, key) {
  const next = { ...cleanFlags(flags) };
  const own = { ...cleanFlags(next[nodeId]) };
  if (own[key]) delete own[key]; else own[key] = true;
  if (Object.keys(own).length) next[nodeId] = own; else delete next[nodeId];
  return next;
}

// Tag của bộ thẻ (0.6.76, anh chốt 2026-12-16): gắn cho cả bộ, Admin/Mod đổi ở bánh răng, ai cũng thấy.
// Lưu ở shared/deckFlags { tags: { [deckId]: key } }; bộ chưa gán thì không có dòng (thẻ cũ để trống, anh tự gán).
export const DECK_TAGS = [
  { key: 'luong-gia', label: 'Lượng giá', hint: 'Bộ câu hỏi trong slide bài giảng, giáo trình' },
  { key: 'cung-co', label: 'Củng cố', hint: 'Tạo từ slide bài giảng' },
  { key: 'trong-tam', label: 'Trọng tâm', hint: 'Đề cương của giảng viên' },
  { key: 'thu-suc', label: 'Thử sức', hint: 'Bài kiểm tra quá trình' },
  { key: 'tham-khao', label: 'Tham khảo', hint: 'Sưu tầm từ các nguồn khác' }
];
const TAG_BY_KEY = new Map(DECK_TAGS.map(tag => [tag.key, tag]));
export const deckTag = (tags, deckId) => TAG_BY_KEY.get(cleanFlags(tags)[deckId]) || null;
// Đổi tag một bộ (key rỗng / lạ = bỏ tag).
export function setDeckTag(tags, deckId, key) {
  const next = { ...cleanFlags(tags) };
  if (TAG_BY_KEY.has(key)) next[deckId] = key; else delete next[deckId];
  return next;
}
