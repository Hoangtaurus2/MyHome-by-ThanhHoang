# Tiện ích Chrome "MyHome"

- **Hỏi AI:** nút logo AI ở Phòng học (web) mở Gemini / Claude / Perplexity / DeepSeek / ChatGPT / Grok trong MỘT cửa sổ Chrome riêng (lần sau mở tab mới trong cửa sổ đó), tự dán câu hỏi và gửi.
- Bấm biểu tượng MyHome (chữ H) trên thanh công cụ → menu:
  - **Cập nhật TKB:** đọc lịch student.hiu.vn và gửi về thanhhoang.web.app (cách duy nhất lấy lịch HIU từ 2026-12-25).
  - **Sửa Prompt:** prompt hỏi AI cho thẻ lật và trắc nghiệm, lưu trong tiện ích; web My Home và app Mac đều lấy prompt từ đây (app Mac mở chrome-extension://…/ask.html để chuyển thẻ cho tiện ích; máy chưa cài tiện ích thì app tự dán bằng AppleScript với prompt mặc định).
  - **Thông tin:** phiên bản, ngày phát hành, thay đổi (chrome-extension/info.js), tác giả.

## Cài (một lần)
1. Chrome → gõ `chrome://extensions` → bật **Chế độ dành cho nhà phát triển** (góc phải trên).
2. Bấm **Tải tiện ích đã giải nén** → chọn thư mục `MyHome-by-Hoang/chrome-extension`.
3. Ghim biểu tượng MyHome lên thanh công cụ (biểu tượng mảnh ghép → ghim).

Quét ĐRL chạy phía sau: mở Cốc Cốc bằng biểu tượng **Cốc Cốc (quét ĐRL)** (tạo bằng `zsh scripts/coccoc-quet-drl.sh`) hoặc bằng nút Cập nhật của app; cửa sổ quét bị che vẫn quét, đừng thu nhỏ nó.

Sửa `src/hiu/collector.js` thì chạy `node scripts/build-extension.mjs` rồi bấm ↻ ở chrome://extensions.
Mã tiện ích cố định `bpibfbdknfeffjhbbacdplobebgpmfpo` (nhờ khoá "key" trong manifest), web dùng mã này để gọi.
