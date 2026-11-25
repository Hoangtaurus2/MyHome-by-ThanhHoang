import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { IDLE_MS, SAVE_EVERY_MS, addSpan, awayCreditMs, clockText, createStudyTime, creditMs, studySeconds, studyTotals, withLocalTime } from '../src/modules/study-time.js';
import { studyTimeLine } from '../src/modules/admin-users.js';
import { mergeAnkiActivity } from '../src/modules/backup-merge.js';

const SECOND = 1000; const MINUTE = 60 * SECOND;
const box = () => { const map = new Map(); return { getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, value) }; };
const t0 = new Date(2026, 10, 22, 9, 0).getTime();
const day = '2026-11-22';

// Quãng nghỉ: tới đúng 2 phút tính đủ, quá 2 phút chỉ tính 1 phút.
assert.equal(creditMs(90 * SECOND), 90 * SECOND);
assert.equal(creditMs(IDLE_MS), IDLE_MS);
assert.equal(creditMs(IDLE_MS + 1), MINUTE);
assert.equal(creditMs(8 * 60 * MINUTE), MINUTE);
assert.equal(creditMs(-5), 0);

// Đếm, tạm dừng, cộng dồn.
{
  const storage = box(); const time = createStudyTime({ uid: 'u', storage, tab: 'a' });
  assert.equal(time.todayMs(t0), 0);
  time.activity(t0); time.activity(t0 + 90 * SECOND);
  assert.equal(time.todayMs(t0 + 100 * SECOND), 100 * SECOND);
  assert.equal(time.paused(t0 + 100 * SECOND), false);
  assert.equal(time.paused(t0 + 90 * SECOND + IDLE_MS + 1), true);
  assert.equal(time.todayMs(t0 + 60 * MINUTE), 150 * SECOND, 'đang dừng: chỉ thêm 1 phút');
  time.activity(t0 + 60 * MINUTE); // có hoạt động lại
  assert.equal(time.todayMs(t0 + 60 * MINUTE), 150 * SECOND);
  time.activity(t0 + 61 * MINUTE);
  assert.equal(time.todayMs(t0 + 61 * MINUTE), 210 * SECOND);
  // Rời màn hình thẻ: ngừng ngay; quay lại không tính quãng vắng.
  time.stop(t0 + 61 * MINUTE + 30 * SECOND);
  assert.equal(time.todayMs(t0 + 70 * MINUTE), 240 * SECOND);
  time.activity(t0 + 80 * MINUTE);
  assert.equal(time.todayMs(t0 + 80 * MINUTE), 240 * SECOND);
  // Máy tắt đột ngột (không có stop), hôm khác mở lại: chỉ thêm 1 phút vào ngày cũ.
  const later = createStudyTime({ uid: 'u', storage, tab: 'b' });
  later.activity(t0 + 26 * 60 * MINUTE);
  assert.equal(withLocalTime('u', {}, t0 + 26 * 60 * MINUTE, storage)[day].room[later.device()], 300);
  assert.equal(later.todayMs(t0 + 26 * 60 * MINUTE), 0);
}

// Sang trang AI bằng nút AI: vắng dưới 2 phút tính đủ, quá 2 phút tính 2 phút rồi tạm dừng; quay lại đếm tiếp theo luật thường.
assert.equal(awayCreditMs(90 * SECOND), 90 * SECOND);
assert.equal(awayCreditMs(10 * MINUTE), 2 * MINUTE);
{
  const storage = box(); const time = createStudyTime({ uid: 'u', storage, tab: 'a' });
  time.activity(t0); time.leaveForAi(t0 + 10 * SECOND);
  assert.equal(time.todayMs(t0 + 100 * SECOND), 100 * SECOND);
  time.activity(t0 + 100 * SECOND); // quay lại sau 90 giây
  time.leaveForAi(t0 + 110 * SECOND);
  assert.equal(time.paused(t0 + 110 * SECOND + 2 * MINUTE + 1), true);
  assert.equal(time.todayMs(t0 + 30 * MINUTE), 230 * SECOND);
  time.activity(t0 + 30 * MINUTE); // quay lại sau gần 30 phút
  assert.equal(time.todayMs(t0 + 30 * MINUTE + 10 * SECOND), 240 * SECOND);
  assert.equal(time.todayMs(t0 + 60 * MINUTE), 290 * SECOND, 'quay lại rồi thì theo luật thường: nghỉ chỉ thêm 1 phút');
  // Đóng hẳn trang lúc đang ở trang AI.
  time.activity(t0 + 60 * MINUTE); time.leaveForAi(t0 + 60 * MINUTE); time.stop(t0 + 90 * MINUTE);
  assert.equal(time.todayMs(t0 + 91 * MINUTE), 410 * SECOND);
}

// Hai tab cùng mở chỉ tính một.
{
  const storage = box(); const a = createStudyTime({ uid: 'u', storage, tab: 'a' }); const b = createStudyTime({ uid: 'u', storage, tab: 'b' });
  a.activity(t0); b.activity(t0 + 10 * SECOND); a.activity(t0 + 20 * SECOND); b.activity(t0 + 30 * SECOND);
  a.stop(t0 + 40 * SECOND); // tab b đang giữ: không ngừng
  assert.equal(a.todayMs(t0 + 60 * SECOND), 60 * SECOND);
  b.stop(t0 + 60 * SECOND);
  assert.equal(b.todayMs(t0 + 5 * MINUTE), 60 * SECOND);
}

// Qua nửa đêm tách hai ngày; mỗi tài khoản một số riêng.
const night = new Date(2026, 10, 22, 23, 59, 30).getTime();
assert.deepEqual(addSpan({}, night, 60 * SECOND), { '2026-11-22': 30 * SECOND, '2026-11-23': 30 * SECOND });
{
  const storage = box(); createStudyTime({ uid: 'u1', storage, tab: 'a' }).activity(t0);
  assert.equal(createStudyTime({ uid: 'u2', storage, tab: 'a' }).todayMs(t0 + MINUTE), 0);
}

// Lưu: ghi tổng của máy (ghi lại không trùng), 10 phút một lần, đã lưu thì thôi, bỏ ngày cũ đã lưu.
{
  const storage = box(); const time = createStudyTime({ uid: 'u', storage, tab: 'a' });
  time.activity(t0); time.activity(t0 + MINUTE);
  const dev = time.device();
  assert.match(dev, /^d[a-z0-9]{8}$/);
  assert.deepEqual(time.unsaved(), { [day]: { room: { [dev]: 60 } } });
  assert.deepEqual(time.unsaved(), { [day]: { room: { [dev]: 60 } } });
  assert.equal(time.saveDue(t0 + SAVE_EVERY_MS - 1), false);
  assert.equal(time.saveDue(t0 + SAVE_EVERY_MS), true);
  time.markSaved(time.unsaved(), t0 + SAVE_EVERY_MS);
  assert.deepEqual(time.unsaved(), {});
  assert.equal(time.saveDue(t0 + SAVE_EVERY_MS + MINUTE), false);
  time.stop(t0 + MINUTE); time.activity(t0 + 60 * 86_400_000);
  time.markSaved({}, t0 + 60 * 86_400_000);
  assert.equal(withLocalTime('u', {}, t0 + 60 * 86_400_000, storage)[day], undefined);
}

// Hiển thị: cộng các máy; chỉ giờ ngồi học, không lấy thời gian làm thẻ.
assert.equal(studySeconds({ seconds: 300 }), 0);
assert.equal(studySeconds({ seconds: 300, room: { da: 600, db: 100 } }), 700);
assert.equal(studySeconds(), 0);
const days = { '2026-11-22': { room: { da: 3600 } }, '2026-11-01': { seconds: 1800 }, '2026-10-30': { seconds: 999 } };
assert.deepEqual(studyTotals(days, new Date(t0)), { today: 3600, month: 3600, total: 3600 });
assert.equal(studyTimeLine(days, new Date(t0)), 'Hôm nay 1 giờ · Tháng này 1 giờ · Tổng 1 giờ');
assert.equal(studyTimeLine(undefined, new Date(t0)), 'Hôm nay 0 giây · Tháng này 0 giây · Tổng 0 giây');
assert.equal(clockText(42 * MINUTE + 10 * SECOND), '0:42:10');
assert.equal(clockText(10 * 60 * MINUTE), '10:00:00');

// Khôi phục sao lưu giữ giờ ngồi học, lấy số lớn hơn từng máy.
assert.deepEqual(mergeAnkiActivity({ 2026: { [day]: { room: { da: 50, db: 9 } } } }, { 2026: { [day]: { cards: 1, room: { da: 70 } } } })[2026][day].room, { da: 70, db: 9 });

// Phòng học: chỉ đếm ở màn hình thẻ đang hiện, không đếm Guest.
const room = readFileSync(new URL('../src/modules/study-room.js', import.meta.url), 'utf8');
assert.match(room, /const timer = uid && !isPreviewRole\(role\) \? createStudyTime/);
assert.match(room, /const cardOpen = active && anki\.view === 'study' && Boolean\(anki\.session\?\.current\);\n\s+const onCard = cardOpen && document\.visibilityState === 'visible';/);

console.log('PASS study time');
