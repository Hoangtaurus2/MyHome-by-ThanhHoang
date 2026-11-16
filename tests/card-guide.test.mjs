import assert from 'node:assert/strict';
import { clampGuidePos, defaultGuidePos, guideContent, guideDialog, hintsContent, parseHints } from '../src/modules/card-guide.js';
import { canUseGemini, guideInstruction, guideLimitFor, normalizeGeminiKey, normalizeGuideRequest } from '../functions/src/card-guide-prompt.js';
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
assert.equal(normalizeGuideRequest({ kind: 'mcq', content: 'a'.repeat(7000) }), null);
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
assert.match(html, /tried<\/span><\/span><span class="tr-arrow">→<\/span><span class="tr-dst"><span class="rich-text">thử</, 'dòng 1 là lựa chọn số 1 (tried), gốc → dịch');
// Câu gốc và câu dịch đi thành cặp, câu nào ra câu đó.
const paired = guideDialog({ ...mcq, guide: { open: true, showTranslate: true, translation: { target: 'vi', choices: {}, pairs: { question: [{ head: '', sentences: [{ src: 'One.', dst: 'Một.' }, { src: 'Two?', dst: 'Hai?' }] }, null, { head: '- ', sentences: [{ src: 'Three', dst: 'Ba' }] }] } } } });
assert.equal((paired.match(/class="tr-pair"/g) || []).length, 3);
assert.match(paired, /One\.<\/span><\/div><div class="tr-dst"><span class="rich-text">Một\./);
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
assert.match(guideDialog({ ...mcq, guide: { open: true, showTranslate: true, translation: { target: 'vi', choices: {}, pairs: {} }, hints: ['Thì: hiện tại tiếp diễn'] } }), /class="tr-hint">\(Thì: hiện tại tiếp diễn\)/);

console.log('card-guide ok');
