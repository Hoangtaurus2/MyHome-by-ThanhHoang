// Hover toàn web (anh chốt 2026-12-12): khung phóng 3%, chữ phóng 8%.
// CSS chỉ phóng riêng được chữ nằm trong thẻ con (span…), nên chữ trần ngay trong nút được bọc vào <span class="hz-t">.
// Thẻ bọc không nhận chuột (pointer-events: none) nên event.target vẫn là nút như cũ.
export const HOVER_SELECTOR = 'button, a[href], [role="button"], [role="tab"], summary, label:has(> input[type="checkbox"]), label:has(> input[type="radio"])';

export function wrapBareText(root) {
  const scope = root.matches?.(HOVER_SELECTOR) ? [root] : [];
  for (const el of [...scope, ...root.querySelectorAll(HOVER_SELECTOR)]) {
    if (el.closest('[contenteditable="true"], [contenteditable=""]')) continue;
    for (const node of [...el.childNodes]) {
      if (node.nodeType !== 3 || !node.nodeValue.trim()) continue;
      // Khoảng trắng đầu/cuối để ngoài thẻ bọc, không thì chữ dính vào icon bên cạnh.
      const [, lead, text, trail] = node.nodeValue.match(/^(\s*)([\s\S]*?)(\s*)$/);
      const span = el.ownerDocument.createElement('span');
      span.className = 'hz-t';
      span.textContent = text;
      node.replaceWith(...[lead, span, trail].filter(Boolean));
    }
  }
}

export function startHoverText(doc = document) {
  let queued = false;
  const run = () => { queued = false; wrapBareText(doc.body); };
  run();
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(run);
  }).observe(doc.body, { childList: true, subtree: true });
}
