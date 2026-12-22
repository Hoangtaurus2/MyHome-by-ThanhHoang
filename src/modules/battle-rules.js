// Thi đấu ở Phòng tập (anh chốt 2026-12-10): luật chơi, không phụ thuộc Firebase để kiểm thử được.
//   battles/{mã phòng} = { hostUid, status, topic, label, questions, current, startedAt, answer, board, createdAt }
//     questions không có đáp án (ai có mã phòng cũng đọc được phòng), mỗi câu có id (mã câu Phòng tập) để chủ phòng hỏi đáp án
//     cả ván qua Cloud Function practiceAnswers({ battle }) (0.7.4); answer = đáp án câu vừa hỏi, chủ phòng chỉ ghi lúc 'reveal'.
//     status: 'lobby' (chờ người vào) → 'question' (đang hỏi câu current) → 'reveal' (hiện đáp án + bảng điểm) → … → 'done'
//   battles/{mã phòng}/players/{mã người chơi} = { name, joinedAt, answers: { "0": { choice, at } } }
// Ai quét QR cũng vào được, chỉ cần khai tên; người mở phòng không chơi, chỉ hiện câu hỏi và bảng điểm.
import { cardImage, choiceOrder } from './practice-questions.js';

export const BATTLE_SIZE = 20; // mỗi trận 20 câu
export const BATTLE_SECONDS = 10; // mỗi câu 10 giây
export const BATTLE_REVEAL_MS = 4000; // hiện đáp án + bảng điểm 4 giây rồi qua câu mới
export const NAME_MAX = 30;
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // bỏ chữ dễ nhầm: I, O, 0, 1

export function battleCode(random = Math.random) {
  let code = '';
  for (let at = 0; at < 6; at += 1) code += CODE_LETTERS[Math.floor(random() * CODE_LETTERS.length)];
  return code;
}
export const isBattleCode = value => /^[A-Z0-9]{6}$/.test(String(value || ''));
export function playerId(random = Math.random) {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let id = '';
  for (let at = 0; at < 20; at += 1) id += letters[Math.floor(random() * letters.length)];
  return id;
}
export const cleanName = value => String(value || '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);

// Câu đúng được số giây còn lại lúc bấm (bấm khi đồng hồ chỉ 8 thì được 8 điểm); sai hoặc hết giờ được 0.
export function answerPoints(elapsedMs, correct) {
  if (!correct || !(elapsedMs >= 0)) return 0;
  return Math.max(0, Math.ceil((BATTLE_SECONDS * 1000 - elapsedMs) / 1000));
}

// Câu trong trận: thứ tự lựa chọn xáo sẵn để mọi người thấy giống nhau. Chưa có đáp án (gói không có), gắn sau bằng withAnswers.
export function battleQuestions(items, random = Math.random) {
  return items.slice(0, BATTLE_SIZE).map(({ id, card, title }) => {
    const order = choiceOrder(card, random);
    return {
      id: String(id || ''),
      question: String(card.question || ''),
      choices: order.map(index => String(card.choices[index])),
      image: cardImage(card),
      title: String(title || '')
    };
  });
}
// answers: { mã câu: chữ đáp án đúng } từ practiceAnswers({ battle }) → correct = vị trí trong lựa chọn đã xáo (−1: không có, không ai được điểm câu đó).
export const withAnswers = (questions, answers = {}) => questions.map(item => ({ ...item, correct: item.choices.indexOf(answers[item.id]) }));

// Bản đưa lên phòng: bỏ đáp án đúng, đáp án chỉ nằm ở máy chủ phòng.
export const publicQuestions = questions => questions.map(({ correct, ...item }) => item);

const millis = value => (value?.toMillis ? value.toMillis() : value instanceof Date ? value.getTime() : Number(value));
// Điểm từng người sau các câu đã hỏi (đến hết câu upTo). startedAt: { [câu]: mốc bắt đầu câu đó }.
export function battleBoard(players, questions, startedAt, upTo) {
  return players.map(player => {
    let score = 0;
    for (let at = 0; at <= upTo; at += 1) {
      const answer = player.answers?.[String(at)];
      if (!answer || startedAt[at] === undefined) continue;
      score += answerPoints(millis(answer.at) - millis(startedAt[at]), answer.choice === questions[at]?.correct);
    }
    return { key: String(player.id).slice(0, 6), name: player.name, score };
  }).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, 'vi'));
}

export const allAnswered = (players, at) => players.length > 0 && players.every(player => player.answers?.[String(at)]);
