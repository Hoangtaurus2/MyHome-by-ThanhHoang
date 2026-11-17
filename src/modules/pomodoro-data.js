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

export const DEFAULT_SETTINGS = Object.freeze({
  study: 25,
  short: 5,
  long: 15,
  shortBreaks: 3,
  sound: 'bell',
  volume: 70,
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
    music: 'none'
  };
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
const FILL_DEPTH = 52; // cát chỉ đầy khoảng 3/4 bầu, như đồng hồ thật

// Nửa bề rộng bầu thuỷ tinh ở khoảng cách d (tính từ cổ ra phía đáy bầu).
export function halfWidth(d) {
  const t = Math.min(1, Math.max(0, d / DEPTH));
  let width = GLASS.neckHalf + (GLASS.maxHalf - GLASS.neckHalf) * Math.sin(Math.min(1, t / 0.78) * Math.PI / 2) ** 0.85;
  if (t > 0.9) width *= 1 - ((t - 0.9) / 0.1) ** 2 * 0.14; // bo tròn vào đế
  return width;
}

const STEP = 0.25;
const AREA = (() => {
  const table = [0];
  for (let d = STEP; d <= DEPTH + 1e-9; d += STEP) table.push(table[table.length - 1] + (halfWidth(d - STEP) + halfWidth(d)) * STEP);
  return table;
})();
const areaTo = d => {
  const index = Math.min(AREA.length - 1, Math.max(0, d / STEP));
  const low = Math.floor(index);
  const high = Math.min(AREA.length - 1, low + 1);
  return AREA[low] + (AREA[high] - AREA[low]) * (index - low);
};
const depthForArea = area => {
  if (area <= 0) return 0;
  let low = 0; let high = DEPTH;
  for (let i = 0; i < 40; i += 1) { const mid = (low + high) / 2; if (areaTo(mid) < area) low = mid; else high = mid; }
  return (low + high) / 2;
};
export const SAND_AREA = areaTo(FILL_DEPTH);
const FULL_AREA = areaTo(DEPTH);

// Mực cát theo phần còn lại ở bầu trên (1 = đầy trên, 0 = đã chảy hết). Diện tích cát hai bầu luôn cộng lại bằng nhau,
// nên cát vơi trên bao nhiêu thì đầy dưới bấy nhiêu (bầu trên hẹp dần về cổ nên lúc gần hết, mặt cát tụt nhanh hơn).
export function sandLevels(remaining) {
  const r = Math.min(1, Math.max(0, remaining));
  const topDepth = depthForArea(SAND_AREA * r);
  const bottomArea = SAND_AREA * (1 - r);
  const bottomDepth = depthForArea(FULL_AREA - bottomArea); // mặt cát dưới, tính từ cổ
  return { topY: GLASS.neck - topDepth, bottomY: GLASS.neck + bottomDepth, topDepth, bottomDepth };
}

const fmt = number => Number(number.toFixed(2));

export function glassPath() {
  const { cx, neck } = GLASS;
  const points = [];
  for (let d = DEPTH; d >= 0; d -= 1) points.push([cx - halfWidth(d), neck - d]);
  for (let d = 1; d <= DEPTH; d += 1) points.push([cx - halfWidth(d), neck + d]);
  for (let d = DEPTH; d >= 1; d -= 1) points.push([cx + halfWidth(d), neck + d]);
  for (let d = 0; d <= DEPTH; d += 1) points.push([cx + halfWidth(d), neck - d]);
  return `M${points.map(([x, y]) => `${fmt(x)} ${fmt(y)}`).join('L')}Z`;
}

// Cát bầu trên: từ cổ lên tới mặt cát; khi đang chảy, giữa mặt cát lõm xuống như phễu.
export function topSandPath(remaining, flowing) {
  const { cx, neck } = GLASS;
  const { topDepth } = sandLevels(remaining);
  if (topDepth <= 0.05) return '';
  const surface = neck - topDepth;
  const edge = halfWidth(topDepth);
  const dip = flowing ? Math.min(4, topDepth * 0.5, edge * 0.35) : 0;
  const left = []; const right = [];
  for (let d = 0; d < topDepth; d += 1) { left.push([cx - halfWidth(d), neck - d]); right.unshift([cx + halfWidth(d), neck - d]); }
  const path = [...left.map(([x, y]) => `${fmt(x)} ${fmt(y)}`)];
  path.push(`${fmt(cx - edge)} ${fmt(surface)}`);
  const curve = `Q${fmt(cx - edge * 0.45)} ${fmt(surface)} ${fmt(cx)} ${fmt(surface + dip)}Q${fmt(cx + edge * 0.45)} ${fmt(surface)} ${fmt(cx + edge)} ${fmt(surface)}`;
  return `M${path.join('L')}${curve}L${right.map(([x, y]) => `${fmt(x)} ${fmt(y)}`).join('L')}Z`;
}

// Cát bầu dưới: đáy phẳng, mặt trên vun thành đống ở giữa (chỗ dòng cát rơi xuống).
export function bottomSandPath(remaining) {
  const { cx, neck, bottom } = GLASS;
  const { bottomDepth } = sandLevels(remaining);
  const height = DEPTH - bottomDepth;
  if (height <= 0.05) return { path: '', peakY: bottom };
  const surface = neck + bottomDepth;
  const edge = halfWidth(bottomDepth);
  const mound = Math.min(6, height * 0.6, edge * 0.3);
  const wallY = surface + mound * 0.4;
  const peakY = surface - mound * 0.6;
  const wallDepth = Math.min(DEPTH, bottomDepth + mound * 0.4);
  const left = []; const right = [];
  for (let d = DEPTH; d > wallDepth; d -= 1) { left.push([cx - halfWidth(d), neck + d]); right.unshift([cx + halfWidth(d), neck + d]); }
  const wallEdge = halfWidth(wallDepth);
  const curve = `L${fmt(cx - wallEdge)} ${fmt(wallY)}Q${fmt(cx - edge * 0.35)} ${fmt(peakY)} ${fmt(cx)} ${fmt(peakY)}Q${fmt(cx + edge * 0.35)} ${fmt(peakY)} ${fmt(cx + wallEdge)} ${fmt(wallY)}`;
  return { path: `M${left.map(([x, y]) => `${fmt(x)} ${fmt(y)}`).join('L')}${curve}L${right.map(([x, y]) => `${fmt(x)} ${fmt(y)}`).join('L')}Z`, peakY };
}
