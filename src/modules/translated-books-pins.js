// Sách dịch – chế độ Điện thoại: đổi kết quả đọc chữ trên hình thành vị trí số chú thích (dùng ở scripts/gan-so-hinh.mjs)
// và đọc lại vị trí đó trong app (data-bk-pins trên <img>).

// Số mục đáp án trong một trang mặt sau (Gray's: ol.answer-list > li; Netter: ol.legend-list > li).
export function answerCount(sectionHtml) {
  const list = String(sectionHtml).match(/<ol class="(?:answer-list|legend-list)[^"]*"[^>]*>([\s\S]*?)<\/ol>/);
  return list ? (list[1].match(/<li\b/g) || []).length : 0;
}

// Mỗi mẩu chữ đọc được {text,x,y,w,h} (0..1): tách các số trong mẩu, chia bề ngang theo vị trí ký tự,
// chỉ giữ số 1..count, mỗi số lấy lần gặp đầu. Trả [[số, x, y, w, h], …] làm tròn 4 chữ số, xếp theo số.
export function pinsFromOcr(items, count) {
  const seen = new Map();
  for (const item of items) {
    const text = String(item.text);
    if (/[a-zA-ZÀ-ỹ]{2,}/.test(text)) continue; // chữ thường (Superior view…) không phải số chú thích
    for (const match of text.matchAll(/\d+/g)) {
      const n = Number(match[0]);
      if (n < 1 || n > count || seen.has(n)) continue;
      const unit = item.w / Math.max(text.length, 1);
      seen.set(n, [n, item.x + unit * match.index, item.y, unit * match[0].length, item.h].map((v, i) => i ? Math.round(v * 1e4) / 1e4 : v));
    }
  }
  return [...seen.values()].sort((a, b) => a[0] - b[0]);
}

export function readPins(value) {
  try {
    const pins = JSON.parse(value || '[]');
    return Array.isArray(pins) ? pins.filter(pin => Array.isArray(pin) && pin.length === 5 && pin.every(Number.isFinite)) : [];
  } catch {
    return [];
  }
}
