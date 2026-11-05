// Dùng thử cho User (mỗi link/thẻ chỉ tính một lần):
//   links — số link Thư viện được mở, tính tổng cộng, không reset   → users/{uid}/trialUsage/main { links: [...] }
//   cards — số thẻ Anki được học thử mỗi ngày, sang ngày mới tính lại → users/{uid}/trialUsage/cards-YYYY-MM-DD { cards: [...] }
//   Không có tài khoản thì lưu trong trình duyệt.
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
    : `User chỉ học thử được ${trialLimit(role, kind)} thẻ mỗi ngày. Mai học tiếp, hoặc lên Member để học không giới hạn.`;
}

export const trialDay = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
const docIdFor = (kind, now) => kind === 'cards' ? `cards-${trialDay(now)}` : 'main';
const cleanList = value => Array.isArray(value) ? value.filter(item => typeof item === 'string') : [];
const readLocal = (now = new Date()) => {
  try {
    const value = JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}');
    return { links: cleanList(value.links), cards: value.cardsDay === trialDay(now) ? cleanList(value.cards) : [], cardsDay: trialDay(now) };
  } catch { return { links: [], cards: [], cardsDay: trialDay(now) }; }
};

async function usageRef(uid, kind, now) {
  const [{ doc }, { db }] = await Promise.all([import('./firestore-metered.js'), import('../firebase.js')]);
  return doc(db, 'users', uid, 'trialUsage', docIdFor(kind, now));
}

// { links, cards } — cards chỉ gồm thẻ đã học thử trong ngày hôm nay.
export async function loadTrialUsage(uid, now = new Date()) {
  if (!uid) { const { links, cards } = readLocal(now); return { links, cards }; }
  const { getDoc } = await import('./firestore-metered.js');
  const [main, today] = await Promise.all(TRIAL_KINDS.map(async kind => getDoc(await usageRef(uid, kind, now))));
  return { links: cleanList(main.data()?.links), cards: cleanList(today.data()?.cards) };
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
