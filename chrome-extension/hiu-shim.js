// Chạy trong trang HIU (MAIN) trước collector: thay vì mở tab My Home bằng window.open (dễ bị chặn),
// chuyển thư cho tiện ích; tiện ích đã mở sẵn tab My Home và chuyển thư qua lại.
(function () {
  var HOME = 'https://thanhhoang.web.app';
  var open = window.open;
  window.open = function (url) {
    if (String(url || '').indexOf(HOME) !== 0) return open.apply(window, arguments);
    return {
      closed: false,
      postMessage: function (message) { window.dispatchEvent(new CustomEvent('myhome-ext-out', { detail: JSON.stringify(message) })); }
    };
  };
})();
