// Luật giữ lửa và bảng xếp hạng, dùng chung cho web (src/modules/study-fire.js) và Cloud Functions (bảng xếp hạng hằng đêm).
// File này không import gì để cả hai bên dùng được.
//
// Luật giữ lửa:
//   - Từ 24/11/2026 (0.5.86): một ngày giữ lửa = học/ôn ít nhất 20 thẻ VÀ ngồi học ít nhất 5 phút.
//   - Từ RULE2_START (0.6.53, anh chốt 2026-12-10): đạt 1 trong 3 mục tiêu là giữ lửa:
//       học/ôn 50 thẻ, HOẶC 20 phút học ở Phòng học, HOẶC 20 phút luyện tập ở Phòng tập.
//   - Ngày giữ lửa thì lửa +1, ngày không đạt thì lửa −1; về 0 là tắt.
//   - User học được 200 + 20 × lửa thẻ mỗi ngày (lửa đầu ngày), không có trần (trước 0.6.53: 100 + 20 × (lửa − 1)).
// Lịch học users/{uid}/ankiActivity/{năm}: days.{ngày}.cards (số thẻ), .room.{mã máy} (giây học), .practice.{mã máy} (giây luyện tập).
export const FIRE_START = '2026-11-24';
export const RULE2_START = '2026-12-10';
export const OLD_KEEP_CARDS = 20;
export const OLD_KEEP_SECONDS = 5 * 60;
export const KEEP_CARDS = 50;
export const KEEP_STUDY_SECONDS = 20 * 60;
export const KEEP_PRACTICE_SECONDS = 20 * 60;
export const BASE_CARDS = 200;
export const STEP_CARDS = 20;

const total = values => Object.values(values || {}).reduce((sum, value) => sum + (Number(value) || 0), 0);
export const roomSeconds = entry => total(entry?.room);
export const practiceSeconds = entry => total(entry?.practice);
export const entryCards = entry => Math.max(0, Number(entry?.cards) || 0);

// Ngày `day` có giữ lửa không (không ghi ngày thì theo luật mới).
export function dayKept(entry, day = RULE2_START) {
  if (day < RULE2_START) return entryCards(entry) >= OLD_KEEP_CARDS && roomSeconds(entry) >= OLD_KEEP_SECONDS;
  return entryCards(entry) >= KEEP_CARDS || roomSeconds(entry) >= KEEP_STUDY_SECONDS || practiceSeconds(entry) >= KEEP_PRACTICE_SECONDS;
}

export const fireCardLimit = fire => BASE_CARDS + STEP_CARDS * Math.max(0, Math.floor(Number(fire) || 0));

const pad = value => String(value).padStart(2, '0');
export const isDay = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
export const nextDay = day => { const [y, m, d] = day.split('-').map(Number); const date = new Date(Date.UTC(y, m - 1, d + 1)); return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`; };
export const previousDay = day => { const [y, m, d] = day.split('-').map(Number); const date = new Date(Date.UTC(y, m - 1, d - 1)); return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`; };

export function cleanSnapshot(value) {
  const day = isDay(value?.day) && value.day >= FIRE_START ? value.day : FIRE_START;
  const penaltyDay = isDay(value?.penaltyDay) ? value.penaltyDay : '';
  return { fire: Math.max(0, Math.floor(Number(value?.fire) || 0)), day, ...(penaltyDay ? { penaltyDay } : {}) };
}

// Ngày bị phạt vi phạm lần 3 (penaltyDay trong bản lưu lửa) không được tính giữ lửa.
export const keptOn = (snapshot, days, day) => day !== snapshot?.penaltyDay && dayKept(days?.[day], day);

// Lửa đầu ngày `today`, đi tiếp từ bản lưu { fire, day } qua từng ngày đã qua.
export function rollFire(snapshot, days = {}, today) {
  const saved = cleanSnapshot(snapshot);
  let { fire, day } = saved;
  while (day < today) {
    fire = keptOn(saved, days, day) ? fire + 1 : Math.max(0, fire - 1);
    day = nextDay(day);
  }
  const end = day > today ? day : today;
  return { fire, day: end, ...(saved.penaltyDay && saved.penaltyDay >= end ? { penaltyDay: saved.penaltyDay } : {}) };
}

// Vi phạm lần 3 (users/{uid}/guard/strikes.penaltyDay): lửa về 0 từ ngày bị phạt, ngày đó không tính.
// Bản lưu đã đi qua ngày phạt thì phần phạt nằm sẵn trong số lửa, không tính lại.
export function applyPenalty(snapshot, penaltyDay, today) {
  const saved = cleanSnapshot(snapshot);
  return isDay(penaltyDay) && penaltyDay >= saved.day && penaltyDay <= today ? { fire: 0, day: penaltyDay, penaltyDay } : saved;
}

// ---------- Mốc lửa do máy chủ ghi (0.7.4, anh chốt 2026-12-22) ----------
// users/{uid}/ankiStats/fire { fire, day } = lửa đầu ngày `day`. Chỉ máy chủ ghi (leaderboard-job.js, mỗi đêm); web chỉ đọc rồi cộng tiếp.
// Mốc luôn chậm ANCHOR_LAG ngày để lịch học gửi lên trễ (máy khác, mất mạng) vẫn được tính. Vì vậy sửa lịch học các ngày cũ hơn mốc không tăng được lửa.
export const ANCHOR_LAG = 2;
const daysBetween = (from, to) => Math.max(0, Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000));

// since: ngày tạo tài khoản, chỉ dùng khi chưa có mốc nào.
export function advanceAnchor({ snapshot = null, days = {}, penaltyDay = '', since = '' }, today) {
  let until = today;
  for (let step = 0; step < ANCHOR_LAG; step += 1) until = previousDay(until);
  const start = cleanSnapshot(snapshot || { fire: 0, day: since });
  const day = start.day > today ? today : start.day;
  // Mỗi ngày lửa chỉ tăng 1, nên số lửa không thể lớn hơn số ngày đã qua từ FIRE_START.
  const fire = Math.min(start.fire, daysBetween(FIRE_START, day));
  return rollFire(applyPenalty({ ...start, fire, day }, penaltyDay, until), days, until);
}

// ---------- Số liệu học có giới hạn theo giờ máy chủ (studyProof, 0.7.4, anh chốt 2026-12-22) ----------
// users/{uid}/studyProof/{ngày giờ VN} = { cards, studySec, practiceSec, at }. Web gửi tổng hôm nay (src/modules/study-proof.js);
// luật Firestore cho tăng (studySec + practiceSec) mỗi lần không quá thời gian thật từ lần ghi trước (tối đa PROOF_STEP_SECONDS),
// tính chung cho hôm nay + hôm qua, nên số trên bảng không vượt được thời gian thật đã trôi qua.
// Từ ngày systemConfig/studyProof.since (lần chạy đêm đầu tiên sau khi deploy tự ghi = ngày kế tiếp), bảng xếp hạng và lửa lấy số ở đây;
// trước ngày đó vẫn dùng ankiActivity. Lịch sử học cá nhân luôn dùng ankiActivity.
export const PROOF_STEP_SECONDS = 1200;
export const PROOF_TOLERANCE_SECONDS = 5;
export const PROOF_DAY_SECONDS = 16 * 3600;
const proofNumber = value => Math.max(0, Math.floor(Number(value) || 0));
// Một tài liệu studyProof → một ngày của lịch học (cùng dạng ankiActivity để dùng chung dayKept, boardEntry).
export const proofEntry = proof => ({ cards: proofNumber(proof?.cards), room: { proof: proofNumber(proof?.studySec) }, practice: { proof: proofNumber(proof?.practiceSec) } });
// Ngày từ `since` trở đi lấy từ studyProof (không có tài liệu = chưa học), ngày trước đó giữ ankiActivity.
export function mergeProofDays(days = {}, proofs = {}, since = '') {
  if (!isDay(since)) return days;
  const out = Object.fromEntries(Object.entries(days).filter(([day]) => day < since));
  for (const [day, proof] of Object.entries(proofs)) if (isDay(day) && day >= since) out[day] = proofEntry(proof);
  return out;
}

// ---------- Bảng xếp hạng (anh chốt 2026-12-10) ----------
// Tính mỗi ngày một lần sau nửa đêm cho ngày hôm trước; User và Member chung một bảng; mỗi hạng mục 10 người.
//   Tập trung = số thẻ học hôm đó · Kỉ luật = số phút luyện tập hôm đó · Bền bỉ = số lửa (lửa đầu ngày hôm nay, đã gồm hôm qua).
export const BOARD_SIZE = 10;
export const BOARD_ROLES = ['user', 'member'];

// Tên hiện trên bảng: tên lót + tên, bỏ biệt danh trong ngoặc ("Trần Thanh Hoàng (Taurus)" → "Thanh Hoàng").
export function boardName(displayName) {
  const words = String(displayName || '').replace(/\([^)]*\)/g, ' ').trim().split(/\s+/).filter(Boolean);
  return words.slice(-2).join(' ') || 'Bạn học';
}

// Số liệu một người cho ngày `day`. penaltyDay: ngày bị phạt vi phạm lần 3 (từ ngày đó về trước tính 0).
export function boardEntry({ name, days = {}, snapshot = null, penaltyDay = '' }, day) {
  const today = nextDay(day);
  const penalized = isDay(penaltyDay) && penaltyDay >= day;
  const entry = days[day];
  return {
    name: boardName(name),
    focus: penalized ? 0 : entryCards(entry),
    discipline: penalized ? 0 : Math.floor(practiceSeconds(entry) / 60),
    endurance: rollFire(applyPenalty(snapshot, penaltyDay, today), days, today).fire
  };
}

// 10 người cao nhất mỗi hạng mục (bằng điểm thì xếp theo tên); người 0 điểm không lên bảng.
export function buildBoard(entries, day) {
  const top = key => entries
    .filter(entry => entry[key] > 0)
    .sort((a, b) => b[key] - a[key] || a.name.localeCompare(b.name, 'vi'))
    .slice(0, BOARD_SIZE)
    .map(entry => ({ name: entry.name, value: entry[key] }));
  return { day, focus: top('focus'), discipline: top('discipline'), endurance: top('endurance') };
}
