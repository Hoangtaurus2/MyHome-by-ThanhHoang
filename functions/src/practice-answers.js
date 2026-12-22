// Đáp án Phòng tập qua máy chủ (0.7.4, anh chốt 2026-12-22): gói câu hỏi công khai không còn đáp án, web hỏi đáp án vài câu một lần.
//   practiceAnswers({ ids }): tối đa 5 câu, ai cũng gọi được (kể cả Khách), trả { answers: { mã câu: chữ đáp án đúng }, blocked: [mã câu] }.
//     Câu đang có trong một ván thi đấu chưa xong (battleLocks) thì từ chối (blocked) để người chơi không tra được bằng cửa sổ khác.
//   practiceAnswers({ battle: mã phòng }) (cùng một hàm để dùng chung bộ đếm): chỉ chủ phòng đang có thật; trả đáp án cả ván và khoá các câu đó 15 phút (gọi lại lúc Bắt đầu thì gia hạn).
//   battleLocks/{mã phòng} = { ids, hostUid, until, createdAt } — chỉ máy chủ đọc/ghi. Phòng xong hoặc bị xoá thì lần kiểm sau tự bỏ khoá.
// Giới hạn tốc độ và tổng mỗi ngày nằm trong bộ nhớ (hàm chạy 1 máy): theo uid, Khách theo mã băm IP. Admin không giới hạn.
//   Tổng mỗi ngày (anh chốt 2026-12-22): 1500 câu mỗi tài khoản, tính chung câu lấy qua phòng thi đấu; 2000 câu mỗi địa chỉ mạng của Khách
//   (nhỏ hơn cả kho ~5.500 câu, nên một tài khoản không lấy hết đáp án trong một ngày).
import { answerText } from './practice-pack-strip.js';

export const ANSWER_IDS_MAX = 5;
export const BATTLE_IDS_MAX = 30;
export const LOCK_MS = 15 * 60_000;
export const ROOM_MAX_AGE_MS = 24 * 3_600_000;
export const CACHE_MS = 10 * 60_000;
export const LOCK_CACHE_MS = 5_000;
// Số câu mỗi phút / mỗi ngày. Người học nhanh nhất ~1 câu/giây (60 câu/phút); web hỏi trước 5 câu nên số tính hơn số làm vài câu mỗi lượt.
export const ANSWER_LIMITS = {
  user: { minute: 150, day: 1500 },
  ip: { minute: 1500, day: 2000 },
  battle: { minute: 20, day: 200 } // lượt chủ phòng hỏi đáp án cả ván
};

export const validQuestionId = id => typeof id === 'string' && /^pq_[A-Za-z0-9_-]{1,60}$/.test(id);
export const validIds = ids => Array.isArray(ids) && ids.length >= 1 && ids.length <= ANSWER_IDS_MAX && ids.every(validQuestionId) && new Set(ids).size === ids.length;
export const validBattleCode = code => typeof code === 'string' && /^[A-Z0-9]{6}$/.test(code);
const vnDay = ms => new Date(ms + 7 * 3_600_000).toISOString().slice(0, 10);
const millis = value => (value?.toMillis ? value.toMillis() : value instanceof Date ? value.getTime() : Number(value) || 0);

// Đếm theo khoá: amount câu; vượt mức phút hoặc ngày thì trả false (không trừ), lý do ở limiter.reason ('minute' | 'day').
export function createLimiter(limits = ANSWER_LIMITS, now = () => Date.now()) {
  const buckets = new Map();
  return {
    reason: '',
    take(key, kind, amount = 1) {
      const limit = limits[kind];
      const at = now();
      const minute = Math.floor(at / 60_000);
      const day = vnDay(at);
      const bucket = buckets.get(key) || { minute, perMinute: 0, day, perDay: 0 };
      if (bucket.minute !== minute) { bucket.minute = minute; bucket.perMinute = 0; }
      if (bucket.day !== day) { bucket.day = day; bucket.perDay = 0; }
      if (bucket.perDay + amount > limit.day) { buckets.set(key, bucket); this.reason = 'day'; return false; }
      if (bucket.perMinute + amount > limit.minute) { buckets.set(key, bucket); this.reason = 'minute'; return false; }
      this.reason = '';
      bucket.perMinute += amount; bucket.perDay += amount;
      buckets.set(key, bucket);
      if (buckets.size > 20_000) buckets.delete(buckets.keys().next().value);
      return true;
    }
  };
}

export function createAnswerService({ db, now = () => Date.now() }) {
  const cache = new Map(); // mã câu → { text, at } (text '' = câu không còn)
  const rooms = new Map(); // mã phòng → { live, at }
  let locks = { at: -Infinity, byId: new Map() }; // mã câu → mã phòng

  async function answersOf(ids) {
    const at = now();
    const missing = ids.filter(id => !(cache.get(id)?.at > at - CACHE_MS));
    if (missing.length) {
      const docs = await db.getAll(...missing.map(id => db.doc(`practiceQuestions/${id}`)));
      docs.forEach((snapshot, index) => cache.set(missing[index], { text: snapshot.exists ? answerText(snapshot.data()?.card) : '', at }));
      if (cache.size > 20_000) cache.delete(cache.keys().next().value);
    }
    return Object.fromEntries(ids.map(id => [id, cache.get(id)?.text || '']).filter(([, text]) => text));
  }

  async function roomLive(code) {
    const at = now();
    const saved = rooms.get(code);
    if (saved && saved.at > at - LOCK_CACHE_MS) return saved.live;
    const snapshot = await db.doc(`battles/${code}`).get();
    const live = snapshot.exists && snapshot.data()?.status !== 'done';
    rooms.set(code, { live, at });
    return live;
  }

  function noteLock(code, ids) {
    for (const id of ids) locks.byId.set(id, code);
    rooms.set(code, { live: true, at: now() });
  }

  // Các câu trong ids đang bị khoá vì một ván thi đấu chưa xong.
  async function lockedIds(ids) {
    const at = now();
    if (locks.at <= at - LOCK_CACHE_MS) {
      const snapshot = await db.collection('battleLocks').where('until', '>', new Date(at)).get();
      const byId = new Map();
      for (const lock of snapshot.docs) for (const id of lock.data()?.ids || []) byId.set(id, lock.id);
      locks = { at, byId };
    }
    const out = [];
    for (const id of ids) {
      const code = locks.byId.get(id);
      if (!code) continue;
      if (await roomLive(code)) { out.push(id); continue; }
      // Ván đã xong hoặc phòng đã xoá: mở khoá luôn.
      for (const [key, value] of locks.byId) if (value === code) locks.byId.delete(key);
      await db.doc(`battleLocks/${code}`).delete().catch(() => {});
    }
    return out;
  }

  return {
    async practiceAnswers(ids) {
      const blocked = await lockedIds(ids);
      const open = ids.filter(id => !blocked.includes(id));
      return { answers: open.length ? await answersOf(open) : {}, blocked };
    },
    // Trả { error } khi không được (mã lỗi để index.js đổi thành HttpsError).
    // allow(số câu): trừ vào hạn mức mỗi ngày của chủ phòng (chung với practiceAnswers); false thì không khoá, không trả đáp án.
    async battleAnswers(uid, code, allow = () => true) {
      const snapshot = await db.doc(`battles/${code}`).get();
      const room = snapshot.exists ? snapshot.data() : null;
      if (!room || room.hostUid !== uid) return { error: 'permission-denied' };
      if (room.status === 'done' || millis(room.createdAt) < now() - ROOM_MAX_AGE_MS) return { error: 'failed-precondition' };
      const ids = [...new Set((room.questions || []).map(item => item?.id).filter(validQuestionId))].slice(0, BATTLE_IDS_MAX);
      if (!allow(ids.length)) return { error: 'resource-exhausted' };
      await db.doc(`battleLocks/${code}`).set({ ids, hostUid: uid, until: new Date(now() + LOCK_MS), createdAt: new Date(now()) });
      noteLock(code, ids);
      return { answers: ids.length ? await answersOf(ids) : {} };
    }
  };
}
