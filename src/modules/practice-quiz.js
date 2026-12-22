// Làm bài ở các mục Giải phẫu, Sinh lý… của Phòng tập: câu hỏi Admin đã lưu (thẻ lật + trắc nghiệm), xáo thứ tự.
// Ai cũng học được (anh chốt 2026-12-06). Không lưu kết quả, mỗi lần bấm Bắt đầu là một lượt mới.
import { escapeHtml } from './access-policy.js';
import { icon } from '../components/icons.js';
import { CHOICE_LETTERS } from './anki-cards.js';
import { PRACTICE_DECKS, cardImage, chapterName, choiceOrder, quizItems, shuffled, splitBilingual } from './practice-questions.js';
import { aheadImages, topicChapters, topicImages, topicPacks } from './practice-packs.js';
import { BATTLE_SIZE } from './battle-rules.js';
import { loadPracticeIndex, loadPracticePacks, practiceImageSrc, prefetchPracticeImages } from './practice-store.js';
import { auth } from '../firebase.js';
import { minutesText } from './practice-time.js';
import { openPracticeProposal } from './practice-proposals.js';
import { AHEAD, LIMIT_MESSAGE, answerIndex, isBlocked, knownAnswer, prefetchAhead, resolveAnswer } from './practice-answers.js';

// Chế độ (anh dặn 2026-12-10): Bắt đầu = không đếm giờ, chọn sai thì bấm lại đến khi đúng; Luyện tập = 15 giây mỗi câu
// (trước là 10); Thi đấu = nhiều người chung một bộ đề qua mã QR.
// Luyện tập: chọn đúng hiện xanh 1,5 giây; chọn sai hoặc hết giờ hiện đỏ + đáp án đúng 2 giây; rồi tự qua câu.
// Từ 0.7.4 gói câu hỏi không có đáp án: run.correct = vị trí đáp án đúng (−1 khi chưa biết), lấy qua practice-answers.js;
// hỏi trước (mỗi lần 5 câu kế tiếp chưa có đáp án) nên bấm vẫn chấm ngay. Câu bị khoá (đang thi đấu) thì bỏ, lấy câu sau.
export const QUIZ_MODES = [{ id: 'learn', label: 'Bắt đầu' }, { id: 'practice', label: 'Luyện tập' }, { id: 'battle', label: 'Thi đấu' }];
export const QUIZ_SECONDS = 15;
export const RIGHT_PAUSE = 1500;
export const WRONG_PAUSE = 2000;
const lines = value => escapeHtml(value).replace(/\n/g, '<br>');

// scoreBox: chỗ bộ đếm câu trên hàng tiêu đề (giữa tên mục và bánh răng), giống hàng Lv của Tính nhẩm; clockBox: đồng hồ đếm ngược bên phải.
// proposeButton: nút bút chì "Đề xuất sửa câu này" (User, Member, Mod), chỉ hiện khi đang có câu trên màn hình.
// clock: đồng hồ luyện tập (practice-time.js) — đếm giờ khi đang làm bài, hết giờ trong ngày thì dừng. Thi đấu không tính.
export function mountTopicQuiz(box, scoreBox = null, clockBox = null, { clock = null, proposeButton = null } = {}) {
  let topic = '';
  let ticket = 0;
  let index = null; // mục lục gói câu hỏi (0.6.51): biết bộ, chương, số câu mà chưa phải tải câu
  let run = null; // { list, at, right, wrong, answered, flipped, order }
  let stopBattle = null; // đang mở phòng Thi đấu (practice-battle.js)

  const score = () => `<span class="practice-fraction" aria-label="Đúng ${run.right}, sai ${run.wrong}"><b>${run.at + 1}/${run.list.length}</b><span><i class="is-right">${icon('check', 14)}${run.right}</i><i class="is-wrong">${icon('times', 14)}${run.wrong}</i></span></span>`;
  const setScore = html => { if (scoreBox) scoreBox.innerHTML = html; };
  let clockTimer = 0, timeout = 0, deadline = 0, moveOn = 0, countdown = 0;
  const paintClock = () => {
    if (!clockBox) return;
    const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    clockBox.textContent = String(left);
    clockBox.classList.toggle('is-low', left <= 3);
  };
  const stopClock = () => { clearInterval(clockTimer); clearTimeout(timeout); };
  // Hiện kết quả một lúc rồi tự qua câu sau.
  const nextAfter = ok => { clearTimeout(moveOn); moveOn = setTimeout(advance, ok ? RIGHT_PAUSE : WRONG_PAUSE); };
  const setPropose = on => { if (proposeButton) proposeButton.hidden = !on; };
  const clearClock = () => { setPropose(false); clock?.stop(); stopBattle?.(); stopBattle = null; stopClock(); clearTimeout(moveOn); clearInterval(countdown); if (clockBox) clockBox.textContent = ''; };
  const startClock = (ms = QUIZ_SECONDS * 1000) => {
    stopClock();
    if (run?.mode === 'learn') { if (clockBox) clockBox.textContent = ''; return; }
    deadline = Date.now() + ms;
    paintClock();
    clockTimer = setInterval(paintClock, 200);
    timeout = setTimeout(timeUp, ms);
  };
  // Đề xuất sửa câu đang hiện: dừng đồng hồ và chưa qua câu mới cho đến khi đóng hộp.
  proposeButton?.addEventListener('click', async () => {
    const mine = run;
    if (!mine) return;
    const left = Math.max(1000, deadline - Date.now());
    const { answered } = mine;
    stopClock(); clearTimeout(moveOn); clock?.stop();
    await openPracticeProposal(mine.list[mine.at], mine.order);
    if (run !== mine || !box.isConnected) return;
    if (clock && !clock.start(limitHit)) { limitHit(clock.message()); return; }
    if (answered !== null) advance(); else startClock(left);
  });
  // Chọn Bộ thẻ → tick chương (anh dặn 2026-12-09): nhớ lựa chọn trên máy này; lần đầu chọn tất cả.
  const PICK_KEY = 'myhome.practicePick';
  const readPick = () => { try { return JSON.parse(localStorage.getItem(PICK_KEY)) || {}; } catch { return {}; } };
  let pick = readPick(); // { deck, chapters: { netter: [1, 2] } }
  const savePick = () => { try { localStorage.setItem(PICK_KEY, JSON.stringify(pick)); } catch { /* chế độ riêng tư */ } };
  let groups = {};
  let images = {}; // { bộ: { chương: số hình } }
  // "54 hình, 216 câu hỏi"; mục lục cũ chưa có số hình thì chỉ ghi số câu.
  const countText = (pics, questions) => `${pics ? `${pics} hình, ` : ''}${questions} câu hỏi`;
  const currentDeck = () => (groups[pick.deck] ? pick.deck : Object.keys(groups)[0] || '');
  const chosenChapters = deck => (Array.isArray(pick.chapters?.[deck]) ? pick.chapters[deck].map(Number).filter(chapter => chapter in groups[deck]) : Object.keys(groups[deck] || {}).map(Number));
  const pickedCount = () => { const deck = currentDeck(); return deck ? chosenChapters(deck).reduce((sum, chapter) => sum + (groups[deck][chapter] || 0), 0) : 0; };
  const deckLabel = deck => PRACTICE_DECKS[deck]?.name || 'Khác';
  const currentMode = () => (QUIZ_MODES.some(mode => mode.id === pick.mode) ? pick.mode : 'learn');
  const idle = () => {
    setScore(''); clearClock();
    groups = topicChapters(index, topic);
    images = topicImages(index, topic);
    if (!Object.keys(groups).length) { box.innerHTML = '<p class="practice-level-title">Chưa có câu hỏi.</p>'; return; }
    const deck = currentDeck();
    const chapters = Object.keys(groups[deck]).map(Number).sort((a, b) => a - b);
    const chosen = new Set(chosenChapters(deck));
    const picked = pickedCount();
    const mode = currentMode();
    const modeTabs = `<div class="practice-pick-row"><p class="practice-pick-label">Chế độ</p><div class="practice-decks" role="group" aria-label="Chế độ">${QUIZ_MODES.map(item => `<button type="button" class="practice-deck${item.id === mode ? ' is-current' : ''}" data-quiz-mode="${item.id}" aria-pressed="${item.id === mode}">${item.label}</button>`).join('')}</div></div>`;
    const deckTabs = `<div class="practice-pick-row"><p class="practice-pick-label">Tác giả</p><div class="practice-decks" role="group" aria-label="Tác giả">${Object.keys(groups).map(name => `<button type="button" class="practice-deck${name === deck ? ' is-current' : ''}" data-quiz-deck="${name}" aria-pressed="${name === deck}">${escapeHtml(deckLabel(name))}</button>`).join('')}</div></div>`;
    // Ô Tất cả như cột Tổng (anh dặn 2026-12-10): chọn từ 2 chương trở lên thì cộng các chương đã chọn; chưa chọn hoặc chọn 1 chương thì cộng cả bộ.
    const totalOf = chosen.size >= 2 ? chapters.filter(chapter => chosen.has(chapter)) : chapters;
    const chapterList = deck === 'other' ? '' : `<div class="practice-pick-row"><p class="practice-pick-label">Bộ thẻ</p></div><div class="practice-chapters">${chapters.map(chapter => `<label class="practice-chapter"><input type="checkbox" data-quiz-chapter="${chapter}"${chosen.has(chapter) ? ' checked' : ''}><span>${chapter}. ${escapeHtml(chapterName(deck, chapter))}</span><small>${countText(images[deck]?.[chapter], groups[deck][chapter])}</small></label>`).join('')}<label class="practice-chapter is-all"><input type="checkbox" data-quiz-all${chosen.size === chapters.length ? ' checked' : ''}><span>Tất cả</span><small>${countText(totalOf.reduce((sum, chapter) => sum + (images[deck]?.[chapter] || 0), 0), totalOf.reduce((sum, chapter) => sum + groups[deck][chapter], 0))}</small></label></div>`;
    // Thi đấu: người mở phòng phải đăng nhập (ghi phòng lên database); người chơi quét QR thì không cần.
    const needLogin = mode === 'battle' && !auth.currentUser;
    // Số hình, số câu ghi ở từng chương và ô Tất cả, không ghi dòng tổng ở dưới (anh dặn 2026-12-10).
    // Guest, User: còn bao nhiêu phút luyện tập hôm nay (Thi đấu không tính giờ).
    const timeNote = clock?.limited && mode !== 'battle' ? (clock.left() > 0 ? `Hôm nay còn ${minutesText(clock.left())} luyện tập` : clock.message()) : '';
    const note = needLogin ? 'Đăng nhập để mở phòng thi đấu.' : mode === 'battle' && picked ? `Mỗi trận lấy ngẫu nhiên ${Math.min(BATTLE_SIZE, picked)} câu` : timeNote;
    box.innerHTML = `<div class="practice-pick">${modeTabs}${deckTabs}${chapterList}</div>${note ? `<p class="practice-level-title">${note}</p>` : ""}<button type="button" class="practice-ready" data-quiz-start${picked && !needLogin ? '' : ' disabled'}>Bắt đầu</button>`;
    const setChapters = list => { pick = { ...pick, deck, chapters: { ...(pick.chapters || {}), [deck]: list } }; savePick(); idle(); };
    box.querySelectorAll('[data-quiz-mode]').forEach(button => button.addEventListener('click', () => { pick = { ...pick, mode: button.dataset.quizMode }; savePick(); idle(); }));
    box.querySelectorAll('[data-quiz-deck]').forEach(button => button.addEventListener('click', () => { pick = { ...pick, deck: button.dataset.quizDeck }; savePick(); idle(); }));
    box.querySelector('[data-quiz-all]')?.addEventListener('change', event => setChapters(event.target.checked ? chapters : []));
    box.querySelectorAll('[data-quiz-chapter]').forEach(input => input.addEventListener('change', () => setChapters([...box.querySelectorAll('[data-quiz-chapter]:checked')].map(item => Number(item.dataset.quizChapter)))));
    box.querySelector('[data-quiz-start]')?.addEventListener('click', start);
  };
  const finishView = () => {
    clearClock();
    box.innerHTML = `<p class="practice-quiz-done">Xong ${run.list.length} câu · đúng ${run.right}, sai ${run.wrong}</p><button type="button" class="practice-ready" data-quiz-start>Làm lại</button><button type="button" class="outline-btn practice-repick" data-quiz-repick>Chọn chương khác</button>`;
    box.querySelector('[data-quiz-start]').addEventListener('click', start);
    box.querySelector('[data-quiz-repick]').addEventListener('click', idle);
  };
  // Hết giờ luyện tập trong ngày: dừng bài đang làm.
  const limitHit = message => {
    ticket += 1; clearClock(); run = null; setScore('');
    box.innerHTML = `<p class="practice-level-title">${escapeHtml(message)}</p><button type="button" class="outline-btn practice-repick" data-quiz-repick>Chọn chương khác</button>`;
    box.querySelector('[data-quiz-repick]').addEventListener('click', idle);
  };
  const loadImage = async (id, mine) => {
    if (!id) return;
    const data = await practiceImageSrc(id).catch(() => '');
    const holder = box.querySelector('[data-quiz-image]');
    if (data && holder && mine === ticket) holder.innerHTML = `<img src="${data}" alt="Ảnh câu hỏi">`;
  };

  const paint = () => {
    const { card, title } = run.list[run.at];
    const image = cardImage(card);
    let body = '';
    if (card.type === 'mcq') {
      // Mọi lựa chọn dạng "Tiếng Việt (English)" thì hiện 2 cột: tiếng Việt | (English), thẳng hàng giữa các nút.
      const parts = run.order.map(index => splitBilingual(card.choices[index]));
      const bilingual = parts.every(Boolean);
      const choices = run.order.map((index, at) => {
        // Chế độ Bắt đầu: lựa chọn sai đã bấm thì đỏ và khoá, các lựa chọn khác vẫn bấm được đến khi chọn đúng.
        const tried = run.tried?.includes(index);
        const state = run.answered === null ? (tried ? ' is-wrong' : '') : index === run.correct ? ' is-right' : index === run.answered ? ' is-wrong' : '';
        const locked = run.answered !== null || tried || run.checking;
        const text = bilingual
          ? `<span class="practice-choice-vi">${escapeHtml(parts[at].vi)}</span><span class="practice-choice-en">(${escapeHtml(parts[at].en)})</span>`
          : `<span>${escapeHtml(card.choices[index])}</span>`;
        return `<button type="button" class="practice-choice${state}" data-quiz-choice="${index}"${locked ? ' disabled' : ''}><b>${CHOICE_LETTERS[at]}</b>${text}</button>`;
      }).join('');
      // Không hiện giải thích khi chọn sai (anh dặn 2026-12-06): màn hình không bị nhảy.
      // Tên thẻ nguồn (câu Netter) ở trên câu hỏi, anh dặn 2026-12-09.
      // Mạng lỗi lúc chấm: báo rõ và cho thử lại, không chấm sai.
      const retry = !run.failed ? '' : run.failed.limit ? `<p class="practice-level-title" role="alert">${LIMIT_MESSAGE}</p>`
        : `<p class="practice-level-title" role="alert">Chưa kiểm tra được đáp án (mạng lỗi). <button type="button" class="text-btn" data-quiz-retry>Thử lại</button></p>`;
      body = `${title ? `<p class="practice-quiz-title">${escapeHtml(title)}</p>` : ''}<p class="practice-quiz-question">${lines(card.question)}</p><div class="practice-choices${bilingual ? ' is-bilingual' : ''}">${choices}</div>${retry}`;
    } else {
      const after = run.flipped
        ? `<p class="practice-quiz-back">${lines(card.back)}</p><div class="practice-quiz-grade"><button type="button" class="outline-btn" data-quiz-grade="0">Chưa nhớ</button><button type="button" class="primary-btn" data-quiz-grade="1">Nhớ rồi</button></div>`
        : '<button type="button" class="primary-btn" data-quiz-flip>Lật thẻ</button>';
      body = `<p class="practice-quiz-question">${lines(card.front)}</p>${after}`;
    }
    setScore(score());
    setPropose(card.type === 'mcq');
    // Có ảnh: máy tính ảnh bên trái, câu hỏi bên phải; điện thoại ảnh trên, câu hỏi dưới (CSS theo bề rộng màn hình).
    box.innerHTML = image
      ? `<div class="practice-quiz-layout"><div class="practice-quiz-image" data-quiz-image></div><div class="practice-quiz-main">${body}</div></div>`
      : `<div class="practice-quiz-main">${body}</div>`;
    loadImage(image, ticket);
    // Tải sẵn ảnh 2 câu kế tiếp (anh dặn 2026-12-09), không tải cả chương.
    prefetchPracticeImages(aheadImages(run.list, run.at + 1, 1));
    box.querySelectorAll('[data-quiz-choice]').forEach(button => button.addEventListener('click', () => { stopClock(); grade(Number(button.dataset.quizChoice)); }));
    box.querySelector('[data-quiz-retry]')?.addEventListener('click', () => { const choice = run.failed.choice; run.failed = null; grade(choice); });
    box.querySelector('[data-quiz-flip]')?.addEventListener('click', () => { stopClock(); run.flipped = true; paint(); });
    box.querySelectorAll('[data-quiz-grade]').forEach(button => button.addEventListener('click', () => { run[button.dataset.quizGrade === '1' ? 'right' : 'wrong'] += 1; advance(); }));
  };
  // Đáp án câu đang hiện: đã biết thì chấm ngay; chưa thì chờ máy chủ (thường đã hỏi trước xong).
  // choice = −1: hết giờ (tính sai, chỉ cần biết đáp án để tô xanh).
  async function grade(choice) {
    const mine = run;
    if (run.correct < 0) {
      run.checking = true; paint();
      let result = null;
      let limit = false;
      try { result = await resolveAnswer(run.list[run.at].id); } catch (error) { result = null; limit = Boolean(error?.limit); }
      if (run !== mine || !box.isConnected) return;
      run.checking = false;
      if (!result) { run.failed = { choice, limit }; paint(); return; }
      if (result.blocked) { dropCurrent(); return; }
      run.correct = answerIndex(run.list[run.at].card, result.text);
      if (run.correct < 0) { dropCurrent(); return; }
    }
    if (choice < 0) { run.answered = -1; run.wrong += 1; paint(); nextAfter(false); return; }
    judge(choice);
  }
  function judge(choice) {
    const ok = choice === run.correct;
    if (run.mode === 'learn') {
      // Sai lần đầu thì tính câu sai một lần; đúng ngay lần đầu mới tính đúng.
      if (!ok) { if (!run.tried.length) run.wrong += 1; run.tried.push(choice); paint(); return; }
      if (!run.tried.length) run.right += 1;
      run.answered = choice; paint(); nextAfter(true); return;
    }
    run.answered = choice;
    run[ok ? 'right' : 'wrong'] += 1;
    paint();
    nextAfter(ok);
  }
  // Câu bị khoá (đang có trong ván thi đấu) hoặc đã bị xoá: bỏ khỏi lượt này, hiện câu kế tiếp, không báo lỗi.
  function dropCurrent() {
    run.list.splice(run.at, 1);
    if (run.at < run.list.length) setQuestion(run.at); else if (run.list.length) finishView(); else idle();
  }
  const setQuestion = at => {
    // Bỏ luôn các câu đã biết là bị khoá.
    while (at < run.list.length && isBlocked(run.list[at].id)) run.list.splice(at, 1);
    if (at >= run.list.length) { if (run.list.length) finishView(); else idle(); return; }
    run.at = at; run.answered = null; run.flipped = false; run.tried = []; run.checking = false; run.failed = null;
    run.order = run.list[at].card.type === 'mcq' ? choiceOrder(run.list[at].card) : [];
    run.correct = answerIndex(run.list[at].card, knownAnswer(run.list[at].id));
    prefetchAhead(run.list.slice(at, at + AHEAD).map(item => item.id));
    paint();
    startClock();
  };
  // Hết giờ: trắc nghiệm tính sai, hiện đáp án đúng; thẻ lật tự lật và tính "Chưa nhớ".
  function timeUp() {
    stopClock(); paintClock();
    if (!run) return;
    const { card } = run.list[run.at];
    if (card.type === 'mcq') { if (run.answered !== null || run.checking) return; run.failed = null; grade(-1); return; }
    if (run.flipped) return;
    run.wrong += 1;
    advance();
  }
  function advance() { if (run.at + 1 < run.list.length) setQuestion(run.at + 1); else finishView(); }
  // Bấm Bắt đầu: tải gói các chương đã tick (máy nhớ rồi thì không tải lại), đếm ngược 5 giây như Tính nhẩm rồi mới ra câu đầu.
  async function start() {
    clearClock();
    const deck = currentDeck();
    if (!deck || !pickedCount()) return;
    const mine = ++ticket;
    box.innerHTML = '<p class="practice-level-title">Đang tải câu hỏi…</p>';
    let list = [];
    try { list = quizItems(await loadPracticePacks(topic, topicPacks(index, topic, deck, chosenChapters(deck))), topic); }
    catch (error) { if (mine === ticket) box.innerHTML = `<p class="practice-level-title">Chưa tải được câu hỏi: ${escapeHtml(error?.message || 'lỗi không rõ')}</p>`; return; }
    if (mine !== ticket) return;
    if (!list.length) { idle(); return; }
    if (currentMode() === 'battle') {
      const label = `${deckLabel(deck)} · ${chosenChapters(deck).length === Object.keys(groups[deck]).length ? 'tất cả chương' : `chương ${chosenChapters(deck).sort((a, b) => a - b).join(', ')}`}`;
      box.innerHTML = '<p class="practice-level-title">Đang mở phòng thi đấu…</p>';
      try {
        const { hostBattle } = await import('./practice-battle.js');
        if (mine !== ticket) return;
        stopBattle = await hostBattle(box, { topic, label, items: list, clockBox, scoreBox, onExit: idle });
      } catch (error) { if (mine === ticket) box.innerHTML = `<p class="practice-level-title">Chưa mở được phòng: ${escapeHtml(error?.message || 'lỗi không rõ')}</p>`; }
      return;
    }
    if (clock && !clock.start(limitHit)) { limitHit(clock.message()); return; }
    run = { list: shuffled(list), at: 0, right: 0, wrong: 0, mode: currentMode() };
    // Trong lúc đếm ngược tải sẵn ảnh 3 câu đầu và hỏi trước đáp án vài câu đầu.
    prefetchPracticeImages(aheadImages(run.list, 0));
    prefetchAhead(run.list.slice(0, AHEAD).map(item => item.id));
    let left = 5;
    box.innerHTML = `<p class="practice-question">${left}</p>`;
    countdown = setInterval(() => {
      left -= 1;
      if (left > 0) { box.querySelector('.practice-question').textContent = String(left); return; }
      clearInterval(countdown);
      setQuestion(0);
    }, 1000);
  }

  return {
    async show(next, { fresh = false } = {}) {
      topic = next;
      const mine = ++ticket;
      run = null;
      setScore(''); clearClock();
      if (!topic) { box.innerHTML = ''; return; }
      box.innerHTML = '<p class="practice-level-title">Đang tải câu hỏi…</p>';
      try {
        index = await loadPracticeIndex({ fresh });
        if (mine !== ticket) return;
        idle();
      } catch (error) {
        if (mine === ticket) box.innerHTML = `<p class="practice-level-title">Chưa tải được câu hỏi: ${escapeHtml(error?.message || 'lỗi không rõ')}</p>`;
      }
    }
  };
}
