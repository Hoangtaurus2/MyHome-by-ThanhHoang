// Kho nhỏ trên máy (IndexedDB) để không tải lại bộ thẻ và ảnh đã có — tiết kiệm lượt đọc Firebase.
// Trình duyệt chặn IndexedDB (chế độ riêng tư…) thì chỉ nhớ trong phiên.
const DB_NAME = 'myhome-anki';
const STORE = 'kv';
const memory = new Map();
let opening = null;

function openDb() {
  if (opening) return opening;
  opening = new Promise(resolve => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
  return opening;
}

export async function cacheGet(key) {
  if (memory.has(key)) return memory.get(key);
  const db = await openDb();
  if (!db) return undefined;
  return new Promise(resolve => {
    try {
      const request = db.transaction(STORE).objectStore(STORE).get(key);
      request.onsuccess = () => { if (request.result !== undefined) memory.set(key, request.result); resolve(request.result); };
      request.onerror = () => resolve(undefined);
    } catch { resolve(undefined); }
  });
}

export async function cacheSet(key, value) {
  memory.set(key, value);
  const db = await openDb();
  if (!db) return;
  await new Promise(resolve => {
    try {
      const transaction = db.transaction(STORE, 'readwrite');
      transaction.objectStore(STORE).put(value, key);
      transaction.oncomplete = resolve;
      transaction.onerror = resolve;
    } catch { resolve(); }
  });
}

// 0.7.50: ghi có báo kết quả (true = đã nằm trong IndexedDB). Dùng cho bản nháp câu hỏi Soạn bài, ghi hỏng thì app phải báo anh.
export async function cacheSave(key, value) {
  const db = await openDb();
  if (!db) { memory.set(key, value); return false; }
  const ok = await new Promise(resolve => {
    try {
      const transaction = db.transaction(STORE, 'readwrite');
      transaction.objectStore(STORE).put(value, key);
      transaction.oncomplete = () => resolve(true);
      transaction.onerror = () => resolve(false);
      transaction.onabort = () => resolve(false);
    } catch { resolve(false); }
  });
  if (ok) memory.set(key, value);
  return ok;
}

export async function cacheDelete(key) {
  memory.delete(key);
  const db = await openDb();
  if (!db) return;
  await new Promise(resolve => {
    try {
      const transaction = db.transaction(STORE, 'readwrite');
      transaction.objectStore(STORE).delete(key);
      transaction.oncomplete = resolve;
      transaction.onerror = resolve;
      transaction.onabort = resolve;
    } catch { resolve(); }
  });
}
