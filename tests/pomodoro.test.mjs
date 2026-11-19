import assert from 'node:assert/strict';
import { VOICE_IDS } from '../src/modules/pomodoro-sounds.js';
import { ALERT, alertPlan, SAND_COLORS, SOUNDS, addStudySession, cleanSettings, cleanStats, DEFAULT_SETTINGS, isSerious, nextPhase } from '../src/modules/pomodoro-data.js';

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

assert.equal(cleanSettings().sandSound, true);
assert.equal(cleanSettings().sandVolume, 25);
assert.equal(cleanSettings({ sandSound: false, sandVolume: 140 }).sandSound, false);
assert.equal(cleanSettings({ sandVolume: 140 }).sandVolume, 100);
// Báo hết giờ: mặc định bật; 3 đợt rung + nảy, cuối mỗi đợt sáng viền; giảm chuyển động thì chỉ sáng viền.
assert.equal(cleanSettings().finishAlert, true);
assert.equal(cleanSettings({ finishAlert: false }).finishAlert, false);
const plan = alertPlan();
assert.equal(plan.filter(step => step.kind === 'hop').length, ALERT.sets);
assert.equal(plan.filter(step => step.kind === 'glow').length, ALERT.sets);
assert.ok(plan.every((step, i) => i === 0 || step.at >= plan[i - 1].at));
assert.equal(alertPlan(true).filter(step => step.kind === 'hop').length, 0);
assert.equal(alertPlan(true).filter(step => step.kind === 'glow').length, ALERT.sets);
// Màu cát: mặc định trắng khi học, vàng khi nghỉ; màu lạ thì về mặc định.
assert.deepEqual([cleanSettings().studyColor, cleanSettings().restColor], ['white', 'gold']);
assert.equal(cleanSettings({ studyColor: 'teal', restColor: 'lạ' }).studyColor, 'teal');
assert.equal(cleanSettings({ restColor: 'lạ' }).restColor, 'gold');
assert.ok(SAND_COLORS.every(color => color.colors.length === 6 && color.colors.every(hex => /^#[0-9a-f]{6}$/.test(hex))));

// Phiên nghiêm túc: rời trang học thẻ không quá 10 giây.
assert.equal(isSerious(9_000), true);
assert.equal(isSerious(11_000), false);
let stats = addStudySession({}, true, new Date(2026, 10, 17, 9));
stats = addStudySession(stats, false, new Date(2026, 10, 17, 10));
assert.deepEqual(stats.days['2026-11-17'], { done: 2, serious: 1 });
assert.deepEqual([stats.totalDone, stats.totalSerious], [2, 1]);
assert.deepEqual(cleanStats({ days: { bad: 1 } }).days, {});
// Điện thoại xoá canvas khi ẩn trang: hiện lại / quay lại từ bộ nhớ đệm / khôi phục ngữ cảnh đều vẽ lại khung (không chỉ cát).
{
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../src/modules/pomodoro.js', import.meta.url), 'utf8');
  const refresh = source.slice(source.indexOf('function refreshCanvases('), source.indexOf('function drawFrame('));
  assert.match(refresh, /frameNeck = -1;/);
  for (const event of ["'visibilitychange'", "'pageshow'", "'contextrestored'"]) assert.match(source, new RegExp(`${event}, \\(\\) => \\{ (if \\(document\\.visibilityState === 'visible'\\) )?refreshCanvases`));
}
console.log('PASS pomodoro hourglass');
