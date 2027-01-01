// Mức đọc sách trong phiên đăng nhập (claim bk, 0.7.59): functions/src/book-claims.js + luật storage.rules dùng bk trước, dự phòng tra hồ sơ.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bookLevel, nextClaims } from '../functions/src/book-claims.js';

assert.equal(bookLevel({ role: 'admin', status: 'active' }), 'member');
assert.equal(bookLevel({ role: 'mod', status: 'active' }), 'member');
assert.equal(bookLevel({ role: 'member', status: 'active' }), 'member');
assert.equal(bookLevel({ role: 'user', status: 'active' }), 'user');
assert.equal(bookLevel({ role: 'member', status: 'disabled' }), null);
assert.equal(bookLevel({ role: 'user', status: 'pending' }), null);
assert.equal(bookLevel(undefined), null, 'hồ sơ bị xoá thì bỏ bk');

// Giữ claim khác (tài khoản con có managed/rootUid…), chỉ đổi bk; không đổi gì thì không ghi.
assert.deepEqual(nextClaims({ managed: true }, { role: 'user', status: 'active' }), { managed: true, bk: 'user' });
assert.equal(nextClaims({ bk: 'user' }, { role: 'user', status: 'active' }), null);
assert.deepEqual(nextClaims({ bk: 'member', other: 1 }, { role: 'member', status: 'disabled' }), { other: 1 });
assert.equal(nextClaims({}, { role: 'user', status: 'pending' }), null);

const rules = readFileSync(new URL('../storage.rules', import.meta.url), 'utf8');
assert.match(rules, /function canReadBook\(\)/);
assert.match(rules, /request\.auth\.token\.get\('bk', ''\)/);
assert.equal((rules.match(/&& canReadBook\(\);/g) || []).length, 2, 'chương và hình cùng dùng canReadBook');
const functionsIndex = readFileSync(new URL('../functions/index.js', import.meta.url), 'utf8');
assert.match(functionsIndex, /export const bookClaims = onDocumentWritten\(\{ document: 'users\/\{uid\}'/);
assert.match(functionsIndex, /syncAllBookClaims\(\)/);
console.log('book-claims: ok');
