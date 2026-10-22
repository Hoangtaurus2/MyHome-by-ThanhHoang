// Dùng thử cho User: số link Thư viện được mở và số thẻ Anki được học (mỗi link/thẻ chỉ tính một lần, không reset).
//   Lưu ở users/{uid}/trialUsage/main { links: [...], cards: [...] } (theo tài khoản); không có tài khoản thì lưu trong trình duyệt.
//   Guest không mở link, không học thẻ (chỉ thấy); Member, Mod, Admin không giới hạn.
export const TRIAL_LIMITS = { user: { links: 10, cards: 100 } };
export const TRIAL_KINDS = ['links', 'cards'];
const LOCAL_KEY = 'myhome-trial-usage';

export const trialLimit = (role, kind) => TRIAL_LIMITS[role]?.[kind] ?? Infinity;
export const isTrialRole = role => Boolean(TRIAL_LIMITS[role]);
// Đã mở/học rồi thì luôn được dùng lại; chưa thì còn lượt mới được.
export const trialAllows = (used = [], key, limit) => used.includes(key) || used.length < limit;
export const trialRemaining = (used = [], limit) => Math.max(0, limit - used.length);

export function trialLimitMessage(role, kind) {
  return kind === 'links'
    ? `User chỉ mở thử được ${trialLimit(role, kind)} link. Lên Member để mở không giới hạn.`
    : `User chỉ học thử được ${trialLimit(role, kind)} thẻ. Lên Member để học không giới hạn.`;
}

const cleanUsage = value => Object.fromEntries(TRIAL_KINDS.map(kind => [kind, Array.isArray(value?.[kind]) ? value[kind].filter(item => typeof item === 'string') : []]));
const readLocal = () => { try { return cleanUsage(JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}')); } catch { return cleanUsage(); } };

async function usageRef(uid) {
  const [{ doc }, { db }] = await Promise.all([import('firebase/firestore'), import('../firebase.js')]);
  return doc(db, 'users', uid, 'trialUsage', 'main');
}

export async function loadTrialUsage(uid) {
  if (!uid) return readLocal();
  const { getDoc } = await import('firebase/firestore');
  const snapshot = await getDoc(await usageRef(uid));
  return cleanUsage(snapshot.data());
}

export async function recordTrialUsage(uid, kind, keys) {
  const list = [keys].flat().filter(Boolean);
  if (!list.length) return;
  if (!uid) {
    const usage = readLocal();
    usage[kind] = [...new Set([...usage[kind], ...list])];
    try { localStorage.setItem(LOCAL_KEY, JSON.stringify(usage)); } catch { /* trình duyệt chặn lưu */ }
    return;
  }
  const { arrayUnion, setDoc } = await import('firebase/firestore');
  await setDoc(await usageRef(uid), { [kind]: arrayUnion(...list) }, { merge: true });
}
