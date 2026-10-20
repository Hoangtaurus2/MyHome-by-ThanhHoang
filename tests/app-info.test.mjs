import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CHANGELOG, CURRENT_VERSION } from '../src/data/changelog.js';
import { renderAppInfo, formatVersionDate } from '../src/modules/app-info.js';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
assert.equal(CURRENT_VERSION, pkg.version, 'Phiên bản trong package.json khớp với nhật ký phiên bản');
const versions = CHANGELOG.map(item => item.version);
assert.equal(new Set(versions).size, versions.length, 'Không trùng số phiên bản');
const asNumber = version => version.split('.').map(Number).reduce((total, part) => total * 1000 + part, 0);
for (let index = 1; index < CHANGELOG.length; index += 1) {
  assert.ok(asNumber(CHANGELOG[index - 1].version) > asNumber(CHANGELOG[index].version), 'Mới nhất ở đầu');
  assert.ok(CHANGELOG[index - 1].date >= CHANGELOG[index].date);
}
for (const entry of CHANGELOG) {
  assert.match(entry.date, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(entry.title && Object.values(entry.changes).some(list => list.length), `${entry.version} có nội dung`);
}
const html = renderAppInfo();
assert.match(html, /Thông tin/);
assert.equal((html.match(/class="version-item"/g) || []).length, CHANGELOG.length);
assert.match(html, /v0\.4\.0/);
assert.match(html, /Thêm mới/);
assert.equal(formatVersionDate('2026-10-16'), '16.10.2026');
assert.ok(!renderAppInfo([{ version: '9.9.9', date: '2026-01-01', title: '<b>x</b>', status: 'local', changes: { added: ['<img>'] } }]).includes('<img>'), 'Nội dung được escape');
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
assert.match(main, /\$\{accountTypeSwitcher\}\$\{renderAppInfo\(\)\}/, 'Thông tin nằm ngay dưới Loại tài khoản');
console.log('PASS app info changelog');

// Mặc định chỉ hiện 2 phiên bản mới nhất, phần còn lại nằm trong "Xem tất cả".
{
  const many = [1, 2, 3, 4].map(n => ({ version: `0.0.${n}`, date: '2026-10-20', title: `Bản ${n}`, status: 'released', changes: { added: ['x'] } }));
  const html = renderAppInfo(many);
  const [shown, rest] = html.split('<details class="version-more">');
  assert.equal((shown.match(/class="version-item"/g) || []).length, 2);
  assert.match(rest, /Xem tất cả 4 phiên bản/);
  assert.equal((rest.match(/class="version-item"/g) || []).length, 2);
  assert.doesNotMatch(renderAppInfo(many.slice(0, 2)), /version-more/);
  console.log('PASS app info shows two newest versions');
}
