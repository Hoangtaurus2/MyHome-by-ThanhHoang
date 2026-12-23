# Phân quyền My Home

Tài liệu này dùng để tra nhanh và sửa quyền của 5 vai. Tài liệu được cập nhật lần cuối ngày 2026-12-22, khi app ở bản 0.7.4.

Có 2 tầng chặn quyền. Khi sửa quyền, phải sửa **cả hai tầng**:
- **Tầng cơ sở dữ liệu (`firestore.rules`):** đây mới là chỗ chặn thật. Người rành kỹ thuật cũng không vượt qua được.
- **Tầng web/app (`src/modules/…`):** quyết định giao diện hiện hay ẩn cái gì. Giới hạn của User chỉ nằm ở tầng này, theo quy định anh đã chốt.

## 1. Năm vai

| Vai | Cách có | Ghi chú |
|---|---|---|
| Admin | Email gốc `your-admin@gmail.com`, hoặc Admin khác cấp | Không tự hạ quyền được tài khoản gốc |
| Mod | Admin nâng vai | Thêm, sửa, ẩn thẻ và duyệt đề xuất. **Không xoá.** |
| Member | Admin nâng vai | Dùng không giới hạn, có lịch cá nhân |
| User | Đăng kí bằng tài khoản Gmail (@gmail.com) là có ngay (trạng thái active, không cần duyệt). Từ 0.7.4 chỉ nhận Gmail, email khác bị chặn cả ở web lẫn luật `users` create | Chỉ mở Slide; 200 + 20 × lửa thẻ mỗi ngày (+ quà); 50 tra cứu, 10 lần hỏi AI, 30 phút Phòng tập mỗi ngày |
| Guest | Chưa đăng nhập: mở web (hoặc Rời nhà) là vào thẳng Phòng khách với vai Guest; bấm nút "Guest" trên thanh đầu trang mới hiện hộp "Đăng kí hoặc đăng nhập?" (`src/modules/guest-login.js`, từ 0.7.9) | Chỉ xem; học thử 20 câu đầu mỗi bài; 10 phút Phòng tập mỗi ngày |

Trạng thái tài khoản gồm `pending`, `active`, `suspended`, `disabled`. Chỉ tài khoản `active` mới được đọc dữ liệu cần đăng nhập. Chỉ Admin được sửa hồ sơ (vai, trạng thái), nên không ai tự nâng vai được.

## 2. Bảng quyền

Ý chung: **Guest** là khách ghé thăm, thấy đủ mọi thứ nhưng không dùng được tài nguyên. **User** là tài khoản đã đăng kí, dùng ở mức cơ bản. **Member** dùng đầy đủ.

| Việc | Admin | Mod | Member | User | Guest |
|---|---|---|---|---|---|
| Thấy Thư viện, danh sách buổi, icon tài nguyên | ✓ | ✓ | ✓ | ✓ | ✓ |
| Mở link Slide | ✓ | ✓ | ✓ | ✓ không giới hạn | ✗ (báo "Chỉ dành cho Member") |
| Mở Photo, Drive giảng viên, Audio, Doc, link Anki cũ | ✓ | ✓ | ✓ | ✗ (báo "chỉ dành cho Member") | ✗ (báo "Chỉ dành cho Member") |
| Mở thư mục Tài liệu, thư mục học phần | ✓ | ✓ | ✓ | ✓ | ✗ (báo "Chỉ dành cho Member", từ 0.6.53) |
| Sửa link Thư viện | ✓ | ✗ | ✗ | ✗ | ✗ |
| Học thẻ Anki | ✓ | ✓ | ✓ | 200 + 20 × lửa thẻ/ngày + quà, mọi bài (báo khi bắt đầu) | 20 câu đầu mỗi bài (báo khi bắt đầu) |
| Chống gian lận học thẻ (dưới 0,5 giây/thẻ không tính; 10 thẻ nhanh liên tiếp = 1 lần vi phạm) | không áp dụng | không áp dụng | ✓ | ✓ | không áp dụng |
| Thấy bộ thẻ nháp | ✓ | ✓ | ✗ | ✗ | ✗ |
| Thêm, sửa, ẩn thẻ | ✓ | ✓ (mỗi lần sửa tự lưu lịch sử) | ✗ | ✗ | ✗ |
| Đăng bộ thẻ nháp | ✓ | ✓ | ✗ | ✗ | ✗ |
| Đưa bộ đã đăng về Nháp | ✓ | ✗ | ✗ | ✗ | ✗ |
| Xoá thẻ, bộ thẻ, ảnh | ✓ | ✗ | ✗ | ✗ | ✗ |
| Xem và khôi phục lịch sử bộ thẻ | ✓ | xem một bản | ✗ | ✗ | ✗ |
| Gửi đề xuất sửa thẻ | (sửa thẳng) | (sửa thẳng) | ✓ | ✗ | ✗ |
| Duyệt đề xuất sửa thẻ | ✓ | ✓ | ✗ | ✗ | ✗ |
| Mẫu soạn thẻ | ✓ | ✓ (xoá được, anh đã chấp nhận) | ✗ | ✗ | ✗ |
| Tra cứu (⌘K): danh sách kết quả | mọi bộ | bộ đã đăng | bộ đã đăng | bộ đã đăng | thấy (tìm trong câu hỏi, tối đa 300 thẻ mỗi bài) |
| Tra cứu: bấm vào xem thẻ | ✓ | ✓ | ✓ | 50 kết quả/ngày (xem lại không tính) | ✗ (báo hạn chế) |
| Nút hỏi AI trong Phòng học | ✓ | ✓ | ✓ | 10 lần/ngày (cùng thẻ + cùng AI không tính lại) | thấy nút, bấm thì báo hạn chế |
| Lịch chung (Sự kiện) | xem, thêm, xoá | xem | xem | xem | xem |
| Bảng xếp hạng (Phòng khách → Sự kiện) | xem | xem | xem, có tên trên bảng | xem, có tên trên bảng | xem (công khai) |
| Phòng tập (Tính nhẩm, Giải phẫu…) | không giới hạn | không giới hạn | không giới hạn | 30 phút/ngày | 10 phút/ngày |
| Phòng tập: soạn, sửa, ẩn, xoá câu hỏi | ✓ | ✗ (từ 0.7.4) | ✗ | ✗ | ✗ |
| Phòng tập: đề xuất sửa câu hỏi (bút chì ở câu đang làm) | (sửa thẳng) | ✓ | ✓ | ✓ | ✗ |
| Phòng tập: duyệt đề xuất sửa câu hỏi | ✓ | ✗ | ✗ | ✗ | ✗ |
| Thi đấu: mở phòng (hiện QR) | ✓ | ✓ | ✓ | ✓ | ✗ (phải đăng nhập) |
| Thi đấu: vào chơi bằng QR (chỉ khai tên) | ✓ | ✓ | ✓ | ✓ | ✓ (không tính giờ Phòng tập) |
| Phòng tập: đọc bản đủ đáp án (`practiceQuestions`, `practiceAdminPacks`) | ✓ | ✗ | ✗ | ✗ | ✗ |
| Phòng tập: gói câu hỏi công khai `practicePacks` (không có đáp án, từ 0.7.4) | ✓ | ✓ | ✓ | ✓ | ✓ |
| Phòng tập: hỏi đáp án qua Cloud Function `practiceAnswers` (≤ 5 câu/lần; câu đang trong ván thi đấu bị từ chối) | không giới hạn | 1500 câu/ngày | 1500 câu/ngày | 1500 câu/ngày | 2000 câu/ngày mỗi địa chỉ mạng |
| Thi đấu: lấy đáp án cả ván `practiceAnswers({ battle })` (Mod/Member/User: số câu trừ chung vào 1500 câu/ngày) | chủ phòng | chủ phòng | chủ phòng | chủ phòng | ✗ |
| Lịch học cá nhân (TKB HIU) ở Phòng khách | lịch Admin | ✓ | ✓ | ✗ | ✗ |
| Đặt tên bài, tag buổi học | ✓ | đề xuất tag | ✗ | ✗ | ✗ |
| Gửi tài nguyên (Đóng góp) | ✓ | ✓ | ✓ | chỉ khi được cấp quyền riêng | ✗ |
| Duyệt tài nguyên gửi lên | ✓ | khi Admin cấp quyền `review_submissions` | ✗ | ✗ | ✗ |
| Quản lý người dùng, nâng vai User → Member → Mod | ✓ | ✗ | ✗ | ✗ | ✗ |
| Tạo tài khoản con và đăng nhập thay | ✓ (Mod, Member, User) | ✗ | ✗ | ✗ | ✗ |
| Nút Obsidian, Soạn bài (app Mac) | ✓ | ✗ | ✗ | ✗ | ✗ |

Hạn mức của User và Guest tính theo ngày (sang ngày mới tính lại) và chỉ chặn ở web. Riêng số câu hỏi đáp án Phòng tập do Cloud Function đếm (trong bộ nhớ máy chủ, `functions/src/practice-answers.js`), hết thì web báo "Hôm nay đã luyện quá nhiều câu, mai học tiếp nhé."

**Giữ lửa (User, Member)**, từ 10/12/2026: trong ngày đạt 1 trong 3 mục tiêu là giữ lửa: học/ôn 50 thẻ, hoặc 20 phút học ở Phòng học, hoặc 20 phút luyện tập ở Phòng tập. Giữ lửa thì +1, bỏ ngày thì −1. Từ 0.7.4 số lửa gốc do máy chủ ghi mỗi đêm, chủ tài khoản không tự ghi được. Quà Admin tặng thêm thẻ cho User: 🐝 +100, 🦉 +200, 📚 +300, 🎓 +400, 🥇 +500 thẻ/ngày.

**Bảng xếp hạng**: Cloud Function `nightlyLeaderboard` tính lúc 0:05 mỗi đêm (giờ Việt Nam) cho ngày hôm trước, ghi `shared/leaderboard`. User và Member chung một bảng, mỗi hạng mục 10 người: Tập trung (số thẻ học), Kỉ luật (số phút luyện tập), Bền bỉ (số lửa). Tên hiện tên lót + tên.

**Chống sửa số thẻ/phút (từ 0.7.4)**: bảng xếp hạng và lửa lấy số từ `users/{uid}/studyProof/{ngày VN}` (từ ngày `systemConfig/studyProof.since`, đêm đầu chạy sẽ đặt là ngày hôm sau; trước đó vẫn dùng `ankiActivity`). Luật chỉ cho ghi ngày hôm nay/hôm qua, mỗi lần tăng giây học không quá thời gian thật đã trôi từ lần ghi trước (tối đa 1200 giây, dùng chung cho hôm qua và hôm nay), tối đa 16 giờ/ngày, số thẻ ≤ số giây học, không giảm, không xoá, tài khoản đang bị khoá không ghi được. Lịch sử học cá nhân vẫn đọc `ankiActivity`.

**Chống gian lận học thẻ (User, Member)**: lật hoặc chọn đáp án dưới 0,5 giây thì thẻ không được tính. 10 thẻ nhanh liên tiếp = 1 lần vi phạm. Lần 1 nhắc nhở, lần 2 cảnh cáo, lần 3 Tập trung/Kỉ luật/Bền bỉ về 0 (lửa về 0, hôm nay không tính), lần 4 khoá tài khoản 24 giờ. Số lần vi phạm xoá vào thứ Hai. Lúc bị khoá, tầng cơ sở dữ liệu chặn ghi tiến độ học và lịch học; chủ tài khoản không tự gỡ khoá hay giảm số lần được. Admin gỡ khoá bằng cách xoá `users/{uid}/guard/strikes`.

## 3. Sửa quyền ở đâu

| Muốn đổi | Tầng web/app | Tầng cơ sở dữ liệu `firestore.rules` |
|---|---|---|
| Ai là Admin/Mod/Member (hàm chung) | `src/modules/access-policy.js` | `isAdmin()`, `isMod()`, `isMember()` (đầu file) |
| Vai mặc định khi đăng kí | `createProfileFromGoogleUser` trong `access-policy.js` | `match /users/{uid}` → `allow create` |
| Hạn mức User (thẻ theo lửa, 50 tra cứu, 10 AI mỗi ngày) | `TRIAL_LIMITS` trong `src/modules/trial-usage.js`; luật lửa và số thẻ trong `functions/src/fire-rules.js` (dùng chung với bảng xếp hạng) | không có (chỉ chặn trên web) |
| Giới hạn Phòng tập (Guest 10 phút, User 30 phút) | `PRACTICE_LIMITS` trong `src/modules/practice-time.js` | không có (chỉ chặn trên web) |
| Chống gian lận học thẻ | `src/modules/study-guard.js` (`MIN_ANSWER_MS`, `FAST_STREAK`), gắn ở `checkSpeed` trong `study-room.js` | `match /guard/{docId}`, `studyLocked()` |
| Số lửa gốc | `src/modules/study-fire.js` (chỉ tính để hiện), `functions/src/fire-rules.js` + `leaderboard-job.js` (máy chủ ghi) | `match /ankiStats/{docId}` (chặn `fire`) |
| Câu hỏi Phòng tập, đề xuất sửa câu | `src/modules/practice-admin.js` (Admin), `PROPOSER_ROLES` trong `src/modules/practice-proposals.js` | `match /practiceQuestions`, `match /practiceAdminPacks`, `match /practicePacks`, `match /shared/practiceIndex`, `match /practiceProposals`; ảnh: `storage.rules` |
| Thi đấu | `src/modules/practice-battle.js`, `battle-rules.js` | `match /battles/{code}` (mở phòng cần `isActive()`); khoá đáp án `battleLocks` chỉ máy chủ ghi; `practiceAnswers` (cả phần thi đấu) trong `functions/index.js` + `functions/src/practice-answers.js` |
| Bảng xếp hạng | `src/modules/leaderboard.js` (giao diện), `functions/src/leaderboard-job.js` + `nightlyLeaderboard` trong `functions/index.js` | `match /shared/leaderboard`, `match /studyProof/{day}` (trong `users/{uid}`) |
| User chỉ mở Slide | `canOpenLibraryLink`, `USER_RESOURCES` trong `src/modules/library-resource-access.js` | không có |
| Đếm thẻ User, báo khi bắt đầu, nút AI | `src/modules/study-room.js` (`startSession`, `startNotice`, `useTrial(…'ai'…)`, `GUEST_*_MESSAGE`) | không có |
| Loại tài nguyên bị chặn, câu báo | `src/modules/library-resource-access.js` (`FULL_ACCESS_ROLES`, `canUseLibraryResource`, `resourceDeniedMessage`); Guest bị chặn mọi link: `guardGuest` trong `mountLibrary` (`library.js`) | `shared/libraryPrivate`, `shared/libraryMember` (cần `isActive()`) |
| Ai soạn, học, đề xuất thẻ | `ANKI_EDITOR_ROLES`, `ANKI_STUDY_ROLES`, `canProposeAnki` trong `src/modules/anki-cards.js` | `canEditAnki()`, `canStudyAnki()`, `match /ankiCardProposals` |
| Số câu Guest học thử, số thẻ Guest tra cứu | `PREVIEW_ITEMS` (20), `PREVIEW_SEARCH_CARDS` (300), `deckPreview` trong `anki-cards.js` | `match /ankiPreviews` (`size() <= 300`) |
| Mod không xoá thẻ | (giao diện ẩn nút xoá) | `modDeckUpdate()`, `match /ankiDeckHistory`, `match /shared/ankiIndex` |
| Tra cứu | `searchableEntries`, `loadSearchDecks` trong `src/modules/anki-store.js`; khoá Guest và trừ lượt User: `showPreview` trong `src/modules/search-palette.js` | đọc `ankiDecks` / `ankiPreviews` |
| Lịch học cá nhân | `PERSONAL_TIMETABLE_ROLES` trong `src/modules/living-room.js` | `match /users/{uid}/{subcollection}` (chủ tài khoản) |
| Lịch chung, lịch học chung | `living-room.js` (biến `admin`) | `shared/calendarEvents`, `shared/commonTimetable` |
| Tài khoản con | `allowedChildRoles` trong `src/modules/managed-accounts.js` | `functions/src/managed-account-policy.js` (`MANAGED_ROLE_CHILDREN`) + `match /managedAccounts` |
| Đóng góp và duyệt tài nguyên | `src/modules/resource-submission-policy.js` | `match /resourceSubmissions`, `match /accessGrants` |
| Vai đang xem (Guest hay thật) | `renderApp` trong `src/main.js` (`dataset.effectiveRole`) | không có |

Lưu ý khi sửa:
- Sửa Cloud Functions (tài khoản con, bảng xếp hạng, lửa): lệnh phát hành `sao-luu/tools/phat-hanh.sh` tự deploy functions khi thư mục `functions/` có thay đổi (từ 0.7.4). Riêng `npm run deploy:production` vẫn KHÔNG deploy functions.
- Sửa luật thì chạy `tests/firestore-rules.behavior.mjs` trên trình giả lập trước khi deploy.
- Sửa số giới hạn thì sửa luôn câu thông báo và chú thích trong luật để hai tầng khớp nhau.
- Thao tác mới nào của Mod trên dữ liệu chung cũng nên theo cách "ẩn thay vì xoá, có lưu lịch sử".

## 4. Các chỗ lệch đã xử lý (anh duyệt 2026-11-11)

| # | Chỗ lệch | Kết quả |
|---|---|---|
| 1 | Mod không có Lịch học cá nhân | **Đã sửa ở 0.5.61**: Mod có Lịch học ở Phòng khách. Thư viện của Mod vẫn như cũ (danh sách buổi đã đăng + đề xuất tag). |
| 2 | Mod tạo được tài khoản con và đăng nhập thay | **Đã sửa ở 0.5.61**: chỉ Admin tạo tài khoản con và nâng vai. Cần deploy functions mới có hiệu lực ở tầng máy chủ. |
| 3 | Tra cứu cho User xem đủ đáp án, không giới hạn | **Đã sửa ở 0.5.61** theo ý anh: User mở 10 kết quả mỗi ngày (xem đủ), Guest chỉ thấy danh sách. |
| 4 | User tự xoá được bộ đếm lượt dùng thử | Giữ nguyên (giới hạn User chỉ chặn trên web). |
| 5a | Mod đưa bộ đã đăng về Nháp được | **Đã sửa ở 0.5.61**: luật `modDeckUpdate` chặn, nút "Ẩn khỏi Member" chỉ Admin thấy. Còn chỗ hở nhỏ: mục lục `shared/ankiIndex` không kiểm từng bộ được bằng luật. |
| 5b | Mod ghi đè bản xem trước của Guest | Giữ nguyên: bản xem trước tự tạo lại từ bộ thẻ khi Admin/Mod mở Phòng học. |
| 5c | Mod xoá được danh sách đề xuất đổi tag | Chưa sửa, chờ anh quyết. |
| 6a | Ảnh thẻ đọc được nếu biết mã ảnh | Giữ nguyên. |
| 6b | Chú thích luật còn ghi "10 câu đầu" | **Đã sửa ở 0.5.61.** CLAUDE.md cũng còn ghi "10 câu đầu", anh sẽ đổi. |
