// App Mac MyHome mở trang này (chrome-extension://…/ask.html#{site, kind, content}): chuyển thẻ cho tiện ích rồi tự đóng.
try {
  const card = JSON.parse(decodeURIComponent(location.hash.slice(1)));
  history.replaceState(null, '', location.pathname);
  chrome.runtime.sendMessage({ type: 'ask-card', card });
} catch {
  document.body.textContent = 'Không đọc được nội dung thẻ.';
}
