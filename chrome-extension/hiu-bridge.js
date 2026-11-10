// Cầu nối (thế giới riêng của tiện ích) trong trang HIU: thư từ collector → tiện ích.
if (!window.__myhomeBridge) {
  window.__myhomeBridge = true;
  window.addEventListener('myhome-ext-out', event => {
    try { chrome.runtime.sendMessage({ type: 'hiu-out', message: JSON.parse(event.detail) }); } catch { /* tiện ích vừa cập nhật */ }
  });
}
