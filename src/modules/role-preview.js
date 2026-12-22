// Vai đang xem trên giao diện (Admin có thể xem thử vai khác), đọc từ thẻ <html>.
export function currentEffectiveRole() {
  return typeof document === 'undefined' ? 'user' : document.documentElement.dataset.effectiveRole || 'user';
}

export function isReadOnlyRole(role = currentEffectiveRole()) {
  return role === 'guest';
}
