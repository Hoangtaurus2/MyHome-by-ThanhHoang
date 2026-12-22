// Đáp án Phòng tập phía web (0.7.4): gói câu hỏi công khai không có đáp án, web hỏi Cloud Function practiceAnswers mỗi lần tối đa 5 câu,
// hỏi trước vài câu kế tiếp (lúc đếm ngược và lúc đang làm) nên bấm chọn vẫn chấm ngay. Đáp án nhớ theo CHỮ của lựa chọn (không theo vị trí).
// Câu đang có trong một ván thi đấu thì máy chủ từ chối (blocked): màn làm bài bỏ câu đó, lấy câu khác, không báo lỗi.
// Gói cũ còn đáp án (item.answer) thì nhớ luôn, không hỏi máy chủ.
export const ANSWER_BATCH = 5;
export const AHEAD = 15; // xem trước bấy nhiêu câu để chọn 5 câu chưa có đáp án

const known = new Map(); // mã câu → chữ đáp án đúng
const blocked = new Set();
const inflight = new Map(); // mã câu → Promise của lượt hỏi chứa câu đó

// Vị trí đáp án đúng trong card.choices (−1 nếu chưa biết hoặc không khớp).
export const answerIndex = (card, text) => (text ? (card?.choices || []).indexOf(text) : -1);

export function rememberAnswers(items) {
  for (const item of items || []) if (item?.id && item.answer) known.set(item.id, item.answer);
}
export const knownAnswer = id => known.get(id) || '';
export const isBlocked = id => blocked.has(id);

let caller = null; // thay được khi kiểm thử
export function setAnswerCaller(fn) { caller = fn; }
// Hết hạn mức mỗi ngày (máy chủ trả resource-exhausted, reason 'day'): lỗi có limit = true để màn làm bài báo "mai học tiếp", không báo lỗi mạng.
export const LIMIT_MESSAGE = 'Hôm nay đã luyện quá nhiều câu, mai học tiếp nhé.';
export const isDayLimit = error => /resource-exhausted/.test(String(error?.code || '')) && error?.details?.reason === 'day';
async function callServer(ids) {
  if (caller) return caller(ids);
  const [{ httpsCallable }, { functions }] = await Promise.all([import('firebase/functions'), import('../firebase.js')]);
  try { return (await httpsCallable(functions, 'practiceAnswers')({ ids })).data; } catch (error) { throw Object.assign(error, { limit: isDayLimit(error) }); }
}

async function ask(ids) {
  const data = await callServer(ids);
  for (const [id, text] of Object.entries(data?.answers || {})) if (typeof text === 'string' && text) known.set(id, text);
  for (const id of data?.blocked || []) blocked.add(id);
  // Câu không có đáp án trả về (đã xoá): coi như không làm được, bỏ qua như câu bị khoá.
  for (const id of ids) if (!known.has(id)) blocked.add(id);
}

// Hỏi trước (không chờ). Lỗi mạng thì thôi, lúc bấm chọn sẽ hỏi lại.
export function prefetchAnswers(ids) {
  const need = [...new Set(ids)].filter(id => id && !known.has(id) && !blocked.has(id) && !inflight.has(id));
  for (let at = 0; at < need.length; at += ANSWER_BATCH) {
    const chunk = need.slice(at, at + ANSWER_BATCH);
    const job = ask(chunk).finally(() => chunk.forEach(id => inflight.delete(id)));
    chunk.forEach(id => inflight.set(id, job));
    job.catch(() => {});
  }
}

// Màn làm bài gọi mỗi câu: khi một trong `near` câu sắp tới chưa có đáp án thì hỏi gộp `ANSWER_BATCH` câu chưa có kế tiếp,
// để mỗi lượt gọi máy chủ đủ 5 câu (khoảng 5 câu mới gọi một lần).
const pendingId = id => id && !known.has(id) && !blocked.has(id) && !inflight.has(id);
export function prefetchAhead(ids, near = 3) {
  if (!ids.slice(0, near).some(pendingId)) return;
  prefetchAnswers(ids.filter(pendingId).slice(0, ANSWER_BATCH));
}

// → { text } hoặc { blocked: true }; mạng lỗi thì ném lỗi (màn làm bài báo và cho thử lại, không chấm sai).
export async function resolveAnswer(id) {
  if (known.has(id)) return { text: known.get(id) };
  if (blocked.has(id)) return { blocked: true };
  if (!inflight.has(id)) prefetchAnswers([id]);
  await inflight.get(id);
  return known.has(id) ? { text: known.get(id) } : { blocked: true };
}

// Chỉ dùng khi kiểm thử.
export function resetAnswers() { known.clear(); blocked.clear(); inflight.clear(); }
