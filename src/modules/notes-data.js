// Dữ liệu ghi chú (thuần JS, không phụ thuộc Firebase để test được).
export const MAX_NOTES = 200;
export const MAX_NOTE_LENGTH = 2000;

export const cleanNotes = value => (Array.isArray(value) ? value : [])
  .filter(item => item?.id && typeof item.text === 'string' && item.text.trim())
  .map(item => ({ id: String(item.id), text: item.text.slice(0, MAX_NOTE_LENGTH), createdAt: String(item.createdAt || ''), updatedAt: String(item.updatedAt || item.createdAt || '') }));

// Thêm mới (không có id) hoặc sửa ghi chú cùng id; ghi chú mới nhất ở đầu.
export function upsertNote(items, note, now = new Date().toISOString()) {
  const text = String(note?.text || '').trim().slice(0, MAX_NOTE_LENGTH);
  if (!text) throw new Error('Ghi chú đang trống.');
  const list = cleanNotes(items);
  const current = note.id ? list.find(item => item.id === note.id) : null;
  const next = { id: current?.id || note.id || crypto.randomUUID(), text, createdAt: current?.createdAt || now, updatedAt: now };
  const rest = list.filter(item => item.id !== next.id);
  if (!current && rest.length >= MAX_NOTES) throw new Error('Đã đủ số ghi chú tối đa.');
  return [next, ...rest].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

// Sao lưu: gộp theo id, giữ bản sửa sau cùng.
export function mergeNotes(existing = [], incoming = []) {
  const byId = new Map(cleanNotes(existing).map(item => [item.id, item]));
  for (const item of cleanNotes(incoming)) { const old = byId.get(item.id); if (!old || item.updatedAt > old.updatedAt) byId.set(item.id, item); }
  return [...byId.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
