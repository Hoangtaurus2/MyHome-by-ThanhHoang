// Chế độ gỡ lỗi tốc độ: mở web với ?debug=1 thì góc dưới màn hình hiện các mốc thời gian (ms) và lỗi,
// để chụp lại trên điện thoại. Không có ?debug=1 thì không làm gì.
const enabled = typeof location !== 'undefined' && /[?&]debug=1(&|$)/.test(location.search);
const lines = [];
let box = null;
let origin = 0;
let maxGap = 0;

function paint() {
  if (!enabled || !document.body) return;
  if (!box) {
    box = document.createElement('pre');
    box.className = 'debug-timing';
    box.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:99999;max-width:94vw;max-height:50vh;overflow:auto;margin:0;padding:8px 10px;font:11px/1.45 ui-monospace,Menlo,monospace;color:#fff;background:rgba(0,0,0,.8);border-radius:8px;white-space:pre-wrap;pointer-events:none';
    document.body.appendChild(box);
  }
  box.textContent = `${lines.join('\n')}\nkẹt lâu nhất: ${Math.round(maxGap)} ms`;
}

// reset = true: bắt đầu đếm lại từ mốc này (vd lúc bấm "Ghé thăm").
export function debugMark(label, reset = false) {
  if (!enabled) return;
  const now = performance.now();
  if (reset) { origin = now; maxGap = 0; lines.length = 0; }
  lines.push(`${String(Math.round(now - origin)).padStart(6)} ms  ${label}`);
  paint();
}

if (enabled) {
  debugMark(`mở trang (sau khi tải ${Math.round(performance.now())} ms)`);
  // Đồng hồ 100 ms: trễ nhiều hơn nghĩa là trang đang bị kẹt (luồng chính bận).
  let last = performance.now();
  setInterval(() => {
    const now = performance.now();
    const gap = now - last - 100;
    last = now;
    if (gap > maxGap) maxGap = gap;
    if (gap > 300) lines.push(`${String(Math.round(now - origin)).padStart(6)} ms  ⚠ kẹt ${Math.round(gap)} ms`);
    paint();
  }, 100);
  addEventListener('error', event => debugMark(`LỖI: ${event.message || event.error}`));
  addEventListener('unhandledrejection', event => debugMark(`LỖI: ${event.reason?.message || event.reason}`));
}
