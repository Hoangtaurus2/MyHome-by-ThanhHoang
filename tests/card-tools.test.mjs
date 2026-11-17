import assert from 'node:assert/strict';
import { chunkText, clearGoogleBlock, googleBlockedUntil, myMemoryWait, waitText, restoreBlanks, splitClauses, splitSentences, cardCopyText, cardSpeechText, cardToolButtons, cardLanguage, isVietnamese, isVietnameseText, speechChunks, translationLayout, translateCard, translateTarget, translatableFields, ttsUrl } from '../src/modules/card-tools.js';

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
await assert.rejects(translateCard({ type: 'flip', front: 'Reflex arc?', back: 'Receptor' }, { fetcher: async () => ({ ok: false, status: 500 }), useCache: false }), /500/);

// Thẻ tiếng Anh hay tiếng Việt: từ 20% số từ có dấu tiếng Việt trở lên là tiếng Việt (chỉ xét câu hỏi + lựa chọn / mặt trước).
assert.equal(cardLanguage(mcqCard), 'en', 'giải thích tiếng Việt không làm thẻ thành tiếng Việt');
assert.equal(cardLanguage({ ...mcqCard, question: 'She usually ___ to school by bus every morning (chọn từ đúng).' }), 'en', 'vài chữ Việt trong câu Anh');
assert.equal(cardLanguage({ type: 'mcq', question: 'Cơ nhị đầu (biceps brachii) do thần kinh nào chi phối?', choices: ['Thần kinh cơ bì', 'Thần kinh quay', 'Thần kinh giữa', 'Thần kinh trụ', ''] }), 'vi');
assert.equal(cardLanguage(flipCard), 'vi');
assert.equal(cardLanguage({ type: 'flip', front: 'tight', back: 'chặt chẽ' }), 'en');
assert.equal(cardLanguage({ type: 'flip', front: 'tight', back: 'chặt chẽ' }, true), 'vi', 'thẻ đảo chiều hỏi mặt sau');
assert.ok(isVietnameseText('Định luật Pflüger'));
assert.ok(!isVietnameseText('The patient was in a coma (hôn mê) after the accident.'));
// Phần đã là tiếng Việt thì không đưa đi dịch (giải thích, mặt sau thẻ từ vựng).
assert.deepEqual(translationLayout(mcqCard).pieces, ['People ___ many **machines**.', 'have tried', 'tried', 'are trying', 'try']);
assert.deepEqual(translationLayout({ type: 'flip', front: 'tight', back: 'chặt chẽ' }).pieces, ['tight']);
assert.deepEqual((await translateCard(flipCard, { fetcher: async () => { throw new Error('không được gọi'); }, useCache: false })).pairs, {}, 'thẻ tiếng Việt không gọi dịch');

// Google tạm chặn ("Load failed" trên WebKit = fetch ném lỗi) thì dự phòng MyMemory, và nghỉ gọi Google 10 phút.
const store = new Map();
const storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) };
let clock = 1_000_000;
const seen = [];
const blockedGoogle = async url => {
  seen.push(url);
  if (url.includes('googleapis')) throw new TypeError('Load failed');
  const q = new URL(url).searchParams.get('q');
  return { ok: true, status: 200, json: async () => ({ responseStatus: 200, responseData: { translatedText: `<${q}>` } }) };
};
const fallback = await translateCard({ type: 'flip', front: 'One. Two.', back: 'x' }, { fetcher: blockedGoogle, storage, now: () => clock, useCache: false });
assert.equal(fallback.provider, 'mymemory');
assert.equal(fallback.front, '<One.> <Two.>');
assert.equal(googleBlockedUntil(storage), clock + 10 * 60 * 1000);
assert.ok(seen.every(url => !url.includes('googleapis') || seen.indexOf(url) === 0), 'chỉ thử Google một lần');
seen.length = 0;
await translateCard({ type: 'flip', front: 'Three.', back: 'y' }, { fetcher: blockedGoogle, storage, now: () => clock + 60_000, useCache: false });
assert.ok(seen.every(url => !url.includes('googleapis')), 'đang nghỉ thì không gọi Google');
// MyMemory cũng hết lượt: báo rõ cả hai và giờ mở lại.
const quota = async url => url.includes('googleapis') ? { ok: false, status: 429 } : { ok: true, status: 200, json: async () => ({ responseStatus: 429, responseDetails: 'MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY. NEXT AVAILABLE IN  10 HOURS 22 MINUTES 05 SECONDS', responseData: { translatedText: 'MYMEMORY WARNING' } }) };
await assert.rejects(translateCard({ type: 'flip', front: 'Reflex arc?', back: 'Receptor' }, { fetcher: quota, storage, now: () => clock, forceGoogle: true, useCache: false }), error => {
  assert.match(error.message, /Google Dịch đang tạm chặn.*10 phút/);
  assert.match(error.message, /MyMemory.*hết 5\.000 ký tự.*10 giờ 23 phút/);
  return true;
});
clearGoogleBlock(storage);
assert.equal(googleBlockedUntil(storage), 0);
assert.equal(myMemoryWait('NEXT AVAILABLE IN  1 HOURS 02 MINUTES 05 SECONDS'), 3_725_000);
assert.equal(waitText(45_000), '45 giây');
assert.equal(waitText(125 * 60_000), '2 giờ 5 phút');
assert.ok(chunkText('word '.repeat(300)).every(part => new TextEncoder().encode(part).length <= 450));
// Bản dịch đã có thì mở lại thẻ không gọi lại.
let hits = 0;
const counting = async url => { hits += 1; return fake(url); };
await translateCard({ type: 'flip', front: 'Cache me.', back: 'z' }, { fetcher: counting, storage });
await translateCard({ type: 'flip', front: 'Cache me.', back: 'z' }, { fetcher: counting, storage });
assert.equal(hits, 1);

// Tách câu: chỉ tách sau dấu kết câu + chữ hoa/số; viết tắt trong câu thường giữ nguyên.
assert.deepEqual(splitSentences('Cloze: "In 1903, they flew. Before this, people ___ machines."'), ['Cloze: "In 1903, they flew.', 'Before this, people ___ machines."']);
assert.deepEqual(splitSentences('Cung phản xạ? Gồm 5 phần.'), ['Cung phản xạ?', 'Gồm 5 phần.']);
assert.deepEqual(splitSentences('e.g. one thing'), ['e.g. one thing']);
// Kiểu 3: cắt thêm ở dấu phẩy, chấm phẩy (có khoảng trắng sau); 1,000 giữ nguyên.
assert.deepEqual(splitClauses('Before this event, people ___ machines, but none flew. It cost 1,000 dollars; wow.'), ['Before this event,', 'people ___ machines,', 'but none flew.', 'It cost 1,000 dollars;', 'wow.']);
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

// Câu hỏi tiếng Anh + giải thích tiếng Việt: giải thích đã là tiếng Việt nên không gửi đi dịch, câu tiếng Anh vẫn được dịch.
const groupCalls = [];
const groupFake = async url => { const q = new URL(url).searchParams.get('q'); groupCalls.push(q); return { ok: true, json: async () => [[[q.includes('Giải') ? q : q.replace('camera', 'máy ảnh')]]] }; };
const mixed = await translateCard({ type: 'mcq', question: 'This camera is ___.', choices: ['a', 'b', '', '', ''], correct: 0, explanation: 'Giải thích tiếng Việt.' }, { fetcher: groupFake });
assert.equal(groupCalls.length, 1);
assert.ok(groupCalls.every(q => !q.includes('Giải')));
assert.equal(mixed.question, 'This máy ảnh is ___.');

console.log('card-tools ok');
