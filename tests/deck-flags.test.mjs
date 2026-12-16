import assert from 'node:assert/strict';
import { DECK_TAGS, deckCounts, deckTag, effectiveFlags, hiddenRoots, parentTrail, setDeckTag, toggleFlag } from '../src/modules/deck-flags.js';

const tree = [
  { id: 'root', name: 'Trường', level: 0, parentId: null },
  { id: 'sem', name: 'HK IV', level: 1, parentId: 'root' },
  { id: 'av', name: 'Anh văn II', level: 2, parentId: 'sem' },
  { id: 'gv', name: 'Cô Thanh', level: 3, parentId: 'av' },
  { id: 'deck-a', deckId: 'a', name: 'Buổi 1', level: 4, parentId: 'gv' },
  { id: 'khtk', name: 'Khoa học thần kinh', level: 2, parentId: 'sem' },
  { id: 'deck-b', deckId: 'b', name: 'Buổi 1', level: 4, parentId: 'khtk' }
];

// Cờ đặt ở cha áp cho mọi con, và nhớ dòng đặt cờ.
{
  const eff = effectiveFlags(tree, { av: { important: true }, khtk: { paused: true } });
  assert.equal(eff.get('deck-a').important, true);
  assert.equal(eff.get('deck-a').from.important, 'av');
  assert.equal(eff.get('sem').important, false);
  assert.equal(eff.get('deck-b').paused, true);
  // Tạm dừng: không cộng lên dòng cha đang học.
  assert.equal(deckCounts(eff, 'deck-b', 'sem'), false);
  // Bấm thẳng vào bộ tạm dừng thì vẫn học như thường.
  assert.equal(deckCounts(eff, 'deck-b', 'deck-b'), true);
  assert.equal(deckCounts(eff, 'deck-b', 'khtk'), true);
  assert.equal(deckCounts(eff, 'deck-a', 'sem'), true);
}
// Ẩn: không cộng lên dòng cha đang hiện, nhưng mở thẳng từ mục "Đã ẩn" thì vẫn học được.
{
  const eff = effectiveFlags(tree, { gv: { hidden: true } });
  assert.equal(deckCounts(eff, 'deck-a', 'av'), false);
  assert.equal(deckCounts(eff, 'deck-a', 'gv'), true);
  assert.deepEqual(hiddenRoots(tree, eff).map(node => node.id), ['gv']);
  assert.equal(parentTrail(tree, tree[3]), 'HK IV › Anh văn II');
}
// Bật/tắt cờ: bỏ hẳn dòng không còn cờ.
{
  let flags = toggleFlag({}, 'av', 'important');
  assert.deepEqual(flags, { av: { important: true } });
  flags = toggleFlag(flags, 'av', 'paused');
  assert.deepEqual(flags, { av: { important: true, paused: true } });
  flags = toggleFlag(toggleFlag(flags, 'av', 'important'), 'av', 'paused');
  assert.deepEqual(flags, {});
}
// Tag bộ thẻ: 5 tag cố định; gán, đổi, bỏ; giá trị lạ coi như chưa gán.
{
  assert.deepEqual(DECK_TAGS.map(tag => tag.label), ['Lượng giá', 'Củng cố', 'Trọng tâm', 'Thử sức', 'Tham khảo']);
  assert.equal(DECK_TAGS.find(tag => tag.key === 'trong-tam').hint, 'Đề cương của giảng viên');
  let tags = setDeckTag({}, 'a', 'cung-co');
  assert.equal(deckTag(tags, 'a').label, 'Củng cố');
  assert.equal(deckTag(tags, 'b'), null);
  tags = setDeckTag(tags, 'a', 'thu-suc');
  assert.deepEqual(tags, { a: 'thu-suc' });
  assert.deepEqual(setDeckTag(tags, 'a', ''), {});
  assert.deepEqual(setDeckTag(tags, 'b', 'la'), { a: 'thu-suc' });
  assert.equal(deckTag({ a: 'la' }, 'a'), null);
}
console.log('deck-flags ok');
