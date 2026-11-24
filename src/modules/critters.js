// Quà Admin tặng (0.5.86): còn hạn thì gắn emoji lên nút trên thanh đầu trang, đứng yên
// (anh Hoàng chốt 2026-11-24: bỏ hoạt ảnh bay, dùng emoji mặc định ở góc nút).
//   - 🐝 Chăm chỉ: góc trên phải nút Thư viện.
//   - 🦉 Cú đêm: góc trên phải nút Phòng học.
//   - 📚 Chồng sách: góc trên phải nút Tra cứu.
//   Bấm vào emoji thì hiện khung nhỏ: tên quà, số thẻ cộng thêm, hạn (không chuyển trang). Bấm lần nữa hoặc ra ngoài thì đóng.
import { currentFire, FIRE_EVENT, GIFTS } from './study-fire.js';

const KINDS = { bee: { route: 'library' }, owl: { route: 'study-room' }, books: { button: '[data-vault-search]' } };
const shortDay = day => { const [, m, d] = String(day || '').split('-'); return d ? `${d}/${m}` : ''; };
export const giftValueText = gift => `${GIFTS[gift.key].emoji} ${GIFTS[gift.key].name}: +${GIFTS[gift.key].bonus} thẻ/ngày${gift.until ? ` · đến hết ${shortDay(gift.until)}` : ''}`;

const closeAll = except => document.querySelectorAll('.nav-gift.is-open').forEach(el => { if (el !== except) el.classList.remove('is-open'); });
const onBadgeClick = event => {
  const badge = event.target.closest('.nav-gift');
  if (!badge) return;
  event.preventDefault(); event.stopPropagation();
  closeAll(badge); badge.classList.toggle('is-open');
};

// Quà nào đang gắn lên nút: quà còn hạn.
export const crittersFor = (gifts = []) => gifts.map(gift => gift.key).filter(key => KINDS[key]);

// enabled = tài khoản đang xem có lửa (User, Member).
let enabled = false;
export function syncCritters(on = enabled) {
  if (typeof document === 'undefined') return;
  enabled = Boolean(on);
  const gifts = enabled ? currentFire()?.gifts || [] : [];
  const wanted = crittersFor(gifts);
  for (const [kind, cfg] of Object.entries(KINDS)) {
    const button = document.querySelector(`.app-header nav ${cfg.button || `[data-route="${cfg.route}"]`}`);
    if (!button) continue;
    let badge = button.querySelector(`.nav-gift.is-${kind}`);
    if (wanted.includes(kind)) {
      if (!badge) {
        badge = document.createElement('span');
        badge.className = `nav-gift is-${kind}`;
        badge.setAttribute('role', 'button');
        badge.setAttribute('aria-label', `Quà ${GIFTS[kind].name}`);
        badge.innerHTML = `<span class="nav-gift-icon">${GIFTS[kind].emoji}</span><span class="nav-gift-tip"></span>`;
        badge.addEventListener('click', onBadgeClick);
        button.appendChild(badge);
      }
      badge.querySelector('.nav-gift-tip').textContent = giftValueText(gifts.find(gift => gift.key === kind) || { key: kind });
    } else badge?.remove();
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener(FIRE_EVENT, () => syncCritters());
  document.addEventListener('click', event => { if (!event.target.closest?.('.nav-gift')) closeAll(); });
}
