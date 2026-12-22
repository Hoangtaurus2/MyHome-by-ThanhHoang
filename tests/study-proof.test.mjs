// Số liệu học cho Bảng xếp hạng và lửa (studyProof, 0.7.4): web gửi tổng hôm nay, luật cho tăng không quá thời gian thật.
// Mô phỏng người học thật (2 máy, qua nửa đêm, điện thoại rời trang đột ngột, mất mạng) không mất lửa; người sửa số không vượt thời gian thật.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PROOF_DAY_SECONDS, PROOF_STEP_SECONDS, PROOF_TOLERANCE_SECONDS, dayKept, mergeProofDays, proofEntry } from '../functions/src/fire-rules.js';
import { buildLeaderboard, ensureStudyProofStart } from '../functions/src/leaderboard-job.js';
import { planProof, proofTarget, proofToday, vnDayOf } from '../src/modules/study-proof.js';

const MIN = 60_000;
const at = text => Date.parse(`${text}+07:00`); // giờ Việt Nam

// Luật Firestore (firestore.rules, match /studyProof) viết lại bằng JS để kiểm từng lần ghi của mô phỏng.
function rulesAllow(saved, plan, now) {
  const today = vnDayOf(now), yesterday = vnDayOf(now - 86_400_000);
  const days = [yesterday, today];
  const ats = days.filter(day => saved[day]).map(day => saved[day].at);
  const elapsed = ats.length ? Math.floor((now - Math.max(...ats)) / 1000) : PROOF_STEP_SECONDS;
  const budget = Math.min(elapsed, PROOF_STEP_SECONDS) + PROOF_TOLERANCE_SECONDS;
  let increase = 0;
  for (const [day, value] of Object.entries(plan)) {
    if (!days.includes(day)) return false;
    const before = saved[day] || { cards: 0, studySec: 0, practiceSec: 0 };
    if (value.cards < before.cards || value.studySec < before.studySec || value.practiceSec < before.practiceSec) return false;
    if (value.cards > value.studySec || value.studySec + value.practiceSec > PROOF_DAY_SECONDS) return false;
    increase += value.studySec + value.practiceSec - before.studySec - before.practiceSec;
  }
  return increase <= budget;
}
// Một lần gửi: lịch học trên máy chủ (đã gộp mọi máy) → kế hoạch → luật → ghi.
function sync(state, now, serverNow = now) {
  const today = vnDayOf(now);
  const targets = Object.fromEntries(Object.entries(state.activity).map(([day, entry]) => [day, proofTarget(entry)]));
  const plan = planProof({ today, targets, saved: state.proof, serverNow });
  assert.ok(rulesAllow(state.proof, plan, now), `luật từ chối lúc ${new Date(now).toISOString()}: ${JSON.stringify(plan)}`);
  for (const [day, value] of Object.entries(plan)) state.proof[day] = { ...value, at: now };
}
// Học `minutes` phút từ `start` trên máy `device` (giờ ngồi học hoặc luyện tập), cứ 10 phút lưu lịch học + gửi studyProof.
function study(state, { start, minutes, device = 'a', kind = 'room', cardsPerMinute = 0, syncs = true, lastSync = true }) {
  for (let minute = 1; minute <= minutes; minute += 1) {
    const now = start + minute * MIN;
    const day = vnDayOf(now - 1);
    const entry = (state.activity[day] ||= { cards: 0 });
    entry[kind] = { ...(entry[kind] || {}), [device]: ((entry[kind] || {})[device] || 0) + 60 };
    entry.cards += cardsPerMinute;
    if (syncs && (minute % 10 === 0 || (lastSync && minute === minutes))) sync(state, now);
  }
}
const kept = (state, day) => dayKept(proofEntry(state.proof[day]), day);
const fresh = () => ({ activity: {}, proof: {} });

// 1. Một máy: 25 phút Phòng học, 60 thẻ → giữ lửa, số đủ.
{
  const state = fresh();
  study(state, { start: at('2026-12-23T08:00:00'), minutes: 25, cardsPerMinute: 3 });
  assert.deepEqual(state.proof['2026-12-23'], { cards: 75, studySec: 1500, practiceSec: 0, at: at('2026-12-23T08:25:00') });
  assert.equal(kept(state, '2026-12-23'), true);
}
// 2. Hai máy lần lượt (máy tính sáng 12 phút, điện thoại tối 10 phút luyện tập + 9 phút học): tổng hai máy đều được tính.
{
  const state = fresh();
  study(state, { start: at('2026-12-23T07:00:00'), minutes: 12, device: 'laptop' });
  study(state, { start: at('2026-12-23T20:00:00'), minutes: 9, device: 'phone' });
  study(state, { start: at('2026-12-23T21:00:00'), minutes: 20, device: 'phone', kind: 'practice' });
  assert.equal(state.proof['2026-12-23'].studySec, 21 * 60);
  assert.equal(state.proof['2026-12-23'].practiceSec, 20 * 60);
  assert.equal(kept(state, '2026-12-23'), true);
}
// 3. Qua nửa đêm: 23:45 → 00:15 luyện tập. Hôm qua 15 phút, hôm nay 15 phút, gửi trong cùng một lần cũng không vượt luật.
{
  const state = fresh();
  study(state, { start: at('2026-12-23T23:45:00'), minutes: 30, kind: 'practice' });
  assert.equal(state.proof['2026-12-23'].practiceSec, 15 * 60);
  assert.equal(state.proof['2026-12-24'].practiceSec, 15 * 60);
}
// 4. Điện thoại rời trang đột ngột: lịch học đã lưu 22 phút (2 phút/lần) nhưng studyProof mới gửi tới phút 20.
//    Hôm sau mở app (ghi nhẹ để có giờ máy chủ mới) → gửi bù hôm qua, vẫn giữ lửa.
{
  const state = fresh();
  study(state, { start: at('2026-12-23T22:00:00'), minutes: 22, kind: 'practice', lastSync: false });
  assert.equal(state.proof['2026-12-23'].practiceSec, 20 * 60);
  assert.equal(kept(state, '2026-12-23'), true); // 20 phút đã đủ
  state.activity['2026-12-23'].practice.a = 25 * 60; // thực ra học 25 phút, 5 phút cuối chưa gửi
  sync(state, at('2026-12-24T12:00:00'));
  assert.equal(state.proof['2026-12-23'].practiceSec, 25 * 60);
}
// 5. Mất mạng cả buổi (học 50 phút offline), có mạng lại: mỗi lần gửi tối đa 20 phút, phần dư gửi ở các lần sau.
{
  const state = fresh();
  study(state, { start: at('2026-12-23T08:00:00'), minutes: 50, syncs: false, cardsPerMinute: 2 });
  sync(state, at('2026-12-23T09:00:00'));
  assert.equal(state.proof['2026-12-23'].studySec, 1200);
  assert.equal(kept(state, '2026-12-23'), true); // 20 phút: đủ giữ lửa ngay lần đầu
  sync(state, at('2026-12-23T09:10:00'));
  sync(state, at('2026-12-23T09:30:00'));
  assert.equal(state.proof['2026-12-23'].studySec, 3000);
  assert.equal(state.proof['2026-12-23'].cards, 100);
}
// 6. Giờ máy chủ ước lượng sớm hơn giờ thật (lấy từ lịch học vừa lưu): gửi ít hơn, không bao giờ bị luật từ chối.
{
  const state = fresh();
  study(state, { start: at('2026-12-23T08:00:00'), minutes: 10 });
  state.activity['2026-12-23'].room.a += 600;
  sync(state, at('2026-12-23T08:20:00'), at('2026-12-23T08:19:58'));
  assert.equal(state.proof['2026-12-23'].studySec, 600 + 598);
}
// 7. Người sửa số: khai 10 giờ học → mỗi lần chỉ tăng bằng thời gian thật đã trôi (tối đa 20 phút); thẻ không quá số giây.
{
  const state = fresh();
  state.activity['2026-12-23'] = { cards: 99999, room: { hack: 36000 } };
  sync(state, at('2026-12-23T08:00:00'));
  assert.equal(state.proof['2026-12-23'].studySec, 1200);
  assert.equal(state.proof['2026-12-23'].cards, 1200);
  sync(state, at('2026-12-23T08:00:30'));
  assert.equal(state.proof['2026-12-23'].studySec, 1230);
  // Gửi hôm qua cùng lúc với hôm nay không né được: tổng 2 ngày vẫn trong phần cho phép.
  state.activity['2026-12-22'] = { cards: 0, practice: { hack: 36000 } };
  const plan = planProof({ today: '2026-12-23', targets: { '2026-12-22': proofTarget(state.activity['2026-12-22']), '2026-12-23': proofTarget(state.activity['2026-12-23']) }, saved: state.proof, serverNow: at('2026-12-23T08:01:30') });
  const grown = Object.entries(plan).reduce((sum, [day, value]) => sum + value.studySec + value.practiceSec - (state.proof[day]?.studySec || 0) - (state.proof[day]?.practiceSec || 0), 0);
  assert.equal(grown, 60);
  // Luật: gửi vượt thì bị chặn; ngày cũ hơn hôm qua bị chặn; giảm số bị chặn; mỗi ngày tối đa 16 giờ.
  assert.equal(rulesAllow(state.proof, { '2026-12-23': { cards: 0, studySec: 1300, practiceSec: 0 } }, at('2026-12-23T08:01:00')), false);
  assert.equal(rulesAllow(state.proof, { '2026-12-21': { cards: 0, studySec: 10, practiceSec: 0 } }, at('2026-12-23T08:30:00')), false);
  assert.equal(rulesAllow(state.proof, { '2026-12-23': { cards: 1230, studySec: 1230, practiceSec: 0 } }, at('2026-12-23T08:30:00')), true);
  assert.equal(rulesAllow(state.proof, { '2026-12-23': { cards: 1200, studySec: 1200, practiceSec: 0 } }, at('2026-12-23T08:30:00')), false);
  // Cả ngày gửi đều 20 phút một lần vẫn không vượt thời gian thật.
  for (let minute = 20; minute < 24 * 60; minute += 20) sync(state, at('2026-12-23T08:00:30') + minute * MIN);
  assert.ok(state.proof['2026-12-23'].studySec <= 16 * 3600);
}

// Bảng xếp hạng + lửa: từ ngày `since` lấy studyProof, trước đó vẫn ankiActivity.
assert.deepEqual(mergeProofDays({ '2026-12-23': { cards: 9 }, '2026-12-24': { cards: 999, practice: { a: 99999 } } }, { '2026-12-24': { cards: 60, studySec: 100, practiceSec: 1300 } }, '2026-12-24'), {
  '2026-12-23': { cards: 9 },
  '2026-12-24': { cards: 60, room: { proof: 100 }, practice: { proof: 1300 } }
});
assert.deepEqual(mergeProofDays({ a: 1 }, {}, ''), { a: 1 });
{
  const files = {
    'users/a': { displayName: 'Nguyễn Văn An', role: 'user', status: 'active' },
    'users/a/ankiStats/fire': { fire: 3, day: '2026-12-22' },
    // ankiActivity bị sửa tay: 9999 thẻ, 999 phút luyện tập hôm 24/12
    'users/a/ankiActivity/2026': { days: { '2026-12-22': { cards: 60 }, '2026-12-23': { cards: 60 }, '2026-12-24': { cards: 9999, practice: { x: 59940 } } } },
    'users/a/studyProof/2026-12-24': { cards: 70, studySec: 600, practiceSec: 1260, at: new Date() }
  };
  const ref = path => ({ collection: name => ({ doc: id => ref(`${path}/${name}/${id}`) }), get: async () => ({ exists: path in files, data: () => files[path], ref: ref(path) }), set: async value => { files[path] = value; } });
  const users = [{ data: () => files['users/a'], ref: ref('users/a'), createTime: { toDate: () => new Date('2026-12-01T03:00:00Z') } }];
  const db = { doc: ref, collection: () => ({ where: () => ({ get: async () => ({ docs: users }) }) }) };
  // Lần chạy đêm đầu tiên (0:05 ngày 24/12) ghi ngày bắt đầu = 25/12; chạy lại giữ nguyên.
  assert.equal(await ensureStudyProofStart(db, new Date('2026-12-23T17:05:00Z')), '2026-12-25');
  assert.equal(await ensureStudyProofStart(db, new Date('2026-12-26T17:05:00Z')), '2026-12-25');
  // since = 24/12: bảng ngày 24/12 lấy studyProof (70 thẻ, 21 phút), không lấy số sửa tay.
  const board = await buildLeaderboard(db, new Date('2026-12-24T17:05:00Z'), { since: '2026-12-24' });
  assert.deepEqual(board.focus, [{ name: 'Văn An', value: 70 }]);
  assert.deepEqual(board.discipline, [{ name: 'Văn An', value: 21 }]);
  // Lửa: 22, 23 (ankiActivity, trước since) giữ lửa; 24 (studyProof, 21 phút luyện tập) giữ lửa → đầu ngày 25 = 6.
  assert.deepEqual(board.endurance, [{ name: 'Văn An', value: 6 }]);
  // Chưa tới ngày áp dụng thì vẫn như cũ.
  const before = await buildLeaderboard(db, new Date('2026-12-24T17:05:00Z'), { since: '2026-12-26' });
  assert.deepEqual(before.focus, [{ name: 'Văn An', value: 9999 }]);
}

// Ngày ghi theo giờ máy chủ: máy để nhanh 2 giờ lúc 23:00 (giờ VN) vẫn ghi vào hôm nay của máy chủ.
{
  const server = Date.parse('2026-12-24T16:00:00Z'); // 23:00 ngày 24/12 giờ VN
  assert.equal(proofToday(server + 2 * 3_600_000, server), '2026-12-24');
  assert.equal(vnDayOf(server + 2 * 3_600_000), '2026-12-25');
  assert.equal(proofToday(server, 0), '2026-12-24');
}

// Các chỗ gửi: sau khi lưu giờ học / thẻ / giờ luyện tập, lúc mở app; luật có match riêng.
const room = readFileSync(new URL('../src/modules/study-room.js', import.meta.url), 'utf8');
assert.match(room, /await addActivity\(uid, activity\);\s*\/\/[^\n]*\n\s*import\('\.\/study-proof\.js'\)/);
assert.match(room, /saveStudyTime\(uid, days\); timer\.markSaved\(days, Date\.now\(\)\);\s*import\('\.\/study-proof\.js'\)/);
assert.match(readFileSync(new URL('../src/modules/practice-time.js', import.meta.url), 'utf8'), /syncStudyProof\(uid, \{ force: final \|\|/);
assert.match(readFileSync(new URL('../src/main.js', import.meta.url), 'utf8'), /syncStudyProof\(uid, \{ touch: true \}\)/);
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
assert.match(rules, /match \/studyProof\/\{day\} \{/);
assert.match(rules, /allow delete: if false;\s*\}\s*\/\/ Mốc lửa/);
console.log('PASS study proof');
