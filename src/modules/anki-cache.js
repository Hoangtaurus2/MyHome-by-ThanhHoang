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
