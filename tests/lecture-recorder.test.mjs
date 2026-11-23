import assert from 'node:assert/strict';
import { REPLAY_BEFORE_MS, formatElapsed, marksText, replayStart } from '../src/modules/lecture-recorder.js';

assert.equal(REPLAY_BEFORE_MS, 120000);
assert.equal(replayStart(30000), 0, 'bấm trước phút thứ 2 thì nghe lại từ đầu');
assert.equal(replayStart(47 * 60000 + 12000), 45 * 60000 + 12000, 'nghe lại từ lúc bấm trừ 2 phút');
assert.equal(formatElapsed(3723000), '01:02:03');
const text = marksText({ title: 'Anh văn II · Buổi 1', startedAt: new Date(2026, 10, 23, 8, 30, 0).getTime(), durationMs: 5400000, marks: [{ elapsedMs: 600000, wallTime: new Date(2026, 10, 23, 8, 40, 5).getTime() }] });
assert.match(text, /Mốc 1: 00:10:00 \(giờ thực 08:40:05\) · nghe lại từ 00:08:00/);
assert.match(text, /dài 01:30:00/);
console.log('PASS lecture recorder marks');
