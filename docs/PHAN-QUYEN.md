# Phân quyền My Home

Tài liệu này dùng để tra nhanh và sửa quyền của 5 vai. Tài liệu được cập nhật lần cuối ngày 2026-11-11, khi app ở bản 0.5.61.

Có 2 tầng chặn quyền. Khi sửa quyền, phải sửa **cả hai tầng**:
- **Tầng cơ sở dữ liệu (`firestore.rules`):** đây mới là chỗ chặn thật. Người rành kỹ thuật cũng không vượt qua được.
- **Tầng web/app (`src/modules/…`):** quyết định giao diện hiện hay ẩn cái gì. Giới hạn của User chỉ nằm ở tầng này, theo quy định anh đã chốt.

## 1. Năm vai

| Vai | Cách có | Ghi chú |
|---|---|---|
| Admin | Email gốc `your-admin@gmail.com`, hoặc Admin khác cấp | Không tự hạ quyền được tài khoản gốc |
| Mod | Admin nâng vai | Thêm, sửa, ẩn thẻ và duyệt đề xuất. **Không xoá.** |
| Member | Admin nâng vai | Dùng không giới hạn, có lịch cá nhân |
| User | Đăng kí Google là có ngay (trạng thái active, không cần duyệt) | 10 link tổng, 100 thẻ mỗi ngày |
| Guest | Bấm "Khách" ở màn đăng nhập (không có tài khoản) | Chỉ xem, học thử 300 câu đầu mỗi bài |

Trạng thái tài khoản gồm `pending`, `active`, `suspended`, `disabled`. Chỉ tài khoản `active` mới được đọc dữ liệu cần đăng nhập. Chỉ Admin được sửa hồ sơ (vai, trạng thái), nên không ai tự nâng vai được.

## 2. Bảng quyền

| Việc | Admin | Mod | Member | User | Guest |
|---|---|---|---|---|---|
| Thấy Thư viện, icon tài nguyên | ✓ | ✓ | ✓ | ✓ | ✓ (bấm thì báo "chỉ hỗ trợ User, Member") |
| Mở link Slide/Photo/Drive giảng viên | ✓ | ✓ | ✓ | 10 link tổng | ✗ |
| Mở link Audio/Doc/Anki cũ | ✓ | ✓ | ✓ | (tính chung 10 link) | ✗ |
| Sửa link Thư viện | ✓ | ✗ | ✗ | ✗ | ✗ |
| Học thẻ Anki | ✓ | ✓ | ✓ | 100 thẻ/ngày | 300 câu đầu mỗi bài |
| Thấy bộ thẻ nháp | ✓ | ✓ | ✗ | ✗ | ✗ |
| Thêm, sửa, ẩn thẻ | ✓ | ✓ (mỗi lần sửa tự lưu lịch sử) | ✗ | ✗ | ✗ |
| Đăng bộ thẻ nháp | ✓ | ✓ | ✗ | ✗ | ✗ |
| Đưa bộ đã đăng về Nháp | ✓ | ✗ | ✗ | ✗ | ✗ |
| Xoá thẻ, bộ thẻ, ảnh | ✓ | ✗ | ✗ | ✗ | ✗ |
| Xem và khôi phục lịch sử bộ thẻ | ✓ | xem một bản | ✗ | ✗ | ✗ |
| Gửi đề xuất sửa thẻ | (sửa thẳng) | (sửa thẳng) | ✓ | ✗ | ✗ |
| Duyệt đề xuất sửa thẻ | ✓ | ✓ | ✗ | ✗ | ✗ |
| Mẫu soạn thẻ | ✓ | ✓ (xoá được, anh đã chấp nhận) | ✗ | ✗ | ✗ |
| Tra cứu (⌘K) | mọi bộ | bộ đã đăng | bộ đã đăng | bộ đã đăng, **chỉ câu hỏi** | chỉ 300 câu xem trước (có đáp án) |
| Lịch chung (Sự kiện) | xem, thêm, xoá | xem | xem | xem | xem |
| Lịch học cá nhân (TKB HIU) ở Phòng khách | lịch Admin | ✓ | ✓ | ✗ | ✗ |
| Đặt tên bài, tag buổi học | ✓ | đề xuất tag | ✗ | ✗ | ✗ |
| Gửi tài nguyên (Đóng góp) | ✓ | ✓ | ✓ | chỉ khi được cấp quyền riêng | ✗ |
| Duyệt tài nguyên gửi lên | ✓ | khi Admin cấp quyền `review_submissions` | ✗ | ✗ | ✗ |
| Quản lý người dùng, đổi vai | ✓ | ✗ | ✗ | ✗ | ✗ |
| Tạo tài khoản con và đăng nhập thay | ✓ (Mod, Member, User) | ✗ | ✗ | ✗ | ✗ |
| Nâng vai User → Member → Mod | ✓ | ✗ | ✗ | ✗ | ✗ |
| Nút Obsidian, Soạn bài (app Mac) | ✓ | ✗ | ✗ | ✗ | ✗ |

## 3. Sửa quyền ở đâu

| Muốn đổi | Tầng web/app | Tầng cơ sở dữ liệu `firestore.rules` |
|---|---|---|
| Ai là Admin/Mod/Member (hàm chung) | `src/modules/access-policy.js` | `isAdmin()`, `isMod()`, `isMember()` (đầu file) |
| Vai mặc định khi đăng kí | `createProfileFromGoogleUser` trong `access-policy.js` | `match /users/{uid}` → `allow create` |
| Giới hạn User (10 link, 100 thẻ) | `TRIAL_LIMITS` trong `src/modules/trial-usage.js` | không có (chỉ chặn trên web) |
| Chặn link khi hết lượt | `onTrialLink` trong `src/modules/library.js` | không có |
| Đếm thẻ User mỗi ngày | `src/modules/study-room.js` (dùng `trialLimit(role,'cards')`) | không có |
| Loại tài nguyên Guest bị chặn | `src/modules/library-resource-access.js` (`FULL_ACCESS_ROLES`, `resourceDeniedMessage`) | `shared/libraryPrivate`, `shared/libraryMember` (cần `isActive()`) |
| Ai soạn, học, đề xuất thẻ | `ANKI_EDITOR_ROLES`, `ANKI_STUDY_ROLES`, `canProposeAnki` trong `src/modules/anki-cards.js` | `canEditAnki()`, `canStudyAnki()`, `match /ankiCardProposals` |
| Số câu Guest học thử | `PREVIEW_ITEMS` trong `anki-cards.js` | `match /ankiPreviews` (`size() <= 300`) |
| Mod không xoá thẻ | (giao diện ẩn nút xoá) | `modDeckUpdate()`, `match /ankiDeckHistory`, `match /shared/ankiIndex` |
| Tra cứu | `searchableEntries` và `loadSearchDecks` trong `src/modules/anki-store.js`; User chỉ câu hỏi: `questionOnlyRole`, `questionOnlyCard` trong `anki-cards.js` | đọc `ankiDecks` / `ankiPreviews` |
| Lịch học cá nhân | `PERSONAL_TIMETABLE_ROLES` trong `src/modules/living-room.js` | `match /users/{uid}/{subcollection}` (chủ tài khoản) |
| Lịch chung, lịch học chung | `living-room.js` (biến `admin`) | `shared/calendarEvents`, `shared/commonTimetable` |
| Tài khoản con | `allowedChildRoles` trong `src/modules/managed-accounts.js` | `functions/src/managed-account-policy.js` (`MANAGED_ROLE_CHILDREN`) + `match /managedAccounts` |
| Đóng góp và duyệt tài nguyên | `src/modules/resource-submission-policy.js` | `match /resourceSubmissions`, `match /accessGrants` |
| Vai đang xem (Guest hay thật) | `renderApp` trong `src/main.js` (`dataset.effectiveRole`) | không có |

Lưu ý khi sửa:
- Sửa Cloud Functions (tài khoản con) thì phải deploy thêm functions: `npm run deploy:production` KHÔNG deploy functions.
- Sửa luật thì chạy `tests/firestore-rules.behavior.mjs` trên trình giả lập trước khi deploy.
- Sửa số giới hạn thì sửa luôn câu thông báo và chú thích trong luật để hai tầng khớp nhau.
- Thao tác mới nào của Mod trên dữ liệu chung cũng nên theo cách "ẩn thay vì xoá, có lưu lịch sử".

## 4. Các chỗ lệch đã xử lý (anh duyệt 2026-11-11)

| # | Chỗ lệch | Kết quả |
|---|---|---|
| 1 | Mod không có Lịch học cá nhân | **Đã sửa ở 0.5.61**: Mod có Lịch học ở Phòng khách. Thư viện của Mod vẫn như cũ (danh sách buổi đã đăng + đề xuất tag). |
| 2 | Mod tạo được tài khoản con và đăng nhập thay | **Đã sửa ở 0.5.61**: chỉ Admin tạo tài khoản con và nâng vai. Cần deploy functions mới có hiệu lực ở tầng máy chủ. |
| 3 | Tra cứu cho User xem đủ đáp án | **Đã sửa ở 0.5.61**: User chỉ thấy câu hỏi (thẻ lật: mặt trước; trắc nghiệm: câu hỏi và các lựa chọn, không đánh dấu đáp án đúng, không giải thích; che ảnh: ảnh với ô che, không có nhãn). Tìm theo chữ ở đáp án cũng không ra. Guest vẫn tra cứu 300 câu xem trước, có đáp án. |
| 4 | User tự xoá được bộ đếm lượt dùng thử | Giữ nguyên (giới hạn User chỉ chặn trên web). |
| 5a | Mod đưa bộ đã đăng về Nháp được | **Đã sửa ở 0.5.61**: luật `modDeckUpdate` chặn, nút "Ẩn khỏi Member" chỉ Admin thấy. Còn chỗ hở nhỏ: mục lục `shared/ankiIndex` không kiểm từng bộ được bằng luật. |
| 5b | Mod ghi đè bản xem trước của Guest | Giữ nguyên: bản xem trước tự tạo lại từ bộ thẻ khi Admin/Mod mở Phòng học. |
| 5c | Mod xoá được danh sách đề xuất đổi tag | Chưa sửa, chờ anh quyết. |
| 6a | Ảnh thẻ đọc được nếu biết mã ảnh | Giữ nguyên. |
| 6b | Chú thích luật còn ghi "10 câu đầu" | **Đã sửa ở 0.5.61.** CLAUDE.md cũng còn ghi "10 câu đầu", anh sẽ đổi. |
