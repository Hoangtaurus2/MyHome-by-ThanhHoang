// Icon tài nguyên buổi học (Slide, Photo, Audio, Doc, Anki…) + thông báo nhỏ cạnh con trỏ.
// Thư viện và Phòng khách dùng chung.
// Bộ icon mềm, hai tông (nền nhạt + nét đậm) cho link nhanh từng buổi.
export const SESSION_ICONS = {
  slide: '<svg class="session-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4.5" width="18" height="12.5" rx="3" fill="currentColor" opacity=".28"/><rect x="3" y="4.5" width="18" height="12.5" rx="3" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 17v2.6M8.6 20.2h6.8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M10.4 8.3v5.4l4.4-2.7z" fill="currentColor"/></svg>',
  photo: '<svg class="session-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="4" fill="currentColor" opacity=".25"/><circle cx="9" cy="9.5" r="2.1" fill="currentColor"/><path d="M4.5 18.2 9.6 13a1.4 1.4 0 0 1 2 0l1.7 1.7 2.1-2.2a1.4 1.4 0 0 1 2 0l2.6 2.7v1.3a2.5 2.5 0 0 1-2.5 2.5H6.5c-.8 0-1.5-.3-2-.8z" fill="currentColor"/></svg>',
  audio: '<svg class="session-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor" opacity=".22"/><path d="M7.5 10.5v3M10 8v8M12.5 9.5v5M15 7.5v9M17.3 10.8v2.4" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
  docs: '<svg class="session-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h6.6L19 8.4V19a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" fill="currentColor" opacity=".25"/><path d="M13.5 3v4a1.5 1.5 0 0 0 1.5 1.5h4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M8.7 12.5h6.6M8.7 16h4.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  build: '<svg class="session-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5" fill="currentColor" opacity=".22"/><path d="M7.2 16.8 14.6 9.4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M15.6 5.6l.5 1.4 1.4.5-1.4.5-.5 1.4-.5-1.4-1.4-.5 1.4-.5zM18 11l.35.9.9.35-.9.35L18 13.5l-.35-.9-.9-.35.9-.35zM10.4 5.8l.3.8.8.3-.8.3-.3.8-.3-.8-.8-.3.8-.3z" fill="currentColor"/></svg>',
  drive: '<svg class="session-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.4 3.5h7.2l6 10.4H14.4z" fill="currentColor" opacity=".3"/><path d="M8.4 3.5 2.4 13.9l3.6 6.2 6-10.4z" fill="currentColor" opacity=".55"/><path d="M6 20.1h12l3.6-6.2H9.6z" fill="currentColor"/></svg>',
  obsidian: '<svg class="session-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8 18.6 7.4 17.6 16.6 12 21.2 6.4 16.6 5.4 7.4z" fill="currentColor" opacity=".25"/><path d="M12 2.8 18.6 7.4 17.6 16.6 12 21.2 6.4 16.6 5.4 7.4z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 2.8 10.2 11.6 12 21.2M10.2 11.6 5.4 7.4M10.2 11.6 17.6 16.6" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><path d="M12 2.8 18.6 7.4 17.6 16.6 10.2 11.6z" fill="currentColor" opacity=".45"/></svg>',
  anki: '<svg class="session-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5" fill="currentColor" opacity=".22"/><path d="M12 6.8l1.55 3.15 3.45.5-2.5 2.44.6 3.44L12 14.7l-3.1 1.63.6-3.44L7 10.45l3.45-.5z" fill="currentColor" stroke="currentColor" stroke-width="1" stroke-linejoin="round"/></svg>'
};

// Thông báo nhỏ ngay dưới chỗ bấm, tự ẩn sau 1,4 giây.
export function chipToast(event, message) {
  let toast = document.querySelector('[data-chip-toast]');
  if (!toast) {
    document.body.insertAdjacentHTML('beforeend', '<p class="lecturer-copy-toast" data-chip-toast role="status" aria-live="polite"></p>');
    toast = document.body.lastElementChild;
  }
  toast.style.left = `${event.clientX}px`;
  toast.style.top = `${event.clientY + 14}px`;
  toast.textContent = message;
  toast.classList.add('is-visible');
  clearTimeout(chipToast.timer);
  chipToast.timer = setTimeout(() => toast.classList.remove('is-visible'), 1400);
}
