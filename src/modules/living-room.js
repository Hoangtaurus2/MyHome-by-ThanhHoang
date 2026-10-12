import { homeData } from '../data/mock-data.js';
import { icon } from '../components/icons.js';

export function renderLivingRoom() {
  return `
    <section class="page living-room" aria-labelledby="living-title">
      <div class="hero" style="--hero-image:url('${homeData.heroImage}')">
        <div class="hero-shade"></div>
        <div class="hero-content">
          <span class="eyebrow">${homeData.dateLabel}</span>
          <h1 id="living-title">${homeData.greeting}</h1>
          <blockquote>“${homeData.quote}”</blockquote>
          <p>${homeData.quoteAuthor}</p>
        </div>
      </div>

      <div class="overview-heading">
        <div><span class="eyebrow ink">Hôm nay</span><h2>Một ngày có chủ đích.</h2></div>
        <button class="primary-btn" data-action="start-study">${icon('play', 17)} Bắt đầu học</button>
      </div>

      <div class="overview-grid">
        <article class="panel schedule-panel">
          <header class="panel-header"><div><span class="panel-kicker">${icon('clock', 17)} Timeline</span><h3>Lịch trong ngày</h3></div><button class="icon-btn" aria-label="Mở lịch">${icon('calendar')}</button></header>
          <div class="timeline">
            ${homeData.events.map((event, index) => `
              <div class="timeline-item ${index === 1 ? 'current' : ''}">
                <time><strong>${event.time}</strong><span>${event.end}</span></time>
                <span class="timeline-dot ${event.type}"></span>
                <div><h4>${event.title}</h4><p>${event.place}</p></div>
              </div>`).join('')}
          </div>
        </article>

        <article class="panel deadline-panel">
          <header class="panel-header"><div><span class="panel-kicker">${icon('calendar', 17)} Sắp tới</span><h3>Deadline</h3></div><button class="text-btn">Xem tất cả</button></header>
          <div class="deadline-list">
            ${homeData.deadlines.map(item => `
              <div class="deadline-item">
                <div class="date-tile ${item.urgency}"><strong>${item.day}</strong><span>${item.month}</span></div>
                <div><h4>${item.title}</h4><p>${item.subject}</p></div>
                ${icon('chevron', 18)}
              </div>`).join('')}
          </div>
        </article>

        <article class="panel note-panel">
          <header class="panel-header"><div><span class="panel-kicker">${icon('note', 17)} Ghi nhanh</span><h3>Note hôm nay</h3></div><span class="saved-state" id="saved-state">Tự động lưu</span></header>
          <textarea id="daily-note" aria-label="Ghi chú hôm nay" placeholder="Viết điều anh cần nhớ, một ý nghĩ, hoặc việc cần làm..."></textarea>
          <div class="note-footer"><span>10 tháng 10</span><button class="round-add" aria-label="Thêm ghi chú">${icon('plus', 18)}</button></div>
        </article>
      </div>
    </section>`;
}

export function mountLivingRoom(root) {
  const textarea = root.querySelector('#daily-note');
  const state = root.querySelector('#saved-state');
  const saved = localStorage.getItem('myhome-daily-note');
  if (saved) textarea.value = saved;
  textarea.addEventListener('input', () => {
    state.textContent = 'Đang lưu…';
    localStorage.setItem('myhome-daily-note', textarea.value);
    clearTimeout(window.noteTimer);
    window.noteTimer = setTimeout(() => state.textContent = 'Đã lưu', 450);
  });
  root.querySelector('[data-action="start-study"]').addEventListener('click', () => {
    document.querySelector('[data-route="study-room"]').click();
  });
}
