// Sách dịch – chế độ Điện thoại: đổi kết quả đọc chữ trên hình thành vị trí số chú thích (dùng ở scripts/gan-so-hinh.mjs)
// và đọc lại vị trí đó trong app (data-bk-pins trên <img>).

// Số mục đáp án trong một trang mặt sau (Gray's: ol.answer-list > li; Netter: ol.legend-list > li).
export function answerCount(sectionHtml) {
  const list = String(sectionHtml).match(/<ol class="(?:answer-list|legend-list)[^"]*"[^>]*>([\s\S]*?)<\/ol>/);
  return list ? (list[1].match(/<li\b/g) || []).length : 0;
}

// Mỗi mẩu chữ đọc được {text,x,y,w,h} (0..1): tách các số trong mẩu, chia bề ngang theo vị trí ký tự,
// chỉ giữ số 1..count. Một số có thể xuất hiện nhiều chỗ (hình đôi dùng lại số 2, 3…) nên giữ mọi chỗ,
// chỉ bỏ bản trùng do đọc nhiều mảnh chồng lấn (cùng số, tâm gần nhau). Trả [[số, x, y, w, h], …] xếp theo số.
export function pinsFromOcr(items, count) {
  const pins = [];
  for (const item of items) {
    const text = String(item.text);
    if (/[a-zA-ZÀ-ỹ]{2,}/.test(text)) continue; // chữ thường (Superior view…) không phải số chú thích
    for (const match of text.matchAll(/\d+/g)) {
      const n = Number(match[0]);
      if (n < 1 || n > count) continue;
      const unit = item.w / Math.max(text.length, 1);
      const pin = [n, item.x + unit * match.index, item.y, unit * match[0].length, item.h].map((v, i) => i ? Math.round(v * 1e4) / 1e4 : v);
      const near = pins.some(other => other[0] === n
        && Math.abs((other[1] + other[3] / 2) - (pin[1] + pin[3] / 2)) < 0.04
        && Math.abs((other[2] + other[4] / 2) - (pin[2] + pin[4] / 2)) < 0.03);
      if (!near) pins.push(pin);
    }
  }
  return pins.sort((a, b) => a[0] - b[0] || a[2] - b[2]);
}

export function readPins(value) {
  try {
    const pins = JSON.parse(value || '[]');
    return Array.isArray(pins) ? pins.filter(pin => Array.isArray(pin) && pin.length === 5 && pin.every(Number.isFinite)) : [];
  } catch {
    return [];
  }
}
