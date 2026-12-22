// Thi đấu ở Phòng tập (anh chốt 2026-12-10). Luật chơi + cấu trúc dữ liệu: battle-rules.js.
//   hostBattle: máy người mở phòng (đăng nhập) hiện QR, danh sách người vào, câu hỏi, đồng hồ và bảng điểm; không chơi.
//   mountBattleJoin: trang người chơi mở từ QR (#battle/MÃ), không cần đăng nhập, khai tên rồi chờ chủ phòng bắt đầu.
// Lượt đọc: người chơi nghe 1 mục phòng (~2 lượt mỗi câu), chủ phòng nghe danh sách người chơi (1 lượt mỗi lần có người chọn).
import { escapeHtml } from './access-policy.js';
import { CHOICE_LETTERS } from './anki-cards.js';
import { auth, db, functions } from '../firebase.js';
import { collection, deleteDoc, doc, getDoc, onSnapshot, serverTimestamp, setDoc, updateDoc } from './firestore-metered.js';
import { shuffled, splitBilingual } from './practice-questions.js';
import { practiceImageSrc, prefetchPracticeImages } from './practice-store.js';
import { isTauriApp } from './tauri-app.js';
import { LIMIT_MESSAGE, isDayLimit } from './practice-answers.js';
import { BATTLE_REVEAL_MS, BATTLE_SECONDS, allAnswered, battleBoard, battleCode, battleQuestions, cleanName, playerId, publicQuestions, withAnswers } from './battle-rules.js';

// Đáp án cả ván (0.7.4): chỉ chủ phòng gọi được; máy chủ khoá các câu này 15 phút để người chơi không tra bằng cửa sổ khác.
async function roomAnswers(code) {
  const { httpsCallable } = await import('firebase/functions');
  return (await httpsCallable(functions, 'practiceAnswers')({ battle: code })).data?.answers || {};
}

const PRODUCTION_URL = 'https://thanhhoang.web.app/';
const joinUrl = code => `${isTauriApp() ? PRODUCTION_URL : `${location.origin}${location.pathname}`}#battle/${code}`;
const lines = value => escapeHtml(value).replace(/\n/g, '<br>');

// Câu hỏi + lựa chọn (giống chế độ Luyện tập). marks: { right, wrong, picked } là chỉ số lựa chọn cần tô.
function questionHtml(item, { marks = {}, clickable = false } = {}) {
  const parts = item.choices.map(splitBilingual);
  const bilingual = parts.every(Boolean);
  const choices = item.choices.map((choice, at) => {
    const state = at === marks.right ? ' is-right' : at === marks.wrong ? ' is-wrong' : at === marks.picked ? ' is-picked' : '';
    const text = bilingual ? `<span class="practice-choice-vi">${escapeHtml(parts[at].vi)}</span><span class="practice-choice-en">(${escapeHtml(parts[at].en)})</span>` : `<span>${escapeHtml(choice)}</span>`;
    return `<button type="button" class="practice-choice${state}" data-battle-choice="${at}"${clickable ? '' : ' disabled'}><b>${CHOICE_LETTERS[at]}</b>${text}</button>`;
  }).join('');
  const body = `${item.title ? `<p class="practice-quiz-title">${escapeHtml(item.title)}</p>` : ''}<p class="practice-quiz-question">${lines(item.question)}</p><div class="practice-choices${bilingual ? ' is-bilingual' : ''}">${choices}</div>`;
  return item.image
    ? `<div class="practice-quiz-layout"><div class="practice-quiz-image" data-battle-image></div><div class="practice-quiz-main">${body}</div></div>`
    : `<div class="practice-quiz-main">${body}</div>`;
}
async function fillImage(box, id, stillHere) {
  if (!id) return;
  const src = await practiceImageSrc(id).catch(() => '');
  const holder = box.querySelector('[data-battle-image]');
  if (src && holder && stillHere()) holder.innerHTML = `<img src="${src}" alt="Ảnh câu hỏi">`;
}
const boardHtml = (board, { limit = board.length, mine = '' } = {}) => board.length
  ? `<ol class="battle-board">${board.slice(0, limit).map(row => `<li class="${row.key === mine ? 'is-me' : ''}"><span>${escapeHtml(row.name)}</span><b>${row.score}</b></li>`).join('')}</ol>`
  : '<p class="practice-level-title">Chưa có ai.</p>';

// ---------- Máy chủ phòng ----------
export async function hostBattle(box, { topic, label, items, clockBox = null, scoreBox = null, onExit = () => {} }) {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Cần đăng nhập để mở phòng thi đấu.');
  const draft = battleQuestions(shuffled(items));
  const code = battleCode();
  const roomRef = doc(db, 'battles', code);
  await setDoc(roomRef, { hostUid: uid, status: 'lobby', topic, label, questions: publicQuestions(draft), current: -1, startedAt: null, answer: null, board: [], createdAt: serverTimestamp() });
  let questions;
  try { questions = withAnswers(draft, await roomAnswers(code)); }
  catch (error) { await deleteDoc(roomRef).catch(() => {}); throw new Error(isDayLimit(error) ? LIMIT_MESSAGE : 'chưa lấy được đáp án, kiểm tra mạng rồi thử lại', { cause: error }); }

  let players = [];
  let at = -1, phase = 'lobby', deadline = 0, timer = 0, revealTimer = 0, stopped = false;
  const startedAt = {};
  const setClock = text => { if (clockBox) { clockBox.textContent = text; clockBox.classList.toggle('is-low', text !== '' && Number(text) <= 3); } };
  const setScore = html => { if (scoreBox) scoreBox.innerHTML = html; };
  const stop = () => {
    if (stopped) return;
    stopped = true; clearInterval(timer); clearTimeout(revealTimer); offPlayers(); offRoom(); setClock(''); setScore('');
  };
  // Rời trang (đổi mục, đổi trang) thì dừng hết, không ghi tiếp.
  const alive = () => { if (!box.isConnected) stop(); return !stopped; };

  const offRoom = onSnapshot(roomRef, snapshot => {
    const data = snapshot.data();
    if (data?.status === 'question' && data.startedAt && !snapshot.metadata.hasPendingWrites) startedAt[data.current] = data.startedAt;
  });
  const offPlayers = onSnapshot(collection(roomRef, 'players'), snapshot => {
    players = snapshot.docs.map(item => ({ id: item.id, ...item.data() }));
    if (!alive()) return;
    if (phase === 'lobby') paintLobby();
    if (phase === 'question') { paintAnswered(); if (allAnswered(players, at)) reveal(); }
  });

  const qr = await import('qrcode').then(module => module.toString(joinUrl(code), { type: 'svg', margin: 1, width: 240 })).catch(() => '');
  function paintLobby() {
    box.innerHTML = `<div class="battle-lobby">
      <div class="battle-qr">${qr}</div>
      <div class="battle-lobby-info">
        <p class="practice-level-title">Quét mã để vào phòng · ${escapeHtml(label)} · ${questions.length} câu, mỗi câu ${BATTLE_SECONDS} giây</p>
        <p class="battle-code">${code}</p>
        <p class="battle-link">${escapeHtml(joinUrl(code))}</p>
        <p class="practice-level-title">${players.length} người đã vào</p>
        <div class="battle-names">${players.map(player => `<span>${escapeHtml(player.name)}</span>`).join('')}</div>
      </div>
    </div>
    <button type="button" class="practice-ready" data-battle-go${players.length ? '' : ' disabled'}>Bắt đầu</button>
    <button type="button" class="outline-btn practice-repick" data-battle-cancel>Huỷ phòng</button>`;
    // Bắt đầu: gọi lại practiceAnswers({ battle }) để gia hạn khoá câu thêm 15 phút tính từ lúc này (phòng chờ có thể lâu).
    box.querySelector('[data-battle-go]').addEventListener('click', () => { roomAnswers(code).catch(() => {}); ask(0); });
    box.querySelector('[data-battle-cancel]').addEventListener('click', async () => { stop(); await updateDoc(roomRef, { status: 'done' }).catch(() => {}); onExit(); });
  }
  const answered = () => players.filter(player => player.answers?.[String(at)]).length;
  const paintAnswered = () => {
    const node = box.querySelector('[data-battle-answered]');
    if (node) node.textContent = `Đã chọn ${answered()}/${players.length}`;
  };
  function ask(next) {
    if (!alive()) return;
    at = next; phase = 'question';
    box.innerHTML = `${questionHtml(questions[at])}<p class="practice-level-title battle-answered" data-battle-answered></p>`;
    paintAnswered();
    setScore(`<span class="practice-fraction"><b>${at + 1}/${questions.length}</b></span>`);
    fillImage(box, questions[at].image, () => phase === 'question' && !stopped);
    prefetchPracticeImages(questions.slice(at + 1, at + 3).map(item => item.image));
    // Không chờ máy chủ trả lời mới chạy đồng hồ: điểm tính theo giờ máy chủ, đồng hồ ở đây chỉ để nhìn.
    updateDoc(roomRef, { status: 'question', current: at, startedAt: serverTimestamp(), answer: null }).catch(() => {});
    deadline = Date.now() + BATTLE_SECONDS * 1000;
    clearInterval(timer);
    timer = setInterval(() => {
      if (!alive()) return;
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setClock(String(left));
      // Hết 10 giây chờ thêm 1 giây cho câu bấm sát giờ kịp tới máy chủ.
      if (Date.now() >= deadline + 1000) reveal();
    }, 200);
  }
  async function reveal() {
    if (phase !== 'question') return;
    phase = 'reveal'; clearInterval(timer); setClock('');
    if (!startedAt[at]) startedAt[at] = (await getDoc(roomRef)).data()?.startedAt;
    const board = battleBoard(players, questions, startedAt, at);
    const last = at + 1 >= questions.length;
    updateDoc(roomRef, { status: last ? 'done' : 'reveal', answer: questions[at].correct, board }).catch(() => {});
    if (!alive()) return;
    if (last) { finish(board); return; }
    box.innerHTML = `${questionHtml(questions[at], { marks: { right: questions[at].correct } })}<p class="practice-pick-label">Bảng điểm</p>${boardHtml(board, { limit: 5 })}`;
    fillImage(box, questions[at].image, () => phase === 'reveal' && !stopped);
    revealTimer = setTimeout(() => ask(at + 1), BATTLE_REVEAL_MS);
  }
  function finish(board) {
    phase = 'done';
    stop();
    box.innerHTML = `<p class="practice-quiz-done">Kết thúc · ${questions.length} câu</p>${boardHtml(board)}<button type="button" class="outline-btn practice-repick" data-battle-back>Về màn chọn</button>`;
    box.querySelector('[data-battle-back]').addEventListener('click', onExit);
  }
  paintLobby();
  return stop;
}

// ---------- Trang người chơi (#battle/MÃ) ----------
let joined = null; // { code, stop } — app vẽ lại nhiều lần lúc kiểm tra đăng nhập, trang người chơi giữ nguyên
export function mountBattleJoin(root, code) {
  if (joined?.code === code && root.querySelector(`[data-battle-join="${code}"]`)) return;
  joined?.stop();
  root.innerHTML = `<main class="page battle-join"><section class="panel practice-card" data-battle-join="${code}">
    <div class="battle-join-head"><h1>Thi đấu</h1><span class="practice-clock" data-battle-clock></span></div>
    <div data-battle-body><p class="practice-level-title">Đang mở phòng ${code}…</p></div>
  </section></main>`;
  const body = root.querySelector('[data-battle-body]');
  const clock = root.querySelector('[data-battle-clock]');
  const KEY = `myhome.battle.${code}`;
  let me = (() => { try { return JSON.parse(sessionStorage.getItem(KEY)); } catch { return null; } })();
  const mine = () => (me ? me.pid.slice(0, 6) : '');
  let room = null, timer = 0, seen = {}, picks = {}, failed = {};
  const setClock = left => { clock.textContent = left === '' ? '' : String(left); clock.classList.toggle('is-low', left !== '' && left <= 3); };

  function paintName(message = '') {
    const last = localStorage.getItem('myhome.battleName') || auth.currentUser?.displayName || '';
    body.innerHTML = `<form class="battle-name" data-battle-name>
      <label>Tên của bạn<input name="name" maxlength="30" autocomplete="nickname" required value="${escapeHtml(last)}"></label>
      <button type="submit" class="primary-btn">Vào phòng</button>
      ${message ? `<p class="practice-level-title" role="alert">${escapeHtml(message)}</p>` : ''}
    </form>`;
    const form = body.querySelector('[data-battle-name]');
    form.name.focus();
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const name = cleanName(form.name.value);
      if (!name) return;
      form.querySelector('button').disabled = true;
      const pid = playerId();
      try {
        await setDoc(doc(db, 'battles', code, 'players', pid), { name, joinedAt: serverTimestamp(), answers: {} });
        me = { pid, name };
        sessionStorage.setItem(KEY, JSON.stringify(me));
        try { localStorage.setItem('myhome.battleName', name); } catch { /* chế độ riêng tư */ }
        paint();
      } catch { paintName('Chưa vào được: trận đã bắt đầu hoặc phòng không còn.'); }
    });
  }

  function paint() {
    clearInterval(timer);
    if (!room) { setClock(''); body.innerHTML = '<p class="practice-level-title">Không tìm thấy phòng này. Bạn kiểm tra lại mã QR nhé.</p>'; return; }
    if (!me) {
      setClock('');
      if (room.status === 'lobby') paintName();
      else body.innerHTML = '<p class="practice-level-title">Trận đã bắt đầu, không vào thêm được.</p>';
      return;
    }
    const { status, current: at, questions = [], board = [] } = room;
    const item = questions[at];
    const rank = board.findIndex(row => row.key === mine());
    const myLine = rank >= 0 ? `<p class="practice-level-title">${escapeHtml(me.name)}: ${board[rank].score} điểm · hạng ${rank + 1}/${board.length}</p>` : '';
    if (status === 'lobby') { setClock(''); body.innerHTML = `<p class="practice-quiz-done">Chào ${escapeHtml(me.name)}!</p><p class="practice-level-title">Đã vào phòng. Chờ chủ phòng bắt đầu…</p>`; return; }
    if (status === 'done') { setClock(''); body.innerHTML = `<p class="practice-quiz-done">Kết thúc</p>${myLine}${boardHtml(board, { mine: mine() })}`; return; }
    if (!item) return;
    if (status === 'reveal') {
      setClock('');
      const pick = picks[at]; const right = room.answer;
      body.innerHTML = `${questionHtml(item, { marks: { right, wrong: pick !== undefined && pick !== right ? pick : undefined } })}
        <p class="practice-level-title">${pick === undefined ? 'Bạn chưa chọn câu này.' : pick === right ? 'Đúng rồi!' : 'Chưa đúng.'}</p>${myLine}`;
      fillImage(body, item.image, () => room?.status === 'reveal' && room.current === at);
      return;
    }
    // Đang hỏi: đồng hồ tính từ lúc máy này nhận câu (điểm thì tính theo giờ máy chủ).
    seen[at] ??= Date.now();
    const left = () => Math.max(0, Math.ceil((seen[at] + BATTLE_SECONDS * 1000 - Date.now()) / 1000));
    const open = picks[at] === undefined && left() > 0;
    const note = failed[at] ? 'Không ghi được lựa chọn (hết giờ).' : picks[at] !== undefined ? 'Đã chọn. Chờ mọi người…' : open ? '' : 'Hết giờ.';
    body.innerHTML = `${questionHtml(item, { marks: { picked: picks[at] }, clickable: open })}<p class="practice-level-title">${note}</p>`;
    fillImage(body, item.image, () => room?.status === 'question' && room.current === at);
    prefetchPracticeImages(questions.slice(at + 1, at + 3).map(next => next.image));
    setClock(left());
    if (open) timer = setInterval(() => { setClock(left()); if (!left()) paint(); }, 200);
    body.querySelectorAll('[data-battle-choice]').forEach(button => button.addEventListener('click', async () => {
      if (picks[at] !== undefined) return;
      picks[at] = Number(button.dataset.battleChoice);
      paint();
      try { await updateDoc(doc(db, 'battles', code, 'players', me.pid), { [`answers.${at}`]: { choice: picks[at], at: serverTimestamp() } }); }
      catch { failed[at] = true; if (room?.status === 'question' && room.current === at) paint(); }
    }));
  }

  const off = onSnapshot(doc(db, 'battles', code), snapshot => {
    const next = snapshot.exists() ? snapshot.data() : null;
    const changed = !room || !next || next.status !== room.status || next.current !== room.current || next.board?.length !== room.board?.length || JSON.stringify(next.board) !== JSON.stringify(room.board);
    room = next;
    if (changed) paint();
  }, () => { room = null; paint(); });
  joined = { code, stop: () => { off(); clearInterval(timer); } };
}
