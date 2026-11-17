import assert from 'node:assert/strict';
import { VOICE_IDS } from '../src/modules/pomodoro-sounds.js';
import { SOUNDS, addStudySession, bottomSandPath, cleanSettings, cleanStats, DEFAULT_SETTINGS, glassPath, isSerious, nextPhase, SAND_AREA, sandLevels, topSandPath } from '../src/modules/pomodoro-data.js';

// Mặc định 25 – 5, 3 lần nghỉ ngắn rồi 1 lần nghỉ dài.
const settings = cleanSettings();
assert.deepEqual([settings.study, settings.short, settings.long, settings.shortBreaks], [25, 5, 15, 3]);
assert.equal(cleanSettings({ study: '50', short: -3, long: 'x', sound: 'lạ' }).study, 50);
assert.equal(cleanSettings({ short: -3 }).short, 1);
assert.equal(cleanSettings({ long: 'x' }).long, DEFAULT_SETTINGS.long);
assert.equal(cleanSettings({ sound: 'lạ' }).sound, 'bell');
// Mỗi tiếng chuông trong danh sách đều có cách phát riêng, không trùng tên.
assert.ok(SOUNDS.length >= 14);
assert.deepEqual(SOUNDS.map(sound => sound.id).sort(), [...VOICE_IDS].sort());
assert.equal(cleanSettings({ sound: 'church' }).sound, 'church');

// Vòng: Học → ngắn → Học → ngắn → Học → ngắn → Học → DÀI → Học (đếm lại).
const order = [];
let state = { phase: 'study', studyCount: 0 };
for (let i = 0; i < 9; i += 1) {
  const count = state.phase === 'study' ? state.studyCount + 1 : state.studyCount;
  state = nextPhase(state.phase, count, settings);
  order.push(state.phase);
}
assert.deepEqual(order, ['short', 'study', 'short', 'study', 'short', 'study', 'long', 'study', 'short']);

// Cát: trên vơi bao nhiêu thì dưới đầy bấy nhiêu; hết giờ thì trên rỗng, dưới là đống cát.
const full = sandLevels(1); const empty = sandLevels(0); const half = sandLevels(0.5);
assert.ok(full.topY < half.topY && half.topY < empty.topY);
assert.ok(full.bottomY > half.bottomY && half.bottomY > empty.bottomY);
assert.equal(topSandPath(0, true), '');
assert.equal(bottomSandPath(1).path, '');
assert.ok(topSandPath(1, true).startsWith('M') && bottomSandPath(0).path.startsWith('M'));
assert.ok(glassPath().endsWith('Z') && SAND_AREA > 0);

// Phiên nghiêm túc: rời trang học thẻ không quá 10 giây.
assert.equal(isSerious(9_000), true);
assert.equal(isSerious(11_000), false);
let stats = addStudySession({}, true, new Date(2026, 10, 17, 9));
stats = addStudySession(stats, false, new Date(2026, 10, 17, 10));
assert.deepEqual(stats.days['2026-11-17'], { done: 2, serious: 1 });
assert.deepEqual([stats.totalDone, stats.totalSerious], [2, 1]);
assert.deepEqual(cleanStats({ days: { bad: 1 } }).days, {});
console.log('PASS pomodoro hourglass');
