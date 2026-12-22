import assert from 'node:assert/strict';
import { aidDocId, aidFits, aidView, canUseGuide, cardHash, guideBox, interleaveRows, translatedParts } from '../src/modules/card-guide.js';
import { cardToolButtons } from '../src/modules/card-tools.js';

const mcqCard = { type: 'mcq', question: 'People ___ many machines.', choices: ['have tried', 'tried', 'are trying', 'try', ''], correct: 1, explanation: 'Quá khứ đơn.' };
const mcq = { order: [1, 0, 2, 3], revealed: false, resolved: { card: mcqCard } };

// Nút Hướng dẫn: Member, Mod, Admin; nút Dịch mọi vai.
assert.deepEqual(['guest', 'user', 'member', 'mod', 'admin'].map(canUseGuide), [false, false, true, true, true]);
assert.equal(aidDocId('deckA', 'card1', true), 'deckA__card1__r');
assert.doesNotMatch(cardToolButtons({ guide: false }), /data-card-tool="guide"/);
assert.match(cardToolButtons({ guide: false }), /data-card-tool="translate"/, 'Dịch mọi vai dùng');
assert.match(cardToolButtons({ guide: true }), /data-card-tool="guide"/);
// Dịch ngay trên thẻ (0.5.70): mỗi lựa chọn nối bản dịch trên cùng dòng, đúng lựa chọn dù thứ tự đang xáo.
const google = translatedParts({ ...mcq, guide: { translation: { target: 'vi', provider: 'google', question: 'Người ta ___ nhiều máy.', choices: { 0: 'đã thử', 1: 'thử', 2: 'đang thử', 3: 'thử' } } } });
assert.equal(Object.keys(google.choices).length, 4);
assert.match(google.choices[0], /tr-inline-dst"><span class="rich-text">đã thử</);
assert.equal(google.question, undefined, 'không có cặp đoạn thì thẻ giữ chữ gốc');
assert.equal(google.note, '', 'không còn dòng ghi nguồn Google Dịch');
// Xen kẽ từng đoạn: gốc rồi dịch ngay dưới, dòng trống giữ khoảng cách.
const rows = [{ head: '', sentences: [{ src: 'One.', dst: 'Một.' }, { src: 'Two?', dst: 'Hai?' }] }, null, { head: '- ', sentences: [{ src: 'Three', dst: 'Ba' }] }];
const stack = interleaveRows(rows);
assert.equal((stack.match(/class="tr-orig"/g) || []).length, 3);
assert.equal((stack.match(/class="tr-trans"/g) || []).length, 3);
assert.match(stack, /One\.[\s\S]*tr-trans[\s\S]*Một\.[\s\S]*tr-orig[\s\S]*Two\?[\s\S]*Hai\?[\s\S]*tr-gap[\s\S]*- [\s\S]*Three[\s\S]*Ba/);
assert.match(translatedParts({ ...mcq, guide: { translation: { target: 'vi', choices: {}, pairs: { question: rows } } } }).question, /tr-stack/);
// Đang tải / lỗi: ghi chú nhỏ trên thẻ, có nút Thử lại.
assert.match(translatedParts({ ...mcq, guide: { loading: true } }).note, /Đang tải bản dịch/);
assert.match(translatedParts({ ...mcq, guide: { translateError: 'Google chặn' } }).note, /data-translate-retry/);
assert.doesNotMatch(translatedParts({ ...mcq, guide: { error: 'Anh chưa thêm khoá Gemini.' } }).note, /data-gemini-open/, '0.5.79: bỏ nút Thêm khoá Gemini');
// Hướng dẫn: khung ngay trong thẻ, không còn cửa sổ nổi.
assert.match(guideBox({ ...mcq, guide: { loading: true } }), /class="card-guide-box" data-card-guide[\s\S]*Đang tải hướng dẫn/);
assert.match(guideBox({ ...mcq, guide: { error: 'Hết lượt' } }), /data-guide-retry/);
assert.doesNotMatch(guideBox({ ...mcq, guide: {} }), /guide-float|data-guide-drag/);

// Sửa thẻ thì mã nội dung đổi, bản cũ không dùng nữa.
const card = { ...mcqCard, id: 'card1' };
const aid = { hash: cardHash(card), lang: 'en', guide: 'Hướng dẫn', translations: ['Người ta ___ nhiều máy.', 'đã thử', 'thử', 'đang thử', 'thử'], hints: ['Hiện tại hoàn thành', 'Quá khứ đơn', 'Hiện tại tiếp diễn', 'Hiện tại đơn'] };
assert.ok(aidFits(aid, card));
assert.ok(!aidFits(aid, { ...card, question: 'People ___ machines.' }));
assert.ok(!aidFits(aid, card, true));
// Gợi ý theo đúng lựa chọn dù thứ tự đang xáo; hướng dẫn có đáp án.
const view = aidView(aid, card);
const aidParts = translatedParts({ ...mcq, guide: { view } });
assert.equal(aidParts.choices[1], '<span class="tr-inline-dst"><span class="rich-text">thử</span></span><span class="tr-inline-hint">(Quá khứ đơn)</span>', 'lựa chọn tried: dịch rồi gợi ý trong ngoặc, cùng một dòng');
assert.match(aidParts.question, /tr-orig[\s\S]*People ___ many machines\.[\s\S]*tr-trans[\s\S]*Người ta ___ nhiều máy\./);
assert.equal(aidParts.note, '', 'bản soạn sẵn không còn dòng nhãn "Bản dịch tiếng Việt · soạn sẵn"');
const withAid = guideBox({ ...mcq, guide: { view } });
assert.doesNotMatch(withAid, /<h3>/, 'khung hướng dẫn không còn tiêu đề');
assert.match(withAid, /guide-text/);
assert.match(guideBox({ ...mcq, guide: { missing: true } }), /chưa có hướng dẫn soạn sẵn/);
assert.doesNotMatch(withAid, /data-prep-deck/, '0.5.79: bỏ nút Làm sẵn cho cả bộ');
// Thẻ tiếng Việt: không dịch, trắc nghiệm vẫn có gợi ý.
const viCard = { id: 'c3', type: 'mcq', question: 'Cơ nào thuộc lớp nông?', choices: ['Cơ thang', 'Cơ dựng sống', '', '', ''], correct: 0 };
const viView = aidView({ hash: cardHash(viCard), lang: 'vi', guide: 'G', translations: [], hints: ['Nhóm: cơ lớp nông', 'Nhóm: cơ lớp sâu'] }, viCard);
const viParts = translatedParts({ order: [1, 0], resolved: { card: viCard }, guide: { view: viView } });
assert.match(viParts.note, /Thẻ tiếng Việt nên không dịch/);
assert.equal(viParts.question, undefined);
assert.equal(viParts.choices[1], '<span class="tr-inline-hint">(Nhóm: cơ lớp sâu)</span>', 'thẻ tiếng Việt vẫn có gợi ý, không có bản dịch');
// Thẻ lật từ vựng: chưa lật thì chưa hiện nghĩa.
const vocab = { id: 'c4', type: 'flip', front: 'tight', back: 'chặt chẽ' };
const vocabView = aidView({ hash: cardHash(vocab), lang: 'en', guide: 'G', translations: ['chặt chẽ'] }, vocab);
const vocabHidden = translatedParts({ resolved: { card: vocab }, guide: { view: vocabView } });
assert.match(vocabHidden.note, /lật thẻ rồi bản dịch mới hiện/);
assert.equal(vocabHidden.front, undefined);
assert.match(translatedParts({ revealed: true, resolved: { card: vocab }, guide: { view: vocabView } }).front, /tight<\/span><\/div><div class="tr-trans"><span class="rich-text">chặt chẽ/);
console.log('card-guide ok');
