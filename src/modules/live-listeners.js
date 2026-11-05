// Kênh dữ liệu dùng chung suốt phiên — tiết kiệm lượt đọc Firestore.
//   Mỗi tài liệu / truy vấn chỉ mở MỘT listener cho cả app; trang nào cần thì đăng kí nghe chung.
//   Rời trang chỉ bỏ nghe, listener vẫn chạy: quay lại trang hay chuyển trang không đọc lại (0 lượt),
//   chỉ khi dữ liệu thật sự đổi mới tốn 1 lượt cho đúng tài liệu đó. Đổi tài khoản / đăng xuất thì đóng hết.
import { onSnapshot } from './firestore-metered.js';

const channels = new Map();

const appName = target => target?.firestore?.app?.name || '';
const docKey = ref => `${appName(ref)}|${ref.path}`;

// open(next, fail) mở listener và trả về hàm dừng. Mỗi người nghe tự đổi snapshot thành dữ liệu của mình.
export function shareListener(key, open, onChange, onError = () => {}) {
  let channel = channels.get(key);
  if (!channel) {
    channel = { subs: new Set(), snapshot: null, stop: null };
    channels.set(key, channel);
    const current = channel;
    current.stop = open(snapshot => {
      current.snapshot = snapshot;
      for (const sub of [...current.subs]) sub.onChange(snapshot);
    }, error => {
      // Listener lỗi (vd mất quyền) thì Firestore đã tự dừng: bỏ kênh để lần sau mở lại.
      if (channels.get(key) === current) channels.delete(key);
      for (const sub of [...current.subs]) sub.onError(error);
      current.subs.clear();
    });
  }
  const sub = { onChange, onError };
  channel.subs.add(sub);
  // Đã có dữ liệu thì trả ngay từ bộ nhớ (không đọc Firestore), giữ kiểu báo bất đồng bộ như onSnapshot.
  if (channel.snapshot) {
    const ready = channel;
    queueMicrotask(() => { if (ready.subs.has(sub)) onChange(ready.snapshot); });
  }
  const owner = channel;
  return () => { owner.subs.delete(sub); };
}

export function listenDoc(ref, onSnapshotChange, onError) {
  return shareListener(docKey(ref), (next, fail) => onSnapshot(ref, next, fail), onSnapshotChange, onError);
}

// Truy vấn: cần một tên cố định (gồm cả điều kiện lọc) để các trang dùng chung.
export function listenQuery(name, query, onSnapshotChange, onError) {
  return shareListener(`${appName(query)}|q:${name}`, (next, fail) => onSnapshot(query, next, fail), onSnapshotChange, onError);
}

// Bản mới nhất mà kênh đang giữ (nếu có) — đọc từ bộ nhớ, không tốn lượt đọc.
export const sharedSnapshot = ref => channels.get(docKey(ref))?.snapshot || null;

export function closeAllListeners() {
  for (const channel of channels.values()) { try { channel.stop?.(); } catch { /* đã dừng */ } }
  channels.clear();
}

export const openListenerCount = () => channels.size;
