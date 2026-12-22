import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { aheadImages, bigPackNotes, buildPacks, compactCard, packEntry, packIdOf, packItems, packLabel, packSource, packSummary, topicChapters, topicImages, topicPacks } from '../src/modules/practice-packs.js';
import { PACK_FORMAT, canonicalChoices, docSize, publicEntry, publicQuestions } from '../functions/src/practice-pack-strip.js';

const mcq = (image = 'img_axxxx', extra = {}) => ({ type: 'mcq', question: 'Số 1 là?', choices: ['A (a)', 'B (b)', 'C (c)', 'D (d)'], correct: 0, image, ...extra });

// Gói theo bộ + chương; câu không thuộc bộ nào gom theo mục.
assert.equal(packIdOf('pq_grays8x309n2', 'anatomy'), 'grays8');
assert.equal(packIdOf('pq_netter1x5n1', 'anatomy'), 'netter1');
assert.equal(packIdOf('pq_Ab3dEfGh12', 'nerve'), 't-nerve');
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
  { id: 'pq_Xy12345678ab', topic: 'nerve', card: mcq('img_nxxxx') }
]);
assert.deepEqual(Object.keys(packs).sort(), ['grays1', 'grays2', 'netter3', 't-nerve']);
const { kb, ...summary } = packSummary(packs.grays1.questions, 7);
assert.deepEqual(summary, { version: 7, topics: { anatomy: 1 }, total: { anatomy: 3 }, images: { anatomy: 1 } });
assert.equal(kb, 1);
// Số hình: nhiều câu chung một hình thì tính 1 hình.
const shared = buildPacks([1, 2, 3].map(n => ({ id: `pq_netter5x1n${n}`, topic: 'anatomy', card: mcq('img_sxxxx') })).concat([{ id: 'pq_netter5x2n1', topic: 'anatomy', card: mcq('img_txxxx') }]));
assert.deepEqual(packSummary(shared.netter5.questions).images, { anatomy: 2 });
const index = { packs: Object.fromEntries(Object.entries(packs).map(([id, pack]) => [id, packSummary(pack.questions, 1)])) };
// Mục cha gồm cả câu ngoài bộ của mục con (Thần kinh, gói t-nerve).
assert.deepEqual(topicChapters(index, 'anatomy'), { netter: { 3: 1 }, grays: { 1: 1, 2: 1 }, other: { 0: 1 } });
assert.deepEqual(Object.keys(topicChapters(index, 'anatomy')), ['netter', 'grays', 'other']);
assert.deepEqual(topicChapters(index, 'nerve'), { other: { 0: 1 } });
assert.deepEqual(topicChapters(index, 'bone'), {});
assert.deepEqual(topicImages(index, 'anatomy'), { netter: { 3: 1 }, grays: { 1: 1, 2: 1 }, other: { 0: 1 } });
assert.deepEqual(topicImages({ packs: { grays1: { version: 1, topics: { anatomy: 3 } } } }, 'anatomy'), {});
// Gói cần tải: chỉ chương đã tick; Admin lấy mọi gói có câu của mục.
assert.deepEqual(topicPacks(index, 'anatomy', 'grays', [2]), ['grays2']);
assert.deepEqual(topicPacks(index, 'anatomy', 'grays', [1, 2]).sort(), ['grays1', 'grays2']);
assert.deepEqual(topicPacks(index, 'nerve', 'other', []), ['t-nerve']);
assert.deepEqual(topicPacks(index, 'anatomy', '', [], { all: true }).sort(), ['grays1', 'grays2', 'netter3', 't-nerve']);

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

// ---------- Gói công khai không có đáp án (0.7.4) ----------
{
  const full = packs.grays1.questions;
  const open = publicQuestions(full);
  // Câu ẩn và câu không phải trắc nghiệm không vào gói công khai; không còn correct, giải thích, ảnh giải thích.
  assert.deepEqual(Object.keys(open).sort(), ['pq_grays1x1n1', 'pq_grays1x1n2']);
  const withExtra = publicEntry('pq_x1', { topic: 'anatomy', card: { type: 'mcq', question: 'Q', choices: ['Đúng là A', 'B', 'C', 'D', ''], correct: 3, explanation: 'vì A', explanationImage: 'img_e1234', keepOrder: true, image: 'img_q1234' } });
  assert.deepEqual(Object.keys(withExtra.card).sort(), ['choices', 'image', 'question', 'type']);
  assert.equal(JSON.stringify(withExtra).includes('vì A'), false);
  assert.equal(publicEntry('pq_x2', { topic: 'a', card: { type: 'flip', front: 'a', back: 'b' } }), null);
  // Thứ tự lựa chọn không phụ thuộc vị trí gốc: đổi chỗ trong bản gốc vẫn ra cùng một thứ tự.
  const texts = ['Xương trán', 'Xương đỉnh', 'Xương gò má', 'Xương mũi'];
  assert.deepEqual(canonicalChoices('pq_a1', texts), canonicalChoices('pq_a1', [...texts].reverse()));
  // Dữ liệu thật đáp án luôn ở ô A: trong gói công khai ô A phải phân tán đều, không lộ.
  let first = 0;
  for (let n = 0; n < 2000; n += 1) if (canonicalChoices(`pq_t${n}`, [`đúng ${n}`, `sai1 ${n}`, `sai2 ${n}`, `sai3 ${n}`])[0] === `đúng ${n}`) first += 1;
  assert.ok(first > 400 && first < 600, `đáp án nằm ô A ${first}/2000 lần`);
  // Đọc gói công khai: không có đáp án (answer ''), gói cũ còn đáp án thì có.
  const [fresh] = packItems({ version: 1, format: PACK_FORMAT, questions: { pq_grays1x1n1: open.pq_grays1x1n1 } });
  assert.equal(fresh.answer, '');
  const [old] = packItems({ version: 1, questions: { pq_grays1x1n1: full.pq_grays1x1n1 } });
  assert.equal(old.answer, 'A (a)');
  // Gói lớn: Admin thấy tên chương, số KB, mức tối đa 1.024 KB.
  const notes = bigPackNotes({ packs: { grays8: { kb: 850 }, netter1: { kb: 300 }, 't-nerve': { kb: 900 } } });
  assert.deepEqual(notes, ['Mục Thần kinh: khoảng 900 KB / tối đa 1.024 KB', "Gray's · chương 8. Đầu và cổ: khoảng 850 KB / tối đa 1.024 KB"]);
  assert.deepEqual(bigPackNotes({ packs: { grays8: { kb: 800 } } }), []);
  assert.equal(packLabel('netter1'), 'Netter · chương 1. Đầu và cổ');
  // Ước lượng kích thước theo cách Firestore tính: chữ UTF-8 + 1 byte, số 8 byte, tên trường cũng tính.
  assert.equal(docSize('a/b', { x: 'ab', n: 1 }), 3 + 16 + (2 + 3) + (2 + 8) + 32);
  assert.equal(docSize('a/b', { x: 'ồ' }), 3 + 16 + 2 + 4 + 32);
}

console.log('PASS practice packs');
