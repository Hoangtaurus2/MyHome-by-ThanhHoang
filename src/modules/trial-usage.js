// Hạn mức của User, tính theo ngày (sang ngày mới tính lại), mỗi thứ chỉ tính một lần:
//   cards  — số thẻ Anki học trong ngày (0.6.53: 200 + 20 × lửa, xem study-fire.js)                      → users/{uid}/trialUsage/cards-YYYY-MM-DD { cards: [...] }
//   search — số kết quả Tra cứu bấm vào xem trong ngày (50 từ 0.6.53)        → users/{uid}/trialUsage/search-YYYY-MM-DD { search: [...] }
//   ai     — số lần hỏi AI (mỗi thẻ + mỗi AI) trong ngày       → users/{uid}/trialUsage/ai-YYYY-MM-DD { ai: [...] }
//   Không có tài khoản thì lưu trong trình duyệt.
//   Guest không dùng hạn mức này (bị chặn riêng); Member, Mod, Admin không giới hạn. Xem docs/PHAN-QUYEN.md.
import { BASE_CARDS, currentCardLimit } from './study-fire.js';

export const TRIAL_LIMITS = { user: { cards: BASE_CARDS, search: 50, ai: 10 } };
export const TRIAL_KINDS = ['cards', 'search', 'ai'];
const LOCAL_KEY = 'myhome-trial-usage';

// Thẻ của User tăng theo lửa (giữ lửa mỗi ngày); các hạn mức khác cố định.
export const trialLimit = (role, kind) => (role === 'user' && kind === 'cards' ? currentCardLimit() : TRIAL_LIMITS[role]?.[kind] ?? Infinity);
export const isTrialRole = role => Boolean(TRIAL_LIMITS[role]);
// Đã dùng rồi thì luôn được dùng lại; chưa thì còn lượt mới được.
export const trialAllows = (used = [], key, limit) => used.includes(key) || used.length < limit;
export const trialRemaining = (used = [], limit) => Math.max(0, limit - used.length);

const KIND_TEXT = { cards: ['học', 'thẻ'], search: ['xem', 'kết quả tra cứu'], ai: ['hỏi AI', 'lần'] };
export function trialLimitMessage(role, kind) {
  const [verb, unit] = KIND_TEXT[kind] || ['dùng', 'lượt'];
  if (kind === 'cards') return `Hôm nay User học được ${trialLimit(role, kind)} thẻ, đã hết. Giữ lửa mỗi ngày để học được nhiều hơn hoặc lên Member để mở khóa toàn bộ tính năng (đang phát triển)`;
  return `User ${verb} được ${trialLimit(role, kind)} ${unit} mỗi ngày, hôm nay đã hết. Mai dùng tiếp, hoặc lên Member để không giới hạn.`;
}
export function trialStartMessage(role, kind, used = []) {
  const [verb, unit] = KIND_TEXT[kind] || ['dùng', 'lượt'];
  const limit = trialLimit(role, kind);
  if (kind === 'cards') return `Hôm nay User học được ${limit} thẻ (giữ lửa để tăng). Còn ${trialRemaining(used, limit)}/${limit}.`;
  return `Tài khoản User ${verb} được ${limit} ${unit} mỗi ngày. Hôm nay còn ${trialRemaining(used, limit)}/${limit}.`;
}

export const trialDay = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
const docIdFor = (kind, now) => `${kind}-${trialDay(now)}`;
const cleanList = value => Array.isArray(value) ? value.filter(item => typeof item === 'string') : [];
const readLocal = (now = new Date()) => {
  try {
    const value = JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}');
    const today = value.day === trialDay(now);
    return { day: trialDay(now), ...Object.fromEntries(TRIAL_KINDS.map(kind => [kind, today ? cleanList(value[kind]) : []])) };
  } catch { return { day: trialDay(now), ...Object.fromEntries(TRIAL_KINDS.map(kind => [kind, []])) }; }
};

async function usageRef(uid, kind, now) {
  const [{ doc }, { db }] = await Promise.all([import('./firestore-metered.js'), import('../firebase.js')]);
  return doc(db, 'users', uid, 'trialUsage', docIdFor(kind, now));
}

// { cards, search, ai } — chỉ gồm những gì đã dùng trong ngày hôm nay.
export async function loadTrialUsage(uid, now = new Date(), kinds = TRIAL_KINDS) {
  if (!uid) { const local = readLocal(now); return Object.fromEntries(kinds.map(kind => [kind, local[kind]])); }
  const { getDoc } = await import('./firestore-metered.js');
  const docs = await Promise.all(kinds.map(async kind => getDoc(await usageRef(uid, kind, now))));
  return Object.fromEntries(kinds.map((kind, index) => [kind, cleanList(docs[index].data()?.[kind])]));
}

export async function recordTrialUsage(uid, kind, keys, now = new Date()) {
  const list = [keys].flat().filter(Boolean);
  if (!list.length) return;
  if (!uid) {
    const usage = readLocal(now);
    usage[kind] = [...new Set([...usage[kind], ...list])];
    try { localStorage.setItem(LOCAL_KEY, JSON.stringify(usage)); } catch { /* trình duyệt chặn lưu */ }
    return;
  }
  const { arrayUnion, setDoc } = await import('./firestore-metered.js');
  await setDoc(await usageRef(uid, kind, now), { [kind]: arrayUnion(...list) }, { merge: true });
}

// Dùng một lượt (search/ai): trả về '' nếu được, hoặc câu báo nếu hết lượt. Lượt đã dùng thì dùng lại không tính.
export async function useTrial(uid, role, kind, key) {
  if (!isTrialRole(role)) return '';
  const used = (await loadTrialUsage(uid, new Date(), [kind]))[kind];
  const limit = trialLimit(role, kind);
  if (!trialAllows(used, key, limit)) return trialLimitMessage(role, kind);
  if (!used.includes(key)) await recordTrialUsage(uid, kind, key);
  return '';
}
