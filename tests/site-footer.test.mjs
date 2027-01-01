import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { siteFooterHtml } from '../src/modules/site-footer.js';

const empty = siteFooterHtml('');
assert.match(empty, /<footer class="site-footer">/);
assert.match(empty, /Website này là kết quả của một hành trình dài/);
assert.match(empty, /hoàn toàn phi lợi nhuận/);
assert.match(empty, /bạn bè cùng lớp, và hiện tại là các bạn sinh viên chung trường\./);
assert.match(empty, /Cảm ơn các bạn đã ghé thăm!/);
assert.match(empty, /site-footer-qr is-empty/, 'Chưa có ảnh QR thì hiện ô chờ');
assert.doesNotMatch(empty, /<img/);
const withQr = siteFooterHtml('/qr.png');
assert.match(withQr, /<img class="site-footer-qr" src="\/qr.png"/);
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
assert.match(main, /<main id="page-root"><\/main>\$\{siteFooterHtml\(zaloQrUrl\)\}/, 'Chân trang nằm dưới mọi trang');
assert.match(empty, /<a href="https:\/\/github\.com\/Hoangtaurus2\/MyHome-by-ThanhHoang" target="_blank" rel="noopener">/, 'Chân trang có link mã nguồn');
console.log('site-footer: ok');
