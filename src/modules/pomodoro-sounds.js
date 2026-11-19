// Tiếng chuông của đồng hồ Pomodoro: tự tạo bằng âm thanh của trình duyệt (Web Audio), không cần file nhạc.
// Chuông được HẸN GIỜ trước trong bộ âm thanh, nên vẫn reo đúng lúc dù tab đang ẩn (trình duyệt làm chậm đồng hồ của tab ẩn).
let context = null;

export function audioContext() {
  if (!context) {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return null;
    context = new Context();
  }
  if (context.state === 'suspended') context.resume().catch(() => {});
  return context;
}

function tone(ctx, out, { at, freq, type = 'sine', gain = 0.3, attack = 0.005, decay = 1.5, glideTo = 0 }) {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  // glideTo: trượt cao độ (tiếng chim hót).
  if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, at + attack + decay * 0.6);
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  osc.connect(env).connect(out);
  osc.start(at);
  osc.stop(at + attack + decay + 0.05);
}

// Trình duyệt chỉ cho phát tiếng sau khi người dùng bấm/gõ vào trang. Tải lại trang thì bộ âm thanh bị "khoá" (suspended):
//   chuông hẹn lúc đó không reo, đồng hồ âm thanh cũng đứng yên. Bắt lần bấm/gõ đầu tiên ở bất kỳ đâu để mở khoá,
//   rồi gọi onUnlock để hẹn lại chuông cho đúng giờ (hoặc reo bù nếu đã hết giờ mà chưa reo được).
export const audioReady = () => context?.state === 'running';
export function unlockAudioOnGesture(onUnlock) {
  const unlock = () => {
    if (audioReady()) return;
    const ctx = audioContext();
    ctx?.resume().then(() => { if (audioReady()) onUnlock(); }).catch(() => {});
  };
  ['pointerdown', 'keydown', 'touchend'].forEach(type => window.addEventListener(type, unlock, { capture: true, passive: true }));
}

// Mỗi tiếng: một lần "reo" bắt đầu ở thời điểm at (giây theo đồng hồ âm thanh). Trả về độ dài lần reo.
const VOICES = {
  bell(ctx, out, at) {
    [[1, 0.32, 2.6], [2.76, 0.12, 1.6], [5.4, 0.06, 0.9], [0.5, 0.08, 3]].forEach(([ratio, gain, decay]) => tone(ctx, out, { at, freq: 523 * ratio, gain, decay }));
    return 2.4;
  },
  bowl(ctx, out, at) {
    [[220, 0.22], [222.5, 0.18], [440 * 1.5, 0.05], [220 * 2.7, 0.04]].forEach(([freq, gain]) => tone(ctx, out, { at, freq, gain, attack: 0.04, decay: 5.5 }));
    return 5;
  },
  chime(ctx, out, at) {
    [1046, 1318, 1568, 1760, 2093, 1568, 1318].forEach((freq, index) => tone(ctx, out, { at: at + index * 0.17 + (index % 2) * 0.05, freq, gain: 0.12, decay: 1.8 }));
    return 2.2;
  },
  ding(ctx, out, at) {
    tone(ctx, out, { at, freq: 1318, gain: 0.25, decay: 0.9 });
    tone(ctx, out, { at: at + 0.35, freq: 1046, gain: 0.25, decay: 1.4 });
    return 1.8;
  },
  digital(ctx, out, at) {
    [0, 0.16, 0.6, 0.76].forEach(offset => tone(ctx, out, { at: at + offset, freq: 1000, type: 'square', gain: 0.06, attack: 0.002, decay: 0.12 }));
    return 1.2;
  },
  // Chuông cửa hai nốt: ding (cao) – dong (thấp), có bồi âm cho ấm.
  doorbell(ctx, out, at) {
    [[659, 0], [523, 0.55]].forEach(([freq, offset]) => {
      tone(ctx, out, { at: at + offset, freq, gain: 0.24, decay: 1.6 });
      tone(ctx, out, { at: at + offset, freq: freq * 2, gain: 0.05, decay: 0.8 });
    });
    return 2.1;
  },
  // Chuông xe đạp: hai tiếng "kring" nhanh, kim loại sáng.
  bicycle(ctx, out, at) {
    [0, 0.22].forEach(offset => [[2400, 0.1], [2400 * 1.47, 0.05], [3900, 0.03]].forEach(([freq, gain]) => {
      for (let roll = 0; roll < 4; roll += 1) tone(ctx, out, { at: at + offset + roll * 0.035, freq, gain, attack: 0.002, decay: 0.45 });
    }));
    return 1;
  },
  // Hộp nhạc: giai điệu ngắn trong trẻo.
  musicbox(ctx, out, at) {
    [1568, 2093, 1976, 1568, 1319, 1568, 2093].forEach((freq, index) => {
      tone(ctx, out, { at: at + index * 0.22, freq, gain: 0.12, attack: 0.002, decay: 1.1 });
      tone(ctx, out, { at: at + index * 0.22, freq: freq * 3, gain: 0.02, attack: 0.002, decay: 0.3 });
    });
    return 2.3;
  },
  // Marimba: nốt gỗ trầm ấm, tắt nhanh, đi lên rồi xuống.
  marimba(ctx, out, at) {
    [523, 659, 784, 1046, 784].forEach((freq, index) => {
      tone(ctx, out, { at: at + index * 0.18, freq, gain: 0.26, attack: 0.003, decay: 0.6 });
      tone(ctx, out, { at: at + index * 0.18, freq: freq * 4, gain: 0.04, attack: 0.002, decay: 0.08 });
    });
    return 1.5;
  },
  // Đàn hạc: rải hợp âm lên êm dịu.
  harp(ctx, out, at) {
    [262, 330, 392, 523, 659, 784, 1046].forEach((freq, index) => tone(ctx, out, { at: at + index * 0.09, freq, type: 'triangle', gain: 0.13, attack: 0.004, decay: 2.2 }));
    return 2.4;
  },
  // Chim hót: vài tiếng líu lo trượt cao độ.
  bird(ctx, out, at) {
    [[2600, 3600, 0], [2800, 3900, 0.16], [3400, 2500, 0.34], [2600, 3700, 0.75], [3000, 4100, 0.9]].forEach(([from, to, offset]) => tone(ctx, out, { at: at + offset, freq: from, glideTo: to, gain: 0.08, attack: 0.01, decay: 0.13 }));
    return 1.4;
  },
  // Chuông nhà thờ: trầm, ngân dài, nhiều bồi âm.
  church(ctx, out, at) {
    [[0.5, 0.12, 5], [1, 0.22, 4.2], [1.2, 0.1, 3], [1.5, 0.07, 2.6], [2, 0.08, 2.2], [2.5, 0.04, 1.5]].forEach(([ratio, gain, decay]) => tone(ctx, out, { at, freq: 196 * ratio, gain, attack: 0.01, decay }));
    return 3.6;
  },
  // Gõ mõ: ba tiếng gỗ khô "cốc cốc cốc".
  woodblock(ctx, out, at) {
    [0, 0.28, 0.56].forEach(offset => {
      tone(ctx, out, { at: at + offset, freq: 820, gain: 0.3, attack: 0.001, decay: 0.09 });
      tone(ctx, out, { at: at + offset, freq: 1950, gain: 0.08, attack: 0.001, decay: 0.04 });
    });
    return 0.9;
  },
  // Kẻng tam giác: một tiếng "tinh" cao, ngân rất dài.
  triangle(ctx, out, at) {
    [[1760, 0.1], [4420, 0.05], [6150, 0.03], [8300, 0.015]].forEach(([freq, gain]) => tone(ctx, out, { at, freq, gain, attack: 0.002, decay: 3.2 }));
    return 2.8;
  }
};

export const VOICE_IDS = Object.keys(VOICES);

// Reo `times` lần, bắt đầu sau `delaySeconds` giây. Trả về hàm huỷ (dùng khi tạm dừng / bỏ qua).
export function scheduleRing(sound, volume, delaySeconds = 0, times = 3) {
  const ctx = audioContext();
  if (!ctx) return () => {};
  const master = ctx.createGain();
  master.gain.value = Math.max(0, Math.min(1, volume / 100));
  master.connect(ctx.destination);
  const voice = VOICES[sound] || VOICES.bell;
  let at = ctx.currentTime + Math.max(0, delaySeconds);
  for (let i = 0; i < times; i += 1) at += voice(ctx, master, at) + 0.4;
  return () => { try { master.disconnect(); } catch { /* đã ngắt */ } };
}

export const previewRing = (sound, volume) => scheduleRing(sound, volume, 0, 1);

// ——— Tiếng cát chảy: mỗi hạt chạm đống là một tiếng "tách" rất nhỏ (tiếng ồn trắng lọc dải, dài ~20 ms) ———
//   Nhiều hạt cùng lúc thì gộp lại (tối đa 4 tiếng mỗi khung hình, nhỏ dần) → thành tiếng rào rào êm; ít hạt thì lách tách.
let noise = null;
let sandOut = null;
function noiseBuffer(ctx) {
  if (noise) return noise;
  noise = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.05), ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  return noise;
}
export function sandTicks(landed, volume) {
  if (!landed || volume <= 0 || !context || context.state !== 'running') return;
  const ctx = context;
  if (!sandOut) { sandOut = ctx.createGain(); sandOut.connect(ctx.destination); }
  sandOut.gain.value = Math.min(1, volume / 100) * 0.5;
  const ticks = Math.min(4, landed);
  const level = Math.min(0.5, 0.18 * Math.sqrt(landed)) / ticks;
  for (let i = 0; i < ticks; i += 1) {
    const at = ctx.currentTime + Math.random() * 0.03;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2500 + Math.random() * 4000;
    filter.Q.value = 1.2 + Math.random();
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(level * (0.6 + Math.random() * 0.8), at + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, at + 0.012 + Math.random() * 0.02);
    source.connect(filter).connect(env).connect(sandOut);
    source.start(at, Math.random() * 0.02, 0.04);
  }
}
