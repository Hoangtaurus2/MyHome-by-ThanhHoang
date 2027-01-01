# My Home

Web học tập cá nhân của Trần Thanh Hoàng, sinh viên Trường Đại học Quốc tế Hồng Bàng (HIU), lớp K25-KP2. Web gom lịch học, tài liệu, thẻ ôn tập và bài luyện tập của lớp về một chỗ.

- Bản chính thức: https://thanhhoang.web.app
- Phiên bản hiện tại: xem `package.json` hoặc mục **Thông tin** trong web. Nhật ký thay đổi: `src/data/changelog.js`.

## Tính năng chính

| Phần | Làm được gì |
|---|---|
| **Phòng khách** | Lịch tháng (lịch chung của lớp và lịch riêng lấy từ thời khoá biểu HIU), Deadline, Ghi chú, Sự kiện và điểm rèn luyện. |
| **Thư viện** | Học kỳ → học phần → giảng viên → buổi học, kèm link nhanh Slide, Ảnh, Ghi âm, Tài liệu, Anki. Có kệ sách giải phẫu và sách dịch (Bản Việt hoá). |
| **Phòng học** | Học thẻ lật theo lịch ôn (Lại / Khó / Được / Dễ), giữ lửa mỗi ngày, bảng xếp hạng, hỏi AI về thẻ. |
| **Phòng tập** | Làm trắc nghiệm theo bài, tính nhẩm, thi đấu với bạn cùng lớp. |
| **Soạn bài** (app Mac) | Biến slide bài giảng thành dàn ý, rồi thành thẻ lật và câu hỏi. |
| **Tra cứu** | Bấm ⌘K để tìm nhanh thẻ, bài, tài liệu. |

Vai trò: Admin, Mod, Member, User, Guest. Mỗi vai thấy và dùng được đến đâu ghi ở `docs/PHAN-QUYEN.md`.

## Công nghệ

- Giao diện: Vite + JavaScript thuần (không dùng framework).
- Máy chủ: Firebase (Đăng nhập Google, Firestore, Storage, Cloud Functions v2 vùng `asia-southeast1`, App Check reCAPTCHA Enterprise).
- App Mac: Tauri (Rust), thư mục `src-tauri/`.
- Tiện ích Chrome "MyHome": đọc thời khoá biểu trên student.hiu.vn và mở AI, thư mục `chrome-extension/`.

## Chạy thử trên máy (Local)

Bản Local chạy hoàn toàn trên máy bằng Firebase Emulator, dùng project giả `demo-my-home-local`, không đụng tới dữ liệu thật.

**Cần cài trước**

- Node.js 22
- Java 21 (Firebase Emulator cần). Trên Mac: `brew install openjdk@21`
- Firebase CLI: `npm install -g firebase-tools`

**Các bước**

```bash
git clone https://github.com/Hoangtaurus2/my-home-by-thanh-hoang.git
cd my-home-by-thanh-hoang
npm install
npm --prefix functions install
npm run local
```

Mở http://127.0.0.1:5173. Bấm "Tiếp tục với Google" rồi "Add new account" để tạo tài khoản giả trong Emulator. Dữ liệu Local lưu ở `.emulator-data/` khi tắt bằng Ctrl+C.

**Kiểm thử**

```bash
npm test
```

## Cấu trúc mã

```
src/
  main.js            khung app, menu tài khoản, chuyển trang
  firebase.js        kết nối Firebase (Local dùng Emulator)
  modules/           từng phần của web: living-room, library, study-room, practice-room…
  components/        thành phần dùng chung (biểu tượng…)
  data/              dữ liệu cố định: lịch học kỳ, nhật ký phiên bản, tiêu chí ĐRL
  hiu/               đọc thời khoá biểu trang HIU
functions/           Cloud Functions (bảng xếp hạng, đáp án Phòng tập, tài khoản thử nghiệm…)
src-tauri/           app Mac
chrome-extension/    tiện ích Chrome "MyHome"
firestore.rules      phân quyền Firestore
storage.rules        phân quyền Storage
tests/               kiểm thử (npm test)
scripts/             lệnh phụ: chạy Local, tạo bản đồ code, build tiện ích
docs/                tài liệu
```

Muốn sửa một phần nào, mở `docs/BAN-DO-CODE.md` trước: mục 1 cho biết việc nào nằm ở file nào. Tạo lại bản đồ bằng `npm run map`.

## Tài liệu

| File | Nội dung |
|---|---|
| `docs/BAN-DO-CODE.md` | Bản đồ code: việc nào ở file nào, hàm export và test của từng file |
| `docs/PHAN-QUYEN.md` | Quyền của từng vai |
| `docs/admin-access-control-spec.md` | Đặc tả phân quyền chi tiết |
| `docs/DESIGN.md` | Màu, font, nút, hộp thoại |
| `docs/nhat-ky-phat-trien.md` | Lịch sử phát triển: quyết định, lỗi đã gặp và cách sửa |
| `chrome-extension/README.md` | Cài và dùng tiện ích Chrome |

## Ghi chú

- Các biến `VITE_FIREBASE_*` trong `.env.production` là cấu hình web công khai của Firebase, không phải khoá bí mật. Dữ liệu được bảo vệ bằng `firestore.rules`, `storage.rules` và App Check.
- Các file bí mật của app Mac (`src-tauri/google-oauth-client.json`, `src-tauri/appcheck-debug-token.txt`) không có trong repo. Muốn build app Mac thì phải tự tạo.
- Đây là dự án cá nhân phục vụ việc học của lớp. Tài liệu, sách và bộ thẻ nằm trên Firebase và Google Drive, không nằm trong repo.
