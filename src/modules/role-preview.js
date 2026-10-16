export function currentEffectiveRole() {
  return typeof document === 'undefined' ? 'user' : document.documentElement.dataset.effectiveRole || 'user';
}

export function isReadOnlyRole(role = currentEffectiveRole()) {
  return role === 'guest';
}
