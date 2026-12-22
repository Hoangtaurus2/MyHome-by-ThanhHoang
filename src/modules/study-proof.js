// Số liệu học gửi cho Bảng xếp hạng và lửa (0.7.4, anh chốt 2026-12-22): users/{uid}/studyProof/{ngày giờ VN} = { cards, studySec, practiceSec, at }.
// Web chỉ gửi TỔNG hôm nay (và hôm qua, để máy mất mạng gửi bù) lấy từ lịch học ankiActivity vừa lưu. Luật Firestore chỉ cho tăng
// (studySec + practiceSec) không quá thời gian thật từ lần ghi trước theo đồng hồ máy chủ (tối đa 20 phút một lần), tính chung cho 2 ngày;
// phần vượt thì để lần sau gửi tiếp. Thẻ không quá số giây ngồi học. Luật ở firestore.rules (match /studyProof), số chung ở functions/src/fire-rules.js.
// Gọi ngay sau các chỗ đang lưu lịch học (giờ học 10 phút/lần, thẻ, giờ luyện tập, rời trang), tự giãn ra 10 phút một lần.
// Phần tính toán (planProof) không phụ thuộc Firebase để kiểm thử được.
import { PROOF_DAY_SECONDS, PROOF_STEP_SECONDS, entryCards, nextDay, practiceSeconds, previousDay, roomSeconds } from '../../functions/src/fire-rules.js';

export const PROOF_SYNC_MS = 10 * 60_000;
export const PROOF_FORCE_MS = 15_000; // rời trang: gửi ngay, nhưng không dày hơn 15 giây một lần
export const vnDayOf = ms => new Date(ms + 7 * 3_600_000).toISOString().slice(0, 10);
const whole = value => Math.max(0, Math.floor(Number(value) || 0));
const millis = value => (value?.toMillis ? value.toMillis() : value instanceof Date ? value.getTime() : Number(value) || 0);

// Một ngày của lịch học (đã gộp mọi máy) → con số muốn gửi.
export const proofTarget = entry => ({ cards: entryCards(entry), studySec: whole(roomSeconds(entry)), practiceSec: whole(practiceSeconds(entry)) });

// targets: { ngày: { cards, studySec, practiceSec } }; saved: { ngày: tài liệu studyProof hiện có (at = giờ máy chủ) };
// serverNow: giờ máy chủ ước lượng, PHẢI không muộn hơn giờ thật (lấy updatedAt của lịch học vừa ghi) để không bị luật từ chối.
// Trả về { ngày: { cards, studySec, practiceSec } } các ngày cần ghi (ghi thêm at = serverTimestamp()).
export function planProof({ today, targets = {}, saved = {}, serverNow = 0 }) {
  const days = [previousDay(today), today];
  const ats = days.map(day => (saved[day] ? millis(saved[day].at) : 0)).filter(Boolean);
  const elapsed = ats.length ? Math.floor((serverNow - Math.max(...ats)) / 1000) : PROOF_STEP_SECONDS;
  let budget = Math.max(0, Math.min(elapsed, PROOF_STEP_SECONDS));
  const out = {};
  // Hôm qua trước (giữ lửa ngày hôm qua), rồi tới hôm nay.
  for (const day of days) {
    const before = { cards: whole(saved[day]?.cards), studySec: whole(saved[day]?.studySec), practiceSec: whole(saved[day]?.practiceSec) };
    const want = targets[day];
    if (!want) continue;
    const room = Math.max(0, PROOF_DAY_SECONDS - before.studySec - before.practiceSec);
    const addStudy = Math.min(Math.max(0, whole(want.studySec) - before.studySec), budget, room);
    budget -= addStudy;
    const addPractice = Math.min(Math.max(0, whole(want.practiceSec) - before.practiceSec), budget, room - addStudy);
    budget -= addPractice;
    const studySec = before.studySec + addStudy;
    const practiceSec = before.practiceSec + addPractice;
    const cards = Math.max(before.cards, Math.min(whole(want.cards), studySec));
    if (!saved[day] && !studySec && !practiceSec && !cards) continue;
    if (saved[day] && studySec === before.studySec && practiceSec === before.practiceSec && cards === before.cards) continue;
    out[day] = { cards, studySec, practiceSec };
  }
  return out;
}

const lastSync = new Map(); // uid → lần gửi gần nhất (ms, trên máy)
const running = new Map();

// Gửi số liệu học hôm nay/hôm qua. force: đang rời trang (gửi ngay). touch: lúc mở app, chưa vừa lưu lịch học nên ghi nhẹ updatedAt
// của lịch học để có giờ máy chủ mới (gửi bù phần học trên máy rời trang đột ngột). Lỗi (mạng, đang khoá 24 giờ…) thì bỏ qua, lần sau gửi tiếp.
export function syncStudyProof(uid, { force = false, touch = false } = {}) {
  if (!uid || running.has(uid)) return running.get(uid) || Promise.resolve();
  const now = Date.now();
  const since = now - (lastSync.get(uid) || 0);
  if (since < (force ? PROOF_FORCE_MS : PROOF_SYNC_MS)) return Promise.resolve();
  lastSync.set(uid, now);
  const job = writeProof(uid, touch).catch(() => {}).finally(() => running.delete(uid));
  running.set(uid, job);
  return job;
}

// Ngày "hôm nay" để ghi: theo giờ máy chủ ước lượng (luật kiểm theo giờ máy chủ), máy để sai giờ vẫn ghi được; chưa có thì theo giờ máy.
export const proofToday = (deviceNow, serverNow) => vnDayOf(serverNow > 0 ? serverNow : deviceNow);

async function writeProof(uid, touch) {
  const [{ doc, runTransaction, serverTimestamp, setDoc }, { db }] = await Promise.all([import('./firestore-metered.js'), import('../firebase.js')]);
  const deviceToday = vnDayOf(Date.now());
  const years = [...new Set([previousDay(deviceToday), deviceToday, nextDay(deviceToday)].map(day => day.slice(0, 4)))];
  if (touch) await setDoc(doc(db, 'users', uid, 'ankiActivity', deviceToday.slice(0, 4)), { updatedAt: serverTimestamp() }, { merge: true });
  await runTransaction(db, async transaction => {
    const activity = await Promise.all(years.map(year => transaction.get(doc(db, 'users', uid, 'ankiActivity', year))));
    const all = Object.assign({}, ...activity.map(item => item.data()?.days || {}));
    const serverNow = Math.max(0, ...activity.map(item => millis(item.data()?.updatedAt)));
    const today = proofToday(Date.now(), serverNow);
    const days = [previousDay(today), today];
    const proofs = await Promise.all(days.map(day => transaction.get(doc(db, 'users', uid, 'studyProof', day))));
    const saved = Object.fromEntries(proofs.map((item, index) => [days[index], item.exists() ? item.data() : null]).filter(([, value]) => value));
    const targets = Object.fromEntries(days.filter(day => all[day]).map(day => [day, proofTarget(all[day])]));
    const plan = planProof({ today, targets, saved, serverNow });
    for (const [day, value] of Object.entries(plan)) transaction.set(doc(db, 'users', uid, 'studyProof', day), { ...value, at: serverTimestamp() });
  });
}
