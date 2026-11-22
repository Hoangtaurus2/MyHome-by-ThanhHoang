// Cát của đồng hồ cát Pomodoro: mô phỏng từng hạt (lưới ô, mỗi ô tối đa 1 hạt), không đụng giao diện để test được.
//   - Hạt rơi theo trọng lực, kẹt thì trượt chéo xuống trái/phải → tự vun thành đống hình nón, thỉnh thoảng sạt lở.
//   - Cổ đồng hồ là "cửa": hạt ở bầu trên chỉ qua được khi được thả (emit). Số hạt đã qua cổ bám đúng thời gian đã chạy,
//     nên cát luôn khớp đồng hồ; hạt ở giữa cổ bị rút trước nên mặt cát bầu trên tự lõm thành phễu.
//   - Bề rộng cổ tính theo luật Beverloo (dòng chảy hạt): Q = C·(D − k)^2.5. Giai đoạn càng dài thì cổ càng hẹp.
import { GLASS, halfWidth } from './pomodoro-data.js';

// Lưới ô của hạt cát: 1 ô = 0.5 đơn vị khung vẽ 100 × 170,
//   tức 200 × 340 ô cho cả đồng hồ — đồng hồ rộng 90px trên màn Retina thì mỗi hạt khoảng 1 điểm ảnh thật.
export const CELL = 0.5;
export const FRAME_COLS = 200;
export const FRAME_ROWS = 340;
// Vùng có cát (lòng thuỷ tinh): x 20 → 80, y 18 → 152. Khớp đúng lưới khung (X0, Y0 chia hết cho CELL).
export const COLS = 120;
export const ROWS = 268;
export const X0 = GLASS.cx - (COLS * CELL) / 2;
export const Y0 = GLASS.neck - (ROWS * CELL) / 2;
// Cổ nằm giữa hàng GATE − 1 (cuối bầu trên) và GATE (đầu bầu dưới).
export const GATE = ROWS / 2;
const FILL_DEPTH = 52; // cát đầy khoảng 3/4 bầu, như đồng hồ thật
const SLUMP = 0.5; // xác suất sạt xa 2 ô mỗi bước
const SHADES = 6; // số sắc màu khác nhau của hạt (1…6); bit 0x80 = hạt đang rơi

// ——— Luật Beverloo: bề rộng cổ D (tính bằng số hạt) để N hạt chảy hết trong `seconds` giây ———
//   k = 1 hạt (vùng sát mép cổ không chảy). C chọn sao cho 25 phút ứng với cổ rộng 2 hạt (dòng cát mảnh).
const BEVERLOO_K = 1;
const BEVERLOO_C = 1 / (25 * 60); // đơn vị: (phần cát) / giây khi D − k = 1
export const NECK_MIN = 1.5;
export const NECK_MAX = 6;
// Số ô mở ở cổ: số chẵn để cổ cân giữa (25 phút → 2 ô, 5 phút → 4, 1 phút → 6).
export const gateCells = neck => 2 * Math.ceil(neck / 2);
export function neckGrains(seconds) {
  const flow = 1 / Math.max(1, seconds); // phần cát chảy mỗi giây
  const width = BEVERLOO_K + (flow / BEVERLOO_C) ** (1 / 2.5);
  return Math.min(NECK_MAX, Math.max(NECK_MIN, width));
}

// ——— Lưới và hình bầu ———
const index = (col, row) => row * COLS + col;
export const cellX = col => X0 + (col + 0.5) * CELL;
export const cellY = row => Y0 + (row + 0.5) * CELL;

// Bề rộng lớp cổ (đơn vị khung): hàng cổ mở đúng gateCells(neck) ô cát.
export const ART = 2;
const gateHalf = neck => (gateCells(neck) * CELL) / 2;
// Ô (theo toạ độ khung vẽ x, y) có nằm trong lòng thuỷ tinh không.
//   0.5.79: thành bầu mượt theo halfWidth() (bỏ bậc thang pixel), trùng đúng viền kính vẽ ở pomodoro-frame.js.
//   Dùng chung cho cát (mask) và cho hình kính, nên cát luôn khớp viền kính.
export const insideGlass = (x, y, neck) => {
  if (Math.abs(y - GLASS.neck) < ART / 2) return Math.abs(x - GLASS.cx) < gateHalf(neck);
  const d = Math.abs(y - GLASS.neck);
  return d <= GLASS.neck - GLASS.top && Math.abs(x - GLASS.cx) < halfWidth(d, gateHalf(neck)) - CELL / 2;
};

// mask[i] = 1 nếu ô nằm trong lòng thuỷ tinh.
export function glassMask(neck) {
  const mask = new Uint8Array(COLS * ROWS);
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) if (insideGlass(cellX(col), cellY(row), neck)) mask[index(col, row)] = 1;
  }
  return mask;
}

// Tổng số hạt: đổ đầy bầu trên tới FILL_DEPTH (tính với cổ hẹp nhất cho cố định).
export const GRAIN_COUNT = (() => {
  const mask = glassMask(NECK_MIN);
  let count = 0;
  for (let row = 0; row < GATE; row += 1) {
    if (GLASS.neck - cellY(row) > FILL_DEPTH) continue;
    for (let col = 0; col < COLS; col += 1) count += mask[index(col, row)];
  }
  return count;
})();

// Thứ tự đổ cát cho đống "đã lắng sẵn" (dựng lại khi mở trang, quay lại tab, đổi thời gian…).
//   Bầu dưới: thấp trước, giữa trước → đống hình nón dốc khoảng 27–30°.
//   Bầu trên: gần cổ trước; khi đang chảy (crater > 0) mép được đổ cao hơn giữa → mặt cát lõm như phễu.
function fillOrder(mask, bottom, crater) {
  const cells = [];
  for (let row = 0; row < ROWS; row += 1) {
    if (bottom ? row < GATE : row >= GATE) continue;
    for (let col = 0; col < COLS; col += 1) {
      if (!mask[index(col, row)]) continue;
      const dx = Math.abs(cellX(col) - GLASS.cx);
      const key = bottom ? (Y0 + ROWS * CELL - cellY(row)) + dx * 0.5 : (GLASS.neck - cellY(row)) - dx * crater;
      cells.push([key + col * 1e-6, index(col, row)]);
    }
  }
  return cells.sort((a, b) => a[0] - b[0]).map(([, cell]) => cell);
}

// Màu hạt cố định theo vị trí (để dựng lại không bị nhấp nháy), 1…SHADES.
const shadeAt = cell => {
  let h = Math.imul(cell + 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return 1 + (((h ^ (h >>> 16)) >>> 0) % SHADES);
};

// Tạo một đồng hồ: `top` hạt ở bầu trên, `bottom` hạt ở bầu dưới, đã lắng yên.
export function settledSand(neck, top, bottom, crater = 0) {
  const mask = glassMask(neck);
  const grid = new Uint8Array(COLS * ROWS);
  fillOrder(mask, false, crater).slice(0, top).forEach(cell => { grid[cell] = shadeAt(cell); });
  fillOrder(mask, true, 0).slice(0, bottom).forEach(cell => { grid[cell] = shadeAt(cell); });
  return { grid, mask, neck };
}

export const countGrains = (grid, fromRow = 0, toRow = ROWS) => {
  let count = 0;
  for (let i = fromRow * COLS; i < toRow * COLS; i += 1) if (grid[i]) count += 1;
  return count;
};

// Một bước mô phỏng. Trả về số hạt vừa chạm đống ở bầu dưới (để phát tiếng cát).
//   Duyệt từ dưới lên, đổi chiều trái/phải mỗi bước cho khỏi lệch. Hạt bầu trên không tự lọt qua cửa.
//   Gán sand.moving = còn hạt đang chuyển động không (để dừng vòng vẽ khi cát đã yên).
export function stepSand(sand, random = Math.random, flip = false) {
  const { grid, mask } = sand;
  let landed = 0;
  let moving = 0;
  for (let row = ROWS - 2; row >= 0; row -= 1) {
    const below = row + 1;
    if (below === GATE) continue; // cửa đóng: chỉ emit mới qua được
    const leftFirst = flip ? row % 2 === 0 : row % 2 === 1;
    for (let step = 0; step < COLS; step += 1) {
      const col = leftFirst ? step : COLS - 1 - step;
      const here = index(col, row);
      const grain = grid[here];
      if (!grain) continue;
      const down = index(col, below);
      if (mask[down] && !grid[down]) { grid[down] = grain | 0x80; grid[here] = 0; moving += 1; continue; }
      // Trượt chéo: chỉ khi ô bên cạnh cũng trống (hạt không xuyên qua góc), có chút ngẫu nhiên → góc nghiêng ~ 35–45°.
      const first = random() < 0.5 ? -1 : 1;
      let moved = false;
      for (const side of [first, -first]) {
        const nextCol = col + side;
        if (nextCol < 0 || nextCol >= COLS) continue;
        const diagonal = index(nextCol, below);
        if (mask[diagonal] && !grid[diagonal] && !grid[index(nextCol, row)] && random() < 0.85) {
          grid[diagonal] = grain | 0x80; grid[here] = 0; moved = true; moving += 1; break;
        }
      }
      // Sạt lở (0.5.79): đi xa 2 ô ngang khi đường trống → dốc thoải ~27–35° như cát thật (chỉ trượt chéo thì cát bám dốc 45°,
      //   bầu trên còn dính cát trên thành kính tới gần hết giờ).
      if (!moved) {
        for (const side of [first, -first]) {
          const nextCol = col + 2 * side;
          if (nextCol < 0 || nextCol >= COLS) continue;
          const far = index(nextCol, below);
          if (mask[far] && !grid[far] && !grid[index(col + side, row)] && random() < SLUMP) {
            grid[far] = grain | 0x80; grid[here] = 0; moved = true; moving += 1; break;
          }
        }
      }
      if (moved) continue;
      if (grain & 0x80) { grid[here] = grain & 0x7f; if (row >= GATE) landed += 1; }
    }
  }
  sand.moving = moving > 0;
  return landed;
}

// Thả `count` hạt qua cổ: lấy hạt ngay trên cửa (giữa trước), đặt xuống ngay dưới cửa.
//   Trên cửa chưa có hạt (cát còn đang lắng) thì lấy hạt thấp nhất ở bầu trên cho đồng hồ luôn đúng giờ.
//   Trả về số hạt đã thả được.
export function emitGrains(sand, count) {
  const { grid, mask } = sand;
  let done = 0;
  const gateCols = [];
  for (let col = 0; col < COLS; col += 1) if (mask[index(col, GATE)] && mask[index(col, GATE - 1)]) gateCols.push(col);
  gateCols.sort((a, b) => Math.abs(a - COLS / 2 + 0.5) - Math.abs(b - COLS / 2 + 0.5));
  for (let n = 0; n < count; n += 1) {
    let source = -1;
    for (const col of gateCols) if (grid[index(col, GATE - 1)]) { source = index(col, GATE - 1); break; }
    if (source < 0) {
      for (let row = GATE - 1; row >= 0 && source < 0; row -= 1) {
        for (let col = 0; col < COLS; col += 1) if (grid[index(col, row)]) { source = index(col, row); break; }
      }
    }
    if (source < 0) break;
    // Chỗ trống đầu tiên dưới cửa (dòng cát dày thì xếp thành cột hạt đang rơi).
    let target = -1;
    for (let row = GATE; row < ROWS && target < 0; row += 1) {
      for (const col of gateCols) { const cell = index(col, row); if (mask[cell] && !grid[cell]) { target = cell; break; } }
    }
    if (target < 0) break;
    grid[target] = grid[source] | 0x80;
    grid[source] = 0;
    done += 1;
  }
  return done;
}

// Lật đồng hồ (xoay 180°): đảo lưới cả dọc lẫn ngang, đổi sang cổ mới.
//   Hạt nào rơi vào chỗ không còn thuộc lòng thuỷ tinh (cổ hẹp lại) thì dời lên ô trống gần nhất phía trên.
export function flipSand(sand, neck) {
  const mask = glassMask(neck);
  const grid = new Uint8Array(COLS * ROWS);
  const strays = [];
  for (let cell = 0; cell < grid.length; cell += 1) {
    const grain = sand.grid[cell];
    if (!grain) continue;
    const target = grid.length - 1 - cell;
    if (mask[target] && Math.floor(target / COLS) < GATE) grid[target] = grain | 0x80;
    else strays.push(grain);
  }
  // Ô trống ở bầu trên, gần cổ trước.
  for (let cell = GATE * COLS - 1; cell >= 0 && strays.length; cell -= 1) {
    if (mask[cell] && !grid[cell]) grid[cell] = strays.pop() | 0x80;
  }
  return { grid, mask, neck };
}

// Dòng cát liền (0.5.79, chỉ để nhìn): cát thật có hàng trăm nghìn hạt nên dòng rơi qua cổ trông liền một dải;
//   đồng hồ chỉ có ~6.500 hạt (25 phút ≈ 4 hạt/giây) nên vẽ thêm một dòng hạt lấp lánh từ cổ tới đỉnh đống cát bên dưới.
//   Không đổi lưới cát nên số hạt, giờ đếm vẫn đúng. Trả về các ô cần tô (ô trống trên đường rơi), ~density ô được tô mỗi khung.
export function streamCells(sand, random = Math.random, density = 0.7) {
  const { grid, mask, neck } = sand;
  const width = Math.max(1, Math.round(gateCells(neck) * 0.75));
  const first = Math.floor(COLS / 2 - width / 2);
  const cells = [];
  for (let col = first; col < first + width; col += 1) {
    for (let row = GATE; row < ROWS; row += 1) {
      const cell = index(col, row);
      if (!mask[cell]) break;
      const grain = grid[cell];
      if (grain && !(grain & 0x80)) break; // tới đỉnh đống cát đã lắng
      if (!grain && random() < density) cells.push(cell);
    }
  }
  return cells;
}
