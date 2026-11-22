import assert from 'node:assert/strict';
import { COLS, countGrains, gateCells, glassMask, emitGrains, flipSand, GATE, GRAIN_COUNT, NECK_MAX, NECK_MIN, neckGrains, ROWS, settledSand, stepSand, streamCells } from '../src/modules/pomodoro-sand.js';

// Luật Beverloo: giai đoạn càng dài thì cổ càng hẹp; 25 phút ≈ 2 hạt, có giới hạn trên / dưới.
assert.ok(Math.abs(neckGrains(25 * 60) - 2) < 1e-9);
assert.ok(neckGrains(60) > neckGrains(5 * 60) && neckGrains(5 * 60) > neckGrains(25 * 60));
assert.equal(neckGrains(180 * 60), NECK_MIN);
assert.ok(neckGrains(1) <= NECK_MAX);

// Vài nghìn hạt; đống đã lắng giữ đúng số hạt mỗi bầu.
assert.ok(GRAIN_COUNT > 6000 && GRAIN_COUNT < 15000);
const half = Math.round(GRAIN_COUNT / 2);
const settled = settledSand(2, GRAIN_COUNT - half, half, 0.8);
assert.equal(countGrains(settled.grid, 0, GATE), GRAIN_COUNT - half);
assert.equal(countGrains(settled.grid, GATE, ROWS), half);

// Chạy hết 1 phút (60 khung/giây): số hạt qua cổ bám đúng thời gian, cuối cùng toàn bộ nằm ở bầu dưới, không mất hạt nào.
let random = 1;
const rand = () => { random = (random * 16807) % 2147483647; return random / 2147483647; };
let sand = settledSand(neckGrains(60), GRAIN_COUNT, 0);
let passed = 0;
for (let frame = 1; frame <= 3600; frame += 1) {
  const target = Math.round((frame / 3600) * GRAIN_COUNT);
  passed += emitGrains(sand, target - passed);
  if (frame === 1800) assert.ok(Math.abs(passed - GRAIN_COUNT / 2) <= 2);
  stepSand(sand, rand); stepSand(sand, rand, true);
  assert.equal(countGrains(sand.grid), GRAIN_COUNT);
}
for (let i = 0; i < 400; i += 1) stepSand(sand, rand);
assert.equal(passed, GRAIN_COUNT);
assert.equal(countGrains(sand.grid, 0, GATE), 0);
assert.equal(sand.moving, false);

// Đống dưới vun ở giữa: cột giữa cao hơn sát thành.
const heightAt = (grid, col) => { for (let row = GATE; row < ROWS; row += 1) if (grid[row * COLS + col]) return ROWS - row; return 0; };
assert.ok(heightAt(sand.grid, COLS / 2) > heightAt(sand.grid, 14));

// Kính đối xứng hai bên và trên dưới (để lật không lệch), cổ mở đúng số ô theo thời gian.
const mask = glassMask(neckGrains(25 * 60));
let mirrored = true;
for (let cell = 0; cell < mask.length; cell += 1) if (mask[cell] !== mask[mask.length - 1 - cell]) { mirrored = false; break; }
assert.ok(mirrored);
const gateOpen = cols => { let open = 0; for (let col = 0; col < COLS; col += 1) open += cols[GATE * COLS + col]; return open; };
assert.equal(gateOpen(mask), gateCells(neckGrains(25 * 60)));
assert.ok(gateOpen(glassMask(neckGrains(60))) > gateOpen(mask));

// Lật: toàn bộ cát sang bầu trên (kể cả khi cổ hẹp lại), không mất hạt.
const flipped = flipSand(sand, neckGrains(25 * 60));
assert.equal(countGrains(flipped.grid, 0, GATE), GRAIN_COUNT);
// Dòng cát liền: chỉ tô ô trống dưới cổ, dừng ở đỉnh đống cát, không đổi lưới
const flowing = settledSand(neckGrains(1500), GRAIN_COUNT - 3000, 3000, 0.5);
const before = flowing.grid.slice();
const stream = streamCells(flowing, () => 0);
assert.ok(stream.length > 20, 'có dòng cát');
assert.ok(stream.every(cell => Math.floor(cell / COLS) >= GATE && !flowing.grid[cell]));
assert.deepEqual(flowing.grid, before);

console.log('PASS pomodoro sand grains');
