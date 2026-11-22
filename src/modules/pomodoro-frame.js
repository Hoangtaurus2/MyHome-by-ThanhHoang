// Khung đồng hồ cát nét mảnh, mượt (0.5.79, hợp phong cách "giấy và mực" của web): đế gỗ bo tròn, hai cột mảnh,
//   bầu kính trong mờ viền mảnh, vệt sáng cong. Vẽ bằng đường cong trên canvas độ phân giải cao, không đụng Firebase để xem trước / test được.
//   Hình bầu dùng đúng halfWidth() như mặt nạ cát (insideGlass) nên cát luôn khớp viền kính.
import { GLASS, halfWidth } from './pomodoro-data.js';

export const FRAME_SCALE = 4; // 1 đơn vị khung vẽ 100 × 170 = 4 điểm ảnh canvas → 400 × 680, đủ nét tới cỡ 220px trên Retina
export const FRAME_W = 100 * FRAME_SCALE;
export const FRAME_H = 170 * FRAME_SCALE;

const WOOD = { top: '#d4b48c', base: '#bf9468', bottom: '#a47a52', edge: 'rgba(74, 54, 36, .42)' };
const POST = { light: '#cdaa80', dark: '#a98058' };
const GLASS_FILL = 'rgba(255, 254, 250, .5)';
const GLASS_TINT = 'rgba(102, 113, 136, .06)';
const GLASS_EDGE = 'rgba(37, 39, 34, .42)';
const GLASS_SHINE = 'rgba(255, 255, 255, .78)';
const TOP = GLASS.top - 1.5;
const BOTTOM = GLASS.bottom + 1.5;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Đường viền bầu kính (một vòng kín): xuống theo mép trái, lên theo mép phải.
function glassPath(ctx, neckHalf) {
  const half = y => halfWidth(Math.abs(y - GLASS.neck), neckHalf);
  ctx.beginPath();
  for (let y = TOP; y <= BOTTOM; y += 0.5) ctx.lineTo(GLASS.cx - half(y), y);
  for (let y = BOTTOM; y >= TOP; y -= 0.5) ctx.lineTo(GLASS.cx + half(y), y);
  ctx.closePath();
}

function woodCap(ctx, y) {
  const gradient = ctx.createLinearGradient(0, y, 0, y + 11);
  gradient.addColorStop(0, WOOD.top); gradient.addColorStop(0.55, WOOD.base); gradient.addColorStop(1, WOOD.bottom);
  roundRect(ctx, 5, y, 90, 11, 5);
  ctx.fillStyle = gradient; ctx.fill();
  ctx.lineWidth = 0.7; ctx.strokeStyle = WOOD.edge; ctx.stroke();
  // Đường chỉ sáng mảnh dọc mặt đế cho có khối.
  ctx.beginPath(); ctx.moveTo(10, y + 2.2); ctx.lineTo(90, y + 2.2);
  ctx.lineWidth = 0.6; ctx.strokeStyle = 'rgba(255, 250, 238, .55)'; ctx.stroke();
}

function post(ctx, x) {
  const gradient = ctx.createLinearGradient(x, 0, x + 4, 0);
  gradient.addColorStop(0, POST.light); gradient.addColorStop(1, POST.dark);
  roundRect(ctx, x, 14, 4, 142, 2);
  ctx.fillStyle = gradient; ctx.fill();
  ctx.lineWidth = 0.6; ctx.strokeStyle = WOOD.edge; ctx.stroke();
}

// back: lớp sau hạt cát (lòng kính). front: lớp trước (viền kính, vệt sáng, cột và đế gỗ). neckHalf: nửa bề rộng cổ (đơn vị khung).
export function drawHourglassFrame(back, front, neckHalf) {
  for (const ctx of [back, front]) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, FRAME_W, FRAME_H); ctx.setTransform(FRAME_SCALE, 0, 0, FRAME_SCALE, 0, 0); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; }
  // Lòng kính: trắng ngà trong mờ, hơi ám xanh chàm cho có cảm giác thuỷ tinh.
  glassPath(back, neckHalf);
  back.fillStyle = GLASS_FILL; back.fill();
  back.fillStyle = GLASS_TINT; back.fill();
  // Viền kính mảnh.
  glassPath(front, neckHalf);
  front.lineWidth = 0.8; front.strokeStyle = GLASS_EDGE; front.stroke();
  // Vệt sáng cong: trái bầu trên, phải bầu dưới.
  const shine = (from, to, side) => {
    front.beginPath();
    for (let y = from; y <= to; y += 0.5) front.lineTo(GLASS.cx + side * halfWidth(Math.abs(y - GLASS.neck), neckHalf) * 0.68, y);
    front.lineWidth = 1.3; front.strokeStyle = GLASS_SHINE; front.stroke();
  };
  shine(28, 58, -1);
  shine(114, 142, 1);
  post(front, 9);
  post(front, 87);
  woodCap(front, 3.5);
  woodCap(front, 155.5);
}
