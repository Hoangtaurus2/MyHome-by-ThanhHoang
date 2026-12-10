import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { aheadImages, buildPacks, compactCard, packEntry, packIdOf, packItems, packSource, packSummary, topicChapters, topicImages, topicPacks } from '../src/modules/practice-packs.js';

const mcq = (image = 'img_axxxx', extra = {}) => ({ type: 'mcq', question: 'Số 1 là?', choices: ['A (a)', 'B (b)', 'C (c)', 'D (d)'], correct: 0, image, ...extra });

// Gói theo bộ + chương; câu không thuộc bộ nào gom theo mục.
assert.equal(packIdOf('pq_grays8x309n2', 'anatomy'), 'grays8');
assert.equal(packIdOf('pq_netter1x5n1', 'anatomy'), 'netter1');
assert.equal(packIdOf('pq_Ab3dEfGh12', 'physiology'), 't-physiology');
assert.deepEqual(packSource('grays11'), { deck: 'grays', chapter: 11 });
assert.deepEqual(packSource('t-anatomy'), { deck: 'other', chapter: 0 });

// Thẻ gọn bỏ ô trống, đọc lại thì đủ trường như cũ.
const compact = compactCard(mcq());
assert.equal('explanation' in compact, false);
assert.equal('keepOrder' in compact, false);
const [item] = packItems({ questions: { pq_grays1x1n1: packEntry({ topic: 'anatomy', title: 'Thẻ 1', card: mcq() }) } });
assert.equal(item.card.explanation, '');
assert.equal(item.card.keepOrder, false);
assert.equal(item.card.image, 'img_axxxx');
assert.equal(item.title, 'Thẻ 1');
assert.equal(item.hidden, false);

// Mục lục: chỉ đếm câu làm bài được (không ẩn, trắc nghiệm, Giải phẫu phải có ảnh); total đếm cả câu ẩn.
const packs = buildPacks([
  { id: 'pq_grays1x1n1', topic: 'anatomy', card: mcq() },
  { id: 'pq_grays1x1n2', topic: 'anatomy', card: mcq(''), title: 'không ảnh' },
  { id: 'pq_grays1x2n1', topic: 'anatomy', card: mcq('img_bxxxx'), hidden: true },
  { id: 'pq_grays2x1n1', topic: 'anatomy', card: mcq('img_cxxxx') },
  { id: 'pq_netter3x1n1', topic: 'anatomy', card: mcq('img_dxxxx') },
  { id: 'pq_Xy12345678ab', topic: 'physiology', card: mcq('') }
]);
assert.deepEqual(Object.keys(packs).sort(), ['grays1', 'grays2', 'netter3', 't-physiology']);
assert.deepEqual(packSummary(packs.grays1.questions, 7), { version: 7, topics: { anatomy: 1 }, total: { anatomy: 3 }, images: { anatomy: 1 } });
// Số hình: nhiều câu chung một hình thì tính 1 hình.
const shared = buildPacks([1, 2, 3].map(n => ({ id: `pq_netter5x1n${n}`, topic: 'anatomy', card: mcq('img_sxxxx') })).concat([{ id: 'pq_netter5x2n1', topic: 'anatomy', card: mcq('img_txxxx') }]));
assert.deepEqual(packSummary(shared.netter5.questions).images, { anatomy: 2 });
const index = { packs: Object.fromEntries(Object.entries(packs).map(([id, pack]) => [id, packSummary(pack.questions, 1)])) };
assert.deepEqual(topicChapters(index, 'anatomy'), { netter: { 3: 1 }, grays: { 1: 1, 2: 1 } });
assert.deepEqual(Object.keys(topicChapters(index, 'anatomy')), ['netter', 'grays']);
assert.deepEqual(topicChapters(index, 'physiology'), { other: { 0: 1 } });
assert.deepEqual(topicChapters(index, 'bone'), {});
assert.deepEqual(topicImages(index, 'anatomy'), { netter: { 3: 1 }, grays: { 1: 1, 2: 1 } });
assert.deepEqual(topicImages({ packs: { grays1: { version: 1, topics: { anatomy: 3 } } } }, 'anatomy'), {});
// Gói cần tải: chỉ chương đã tick; Admin lấy mọi gói có câu của mục.
assert.deepEqual(topicPacks(index, 'anatomy', 'grays', [2]), ['grays2']);
assert.deepEqual(topicPacks(index, 'anatomy', 'grays', [1, 2]).sort(), ['grays1', 'grays2']);
assert.deepEqual(topicPacks(index, 'physiology', 'other', []), ['t-physiology']);
assert.deepEqual(topicPacks(index, 'anatomy', '', [], { all: true }).sort(), ['grays1', 'grays2', 'netter3']);

// Ảnh tải trước: câu đang học + 2 câu kế tiếp, bỏ trùng.
const list = ['img_1xxxx', 'img_1xxxx', 'img_2xxxx', 'img_3xxxx', 'img_4xxxx'].map(image => ({ card: mcq(image) }));
assert.deepEqual(aheadImages(list, 0), ['img_1xxxx', 'img_2xxxx']);
assert.deepEqual(aheadImages(list, 2), ['img_2xxxx', 'img_3xxxx', 'img_4xxxx']);
assert.deepEqual(aheadImages(list, 3, 1), ['img_3xxxx', 'img_4xxxx']);
assert.deepEqual(aheadImages(list, 4), ['img_4xxxx']);

// Dữ liệu thật (nếu có trên máy): gói lớn nhất vẫn dưới 1 MB của một mục Firebase.
const real = `${process.env.HOME}/Documents/Gray-khoi-phuc/gray-chuong-8-Dau-va-co.json`;
if (existsSync(real)) {
  const data = JSON.parse(readFileSync(real, 'utf8')).data.practiceQuestions;
  const built = buildPacks(Object.entries(data).map(([id, value]) => ({ id, ...value })));
  const size = Buffer.byteLength(JSON.stringify(built.grays8));
  assert.ok(size < 900_000, `gói chương 8 Gray's ${size} byte`);
}

console.log('PASS practice packs');
