// Công cụ nhỏ cho npm run local (scripts/local.mjs): dọn thư mục firebase-export-* trống do lần lưu hỏng để lại, hỏi Firestore Emulator còn sống không.
import { readdirSync, rmdirSync } from 'node:fs';
import { join } from 'node:path';

// Lệnh "firebase emulators:export" tạo thư mục tạm firebase-export-<số> ở thư mục đang chạy; lưu hỏng thì nó nằm lại, trống.
// Chỉ xoá thư mục TRỐNG (rmdirSync tự báo lỗi nếu còn file), trả về số thư mục đã xoá.
export function removeEmptyExportDirs(dir = '.') {
  let removed = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || !entry.name.startsWith('firebase-export-')) continue;
    try { rmdirSync(join(dir, entry.name)); removed += 1; } catch { /* còn file: để nguyên */ }
  }
  return removed;
}

// Firestore Emulator trả "Ok" ở địa chỉ gốc; bị treo (tràn bộ nhớ) thì không trả lời trong thời hạn.
export async function firestoreAlive(port = 8080, timeoutMs = 15_000) {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(timeoutMs) });
    return response.ok;
  } catch {
    return false;
  }
}
