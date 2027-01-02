// Sách dịch – chế độ Điện thoại: đổi kết quả đọc chữ trên hình thành vị trí số chú thích (dùng ở scripts/gan-so-hinh.mjs)
// và đọc lại vị trí đó trong app (data-bk-pins trên <img>).

// Số mục đáp án trong một trang mặt sau (Gray's: ol.answer-list > li; Netter: ol.legend-list > li;
// Netter chương 1: các ol.key-list, có thể chia nhiều cột, đánh số liên tiếp).
export function answerCount(sectionHtml) {
  const keys = [...String(sectionHtml).matchAll(/<ol class="key-list[^"]*"[^>]*>([\s\S]*?)<\/ol>/g)];
  if (keys.length) return keys.reduce((sum, list) => sum + (list[1].match(/<li\b/g) || []).length, 0);
  const list = String(sectionHtml).match(/<ol class="(?:answer-list|legend-list)[^"]*"[^>]*>([\s\S]*?)<\/ol>/);
  return list ? (list[1].match(/<li\b/g) || []).length : 0;
}

// Mỗi mẩu chữ đọc được {text,x,y,w,h} (0..1): tách các số trong mẩu, chia bề ngang theo vị trí ký tự,
// chỉ giữ số 1..count. Một số có thể xuất hiện nhiều chỗ (hình đôi dùng lại số 2, 3…) nên giữ mọi chỗ,
// chỉ bỏ bản trùng do đọc nhiều mảnh chồng lấn (cùng số, tâm gần nhau). Trả [[số, x, y, w, h], …] xếp theo số.
// Mẩu đọc riêng từng ô khung (box: true) dễ nhầm 6/9, 1/7 nên chỉ dùng để lấp chỗ trống: bỏ nếu số đó đã có
// hoặc trong ô đã có số đọc được từ cả hình.
export function pinsFromOcr(items, count) {
  let pins = [];
  const boxes = items.filter(item => item.box);
  for (const item of items.filter(item => !item.box)) {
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
  const pad = item => [0, item.x - item.w, item.y - item.h, item.w * 3, item.h * 3];
  // Bỏ số bé bất thường trước khi lấp bằng ô khung, để ô thật của số đó không bị bỏ qua.
  pins = dropTiny(pins);
  for (const item of boxes) {
    const n = Number(item.text);
    if (!(n >= 1 && n <= count) || pins.some(pin => pin[0] === n || inside(pin, pad(item)))) continue;
    pins.push([n, item.x, item.y, item.w, item.h].map((v, i) => i ? Math.round(v * 1e4) / 1e4 : v));
  }
  return dropFragments(pins, count).sort((a, b) => a[0] - b[0] || a[2] - b[2]);
}

const centerOf = pin => [pin[1] + pin[3] / 2, pin[2] + pin[4] / 2];
const inside = (pin, box) => {
  const [cx, cy] = centerOf(pin);
  return cx > box[1] && cx < box[1] + box[3] && cy > box[2] && cy < box[2] + box[4];
};

// Mảnh vụn khi đọc mảnh chồng lấn: "12" bị đọc thêm thành "1" và "2" riêng, hoặc "36" tách thành "3" + "6" đứng sát nhau.
// Bỏ số nằm trong ô của số dài hơn có chứa nó; ghép hai số đứng sát nhau trên cùng dòng thành một số (nếu hợp lệ).
function dropFragments(pins, count) {
  let list = pins.filter(pin => !pins.some(big => big !== pin
    && String(big[0]).length > String(pin[0]).length && String(big[0]).includes(String(pin[0])) && inside(pin, big)));
  const merged = [];
  for (const left of list) {
    const right = list.find(other => other !== left
      && Math.abs(centerOf(other)[1] - centerOf(left)[1]) < left[4] * 0.4
      && other[1] >= left[1] + left[3] * 0.5 && other[1] - (left[1] + left[3]) < left[4] * 0.8);
    if (!right) continue;
    const n = Number(`${left[0]}${right[0]}`);
    if (n > count) continue;
    const x = left[1];
    const w = right[1] + right[3] - x;
    merged.push({ parts: [left, right], pin: [n, x, Math.min(left[2], right[2]), Math.round(w * 1e4) / 1e4, Math.max(left[4], right[4])] });
  }
  const used = new Set(merged.flatMap(m => m.parts));
  list = list.filter(pin => !used.has(pin));
  for (const { pin } of merged) {
    if (!list.some(other => other[0] === pin[0] && inside(other, [0, pin[1] - pin[3], pin[2] - pin[4], pin[3] * 3, pin[4] * 3]))) list.push(pin);
  }
  return list;
}

// Sửa số đã đọc (0.7.69): Vision hay nhầm 6 ↔ 9 (và đọc cả hai ở cùng chỗ) nên mọi số 6/9 được xét lại bằng nét chữ:
// inkOf(pin) trả [phần vòng kín ở nửa trên, ở nửa dưới] của chữ số; vòng ở dưới là 6, ở trên là 9.
// Bỏ số bé bất thường (thấp hơn 40% chiều cao giữa của hình, thường là vệt nét vẽ bị đọc thành "1", "7"),
// rồi bỏ bản trùng (cùng số, cùng chỗ) sinh ra sau khi đổi số.
function dropTiny(pins) {
  const heights = pins.map(pin => pin[4]).sort((a, b) => a - b);
  const middle = heights[Math.floor(heights.length / 2)] || 0;
  return pins.length >= 4 ? pins.filter(pin => pin[4] >= middle * 0.4) : pins;
}

export function fixPins(pins, count, inkOf = () => null) {
  const list = dropTiny(pins).map(pin => {
    if (pin[0] !== 6 && pin[0] !== 9) return pin;
    const [top, bottom] = inkOf(pin) || [];
    const n = bottom > top * 2 ? 6 : top > bottom * 2 ? 9 : pin[0];
    return n <= count ? [n, ...pin.slice(1)] : pin;
  });
  // 6 và 9 còn chồng cùng chỗ (nét chữ không rõ): số nào đã có ở chỗ khác thì bản này là đọc nhầm, bỏ đi.
  const clash = (a, b) => a[0] !== b[0] && Math.abs(centerOf(a)[0] - centerOf(b)[0]) < Math.max(a[3], b[3]) * 0.8
    && Math.abs(centerOf(a)[1] - centerOf(b)[1]) < Math.max(a[4], b[4]) * 0.8;
  const elsewhere = pin => list.some(other => other !== pin && other[0] === pin[0] && !clash(other, pin) && other[1] !== pin[1]);
  const kept = list.filter(pin => !((pin[0] === 6 || pin[0] === 9)
    && list.some(other => (other[0] === 6 || other[0] === 9) && clash(pin, other) && elsewhere(pin) && !elsewhere(other))));
  const out = [];
  for (const pin of kept) {
    const [cx, cy] = centerOf(pin);
    if (!out.some(other => other[0] === pin[0] && Math.abs(centerOf(other)[0] - cx) < 0.04 && Math.abs(centerOf(other)[1] - cy) < 0.03)) out.push(pin);
  }
  return out.sort((a, b) => a[0] - b[0] || a[2] - b[2]);
}

export function readPins(value) {
  try {
    const pins = JSON.parse(value || '[]');
    return Array.isArray(pins) ? pins.filter(pin => Array.isArray(pin) && pin.length === 5 && pin.every(Number.isFinite)) : [];
  } catch {
    return [];
  }
}
