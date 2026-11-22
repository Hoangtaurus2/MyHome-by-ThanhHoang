// Đồng hồ Pomodoro (đồng hồ cát): phần tính toán thuần, không đụng giao diện, để test được.
//   Cài đặt: thời gian học / nghỉ ngắn / nghỉ dài (phút), số lần nghỉ ngắn trước một lần nghỉ dài, tiếng chuông, âm lượng.
//   Chu kỳ mặc định 25 – 5, ba lần nghỉ ngắn rồi một lần nghỉ dài 15 phút.

export const SOUNDS = [
  { id: 'bell', label: 'Chuông đồng' },
  { id: 'bowl', label: 'Chuông xoay (thiền)' },
  { id: 'chime', label: 'Chuông gió' },
  { id: 'ding', label: 'Ding ding' },
  { id: 'digital', label: 'Bíp điện tử' },
  { id: 'doorbell', label: 'Chuông cửa (ding-dong)' },
  { id: 'bicycle', label: 'Chuông xe đạp' },
  { id: 'musicbox', label: 'Hộp nhạc' },
  { id: 'marimba', label: 'Đàn marimba' },
  { id: 'harp', label: 'Đàn hạc' },
  { id: 'bird', label: 'Chim hót' },
  { id: 'church', label: 'Chuông nhà thờ' },
  { id: 'woodblock', label: 'Gõ mõ' },
  { id: 'triangle', label: 'Kẻng tam giác' }
];

// Màu cát (mỗi màu 6 sắc để hạt lấm tấm như cát thật). light: màu sáng, cần bóng mờ để nổi trên kính.
export const SAND_COLORS = [
  { id: 'white', label: 'Trắng ngà', light: true, colors: ['#fbf8f1', '#f2ebdd', '#e9e0cd', '#f6f1e6', '#ded3bd', '#efe7d6'] },
  { id: 'gold', label: 'Vàng óng', colors: ['#e3b24f', '#d9a441', '#edc672', '#c99335', '#f1d38a', '#dba845'] },
  { id: 'terracotta', label: 'Cam đất', colors: ['#c8714f', '#b9623f', '#d98564', '#a95637', '#e09a7c', '#c46a48'] },
  { id: 'pink', label: 'Hồng phấn', light: true, colors: ['#f2c4cc', '#e9b2bc', '#f7d4da', '#dfa1ad', '#f9dfe3', '#ecbac3'] },
  { id: 'sage', label: 'Xanh lá xô thơm', colors: ['#9fb58f', '#8ea77e', '#b2c6a3', '#7f986f', '#c0d1b3', '#97ae87'] },
  { id: 'teal', label: 'Xanh ngọc', colors: ['#5fb3ad', '#4fa39d', '#76c3bd', '#41908a', '#8fd0cb', '#58aaa4'] },
  { id: 'blue', label: 'Xanh dương', colors: ['#6f9bd1', '#5f8bc3', '#86afdd', '#5079b2', '#9dc0e6', '#6893cb'] },
  { id: 'lavender', label: 'Tím oải hương', colors: ['#a99ad1', '#9888c4', '#bbaedd', '#8676b4', '#cbc1e6', '#a292cb'] },
  { id: 'black', label: 'Đen tuyền', colors: ['#3a3633', '#2f2b28', '#46423e', '#24211f', '#524d48', '#36322f'] }
];
const sandColor = (value, fallback) => (SAND_COLORS.some(color => color.id === value) ? value : fallback);

const oldDefaultColours = value => value.studyColor === 'white' && value.restColor === 'gold';

export const DEFAULT_SETTINGS = Object.freeze({
  study: 25,
  short: 5,
  long: 15,
  shortBreaks: 3,
  sound: 'bell',
  volume: 70,
  sandSound: true,
  sandVolume: 25,
  studyColor: 'gold', // học: cát vàng
  restColor: 'sage', // nghỉ: cát xanh lá
  finishAlert: true,
  music: 'none'
});

const clampInt = (value, min, max, fallback) => {
  const number = Math.round(Number(value));
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};

export function cleanSettings(raw = {}) {
  const value = raw && typeof raw === 'object' ? raw : {};
  return {
    study: clampInt(value.study, 1, 180, DEFAULT_SETTINGS.study),
    short: clampInt(value.short, 1, 60, DEFAULT_SETTINGS.short),
    long: clampInt(value.long, 1, 120, DEFAULT_SETTINGS.long),
    shortBreaks: clampInt(value.shortBreaks, 0, 10, DEFAULT_SETTINGS.shortBreaks),
    sound: SOUNDS.some(sound => sound.id === value.sound) ? value.sound : DEFAULT_SETTINGS.sound,
    volume: clampInt(value.volume, 0, 100, DEFAULT_SETTINGS.volume),
    // Tiếng cát chảy: mặc định bật, nhỏ; tắt được trong cài đặt.
    sandSound: value.sandSound !== false && value.sandSound !== 'false',
    sandVolume: clampInt(value.sandVolume, 0, 100, DEFAULT_SETTINGS.sandVolume),
    // Cặp màu mặc định cũ (trắng học / vàng nghỉ, trước 0.5.76) coi như chưa chọn → dùng mặc định mới.
    studyColor: oldDefaultColours(value) ? DEFAULT_SETTINGS.studyColor : sandColor(value.studyColor, DEFAULT_SETTINGS.studyColor),
    restColor: oldDefaultColours(value) ? DEFAULT_SETTINGS.restColor : sandColor(value.restColor, DEFAULT_SETTINGS.restColor),
    // Hết giờ: đồng hồ rung, nảy và viền app sáng nhẹ. Mặc định bật.
    finishAlert: value.finishAlert !== false && value.finishAlert !== 'false',
    music: 'none'
  };
}

// Báo hết giờ: 3 đợt, mỗi đợt đồng hồ rung + nảy 3 nhịp (HOP_MS) rồi nghỉ một chút; cuối mỗi đợt viền app sáng lên rồi tắt.
//   Giảm chuyển động: không rung nảy, chỉ sáng viền. Trả về danh sách việc theo thời gian (ms tính từ lúc hết giờ).
export const ALERT = Object.freeze({ sets: 3, setMs: 1500, hopMs: 900 });
export function alertPlan(reduced = false) {
  const plan = [];
  for (let set = 0; set < ALERT.sets; set += 1) {
    const at = set * ALERT.setMs;
    if (!reduced) plan.push({ at, kind: 'hop' });
    plan.push({ at: at + ALERT.hopMs, kind: 'glow' });
  }
  plan.push({ at: ALERT.sets * ALERT.setMs, kind: 'end' });
  return plan;
}

// Màu cát đang hiện ('study' = màu học, 'rest' = màu nghỉ). Hết giờ và đã báo xong 3 đợt thì cát đổi sang màu của
//   lượt kế tiếp (học xong → màu nghỉ, nghỉ xong → màu học), để nhìn màu là biết lần lật tới là học hay nghỉ.
export function colourPhase(phase, status, alertDone) {
  const resting = phase !== 'study';
  const next = status === 'done' && alertDone;
  return resting !== next ? 'rest' : 'study';
}

export const phaseMinutes = (settings, phase) => settings[phase] ?? settings.study;

// Giai đoạn kế tiếp. studyCount = số phiên học đã xong trong vòng hiện tại (tính cả phiên vừa xong).
//   Học xong: nếu đã đủ (shortBreaks + 1) phiên học thì nghỉ dài, còn lại nghỉ ngắn. Nghỉ xong thì quay lại học.
export function nextPhase(phase, studyCount, settings) {
  if (phase !== 'study') return { phase: 'study', studyCount: phase === 'long' ? 0 : studyCount };
  return studyCount >= settings.shortBreaks + 1 ? { phase: 'long', studyCount } : { phase: 'short', studyCount };
}

// Một phiên học được tính là "nghiêm túc" khi chạy hết giờ mà người học không rời trang học thẻ quá mức cho phép.
export const SERIOUS_OFF_LIMIT_MS = 10_000;
export const isSerious = offMs => offMs <= SERIOUS_OFF_LIMIT_MS;

export const dayKey = (date = new Date()) => {
  const pad = number => String(number).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

// Thống kê theo tài khoản: { days: { 'YYYY-MM-DD': { done, serious } }, totalDone, totalSerious }.
export function cleanStats(raw = {}) {
  const days = {};
  Object.entries(raw?.days || {}).forEach(([key, value]) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return;
    days[key] = { done: clampInt(value?.done, 0, 1e6, 0), serious: clampInt(value?.serious, 0, 1e6, 0) };
  });
  return { days, totalDone: clampInt(raw?.totalDone, 0, 1e9, 0), totalSerious: clampInt(raw?.totalSerious, 0, 1e9, 0) };
}

export function addStudySession(stats, serious, date = new Date()) {
  const next = cleanStats(stats);
  const key = dayKey(date);
  const day = next.days[key] || { done: 0, serious: 0 };
  next.days[key] = { done: day.done + 1, serious: day.serious + (serious ? 1 : 0) };
  next.totalDone += 1;
  if (serious) next.totalSerious += 1;
  // Giữ 400 ngày gần nhất cho tài liệu nhỏ gọn.
  const keys = Object.keys(next.days).sort();
  keys.slice(0, Math.max(0, keys.length - 400)).forEach(old => delete next.days[old]);
  return next;
}

// ——— Hình đồng hồ cát ———
// Khung vẽ 100 × 170. Bầu thuỷ tinh trên từ y = TOP đến cổ NECK, bầu dưới đối xứng tới y = BOTTOM.
export const GLASS = Object.freeze({ cx: 50, top: 18, neck: 85, bottom: 152, neckHalf: 1.6, maxHalf: 30 });
const DEPTH = GLASS.neck - GLASS.top; // 67

// Nửa bề rộng bầu thuỷ tinh ở khoảng cách d (tính từ cổ ra phía đáy bầu). neckHalf: nửa bề rộng cổ (đổi theo tốc độ chảy).
//   0.5.79, theo dáng đồng hồ cát thật: eo là một ống ngắn hẹp, từ eo kính loe ra êm như miệng kèn (độ dốc tăng dần),
//   phình tròn ở giữa bầu rồi khép nhẹ vào đế. Không còn hình chữ V nhọn ở cổ.
const WAIST = 2.5; // nửa chiều dài ống eo
export function halfWidth(d, neckHalf = GLASS.neckHalf) {
  const tube = neckHalf + 0.9;
  if (d <= WAIST) return tube;
  const t = Math.min(1, (d - WAIST) / (DEPTH - WAIST));
  const rise = (1 - Math.cos(Math.PI * Math.min(1, t / 0.72))) / 2; // loe êm → phình tròn
  let width = tube + (GLASS.maxHalf - tube) * rise;
  if (t > 0.86) width *= 1 - ((t - 0.86) / 0.14) ** 2 * 0.12; // bo tròn vào đế
  return width;
}
