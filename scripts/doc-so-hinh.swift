// Đọc số chú thích trên hình bằng Apple Vision (dùng cho scripts/gan-so-hinh.mjs).
// In "FILE<TAB>đường-dẫn" rồi mỗi mẩu chữ "chữ<TAB>x<TAB>y<TAB>w<TAB>h" (0..1, gốc trên-trái).
// Đọc cả hình và từng mảnh (trái/phải, trên/dưới, có chồng lấn) vì hình nhiều số thì Vision hay bỏ sót;
// mẩu chữ chạm mép mảnh bị bỏ để không lấy nhầm số bị cắt đôi.
// Thêm: tìm các ô vuông nhỏ khung số (kiểu Netter), cắt riêng từng ô,
// phóng to đọc lại (số đứng một mình trong ô như "3" Vision hay bỏ sót khi đọc cả hình).
import Vision
import AppKit

func recognize(_ cg: CGImage, scale: Int = 3) -> [(String, CGRect)] {
  let w = cg.width * scale, h = cg.height * scale
  let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
  ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1)); ctx.fill(CGRect(x: 0, y: 0, width: w, height: h))
  ctx.interpolationQuality = .high
  ctx.draw(cg, in: CGRect(x: 0, y: 0, width: w, height: h))
  let req = VNRecognizeTextRequest()
  req.recognitionLevel = .accurate
  req.usesLanguageCorrection = false
  req.minimumTextHeight = 0
  try? VNImageRequestHandler(cgImage: ctx.makeImage()!).perform([req])
  return (req.results ?? []).compactMap { obs in
    guard let c = obs.topCandidates(1).first else { return nil }
    let b = obs.boundingBox
    return (c.string, CGRect(x: b.minX, y: 1 - b.maxY, width: b.width, height: b.height))
  }
}

// Chế độ --ink <hình>: mỗi dòng stdin "x y w h" (0..1, ô chữ số) → in "trên dưới" = số điểm của lỗ kín (vòng của
// chữ số: vùng trắng không thông ra mép ô) nằm ở nửa trên / nửa dưới chữ số. Vòng ở dưới là 6, ở trên là 9
// (Vision hay đọc nhầm hai số này). Không thấy lỗ kín thì in "-".
if CommandLine.arguments.count > 2 && CommandLine.arguments[1] == "--ink" {
  let path = CommandLine.arguments[2]
  guard let img = NSImage(contentsOfFile: path), let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) else { print("ERR"); exit(1) }
  let W = cg.width, H = cg.height
  var gray = [UInt8](repeating: 255, count: W * H)
  let ctx = CGContext(data: &gray, width: W, height: H, bitsPerComponent: 8, bytesPerRow: W, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue)!
  ctx.setFillColor(gray: 1, alpha: 1); ctx.fill(CGRect(x: 0, y: 0, width: W, height: H))
  ctx.draw(cg, in: CGRect(x: 0, y: 0, width: W, height: H))
  while let line = readLine() {
    let v = line.split(separator: " ").compactMap { Double($0) }
    guard v.count == 4 else { print("-"); continue }
    // Nới ô 15% mỗi bên để không cắt mất nét chữ, nhưng chưa chạm viền khung số.
    let x0 = max(0, Int((v[0] - v[2] * 0.15) * Double(W))), y0 = max(0, Int((v[1] - v[3] * 0.15) * Double(H)))
    let x1 = min(W - 1, Int((v[0] + v[2] * 1.15) * Double(W))), y1 = min(H - 1, Int((v[1] + v[3] * 1.15) * Double(H)))
    guard x0 + 2 < x1, y0 + 2 < y1 else { print("-"); continue }
    let cw = x1 - x0 + 1, ch = y1 - y0 + 1
    let dark = { (x: Int, y: Int) in gray[(y0 + y) * W + x0 + x] < 140 }
    // Tô vùng trắng thông ra mép ô; phần trắng còn lại là lỗ kín.
    var seen = [Bool](repeating: false, count: cw * ch)
    var stack: [(Int, Int)] = []
    for x in 0..<cw { stack.append((x, 0)); stack.append((x, ch - 1)) }
    for y in 0..<ch { stack.append((0, y)); stack.append((cw - 1, y)) }
    while let (x, y) = stack.popLast() {
      guard x >= 0, y >= 0, x < cw, y < ch, !seen[y * cw + x], !dark(x, y) else { continue }
      seen[y * cw + x] = true
      stack.append((x + 1, y)); stack.append((x - 1, y)); stack.append((x, y + 1)); stack.append((x, y - 1))
    }
    // Đường giữa đo hai cách: theo ô chữ số Vision trả (ô có khi rộng hơn chữ) và theo nét tối (đường chú thích chạm
    // chữ số làm lệch). Hai cách cùng ra một số mới tin; khác nhau thì in "-" để giữ số cũ.
    var t0 = ch, t1 = 0
    for y in 0..<ch { for x in 0..<cw where dark(x, y) { t0 = min(t0, y); t1 = max(t1, y) } }
    func split(_ mid: Double) -> (Int, Int) {
      var top = 0, bottom = 0
      for y in 0..<ch { for x in 0..<cw where !dark(x, y) && !seen[y * cw + x] { if Double(y) < mid { top += 1 } else { bottom += 1 } } }
      return (top, bottom)
    }
    let verdict = { (p: (Int, Int)) -> Int in p.1 > p.0 * 2 ? 6 : p.0 > p.1 * 2 ? 9 : 0 }
    let byBox = split((v[1] + v[3] / 2) * Double(H) - Double(y0)), byInk = split(Double(t0 + t1) / 2)
    print(t0 < t1 && verdict(byBox) != 0 && verdict(byBox) == verdict(byInk) ? "\(byBox.0) \(byBox.1)" : "-")
  }
  exit(0)
}

let tiles: [CGRect] = [
  CGRect(x: 0, y: 0, width: 1, height: 1),
  CGRect(x: 0, y: 0, width: 0.6, height: 1), CGRect(x: 0.4, y: 0, width: 0.6, height: 1),
  CGRect(x: 0, y: 0, width: 1, height: 0.55), CGRect(x: 0, y: 0.45, width: 1, height: 0.55),
  CGRect(x: 0, y: 0, width: 0.6, height: 0.55), CGRect(x: 0.4, y: 0, width: 0.6, height: 0.55),
  CGRect(x: 0, y: 0.45, width: 0.6, height: 0.55), CGRect(x: 0.4, y: 0.45, width: 0.6, height: 0.55)
]
for path in CommandLine.arguments.dropFirst() {
  guard let img = NSImage(contentsOfFile: path), let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) else { print("ERR\t\(path)"); continue }
  print("FILE\t\(path)")
  for (i, t) in tiles.enumerated() {
    let px = CGRect(x: t.minX * CGFloat(cg.width), y: t.minY * CGFloat(cg.height), width: t.width * CGFloat(cg.width), height: t.height * CGFloat(cg.height)).integral
    guard let part = cg.cropping(to: px) else { continue }
    let fx = px.minX / CGFloat(cg.width), fy = px.minY / CGFloat(cg.height)
    let fw = px.width / CGFloat(cg.width), fh = px.height / CGFloat(cg.height)
    for (text, r) in recognize(part) {
      let edge: CGFloat = 0.01
      if i > 0 && ((r.minX < edge && fx > 0) || (r.maxX > 1 - edge && fx + fw < 0.999) || (r.minY < edge && fy > 0) || (r.maxY > 1 - edge && fy + fh < 0.999)) { continue }
      print("\(text)\t\(fx + r.minX * fw)\t\(fy + r.minY * fh)\t\(r.width * fw)\t\(r.height * fh)")
    }
  }
  for box in labelBoxes(cg) {
    let px = CGRect(x: box.minX * CGFloat(cg.width), y: box.minY * CGFloat(cg.height), width: box.width * CGFloat(cg.width), height: box.height * CGFloat(cg.height))
    if let text = readBox(cg, px) {
      // Ghi vị trí lòng ô (bỏ viền) cho gần cỡ chữ số.
      let d = box.insetBy(dx: box.width * 0.22, dy: box.height * 0.22)
      print("\(text)\t\(d.minX)\t\(d.minY)\t\(d.width)\t\(d.height)\tbox")
    }
  }
}

// Đọc số trong một ô: thử nhiều cỡ phóng to / lề trắng (Vision đọc chữ số đứng một mình không ổn định).
func readBox(_ cg: CGImage, _ rect: CGRect) -> String? {
  for crop in [rect.insetBy(dx: 2, dy: 2), rect] {
    guard let part = cg.cropping(to: crop.integral) else { continue }
    for scale in [4, 2, 8] {
      for pad in [0, 1, 3] {
        let W = (part.width * (pad + 1)) * scale, H = (part.height * (pad + 1)) * scale
        guard let ctx = CGContext(data: nil, width: W, height: H, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { continue }
        ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1)); ctx.fill(CGRect(x: 0, y: 0, width: W, height: H))
        ctx.interpolationQuality = .high
        ctx.draw(part, in: CGRect(x: (W - part.width * scale) / 2, y: (H - part.height * scale) / 2, width: part.width * scale, height: part.height * scale))
        let req = VNRecognizeTextRequest(); req.recognitionLevel = .accurate; req.usesLanguageCorrection = false; req.minimumTextHeight = 0
        try? VNImageRequestHandler(cgImage: ctx.makeImage()!).perform([req])
        for obs in req.results ?? [] {
          // Số 1 đứng một mình trong ô hay bị đọc thành chữ I, l hoặc |.
          let raw = (obs.topCandidates(1).first?.string ?? "").trimmingCharacters(in: .whitespaces)
          let digits = ["I", "l", "|", "]", "["].contains(raw) ? "1" : raw.filter { $0.isNumber }
          if !digits.isEmpty && digits.count <= 2 { return digits }
        }
      }
    }
  }
  return nil
}

// Ô khung số kiểu Netter: viền tối mảnh gần vuông, lòng sáng. Tìm bằng vùng điểm tối liền nhau (toạ độ 0..1, trên-trái).
func labelBoxes(_ cg: CGImage) -> [CGRect] {
  let w = cg.width, h = cg.height
  var gray = [UInt8](repeating: 255, count: w * h)
  guard let ctx = CGContext(data: &gray, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue) else { return [] }
  ctx.setFillColor(gray: 1, alpha: 1); ctx.fill(CGRect(x: 0, y: 0, width: w, height: h))
  ctx.draw(cg, in: CGRect(x: 0, y: 0, width: w, height: h))
  let dark = gray.map { $0 < 110 }
  let minSide = max(8, w / 80), maxSide = max(minSide + 1, w / 8)
  // Đoạn tối nằm ngang theo từng dòng (cạnh trên/dưới của ô); ô = hai đoạn cùng đầu cuối + hai cạnh đứng tối.
  var runs: [[(Int, Int)]] = Array(repeating: [], count: h)
  for y in 0..<h {
    var x = 0
    while x < w {
      if dark[y * w + x] {
        let x0 = x
        while x < w && dark[y * w + x] { x += 1 }
        if x - x0 >= minSide && x - x0 <= maxSide { runs[y].append((x0, x - 1)) }
      } else { x += 1 }
    }
  }
  func col(_ x: Int, _ y0: Int, _ y1: Int) -> Bool {
    var n = 0
    for y in y0...y1 where dark[y * w + x] || (x + 1 < w && dark[y * w + x + 1]) || (x > 0 && dark[y * w + x - 1]) { n += 1 }
    return Double(n) > 0.85 * Double(y1 - y0 + 1)
  }
  var out: [CGRect] = []
  for y in 0..<h {
    for (x0, x1) in runs[y] {
      let len = x1 - x0 + 1
      let lo = y + Int(Double(len) * 0.55), hi = min(h - 1, y + Int(Double(len) * 1.7))
      guard lo <= hi else { continue }
      for y2 in lo...hi {
        guard runs[y2].contains(where: { abs($0.0 - x0) <= 2 && abs($0.1 - x1) <= 2 }) else { continue }
        guard col(x0, y, y2), col(x1, y, y2) else { continue }
        let r = CGRect(x: Double(x0) / Double(w), y: Double(y) / Double(h), width: Double(len) / Double(w), height: Double(y2 - y + 1) / Double(h))
        if !out.contains(where: { $0.intersects(r) }) { out.append(r) }
        break
      }
    }
  }
  return out
}
