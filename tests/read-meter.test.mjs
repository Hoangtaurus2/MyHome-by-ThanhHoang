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

// 0.5.91: sắp bảng Thống kê chi tiết theo Vai trò / Thời gian / Dữ liệu
{
  const { sortReadRows, nextPeriod, studyCell, adminReadsMarkup } = await import('../src/modules/read-usage-view.js');
  const rows = [
    { uid: 'u', role: 'user', today: 50, month: 100, total: 900, study: { today: 600, month: 600, total: 600 } },
    { uid: 'a', role: 'admin', today: 1, month: 900, total: 901, study: { today: 0, month: 0, total: 0 } },
    { uid: 'm', role: 'member', today: 20, month: 500, total: 2000, study: { today: 60, month: 9000, total: 9000 } },
    { uid: 'd', role: 'mod', today: 0, month: 10, total: 10 }
  ];
  const ids = (key, periods) => sortReadRows(rows, key, periods).map(row => row.uid).join('');
  assert.equal(ids('role'), 'admu');
  assert.equal(ids('time'), 'umad');
  assert.equal(ids('time', { time: 'month' }), 'muad');
  assert.equal(ids('data'), 'umad');
  assert.equal(ids('data', { data: 'month' }), 'amud');
  assert.equal(ids('data', { data: 'total' }), 'maud');
  assert.equal(nextPeriod('today'), 'month'); assert.equal(nextPeriod('month'), 'total'); assert.equal(nextPeriod('total'), 'today');
  assert.equal(studyCell(0), '—'); assert.equal(studyCell(30), '< 1 phút'); assert.equal(studyCell(5100), '1 giờ 25 phút'); assert.equal(studyCell(105 * 3600 + 600), '105 giờ');
  const html = adminReadsMarkup(rows, { sortKey: 'time', periods: { time: 'month', data: 'total' } });
  assert.match(html, /<th>Tài khoản<\/th><th><button[^>]*data-read-sort="role">Vai trò<\/button><\/th><th>Quà<\/th>/);
  assert.match(html, /data-read-sort="time"[^>]*>Thời gian ▾<small class="read-sort-period">Tháng này<\/small>/);
  assert.match(adminReadsMarkup(rows, {}), /data-read-sort="data"[^>]*>Dữ liệu<\/button>/);
  assert.match(html, /data-read-sort="data"[^>]*>Dữ liệu<small class="read-sort-period">Tổng<\/small>/);
  assert.match(html, /<td>2 giờ 30 phút<\/td><td>2\.400<\/td>/);
  assert.equal(buildReadRows({ a: data }, [], now)[0].total, 1050);
}
{
  const { usageCalendarMarkup, shortStudy } = await import('../src/modules/read-usage-view.js');
  assert.equal(shortStudy(0), ''); assert.equal(shortStudy(1500), '0:25'); assert.equal(shortStudy(11880), '3:18'); assert.equal(shortStudy(20), '0:01');
  const cal = usageCalendarMarkup({ '2026-11-05': 100 }, { '2026-11-05': { room: { d1: 1500 } } }, now);
  assert.equal((cal.match(/class="usage-day[ "]/g) || []).length - (cal.match(/is-outside/g) || []).length, 30);
  assert.match(cal, /<b>5<\/b><span class="usage-day-marks"><sup>0:25<\/sup><sub>120<\/sub><\/span>/);
  assert.match(cal, /<span class="calendar-weekday">T2<\/span>/);
  assert.match(usageDetailMarkup(summary, now, { studyDays: {} }), /<summary>Chi tiết<\/summary>/);
}
console.log('PASS admin table');
