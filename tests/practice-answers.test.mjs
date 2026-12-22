// Đáp án Phòng tập qua máy chủ (0.7.4): hàm practiceAnswers / battleAnswers (bộ nhớ tạm, khoá câu đang thi, giới hạn tốc độ),
// bước đêm bỏ đáp án khỏi gói cũ, và phía web (hỏi trước, câu bị khoá, mạng lỗi).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ANSWER_LIMITS, LOCK_MS, createAnswerService, createLimiter, validBattleCode, validIds } from '../functions/src/practice-answers.js';
import { stripOldPracticePacks } from '../functions/src/practice-pack-job.js';
import { PACK_FORMAT } from '../functions/src/practice-pack-strip.js';
import { LIMIT_MESSAGE, answerIndex, isBlocked, isDayLimit, knownAnswer, prefetchAhead, prefetchAnswers, rememberAnswers, resetAnswers, resolveAnswer, setAnswerCaller } from '../src/modules/practice-answers.js';

// Kho giả kiểu firebase-admin, đếm số lượt đọc.
function fakeDb(files) {
  const stats = { reads: 0, writes: 0 };
  const snap = path => ({ exists: path in files, id: path.split('/').pop(), data: () => files[path], ref: ref(path) });
  const ref = path => ({
    id: path.split('/').pop(),
    get: async () => { stats.reads += 1; return snap(path); },
    set: async value => { stats.writes += 1; files[path] = value; },
    update: async changes => { stats.writes += 1; for (const [key, value] of Object.entries(changes)) { const parts = key.split('.'); let at = files[path]; while (parts.length > 1) at = at[parts.shift()]; at[parts[0]] = value; } },
    delete: async () => { stats.writes += 1; delete files[path]; }
  });
  const collection = name => ({
    get: async () => { const docs = Object.keys(files).filter(path => path.startsWith(`${name}/`) && path.split('/').length === 2).map(snap); stats.reads += Math.max(1, docs.length); return { docs }; },
    where: (field, op, value) => ({ get: async () => {
      const docs = Object.keys(files).filter(path => path.startsWith(`${name}/`) && files[path][field] > value).map(snap);
      stats.reads += Math.max(1, docs.length);
      return { docs };
    } })
  });
  return { stats, doc: ref, collection, getAll: async (...refs) => { stats.reads += refs.length; return refs.map(item => snap(item.id && Object.keys(files).find(path => path.endsWith(`/${item.id}`)) || `missing/${item.id}`)); } };
}
const question = (correct, choices = ['Trán', 'Đỉnh', 'Gò má', 'Mũi', '']) => ({ topic: 'anatomy', card: { type: 'mcq', question: 'Số 1?', choices, correct } });

// Kiểm tra đầu vào: tối đa 5 câu, mã câu hợp lệ, không trùng.
assert.equal(validIds(['pq_a1']), true);
assert.equal(validIds([]), false);
assert.equal(validIds(['pq_1', 'pq_2', 'pq_3', 'pq_4', 'pq_5', 'pq_6']), false);
assert.equal(validIds(['pq_1', 'pq_1']), false);
assert.equal(validIds(['../users/x']), false);
assert.equal(validBattleCode('ABC234'), true);
assert.equal(validBattleCode('abc'), false);

// Trả đáp án theo chữ, nhớ tạm: hỏi lại cùng câu không đọc database nữa.
{
  let now = Date.parse('2026-12-22T03:00:00Z');
  const files = { 'practiceQuestions/pq_1': question(0), 'practiceQuestions/pq_2': question(2) };
  const db = fakeDb(files);
  const service = createAnswerService({ db, now: () => now });
  assert.deepEqual(await service.practiceAnswers(['pq_1', 'pq_2', 'pq_gone']), { answers: { pq_1: 'Trán', pq_2: 'Gò má' }, blocked: [] });
  const reads = db.stats.reads;
  await service.practiceAnswers(['pq_1']);
  now += 1000; // còn trong 5 giây nhớ khoá
  await service.practiceAnswers(['pq_2']);
  assert.equal(db.stats.reads, reads, 'không đọc lại câu, không đọc lại khoá');
  now += 5000;
  await service.practiceAnswers(['pq_2']);
  assert.equal(db.stats.reads, reads + 1, 'quá 5 giây chỉ đọc lại danh sách khoá');

  // Thi đấu: chỉ chủ phòng của phòng đang có thật.
  files['battles/ABC234'] = { hostUid: 'host', status: 'lobby', createdAt: new Date(now - 60_000), questions: [{ id: 'pq_1', choices: [] }, { id: 'pq_2' }, { id: '../x' }] };
  assert.deepEqual(await service.battleAnswers('khac', 'ABC234'), { error: 'permission-denied' });
  assert.deepEqual(await service.battleAnswers('host', 'XYZ999'), { error: 'permission-denied' });
  assert.deepEqual(await service.battleAnswers('host', 'ABC234'), { answers: { pq_1: 'Trán', pq_2: 'Gò má' } });
  assert.deepEqual(files['battleLocks/ABC234'].ids, ['pq_1', 'pq_2']);
  assert.equal(files['battleLocks/ABC234'].until.getTime(), now + LOCK_MS);
  // Trong lúc ván chạy: ai hỏi câu đang thi cũng bị từ chối (kể cả máy khác: hàm mới khởi động đọc khoá từ database).
  assert.deepEqual(await service.practiceAnswers(['pq_1', 'pq_3']), { answers: {}, blocked: ['pq_1'] });
  const other = createAnswerService({ db, now: () => now });
  assert.deepEqual((await other.practiceAnswers(['pq_2'])).blocked, ['pq_2']);
  // Kết thúc ván: mở lại (khoá bị xoá ở lần kiểm sau).
  files['battles/ABC234'].status = 'done';
  now += 6000;
  assert.deepEqual(await other.practiceAnswers(['pq_2']), { answers: { pq_2: 'Gò má' }, blocked: [] });
  assert.equal('battleLocks/ABC234' in files, false);
  // Ván đã xong thì chủ phòng cũng không lấy đáp án được nữa.
  assert.deepEqual(await service.battleAnswers('host', 'ABC234'), { error: 'failed-precondition' });
  // Xoá phòng giữa chừng: cũng mở lại.
  files['battles/ROOM22'] = { hostUid: 'host', status: 'question', createdAt: new Date(now), questions: [{ id: 'pq_1' }] };
  await service.battleAnswers('host', 'ROOM22');
  assert.deepEqual((await other.practiceAnswers(['pq_1'])).blocked, []);
  now += 6000;
  assert.deepEqual((await other.practiceAnswers(['pq_1'])).blocked, ['pq_1']);
  delete files['battles/ROOM22'];
  now += 6000;
  assert.deepEqual((await other.practiceAnswers(['pq_1'])).blocked, []);
  // Hết 15 phút thì khoá tự hết hạn.
  files['battles/LONG22'] = { hostUid: 'host', status: 'question', createdAt: new Date(now), questions: [{ id: 'pq_2' }] };
  await service.battleAnswers('host', 'LONG22');
  now += LOCK_MS + 6000;
  assert.deepEqual((await other.practiceAnswers(['pq_2'])).blocked, []);
}

// Giới hạn: 1500 câu mỗi tài khoản mỗi ngày, 2000 câu mỗi địa chỉ mạng của Khách (nhỏ hơn kho ~5.500 câu); hỏi dồn bị chặn theo phút.
{
  assert.deepEqual([ANSWER_LIMITS.user.day, ANSWER_LIMITS.ip.day], [1500, 2000]);
  let now = Date.parse('2026-12-22T01:00:00Z');
  const limiter = createLimiter(ANSWER_LIMITS, () => now);
  // Người học nhanh (1 câu/giây) làm 1500 câu trong 25 phút: đủ, câu thứ 1501 bị chặn vì hết ngày.
  for (let minute = 0; minute < 25; minute += 1) {
    for (let call = 0; call < 12; call += 1) assert.equal(limiter.take('u:hoc', 'user', 5), true, `phút ${minute}`);
    now += 60_000;
  }
  assert.equal(limiter.take('u:hoc', 'user', 1), false);
  assert.equal(limiter.reason, 'day');
  for (let call = 0; call < 30; call += 1) limiter.take('u:dao', 'user', 5);
  assert.equal(limiter.take('u:dao', 'user', 5), false);
  assert.equal(limiter.reason, 'minute');
  now += 60_000;
  assert.equal(limiter.take('u:dao', 'user', 5), true);
  assert.equal(limiter.reason, '');
  // Khách chung một wifi: 2000 câu mỗi ngày cho cả địa chỉ.
  for (let call = 0; call < 400; call += 1) { if (call === 200) now += 60_000; assert.equal(limiter.take('ip:lop', 'ip', 5), true); }
  assert.equal(limiter.take('ip:lop', 'ip', 1), false);
  assert.equal(limiter.reason, 'day');
  // Sang ngày mới (giờ VN) tính lại.
  now += 24 * 3_600_000;
  assert.equal(limiter.take('u:hoc', 'user', 5), true);
  assert.equal(limiter.take('ip:lop', 'ip', 5), true);
}

// Phòng thi đấu trừ chung hạn mức: hết hạn mức thì không khoá câu, không trả đáp án.
{
  const files = { 'battles/HOST01': { hostUid: 'h1', status: 'lobby', createdAt: new Date(), questions: [{ id: 'pq_a' }, { id: 'pq_b' }] }, 'practiceQuestions/pq_a': question(0), 'practiceQuestions/pq_b': question(1) };
  const db = fakeDb(files);
  const service = createAnswerService({ db });
  let asked = 0;
  assert.deepEqual(await service.battleAnswers('h1', 'HOST01', count => { asked = count; return false; }), { error: 'resource-exhausted' });
  assert.equal(asked, 2);
  assert.equal(files['battleLocks/HOST01'], undefined);
  const ok = await service.battleAnswers('h1', 'HOST01', () => true);
  assert.deepEqual(ok.answers, { pq_a: 'Trán', pq_b: 'Đỉnh' });
  assert.ok(files['battleLocks/HOST01']);
}

// Lịch đêm: gói cũ (còn đáp án) → gói công khai + bản Admin; chạy lại không ghi gì; ghi số KB vào mục lục.
{
  const full = { pq_grays1x1n1: { topic: 'anatomy', card: { type: 'mcq', question: 'Q', choices: ['Đúng', 'B', 'C', 'D'], explanation: 'vì', image: 'img_a1234' } } };
  const files = { 'practicePacks/grays1': { version: 5, questions: full }, 'shared/practiceIndex': { packs: { grays1: { version: 5, topics: { anatomy: 1 } } } } };
  const db = fakeDb(files);
  assert.deepEqual(await stripOldPracticePacks(db), { packs: 1, converted: 1, sized: 1 });
  assert.equal(files['practicePacks/grays1'].format, PACK_FORMAT);
  assert.equal(JSON.stringify(files['practicePacks/grays1']).includes('vì'), false);
  assert.deepEqual(files['practiceAdminPacks/grays1'], { version: 5, questions: full });
  assert.ok(files['shared/practiceIndex'].packs.grays1.kb >= 1);
  const writes = db.stats.writes;
  assert.deepEqual(await stripOldPracticePacks(db), { packs: 1, converted: 0, sized: 0 });
  assert.equal(db.stats.writes, writes, 'chạy lại không ghi');
  // Bản Admin mới hơn (Admin đã sửa bằng web mới, web cũ ghi đè gói cũ hơn): giữ bản Admin.
  files['practiceAdminPacks/grays1'] = { version: 9, questions: { ...full, pq_grays1x1n2: full.pq_grays1x1n1 } };
  files['practicePacks/grays1'] = { version: 5, questions: full };
  await stripOldPracticePacks(db);
  assert.deepEqual(Object.keys(files['practicePacks/grays1'].questions).sort(), ['pq_grays1x1n1', 'pq_grays1x1n2']);
}

// ---------- Phía web ----------
{
  resetAnswers();
  const calls = [];
  let fail = false;
  setAnswerCaller(async ids => {
    calls.push(ids);
    if (fail) throw new Error('mạng');
    return { answers: Object.fromEntries(ids.filter(id => id !== 'pq_lock' && id !== 'pq_gone').map(id => [id, `đúng ${id}`])), blocked: ids.filter(id => id === 'pq_lock') };
  });
  // Gói cũ còn đáp án: nhớ luôn, không hỏi máy chủ.
  rememberAnswers([{ id: 'pq_old', answer: 'Trán' }, { id: 'pq_new', answer: '' }]);
  assert.equal(knownAnswer('pq_old'), 'Trán');
  assert.equal(answerIndex({ choices: ['Mũi', 'Trán'] }, 'Trán'), 1);
  assert.equal(answerIndex({ choices: ['Mũi'] }, ''), -1);
  // Hỏi trước 7 câu → 2 lượt (5 + 2), mỗi câu chỉ hỏi một lần.
  prefetchAnswers(['pq_1', 'pq_2', 'pq_3', 'pq_4', 'pq_5', 'pq_6', 'pq_lock', 'pq_old']);
  prefetchAnswers(['pq_1', 'pq_2']);
  assert.deepEqual(calls.map(list => list.length), [5, 2]);
  assert.deepEqual(await resolveAnswer('pq_6'), { text: 'đúng pq_6' });
  assert.deepEqual(await resolveAnswer('pq_lock'), { blocked: true });
  assert.equal(isBlocked('pq_lock'), true);
  assert.equal(calls.length, 2);
  // Câu đã xoá (không có đáp án): bỏ qua như câu bị khoá.
  assert.deepEqual(await resolveAnswer('pq_gone'), { blocked: true });
  // Mạng lỗi: báo lỗi (không chấm sai), thử lại được.
  fail = true;
  await assert.rejects(resolveAnswer('pq_9'));
  fail = false;
  assert.deepEqual(await resolveAnswer('pq_9'), { text: 'đúng pq_9' });
  // Làm bài: mỗi câu gọi prefetchAhead, nhưng chỉ gọi máy chủ khi câu gần tới chưa có đáp án, mỗi lần đủ 5 câu.
  calls.length = 0;
  const list = Array.from({ length: 30 }, (_, n) => `pq_q${n}`);
  for (let at = 0; at < 30; at += 1) { prefetchAhead(list.slice(at, at + 15)); await resolveAnswer(list[at]); }
  assert.deepEqual(calls.map(ids => ids.length), [5, 5, 5, 5, 5, 5]);
  // Dừng giữa chừng (làm 12 câu của 40): số câu bị tính hơn số câu làm không quá 1 lượt hỏi trước (≤ 5 câu + 3 câu nhìn trước).
  for (const stop of [1, 7, 12, 23]) {
    calls.length = 0;
    const more = Array.from({ length: 40 }, (_, n) => `pq_s${stop}x${n}`);
    for (let at = 0; at < stop; at += 1) { prefetchAhead(more.slice(at, at + 15)); await resolveAnswer(more[at]); }
    const counted = calls.reduce((sum, ids) => sum + ids.length, 0);
    assert.ok(counted >= stop && counted - stop <= 8, `làm ${stop} câu, bị tính ${counted}`);
  }
  // Hết hạn mức mỗi ngày: lỗi có limit = true (màn làm bài báo mai học tiếp, không báo lỗi mạng).
  setAnswerCaller(async () => { throw Object.assign(new Error('x'), { code: 'functions/resource-exhausted', details: { reason: 'day' }, limit: true }); });
  await assert.rejects(resolveAnswer('pq_limit'), error => error.limit === true);
  assert.equal(isDayLimit({ code: 'functions/resource-exhausted', details: { reason: 'day' } }), true);
  assert.equal(isDayLimit({ code: 'functions/resource-exhausted', details: { reason: 'minute' } }), false);
  assert.equal(isDayLimit({ code: 'functions/unavailable' }), false);
  setAnswerCaller(null);
}

// Màn làm bài: không dùng card.correct của gói nữa; hỏi trước lúc đếm ngược và mỗi câu; mạng lỗi có nút Thử lại.
const quiz = readFileSync(new URL('../src/modules/practice-quiz.js', import.meta.url), 'utf8');
assert.doesNotMatch(quiz, /card\.correct/);
assert.match(quiz, /prefetchAhead\(run\.list\.slice\(0, AHEAD\)/);
assert.match(quiz, /prefetchAhead\(run\.list\.slice\(at, at \+ AHEAD\)/);
assert.match(quiz, /data-quiz-retry/);
assert.match(LIMIT_MESSAGE, /Hôm nay đã luyện quá nhiều câu, mai học tiếp/);
assert.match(quiz, /run\.failed\.limit \? `<p class="practice-level-title" role="alert">\$\{LIMIT_MESSAGE\}<\/p>`/);
assert.match(quiz, /limit = Boolean\(error\?\.limit\)/);
assert.match(readFileSync(new URL('../src/modules/practice-battle.js', import.meta.url), 'utf8'), /isDayLimit\(error\) \? LIMIT_MESSAGE/);
const fnIndex = readFileSync(new URL('../functions/index.js', import.meta.url), 'utf8');
assert.match(fnIndex, /if \(!\(uid && await isAdminUid\(uid\)\) && !limiter\.take/);
assert.match(fnIndex, /limiter\.take\(`u:\$\{uid\}`, 'user', count\)/);
assert.match(quiz, /if \(result\.blocked\) \{ dropCurrent\(\); return; \}/);
// Hàm máy chủ: bắt buộc App Check, phần thi đấu cần đăng nhập, lịch đêm có bước bỏ đáp án.
const functions = readFileSync(new URL('../functions/index.js', import.meta.url), 'utf8');
assert.match(functions, /const answerOptions = \{ \.\.\.callableOptions,/);
assert.match(functions, /export const practiceAnswers = onCall\(answerOptions/);
assert.match(functions, /if \(request\.data\?\.battle !== undefined\) return battleAnswers\(request\);/);
assert.match(functions, /async function battleAnswers\(request\) \{\s*const uid = requireAuth\(request\);/);
assert.doesNotMatch(functions, /export const battleAnswers/); // một hàm duy nhất: bộ đếm hạn mức dùng chung
assert.match(readFileSync(new URL('../src/modules/practice-battle.js', import.meta.url), 'utf8'), /httpsCallable\(functions, 'practiceAnswers'\)\(\{ battle: code \}\)/);
assert.match(functions, /await stripOldPracticePacks\(db\)/);
console.log('PASS practice answers');
