import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { overviewEntries, overviewListHtml } from '../src/modules/anki-overview.js';
import { cardDetail } from '../src/modules/anki-view.js';
import { canResetDeck, canViewDeckOverview } from '../src/modules/study-room.js';

// Nút "← Bộ thẻ" ở màn Thẻ và màn Chúc mừng về trang Bộ thẻ; trang Bộ thẻ mới về Phòng học.
const study = readFileSync(new URL('../src/modules/study-room.js', import.meta.url), 'utf8');
assert.match(study, /class="study-card-bar"><span class="study-bar-side is-left">\$\{cardTag\(current\.deckId, '<button type="button" class="study-back" data-study-deck>← Bộ thẻ/);
assert.match(study, /study-finished">\s*<div class="study-overview-top"><button type="button" class="study-back" data-study-deck>/);
assert.match(study, /data-study-back>← Phòng học/);
assert.match(study, /backToDeck = \(\) => \{ anki\.view = 'overview'/);

// Phân quyền cài đặt bộ thẻ.
assert.equal(canResetDeck('guest', 'uid'), false);
assert.equal(canResetDeck('user', ''), false);
assert.equal(canResetDeck('user', 'uid'), true);
assert.equal(canResetDeck('member', 'uid'), true);
assert.equal(canViewDeckOverview('user'), false);
assert.equal(canViewDeckOverview('guest'), false);
assert.ok(['member', 'mod', 'admin'].every(canViewDeckOverview));

// Tổng quan: danh sách thẻ, gộp nhiều bộ có tiêu đề từng bộ, tìm kiếm.
const decks = [
  { label: 'Buổi 3. Bụng', cards: [{ id: 'a', type: 'flip', front: 'Cơ thẳng bụng?', back: 'NU: xương mu' }, { id: 'b', type: 'mcq', question: 'Cơ nào gấp thân?', choices: ['A1', 'B1', 'C1', 'D1', 'E1'], correct: 1, explanation: '' }] },
  { label: 'Buổi 4. Chậu hông đùi', cards: [{ id: 'a', type: 'flip', front: 'Cơ thắt lưng chậu?', back: 'Gấp đùi' }] }
];
assert.deepEqual(overviewEntries(decks).map(entry => entry.key), ['0:a', '0:b', '1:a']);
const list = overviewListHtml(decks, { selected: '0:b' });
assert.match(list, /anki-list-deck">Buổi 3\. Bụng/);
assert.match(list, /data-overview-select="0:b" class="is-current"/);
assert.equal((list.match(/data-overview-select=/g) || []).length, 3);
const found = overviewListHtml(decks, { query: 'gap dui' });
assert.equal((found.match(/data-overview-select=/g) || []).length, 1);
assert.doesNotMatch(found, /Buổi 3/);
assert.match(overviewListHtml(decks, { query: 'không có' }), /Không có thẻ nào khớp/);
assert.match(overviewListHtml([decks[0]]), /^<ol>/, 'một bộ thì không có tiêu đề bộ');

assert.match(cardDetail(decks[0].cards[0]), /Mặt trước.*Cơ thẳng bụng\?.*Mặt sau.*NU: xương mu/s);
assert.match(cardDetail(decks[0].cards[1]), /class="is-correct"><b>B<\/b>/);

console.log('PASS deck settings: back to deck, reset, overview');
