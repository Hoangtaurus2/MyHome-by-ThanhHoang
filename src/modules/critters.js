// Quà Admin tặng (0.5.86): còn hạn thì gắn emoji lên nút trên thanh đầu trang, đứng yên
// (anh Hoàng chốt 2026-11-24: bỏ hoạt ảnh bay, dùng emoji mặc định ở góc nút).
//   🐝 Chăm chỉ › Phòng khách, 🦉 Cú đêm › Thư viện, 📚 Mọt sách › Phòng học, 🎓 Học bá › Tra cứu, 🥇 Quán quân › Tài khoản.
//   Emoji gắn vào góc trên phải của chữ trên nút (sát chữ).
//   Bấm vào emoji thì hiện khung nhỏ: tên quà, số thẻ cộng thêm, hạn (không chuyển trang). Bấm lần nữa hoặc ra ngoài thì đóng.
import { currentFire, FIRE_EVENT, GIFTS } from './study-fire.js';

// Thứ tự quà theo thứ tự nút trái → phải (anh chốt 2026-11-24).
const KINDS = { bee: { route: 'living-room' }, owl: { route: 'library' }, books: { route: 'study-room' }, grad: { button: '[data-vault-search]' }, gold: { button: '[data-account-toggle]' } };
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
    const label = button.querySelector(':scope > span') || button;
    let badge = label.querySelector(`.nav-gift.is-${kind}`);
    if (wanted.includes(kind)) {
      if (!badge) {
        badge = document.createElement('span');
        badge.className = `nav-gift is-${kind}`;
        badge.setAttribute('role', 'button');
        badge.setAttribute('aria-label', `Quà ${GIFTS[kind].name}`);
        badge.innerHTML = `<span class="nav-gift-icon">${GIFTS[kind].emoji}</span><span class="nav-gift-tip"></span>`;
        badge.addEventListener('click', onBadgeClick);
        label.appendChild(badge);
      }
      badge.querySelector('.nav-gift-tip').textContent = giftValueText(gifts.find(gift => gift.key === kind) || { key: kind });
    } else badge?.remove();
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener(FIRE_EVENT, () => syncCritters());
  document.addEventListener('click', event => { if (!event.target.closest?.('.nav-gift')) closeAll(); });
}
