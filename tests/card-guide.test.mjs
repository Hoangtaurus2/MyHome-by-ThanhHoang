import assert from 'node:assert/strict';
import { aidFits, aidView, cardHash, clampGuidePos, defaultGuidePos, geminiLimit, guideContent, guideDialog, hintsContent, parseHints, prepPayload } from '../src/modules/card-guide.js';
import { PREP_INSTRUCTION, aidDocId, canUseGemini, guideInstruction, guideLimitFor, normalizeGeminiKey, normalizeGuideRequest, parsePrep } from '../functions/src/card-guide-prompt.js';
import { aidDocId as clientAidDocId } from '../src/modules/card-guide.js';
import { canUseGeminiKey } from '../src/modules/gemini-key.js';
import { cardToolButtons } from '../src/modules/card-tools.js';

const mcqCard = { type: 'mcq', question: 'People ___ many machines.', choices: ['have tried', 'tried', 'are trying', 'try', ''], correct: 1, explanation: 'Quá khứ đơn.' };
const mcq = { order: [1, 0, 2, 3], revealed: false, resolved: { card: mcqCard } };

// Chưa lật: không gửi đáp án cho Gemini, lời dặn cấm nêu đáp án.
const hidden = guideContent(mcq);
assert.equal(hidden.kind, 'mcq');
assert.equal(hidden.revealed, false);
assert.match(hidden.content, /A\. tried\nB\. have tried/);
assert.doesNotMatch(hidden.content, /Đáp án|Quá khứ đơn/);
assert.match(guideInstruction(hidden), /KHÔNG nêu đáp án/);
// Đã lật: kèm đáp án + giải thích, lời dặn giải thích vì sao đúng.
const shown = guideContent({ ...mcq, revealed: true });
assert.match(shown.content, /Đáp án trên thẻ: A\nGiải thích trên thẻ: Quá khứ đơn\./);
assert.match(guideInstruction(shown), /Đáp án và vì sao đúng/);
// Thẻ lật chưa lật: chỉ gửi mặt trước.
const flip = guideContent({ resolved: { card: { type: 'flip', front: 'Cung phản xạ?', back: 'Thụ thể → neuron' } } });
assert.doesNotMatch(flip.content, /Thụ thể/);
assert.equal(guideContent({ resolved: { card: { type: 'occlusion' } } }), null);

// Máy chủ kiểm tra dữ liệu và hạn mức.
assert.equal(normalizeGuideRequest({ kind: 'x', content: 'a' }), null);
assert.equal(normalizeGuideRequest({ kind: 'mcq', content: 'a'.repeat(13000) }), null);
assert.deepEqual(normalizeGuideRequest({ kind: 'flip', content: ' Hỏi ', revealed: 'yes' }), { kind: 'flip', revealed: false, content: 'Hỏi', mode: 'guide' });
// Chỉ Member, Mod, Admin (khoá riêng); User, Guest không dùng và không thấy nút Dịch.
for (const role of ['guest', 'user']) { assert.equal(guideLimitFor(role), 0); assert.ok(!canUseGemini(role) && !canUseGeminiKey(role)); }
for (const role of ['member', 'mod', 'admin']) assert.ok(canUseGemini(role) && canUseGeminiKey(role) && guideLimitFor(role) > 0);
assert.doesNotMatch(cardToolButtons({ guide: false }), /data-card-tool="guide"/);
assert.match(cardToolButtons({ guide: false }), /data-card-tool="translate"/, 'Dịch mọi vai dùng');
assert.match(cardToolButtons({ guide: true }), /data-card-tool="guide"/);
assert.equal(normalizeGeminiKey(' AIzaSyA1234567890abcdefghijklmnopqrstu '), 'AIzaSyA1234567890abcdefghijklmnopqrstu');
assert.equal(normalizeGeminiKey('abc'), '');
assert.equal(normalizeGeminiKey('"AQ.Ab8RN6Kx-12345678_abcdefghij.klmn"\n'), 'AQ.Ab8RN6Kx-12345678_abcdefghij.klmn');
assert.equal(normalizeGeminiKey('khoá có dấu tiếng Việt 1234567890'), '');

// Cửa sổ: bản dịch giữ đủ ô lựa chọn theo thứ tự đang hiện.
const html = guideDialog({ ...mcq, guide: { open: true, showTranslate: true, showGuide: true, translation: { target: 'vi', question: 'Người ta ___ nhiều máy.', choices: { 0: 'đã thử', 1: 'thử', 2: 'đang thử', 3: 'thử' } } } });
assert.equal((html.match(/<li class=/g) || []).length, 4);
assert.match(html, /tried<\/span><\/div><div class="tr-dst"><span class="rich-text">thử</, 'dòng 1 là lựa chọn số 1 (tried), gốc trên dịch dưới');
// Câu gốc và câu dịch đi thành cặp, câu nào ra câu đó.
const paired = guideDialog({ ...mcq, guide: { open: true, showTranslate: true, translation: { target: 'vi', choices: {}, pairs: { question: [{ head: '', sentences: [{ src: 'One.', dst: 'Một.' }, { src: 'Two?', dst: 'Hai?' }] }, null, { head: '- ', sentences: [{ src: 'Three', dst: 'Ba' }] }] } } } });
assert.equal((paired.match(/class="tr-line"/g) || []).length, 6, 'mỗi đoạn một hàng ở cả khối gốc và khối dịch');
assert.match(paired, /Bản gốc[\s\S]*One\.[\s\S]*Two\?[\s\S]*Bản dịch[\s\S]*Một\.[\s\S]*Hai\?/);
assert.match(paired, /tr-gap/);
assert.match(html, /Gemini đang soạn/);
assert.match(guideDialog({ ...mcq, guide: { open: true, showTranslate: true, showGuide: true, error: 'Hết lượt' } }), /data-guide-retry/);
assert.match(guideDialog({ ...mcq, guide: { open: true, showTranslate: true, showGuide: true, error: 'Anh chưa thêm khoá Gemini.' } }), /data-gemini-open/);

// Khung nổi: mặc định sát phải, không tràn màn hình; kéo ra ngoài thì kéo về trong.
const wide = defaultGuidePos({ w: 1500, h: 900 });
assert.ok(wide.left + wide.width <= 1500 - 16 && wide.left > 900);
assert.equal(defaultGuidePos({ w: 400, h: 800 }).width, 384);
const clamped = clampGuidePos({ left: 5000, top: -50, width: 3000, height: 100 }, { w: 1200, h: 800 });
assert.ok(clamped.left <= 1200 - 120 && clamped.top >= 8 && clamped.width <= 1184 && clamped.height >= 220);
assert.match(guideDialog({ ...mcq, guide: { open: true, showTranslate: true, showGuide: true } }), /class="guide-float"[^>]*style="left:\d+px;top:\d+px;width:\d+px;height:\d+px"/);
assert.doesNotMatch(guideDialog({ ...mcq, guide: { open: true, showTranslate: true, showGuide: true } }), /guide-backdrop/);

// Chỉ bật Dịch: không có phần hướng dẫn; thu nhỏ: chỉ còn thanh tiêu đề.
const onlyTranslate = guideDialog({ ...mcq, guide: { open: true, showTranslate: true } });
assert.match(onlyTranslate, /<h2 id="guide-title">Dịch<\/h2>/);
assert.doesNotMatch(onlyTranslate, /Gemini đang soạn/);
const minimized = guideDialog({ ...mcq, guide: { open: true, showGuide: true, min: true } });
assert.match(minimized, /guide-float is-min/);
assert.doesNotMatch(minimized, /data-guide-scroll/);

// Gợi ý từng lựa chọn: không gửi đáp án, đọc JSON Gemini, hiện "(…)" sau bản dịch.
const hp = hintsContent({ ...mcq, revealed: true });
assert.equal(hp.mode, 'hints');
assert.equal(normalizeGuideRequest(hp).mode, 'hints');
assert.equal(normalizeGuideRequest({ ...hp, kind: 'flip' }).mode, 'guide');
assert.doesNotMatch(hp.content, /Đáp án|Giải thích/);
assert.match(guideInstruction({ kind: 'mcq', mode: 'hints' }), /KHÔNG nói phương án nào đúng/);
assert.deepEqual(parseHints('{"hints":["Thì: hiện tại tiếp diễn","(Tính từ)"]}', 3), ['Thì: hiện tại tiếp diễn', 'Tính từ', '']);
assert.deepEqual(parseHints('```json\n["a"]\n```', 1), ['a']);
assert.deepEqual(parseHints('rác', 2), ['', '']);

// ---- Làm sẵn: một lượt Gemini mỗi thẻ (dịch + gợi ý + hướng dẫn có đáp án), lưu kèm thẻ ----
const prep = prepPayload({ deckId: 'deckA', card: { ...mcqCard, id: 'card1' } });
assert.equal(prep.mode, 'prep');
assert.equal(prep.lang, 'en');
assert.equal(prep.choices, 4);
assert.equal(prep.pieces, 5, 'câu hỏi + 4 lựa chọn; giải thích tiếng Việt không dịch');
assert.match(prep.content, /- have tried\n- tried\n- are trying\n- try\nĐáp án trên thẻ: "tried"/, 'phương án theo thứ tự gốc, có đáp án');
assert.match(prep.content, /Các câu cần dịch \(5 câu, JSON\):\n\["People ___ many machines\."/);
const request = normalizeGuideRequest(prep);
assert.equal(request.mode, 'prep');
assert.equal(guideInstruction(request), PREP_INSTRUCTION);
assert.match(PREP_INSTRUCTION, /TUYỆT ĐỐI KHÔNG cho biết phương án nào đúng/);
assert.match(PREP_INSTRUCTION, /\*\*5\. Đáp án và vì sao\*\*/);
assert.match(PREP_INSTRUCTION, /KHÔNG dùng chữ cái A, B, C/);
assert.equal(normalizeGuideRequest({ ...prep, deckId: '../x' }), null, 'id lạ thì từ chối');
assert.equal(aidDocId('deckA', 'card1', true), clientAidDocId('deckA', 'card1', true));
// Thẻ tiếng Việt: không có câu cần dịch.
const viPrep = prepPayload({ deckId: 'deckA', card: { id: 'c2', type: 'flip', front: 'Cung phản xạ gồm mấy phần?', back: '5 phần' } });
assert.equal(viPrep.lang, 'vi');
assert.equal(viPrep.pieces, 0);
assert.doesNotMatch(viPrep.content, /Các câu cần dịch/);
// Đọc kết quả Gemini, thiếu thì để trống.
assert.deepEqual(parsePrep('{"translations":["Một"],"hints":["(Tính từ)"],"guide":" G "}', { pieces: 2, choices: 2 }), { translations: ['Một', ''], hints: ['Tính từ', ''], guide: 'G' });
assert.deepEqual(parsePrep('rác', { pieces: 1, choices: 0 }), { translations: [''], hints: [], guide: '' });
// Sửa thẻ thì mã nội dung đổi, bản cũ không dùng nữa.
const card = { ...mcqCard, id: 'card1' };
const aid = { hash: cardHash(card), lang: 'en', guide: 'Hướng dẫn', translations: ['Người ta ___ nhiều máy.', 'đã thử', 'thử', 'đang thử', 'thử'], hints: ['Hiện tại hoàn thành', 'Quá khứ đơn', 'Hiện tại tiếp diễn', 'Hiện tại đơn'] };
assert.ok(aidFits(aid, card));
assert.ok(!aidFits(aid, { ...card, question: 'People ___ machines.' }));
assert.ok(!aidFits(aid, card, true));
// Gợi ý theo đúng lựa chọn dù thứ tự đang xáo; hướng dẫn có đáp án.
const view = aidView(aid, card);
const withAid = guideDialog({ ...mcq, guide: { open: true, showTranslate: true, showGuide: true, view } }, { canPrep: true });
assert.match(withAid, /tried<\/span><\/div><div class="tr-dst"><span class="rich-text">thử<\/span><\/div><div class="tr-hint">\(Quá khứ đơn\)/, 'dòng 1 (tried) có gợi ý của tried');
assert.match(withAid, /soạn sẵn/);
assert.match(guideDialog({ ...mcq, guide: { open: true, showGuide: true, missing: true } }), /chưa có hướng dẫn soạn sẵn/);
assert.match(withAid, /Hướng dẫn làm bài <small>có đáp án/);
assert.match(withAid, /data-prep-deck/);
assert.doesNotMatch(guideDialog({ ...mcq, guide: { open: true, showTranslate: true, view } }), /data-prep-deck/, 'không có khoá thì không có nút làm sẵn');
assert.match(guideDialog({ ...mcq, guide: { open: true, showTranslate: true, view } }, { canPrep: true, prep: { running: true, done: 3, total: 50 } }), /Đang làm sẵn 3\/50 thẻ…[\s\S]*data-prep-stop/);
// Thẻ tiếng Việt: không dịch, trắc nghiệm vẫn có gợi ý.
const viCard = { id: 'c3', type: 'mcq', question: 'Cơ nào thuộc lớp nông?', choices: ['Cơ thang', 'Cơ dựng sống', '', '', ''], correct: 0 };
const viView = aidView({ hash: cardHash(viCard), lang: 'vi', guide: 'G', translations: [], hints: ['Nhóm: cơ lớp nông', 'Nhóm: cơ lớp sâu'] }, viCard);
const viHtml = guideDialog({ order: [1, 0], resolved: { card: viCard }, guide: { open: true, showTranslate: true, view: viView } });
assert.match(viHtml, /Thẻ tiếng Việt nên không dịch/);
assert.doesNotMatch(viHtml, /tr-dst/);
assert.match(viHtml, /Cơ dựng sống<\/span><\/div><div class="tr-hint">\(Nhóm: cơ lớp sâu\)/);
// Thẻ lật từ vựng: chưa lật thì chưa hiện nghĩa.
const vocab = { id: 'c4', type: 'flip', front: 'tight', back: 'chặt chẽ' };
const vocabView = aidView({ hash: cardHash(vocab), lang: 'en', guide: 'G', translations: ['chặt chẽ'] }, vocab);
assert.match(guideDialog({ resolved: { card: vocab }, guide: { open: true, showTranslate: true, view: vocabView } }), /lật thẻ rồi bản dịch mới hiện/);
assert.match(guideDialog({ revealed: true, resolved: { card: vocab }, guide: { open: true, showTranslate: true, view: vocabView } }), /Bản dịch<\/div><div class="tr-line"><span class="rich-text">chặt chẽ/);
// Giới hạn Gemini do máy chủ gửi kèm.
assert.deepEqual(geminiLimit({ code: 'functions/resource-exhausted', details: { daily: false, retryAfter: 37 } }), { daily: false, retryAfter: 37 });
assert.equal(geminiLimit({ code: 'functions/unavailable' }), null);

console.log('card-guide ok');
