// Firestore có đếm lượt đọc: dùng thay 'firebase/firestore' trong app (mọi hàm khác giữ nguyên).
//   Chỉ đếm dữ liệu lấy từ máy chủ; dữ liệu từ bộ nhớ trên máy không tính.
//   Mỗi lần hỏi máy chủ cộng thêm 1 lượt cho luật bảo mật (luật đọc hồ sơ users/{uid} để xem vai trò).
import * as firestore from 'firebase/firestore';
import { addReads } from './read-meter.js';

export * from 'firebase/firestore';

const RULES = 1;
const fromServer = snapshot => snapshot?.metadata?.fromCache === false;

export async function getDoc(ref) {
  const snapshot = await firestore.getDoc(ref);
  if (fromServer(snapshot)) addReads(1 + RULES);
  return snapshot;
}

export async function getDocs(query) {
  const snapshot = await firestore.getDocs(query);
  if (fromServer(snapshot)) addReads(Math.max(1, snapshot.size) + RULES);
  return snapshot;
}

// Truy vấn: lần đầu từ máy chủ tính các tài liệu gửi về, sau đó chỉ tính tài liệu thay đổi.
export function onSnapshot(target, ...args) {
  const isQuery = target?.type === 'query' || target?.type === 'collection';
  let first = true;
  const count = snapshot => {
    if (!fromServer(snapshot)) return;
    const changed = isQuery ? snapshot.docChanges().length : 1;
    addReads((first ? Math.max(1, changed) + RULES : changed));
    first = false;
  };
  const index = args.findIndex(arg => typeof arg === 'function');
  if (index < 0) return firestore.onSnapshot(target, ...args);
  const next = args[index];
  const wrapped = [...args];
  wrapped[index] = snapshot => { count(snapshot); return next(snapshot); };
  return firestore.onSnapshot(target, ...wrapped);
}

export function runTransaction(db, update, options) {
  return firestore.runTransaction(db, transaction => {
    addReads(RULES);
    const get = transaction.get.bind(transaction);
    const metered = new Proxy(transaction, {
      get(target, key) {
        if (key === 'get') return async ref => { const snapshot = await get(ref); addReads(1); return snapshot; };
        const value = Reflect.get(target, key);
        return typeof value === 'function' ? value.bind(target) : value;
      }
    });
    return update(metered);
  }, options);
}
