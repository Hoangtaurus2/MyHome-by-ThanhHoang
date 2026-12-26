// Đọc số chú thích trên hình bằng Apple Vision (dùng cho scripts/gan-so-hinh.mjs).
// In "FILE<TAB>đường-dẫn" rồi mỗi mẩu chữ "chữ<TAB>x<TAB>y<TAB>w<TAB>h" (0..1, gốc trên-trái).
// Đọc cả hình và từng mảnh (trái/phải, trên/dưới, có chồng lấn) vì hình nhiều số thì Vision hay bỏ sót;
// mẩu chữ chạm mép mảnh bị bỏ để không lấy nhầm số bị cắt đôi.
import Vision
import AppKit

func recognize(_ cg: CGImage) -> [(String, CGRect)] {
  let scale = 3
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
}
