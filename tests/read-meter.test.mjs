import assert from 'node:assert/strict';
import { shown, staleDays, summarizeUsage } from '../src/modules/read-meter.js';
import { buildReadRows, estimateMonthCost, usageDetailMarkup } from '../src/modules/read-usage-view.js';

const now = new Date(2026, 10, 5, 9);
assert.equal(shown(500), 600); // +20%
const data = { days: { '2026-11-05': 100, '2026-11-04': 50, '2026-10-31': 70 }, months: { '2026-11': 150, '2026-10': 900 } };
assert.deepEqual(staleDays(data, now), ['2026-10-31']);
const summary = summarizeUsage(data, '', now);
assert.equal(summary.today, 100);
assert.equal(summary.month, 150);
assert.deepEqual(Object.keys(summary.days).sort(), ['2026-11-04', '2026-11-05']);
const html = usageDetailMarkup(summary, now);
assert.match(html, /Hôm nay<\/dt><dd>120</);
assert.match(html, /10\/2026<\/span><b>1\.080</);
const rows = buildReadRows({ a: data, b: { days: { '2026-11-05': 10 }, months: { '2026-11': 10 } } }, [{ uid: 'a', displayName: 'An', role: 'member' }], now);
assert.equal(rows[0].uid, 'a');
assert.equal(rows[0].lastMonth, 900);
assert.equal(estimateMonthCost(rows).usd, 0);
assert.ok(estimateMonthCost([{ summary: { days: { '2026-11-05': 50000 } } }]).usd > 0);
console.log('PASS read meter');
