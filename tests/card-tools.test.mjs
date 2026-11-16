import assert from 'node:assert/strict';
import { restoreBlanks, splitSentences, cardCopyText, cardSpeechText, cardToolButtons, isVietnamese, speechChunks, translateCard, translateTarget, translatableFields, ttsUrl } from '../src/modules/card-tools.js';

// Ba nút đứng trước logo AI.
const html = cardToolButtons();
assert.equal((html.match(/data-card-tool=/g) || []).length, 4, 'Copy, Dịch, Hướng dẫn, Đọc');
assert.match(cardToolButtons({ translated: true }), /data-card-tool="translate" aria-label="Dịch" aria-pressed="true"/);
assert.match(cardToolButtons({ guided: true }), /data-card-tool="guide" aria-label="Hướng dẫn làm bài" aria-pressed="true"/);
assert.match(cardToolButtons({ speaking: true }), /data-tip="Dừng đọc"/);

const mcqCard = { type: 'mcq', question: 'People ___ many **machines**.', choices: ['have tried', 'tried', 'are trying', 'try', ''], correct: 1, explanation: 'Quá khứ đơn.' };
const mcq = { order: [1, 0, 2, 3], revealed: false, resolved: { card: mcqCard } };
// Copy trắc nghiệm: câu hỏi + lựa chọn theo thứ tự đang hiện, chưa lật thì không lộ đáp án.
assert.equal(cardCopyText(mcq), 'People ___ many machines.\nA. tried\nB. have tried\nC. are trying\nD. try');
assert.match(cardCopyText({ ...mcq, revealed: true }), /\n\nĐáp án đúng: A\. tried\nQuá khứ đơn\.$/);
// Copy thẻ lật: mặt trước + mặt sau (kể cả chưa lật), đảo chiều thì đổi chỗ.
const flipCard = { type: 'flip', front: 'Cung phản xạ?', back: 'Thụ thể\n  → ==neuron cảm giác==' };
assert.equal(cardCopyText({ resolved: { card: flipCard } }), 'Cung phản xạ?\n\nThụ thể\n  → neuron cảm giác');
assert.equal(cardCopyText({ resolved: { card: flipCard, reverse: true } }), 'Thụ thể\n  → neuron cảm giác\n\nCung phản xạ?');

// Đọc khi không bôi đen: câu hỏi + lựa chọn; thẻ lật chưa lật thì chỉ mặt trước.
assert.equal(cardSpeechText(mcq), 'People ___ many machines.\nA. tried\nB. have tried\nC. are trying\nD. try');
assert.equal(cardSpeechText({ resolved: { card: flipCard } }), 'Cung phản xạ?');
assert.match(cardSpeechText({ revealed: true, resolved: { card: flipCard } }), /neuron cảm giác/);

// Chiều dịch.
assert.ok(isVietnamese('Cung phản xạ'));
assert.ok(!isVietnamese('reflex arc'));
assert.equal(translateTarget(translatableFields(mcqCard)), 'vi', 'giải thích tiếng Việt không làm đổi chiều dịch');
assert.equal(translateTarget(translatableFields({ ...mcqCard, question: 'Neuron nào dẫn truyền?' })), 'en');
assert.equal(translateTarget(translatableFields(flipCard)), 'en');

// Đọc: chia đoạn ≤ 180 ký tự, mỗi đoạn tự chọn giọng Việt/Anh.
const chunks = speechChunks('Cung phản xạ?\n' + 'This is a long sentence, '.repeat(12));
assert.deepEqual(chunks[0], { text: 'Cung phản xạ?', lang: 'vi' });
assert.ok(chunks.slice(1).every(chunk => chunk.lang === 'en' && chunk.text.length <= 180));
assert.ok(chunks.length >= 3);
assert.match(ttsUrl(chunks[0]), /translate_tts\?.*tl=vi&q=Cung%20ph/);
assert.deepEqual(Object.keys(translatableFields(mcqCard)), ['question', 'choices.0', 'choices.1', 'choices.2', 'choices.3', 'explanation']);

// Dịch: một lần gọi cho cả thẻ, giữ thụt lề và đầu dòng.
const calls = [];
const fake = async url => {
  calls.push(url);
  const q = decodeURIComponent(new URL(url).searchParams.get('q'));
  return { ok: true, json: async () => [[[q.split('\n').map(line => `[${line}]`).join('\n'), q]]] };
};
const result = await translateCard({ type: 'flip', front: 'Reflex arc?', back: 'Receptor\n  → sensory neuron\n\n1. motor' }, { fetcher: fake });
assert.equal(calls.length, 1);
assert.match(calls[0], /tl=vi/);
assert.equal(result.front, '[Reflex arc?]');
assert.equal(result.back, '[Receptor]\n  → [sensory neuron]\n\n1. [motor]');
// Google gộp dòng khác đi thì dịch từng dòng.
let n = 0;
const merging = async url => { n += 1; const q = decodeURIComponent(new URL(url).searchParams.get('q')); return { ok: true, json: async () => [[[q.replace(/\n/g, ' '), q]]] }; };
const merged = await translateCard({ type: 'mcq', question: 'Q', choices: ['a', 'b', '', '', ''], correct: 0 }, { fetcher: merging });
assert.equal(n, 4);
assert.deepEqual(merged.choices, { 0: 'a', 1: 'b' });
await assert.rejects(translateCard(flipCard, { fetcher: async () => ({ ok: false, status: 429 }) }), /429/);

// Tách câu: chỉ tách sau dấu kết câu + chữ hoa/số; viết tắt trong câu thường giữ nguyên.
assert.deepEqual(splitSentences('Cloze: "In 1903, they flew. Before this, people ___ machines."'), ['Cloze: "In 1903, they flew.', 'Before this, people ___ machines."']);
assert.deepEqual(splitSentences('Cung phản xạ? Gồm 5 phần.'), ['Cung phản xạ?', 'Gồm 5 phần.']);
assert.deepEqual(splitSentences('e.g. one thing'), ['e.g. one thing']);
// Dịch theo câu: cặp gốc/dịch.
const paired = await translateCard({ type: 'flip', front: 'One. Two.', back: 'x' }, { fetcher: fake });
assert.deepEqual(paired.pairs.front[0].sentences, [{ src: 'One.', dst: '[One.]' }, { src: 'Two.', dst: '[Two.]' }]);
assert.equal(paired.front, '[One.] [Two.]');

// Chỗ trống: gửi Google dạng [___] để không bị tự điền, dịch xong trả lại ___.
const sent = [];
const blankFake = async url => { const q = decodeURIComponent(new URL(url).searchParams.get('q')); sent.push(q); return { ok: true, json: async () => [[[q.replace('people', 'con người'), q]]] }; };
const blanked = await translateCard({ type: 'flip', front: 'people ___ many machines', back: 'x' }, { fetcher: blankFake });
assert.match(sent[0], /people \[___\] many/);
assert.equal(blanked.front, 'con người ___ many machines');
assert.equal(restoreBlanks('con người (___) có'), 'con người ___ có');

// Câu hỏi tiếng Anh + giải thích tiếng Việt: gọi Google riêng từng nhóm ngôn ngữ để câu tiếng Anh vẫn được dịch.
const groupCalls = [];
const groupFake = async url => { const q = new URL(url).searchParams.get('q'); groupCalls.push(q); return { ok: true, json: async () => [[[q.includes('Giải') ? q : q.replace('camera', 'máy ảnh')]]] }; };
const mixed = await translateCard({ type: 'mcq', question: 'This camera is ___.', choices: ['a', 'b', '', '', ''], correct: 0, explanation: 'Giải thích tiếng Việt.' }, { fetcher: groupFake });
assert.equal(groupCalls.length, 2);
assert.ok(groupCalls.every(q => !(q.includes('camera') && q.includes('Giải'))));
assert.equal(mixed.question, 'This máy ảnh is ___.');

console.log('card-tools ok');
