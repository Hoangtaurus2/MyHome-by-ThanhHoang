# Đặc tả phân quyền và quản trị tài khoản My Home

**Trạng thái:** Đã triển khai local Managed Accounts; chưa deploy Dev  
**Phạm vi:** Firebase Authentication, Cloud Firestore, trang Admin và dữ liệu quản trị  
**Môi trường áp dụng đầu tiên:** `my-home-by-thanh-hoang-dev`  
**Ngoài phạm vi:** Deploy Production, xóa tài khoản vật lý, tính dung lượng file Google Drive

---

## 1. Mục tiêu

My Home cần năm cấp truy cập rõ ràng:

```text
Admin → Mod → Member → User → Guest
```

Quan hệ Managed Accounts không phải chuỗi kế thừa role:

```text
Admin
├── Mod
│   ├── Member
│   └── User
├── Member
└── User
```

- Admin tạo/chuyển sang Mod, Member hoặc User.
- Mod tạo/chuyển sang Member hoặc User.
- Member/User không tạo tài khoản con.
- Mỗi tài khoản con có Firebase Auth UID riêng; không cần Gmail hoặc mật khẩu.
- Chuyển tài khoản phải dùng custom token từ Cloud Functions để Firestore nhận UID con thật.
- Phiên con dùng Firebase app phụ với `inMemoryPersistence`, nên chỉ tồn tại trong tab hiện tại; quay về sẽ đóng app con và phục hồi phiên cha.
- Guest không thuộc cây tài khoản và vẫn là unauthenticated.

Trang Admin phải hỗ trợ:

- duyệt, cấp, sửa và thu hồi quyền;
- thay đổi role, loại tài khoản, chức danh và trạng thái;
- giao phạm vi quản lý cho Mod;
- xem số lượng tài khoản và phân bố theo role/trạng thái;
- xem ngày tham gia, lần hoạt động gần nhất và nhật ký hoạt động;
- xem mức sử dụng dữ liệu My Home của từng tài khoản;
- bảo vệ Admin gốc khỏi thao tác tự khóa hoặc tự hạ quyền.

Quyền phải được kiểm soát ở Firestore Security Rules hoặc backend đáng tin cậy. Ẩn nút trong UI không được coi là biện pháp phân quyền.

---

## 2. Khái niệm dữ liệu

### 2.1 Role

`role` quyết định quyền nền tảng:

| Giá trị | Ý nghĩa |
|---|---|
| `admin` | Quản trị toàn hệ thống |
| `mod` | Kiểm duyệt và sửa tài nguyên trong phạm vi được giao |
| `member` | Thành viên được đóng góp nội dung |
| `user` | Người dùng học tập thông thường |
| `guest` | Người chưa đăng nhập; không có document tài khoản |

`guest` không được lưu trong `users/{uid}.role`. Tài khoản đăng nhập chỉ nhận một trong bốn role: `admin`, `mod`, `member`, `user`.

### 2.2 Trạng thái

| Giá trị | Ý nghĩa | Đăng nhập | Đọc dữ liệu thành viên | Ghi dữ liệu |
|---|---|:---:|:---:|:---:|
| `pending` | Chờ Admin duyệt | ✓ | ✗ | Chỉ tạo profile ban đầu |
| `active` | Đang hoạt động | ✓ | Theo role | Theo role |
| `suspended` | Tạm đình chỉ, có thể mở lại | ✓ | ✗ | ✗ |
| `disabled` | Vô hiệu hóa hành chính | ✓ | ✗ | ✗ |

Không xóa profile để khóa tài khoản. Xóa vật lý là quy trình riêng, chưa nằm trong phiên bản này.

### 2.3 Loại tài khoản

`accountType` mô tả mục đích sử dụng, không tự cấp quyền:

| Giá trị | Ý nghĩa |
|---|---|
| `personal` | Tài khoản học tập cá nhân |
| `contributor` | Tài khoản thường xuyên đóng góp học liệu |
| `staff` | Tài khoản phục vụ quản trị/kiểm duyệt |

Role vẫn là nguồn quyết định quyền. Ví dụ `accountType: contributor` không có quyền duyệt nếu role không phải `mod` hoặc `admin`.

### 2.4 Chức danh

Chức danh dùng preset kèm giá trị tùy chỉnh và không tham gia phân quyền. Lưu hai trường:

```json
{
  "titleCode": "student | lecturer | contributor | moderator | administrator | class_leader | club_member | custom",
  "title": "Sinh viên"
}
```

Preset ban đầu:

- Sinh viên
- Giảng viên
- Cộng tác viên học liệu
- Lớp trưởng
- Quản trị viên
- Kiểm duyệt viên
- Thành viên CLB
- Khác

Nếu chọn `custom`, Admin nhập `title` tùy chỉnh. Giới hạn 1–80 ký tự, loại bỏ khoảng trắng đầu/cuối. Admin được sửa; người dùng không tự cấp chức danh quản trị.

### 2.5 Grant theo phạm vi

Role giải quyết quyền tổng quát. `accessGrants` giải quyết quyền hẹp, chủ yếu cho Mod và quyền đóng góp tùy chọn.

Ví dụ:

```json
{
  "uid": "USER_UID",
  "permission": "manage_resources",
  "scopeType": "course",
  "scopeId": "rh3002",
  "status": "active",
  "grantedBy": "ADMIN_UID",
  "grantedAt": "server timestamp",
  "expiresAt": null,
  "revokedBy": null,
  "revokedAt": null,
  "reason": "Phụ trách môn Giải phẫu chức năng"
}
```

Permission phiên bản đầu:

- `manage_resources`: sửa metadata/link tài nguyên trong scope;
- `review_submissions`: duyệt đóng góp trong scope;
- `contribute_resources`: gửi tài nguyên khi User được cấp ngoại lệ.

Scope phiên bản đầu:

- `global`
- `semester`
- `course`
- `lecturer`

Không tạo hệ permission tùy ý do Admin nhập. Chỉ dùng enum đã được code và Rules biết trước.

---

## 3. Ma trận quyền

| Chức năng | Admin | Mod | Member | User | Guest |
|---|:---:|:---:|:---:|:---:|:---:|
| Xem nội dung công khai | ✓ | ✓ | ✓ | ✓ | ✓ |
| Thấy đủ 4 biểu tượng Drive/Audio/Docs/Anki | ✓ | ✓ | ✓ | ✓ | ✓ |
| Mở Drive (Sources) của giảng viên | ✓ | ✓ | ✓ | ✓ | ✗ |
| Mở Audio/Docs/Anki | ✓ | ✓ | ✓ | ✗ | ✗ |
| Copy thông tin giảng viên | ✓ | ✓ | ✓ | ✓ | ✓ |
| Đọc nội dung authenticated | ✓ | ✓ | ✓ | ✓ | ✗ |
| Đọc dữ liệu restricted | ✓ | Theo owner/editor/scope | Theo owner | Theo owner | ✗ |
| Lưu ghi chú/pin/tiến độ cá nhân | ✓ | ✓ | ✓ | ✓ | ✗ |
| Dùng reviewer và ghi activity | ✓ | ✓ | ✓ | ✓ | ✗ |
| Gửi tài liệu đóng góp | ✓ | ✓ | ✓ | Khi có grant | ✗ |
| Sửa/rút đóng góp của mình khi pending | ✓ | ✓ | ✓ | Khi có grant | ✗ |
| Duyệt đóng góp | ✓ | Theo grant/scope | ✗ | ✗ | ✗ |
| Sửa tài nguyên chung | ✓ | Theo grant/scope | ✗ | ✗ | ✗ |
| Thêm/sửa giảng viên chung | ✓ | Theo grant/scope nếu được bật | ✗ | ✗ | ✗ |
| Cấp/thu hồi grant | ✓ | ✗ | ✗ | ✗ | ✗ |
| Đổi role/status/type/title | ✓ | ✗ | ✗ | ✗ | ✗ |
| Xem mọi tài khoản | ✓ | ✗ | ✗ | ✗ | ✗ |
| Xem audit log toàn hệ thống | ✓ | Theo scope, bản rút gọn | Chỉ log của mình | Chỉ log của mình | ✗ |
| Xem usage tài khoản khác | ✓ | ✗ | ✗ | ✗ | ✗ |
| Cấu hình hệ thống | ✓ | ✗ | ✗ | ✗ | ✗ |

### 3.0 Lớp (0.7.57)

- Phòng học: ai cũng vào xem và bấm bộ thẻ, nhưng chỉ User/Member thuộc lớp (mặc định **K25-KP2**) mới bấm Học ngay được (0.7.65). Thư viện (0.7.65) ai cũng vào xem được (chỉ đọc `shared/libraryPublic` + chương trình đào tạo), nhưng người ngoài lớp bấm gì cũng báo "Khu vực nội bộ…", trừ hai tủ Sách giải phẫu và Bản Việt hóa (mở cho mọi người). Admin tick ô "Lớp K25-KP2" trong chi tiết tài khoản ở Quản trị → tạo `classMembers/{uid}`; bỏ tick thì xoá.
- Tên lớp ở `shared/classInfo.name`, Admin bấm vào tên lớp để đổi. Chỉ có một lớp.
- Luật: `shared/libraryPrivate`, `shared/libraryMember`, `ankiDecks` (bản đã đăng) cần `classAccess()` = Admin, Mod, hoặc tài khoản active có `classMembers/{uid}`. Web (`class-roster.js`) hiện thông báo thay cho hai trang đó.
- Guest luôn bị chặn hai trang này (chặn ở web; Guest vốn chỉ đọc bản công khai/xem trước). Admin, Mod không đổi. Nút "+ Cấp quyền" trong Quản trị đã bỏ (0.7.57); dữ liệu `accessGrants` và luật còn giữ.

### 3.1 Admin

- Toàn quyền quản lý tài khoản, grant, tài nguyên và báo cáo.
- Mọi thay đổi role/status/grant phải có lý do và audit log.
- Không được tự hạ quyền hoặc tự đình chỉ Admin bootstrap.
- Không được sửa UID, email hoặc `createdAt` của profile.

### 3.2 Mod

- Chỉ thao tác trong grant còn hiệu lực.
- Được sửa link và metadata tài nguyên trong scope; chưa được sửa tên, số điện thoại hoặc email giảng viên.
- Không thay owner, editor list, visibility hoặc trường ACL của tài nguyên.
- Không xem dữ liệu học tập riêng tư của người khác.
- Không cấp quyền, đổi role hay khóa tài khoản.

### 3.3 Member

- Có đầy đủ dữ liệu học tập cá nhân như User.
- Được gửi đóng góp mà không cần grant riêng.
- Chỉ sửa/rút đóng góp của mình khi trạng thái còn `pending` hoặc `needs_changes`.
- Không tự xuất bản vào Thư viện chung.

### 3.4 User

- Dùng đầy đủ ba phòng và lưu dữ liệu cá nhân.
- Trong Thư viện mở được Drive (thư mục giảng viên) và Slide/Photo của từng buổi; Audio/Docs/Anki vẫn hiện biểu tượng (sáng nếu đã có link) nhưng bấm vào báo "Tài nguyên này chỉ hỗ trợ cho Member".
- Không đóng góp tài nguyên mặc định.
- Có thể được cấp `contribute_resources` mà không phải đổi role.

### 3.5 Guest

- Không có profile Firestore.
- Thấy đủ biểu tượng tài nguyên (sáng nếu đã có link) nhưng không mở được loại nào; bấm vào báo "Tài nguyên này chỉ hỗ trợ cho Member".
- Không đọc được URL tài nguyên nào của giảng viên (Drive, Audio, Docs, Anki).
- Không ghi Firestore hoặc dữ liệu sản phẩm vào local/session storage.
- Quyền mở Google Drive vẫn phụ thuộc cài đặt chia sẻ của Drive.

### 3.6 Bản Việt hóa – xem sách dịch (cập nhật 0.7.59)

Ai đọc chương nào (theo thứ tự chương trong cuốn, tự tính lại khi thêm/bớt/đổi thứ tự chương):

| Vai trò | Đọc được | Ví dụ cuốn 7 chương | Ví dụ cuốn 10 chương |
|---|---|---|---|
| Guest (chưa đăng nhập) | 2 chương đầu | 1–2 | 1–2 |
| User (đang hoạt động) | 50% số chương, làm tròn lên, cộng thêm 1 (không quá cả cuốn) | 1–5 | 1–6 |
| Member, Mod, Admin | Cả cuốn | 1–7 | 1–10 |
| Chờ duyệt / bị khoá | Như Guest (2 chương đầu) | | |

Mức này anh chốt 2027-01-01 (0.7.59); trước đó Guest 1 chương, User nửa cuốn.

- Chương bị khoá vẫn hiện trong danh sách (biểu tượng ổ khoá); bấm vào báo lý do: Guest "đọc thử được 2 chương đầu, đăng nhập để đọc thêm", User "đọc được N chương đầu, chương này chỉ dành cho Member".
- Bản Việt hóa không phụ thuộc lớp K25-KP2 (khác Thư viện, Phòng học).
- Chặn thật ở Storage, không chỉ ẩn ở giao diện: mỗi file chương (`books/<mã>.html`) và mỗi hình (`books/<mã>/<số>.jpg`) mang nhãn `minRole` = guest / user / member. Admin mở một cuốn là app tự sửa nhãn lệch.
- Cách kiểm quyền (`canReadBook()` trong storage.rules), xét lần lượt, gặp đúng là cho xem:
  1. Chương cho Guest → ai cũng xem.
  2. Mức đọc `bk` trong phiên đăng nhập (Cloud Function `bookClaims` ghi khi Admin đổi vai trò/trạng thái, đối chiếu lại mỗi đêm 0:05) → không tốn lượt đọc.
  3. Dự phòng: tra hồ sơ `users/{uid}` (phiên chưa có `bk`, hoặc vừa được nâng quyền) → tốn 1 lượt đọc.
- Đổi quyền: nâng quyền có hiệu lực ngay (luật dự phòng + app tự làm mới phiên). Hạ quyền hoặc khoá tài khoản: tối đa 1 giờ sau mới chặn sách (phiên đăng nhập cũ hết hạn). Anh chấp nhận đánh đổi này 2027-01-01.
- Chương đã mở được lưu trên máy người đọc (theo phiên bản chương) để lần sau mở ngay, không tải lại; hạ quyền không xoá bản đã lưu trên máy họ.
- Chế độ đọc (Cuộn dọc, Lật trang, Điện thoại) không ảnh hưởng quyền. Khung đọc chặn mọi script trong file chương.
- Chỉ Admin: thêm/sửa/xoá kệ, sách, chương, bìa; "Thay file"; "Tách hình" (kệ Flash Cards). Bản gốc trước khi tách (`books/<mã>/goc.html`) chỉ Admin đọc.

---

## 4. Schema Firestore

### 4.1 Hồ sơ người dùng

```text
users/{uid}
```

```json
{
  "uid": "string, immutable",
  "email": "string, normalized, immutable",
  "displayName": "string",
  "photoURL": "string",
  "role": "admin | mod | member | user",
  "status": "pending | active | suspended | disabled",
  "accountType": "personal | contributor | staff",
  "titleCode": "student | lecturer | contributor | moderator | administrator | class_leader | club_member | custom",
  "title": "string",
  "createdAt": "timestamp, immutable",
  "updatedAt": "timestamp",
  "approvedAt": "timestamp | null",
  "approvedBy": "uid | null",
  "lastLoginAt": "timestamp | null",
  "lastActiveAt": "timestamp | null",
  "isManaged": "boolean",
  "parentUid": "uid | null",
  "rootUid": "uid",
  "depth": "0 | 1 | 2",
  "ancestorUids": ["uid"],
  "createdBy": "uid | null",
  "schemaVersion": "2 | 3"
}
```

Metadata cây được lặp tối thiểu tại `managedAccounts/{uid}` để cha liệt kê tài khoản con mà không được đọc hồ sơ ngoài quyền. Client chỉ đọc document thuộc cây được phép; mọi create/update/delete chạy bằng Admin SDK.

### 4.1.1 Cloud Functions cho Managed Accounts

- `createManagedAccount`: tạo Firebase Auth UID, `users/{uid}` và `managedAccounts/{uid}`.
- `issueManagedAccountToken`: kiểm tra actor/target cùng cây rồi cấp custom token; token không được ghi vào Firestore hoặc log.
- `disableManagedAccount`: vô hiệu hóa Auth và chuyển profile/metadata sang `disabled`.
- Mỗi mutation dùng `requestId`, reservation idempotency và rate limit theo UID/action.
- Runtime: Node 22, `minInstances: 0`, `maxInstances: 1`, `concurrency: 1`, timeout 30 giây.
- Kill switch: `systemConfig/managedAccounts.enabled == false`.
- App Check đang được enforce trong callable options; phải đăng ký App Check cho Web App Dev trước khi deploy, nếu không callable từ browser sẽ bị từ chối.

Tạo profile mới:

- Admin bootstrap: `admin/active/staff`.
- Người khác: `user/pending/personal`.
- Client không được tự đặt `member`, `mod`, `admin`, `active`, `title` hoặc `accountType` đặc quyền.

### 4.2 Dữ liệu riêng

```text
users/{uid}/notes/{noteId}
users/{uid}/pins/{pinId}
users/{uid}/studyState/{documentId}
users/{uid}/studyActivity/{date}
users/{uid}/studyCards/{cardId}
```

Chỉ owner đang `active` và Admin được đọc/ghi. Pending, suspended và disabled bị từ chối kể cả khi vẫn còn Firebase session.

### 4.3 Grant

```text
accessGrants/{grantId}
```

```json
{
  "uid": "string",
  "permission": "manage_resources | review_submissions | contribute_resources",
  "scopeType": "global | semester | course | lecturer",
  "scopeId": "string",
  "status": "active | revoked | expired",
  "reason": "string",
  "grantedBy": "uid",
  "grantedAt": "timestamp",
  "expiresAt": "timestamp | null",
  "revokedBy": "uid | null",
  "revokedAt": "timestamp | null"
}
```

Không xóa grant khi thu hồi. Chuyển `status` sang `revoked` để giữ lịch sử.

### 4.4 Đóng góp tài nguyên

```text
resourceSubmissions/{submissionId}
```

```json
{
  "ownerUid": "uid",
  "resourceType": "sources | audio | docs | anki",
  "semesterId": "string",
  "courseId": "string",
  "lecturerId": "string",
  "url": "https://drive.google.com/...",
  "description": "string",
  "status": "pending | needs_changes | approved | rejected | withdrawn",
  "createdAt": "timestamp",
  "updatedAt": "timestamp",
  "reviewedBy": "uid | null",
  "reviewedAt": "timestamp | null",
  "reviewNote": "string"
}
```

### 4.5 Audit log

```text
auditLogs/{logId}
```

```json
{
  "actorUid": "uid",
  "actorRole": "admin | mod | member | user | system",
  "targetUid": "uid | null",
  "action": "user.role.changed",
  "targetType": "user | grant | resource | submission | system",
  "targetId": "string",
  "scopeType": "string | null",
  "scopeId": "string | null",
  "before": {},
  "after": {},
  "reason": "string",
  "result": "success | denied | failed",
  "createdAt": "server timestamp",
  "requestId": "string"
}
```

Client không được tạo, sửa hoặc xóa audit log quản trị. Log nhạy cảm phải được ghi bằng Cloud Function/backend sử dụng Admin SDK. Không ghi token, mật khẩu, mã xác minh, nội dung ghi chú hoặc toàn bộ câu trả lời học tập.

### 4.6 Usage snapshot

```text
userUsage/{uid}
```

```json
{
  "firestoreDocumentCount": 0,
  "estimatedFirestoreBytes": 0,
  "storageFileCount": 0,
  "storageBytes": 0,
  "noteCount": 0,
  "pinCount": 0,
  "studyCardCount": 0,
  "reviewCount": 0,
  "studyDayCount": 0,
  "submissionCount": 0,
  "computedAt": "timestamp",
  "calculationVersion": 1
}
```

Đây là snapshot do backend tổng hợp; client chỉ đọc theo quyền. `estimatedFirestoreBytes` là ước tính, không phải hóa đơn Firebase.

---

## 5. Trang Admin

### 5.1 Tổng quan

Hiển thị:

- tổng tài khoản;
- số tài khoản theo role;
- active/pending/suspended/disabled;
- tài khoản mới 7 và 30 ngày;
- người hoạt động 7 và 30 ngày;
- tổng số đóng góp và số đang chờ duyệt;
- tổng dung lượng My Home ước tính.

Không cộng dung lượng Google Drive vào dung lượng Firebase.

### 5.2 Danh sách tài khoản

Cột bắt buộc:

| Người dùng | Role | Loại | Trạng thái | Chức danh | Tham gia | Hoạt động gần nhất | Dung lượng |
|---|---|---|---|---|---|---|---|

Bộ lọc:

- role;
- trạng thái;
- loại tài khoản;
- chức danh;
- ngày tham gia;
- hoạt động gần đây;
- tài khoản chờ duyệt;
- dung lượng cao.

### 5.3 Chi tiết tài khoản

Các tab:

1. **Hồ sơ:** UID, tên, email, role, loại, chức danh, trạng thái, ngày tham gia.
2. **Quyền:** role, grant, scope, người cấp, thời hạn và trạng thái.
3. **Dữ liệu:** số document, byte ước tính, ghi chú, pin, thẻ, review, đóng góp.
4. **Hoạt động:** đăng nhập, học tập và thay đổi quản trị liên quan.
5. **Bảo mật:** lịch sử đổi role/status/grant; không hiển thị secret.

### 5.4 Thao tác quản trị

- Phê duyệt tài khoản.
- Đổi role.
- Đổi trạng thái.
- Đổi loại tài khoản.
- Sửa chức danh.
- Cấp grant.
- Thu hồi grant.
- Đặt ngày hết hạn grant.
- Xem lịch sử thay đổi.

Thao tác nhạy cảm phải qua modal xác nhận, hiển thị giá trị cũ/mới và bắt buộc nhập lý do.

---

## 6. Quy tắc an toàn

### 6.1 Bảo vệ Admin bootstrap

Tài khoản `your-admin@gmail.com` khi đang là `admin/active` không được tự:

- đổi khỏi `admin`;
- chuyển khỏi `active`;
- thay email hoặc UID;
- xóa profile.

Recovery chỉ cho phép chính UID bootstrap phục hồi profile của mình về `admin/active`, giữ nguyên UID, email và `createdAt`.

### 6.2 Không khóa toàn bộ Admin

Phiên bản đầu giữ bảo vệ bootstrap hiện có. Khi hỗ trợ nhiều Admin độc lập, thao tác hạ/xóa Admin cuối cùng phải chạy bằng backend transaction; Firestore Rules đơn lẻ không nên gánh phép đếm toàn collection.

### 6.3 Thu hồi quyền

- Thu hồi grant không xóa document.
- Lưu `revokedBy`, `revokedAt`, `reason`.
- Quyền mất hiệu lực ngay khi Rules/backend đọc trạng thái `revoked`.
- Session UI phải cập nhật từ snapshot hoặc reload; không dựa vào cache cũ.

### 6.4 Thay đổi role/status

- Chỉ Admin thực hiện.
- Phải ghi audit trước/sau theo cùng request backend.
- Client không update trực tiếp `users/{uid}` cho thao tác quản trị khi audit bất biến được bật.
- Nếu backend thất bại, không được đổi profile một phần.

### 6.5 Kiểm soát chi phí và chống vòng lặp

Dev dùng Blaze + Cloud Functions nhưng phải đặt hàng rào trước khi deploy Function đầu tiên:

- tạo budget riêng cho project Dev ở mức tiền nhỏ nhất Console chấp nhận;
- bật cảnh báo actual và forecasted ở các ngưỡng sớm nhất có thể;
- bật spend cap thấp nhất nếu project/dịch vụ hỗ trợ;
- ghi rõ trong Admin rằng budget alert chỉ cảnh báo, không tự dừng dịch vụ và có thể báo trễ;
- Function 2nd gen mặc định `minInstances: 0`, `maxInstances: 1`; chỉ tăng sau khi có số liệu thật;
- giới hạn concurrency thấp cho thao tác quản trị;
- rate limit theo UID, action và khoảng thời gian;
- mọi mutation nhận `requestId` idempotent; request lặp trả kết quả cũ, không ghi lần hai;
- retry hữu hạn; không retry lỗi validation, auth hoặc permission;
- scheduled usage/cleanup tối đa một lần mỗi ngày, xử lý batch hữu hạn và có checkpoint;
- trigger không được ghi vào collection/path kích hoạt chính nó nếu thiếu recursion guard;
- có kill switch để tắt usage aggregation, activity logging hoặc submissions mà không làm hỏng đăng nhập;
- cảnh báo khi invocation, error rate hoặc Firestore write tăng bất thường.

Không tự động vô hiệu hóa billing chỉ dựa trên một thông báo ngân sách nếu chưa kiểm thử quy trình khôi phục; hành động đó có thể làm ngừng toàn bộ dịch vụ project. Spend cap và giới hạn Function là lớp chặn chính, budget alert là lớp cảnh báo.

---

## 7. Rules matrix theo collection

| Collection | Guest | Active User/Member | Active Mod | Admin | Backend |
|---|---|---|---|---|---|
| `users/{uid}` | ✗ | get chính mình | get chính mình | get/list | full |
| `users/{uid}/...` | ✗ | owner read/write | owner read/write | read/write | full |
| `accessGrants` | ✗ | đọc grant của mình | đọc grant của mình | đọc | full write |
| `resourceSubmissions` | public nếu được thiết kế riêng | owner create/read/update có điều kiện | review theo grant/scope | full | full |
| `shared/libraryPublic` | read (chỉ link thư mục chung/học phần, không có link giảng viên) | read | read | read/write | full |
| `shared/libraryPrivate` | ✗ | read (mọi link trừ Audio/Docs/Anki) | read | read/write | full |
| `shared/libraryMember` | ✗ | User ✗ · Member read | read | read/write | full |
| `sharedResources` | read public | theo visibility/owner | theo visibility và grant | full | full |
| `auditLogs` | ✗ | log cá nhân bản rút gọn qua query an toàn | log scope được giao | read | create only/full |
| `userUsage/{uid}` | ✗ | đọc chính mình | đọc chính mình | read/list | write |

### 7.1 Điều kiện profile hợp lệ

Rules phải:

- chấp nhận role `admin|mod|member|user`;
- chấp nhận status `pending|active|suspended|disabled`;
- kiểm tra enum `accountType`;
- giới hạn key hợp lệ;
- giữ bất biến `uid`, `email`, `createdAt`;
- yêu cầu active cho dữ liệu riêng và authenticated resources;
- không cho client tự sửa `approvedBy`, `approvedAt` hoặc `schemaVersion` trái quy trình.

### 7.2 Guest và `shared/library`

Hiện `shared/library` đang cho đọc công khai. Schema mới phải tách dữ liệu công khai khỏi dữ liệu thành viên:

- Guest chỉ đọc metadata và URL `Sources` có `visibility: public`;
- Audio, Docs và Anki nằm trong document/collection không cho unauthenticated read;
- không chỉ ẩn icon ở UI vì URL vẫn có thể bị đọc qua Firestore API;
- trong giai đoạn chuyển đổi, URL chưa phân loại không được tự coi là public;
- My Home không thay thế quyền chia sẻ Google Drive: folder đã đặt “Bất kỳ ai có link” vẫn mở được nếu URL bị biết từ nguồn khác.

---

## 8. Nhật ký hoạt động

### 8.1 Sự kiện nên ghi

- `auth.login`
- `auth.logout`
- `user.approved`
- `user.role.changed`
- `user.status.changed`
- `user.account_type.changed`
- `user.title.changed`
- `grant.created`
- `grant.revoked`
- `submission.created`
- `submission.reviewed`
- `resource.updated`
- `study.session.started`
- `study.session.completed`

### 8.2 Mức chi tiết

- Nhật ký quản trị về role, status, grant, duyệt nội dung và tài nguyên chung: bất biến, giữ lâu dài.
- Activity chi tiết: giữ 90 ngày rồi xóa hoặc tổng hợp.
- Số liệu tổng hợp theo ngày/tháng: giữ lâu dài.
- `lastLoginAt` và `lastActiveAt`: chỉ giữ giá trị mới nhất.
- Nhật ký sử dụng chỉ chứa metadata tổng quát; không ghi từng thao tác nhỏ nếu không phục vụ sản phẩm.
- Không lưu IP thô hoặc user-agent dài hạn nếu chưa có lý do và chính sách riêng tư rõ ràng.
- `lastActiveAt` nên cập nhật có throttle, ví dụ tối đa một lần mỗi 15 phút, tránh phát sinh write không cần thiết.

---

## 9. Cách tính tài nguyên hệ thống

### 9.1 Firestore

Backend định kỳ hoặc trigger cập nhật:

- số document theo UID;
- byte ước tính từ dữ liệu serialized;
- số note, pin, activity, card và submission;
- tổng review và ngày học.

Không quét toàn bộ Firestore mỗi lần Admin mở trang. Admin đọc `userUsage` đã tổng hợp.

### 9.2 Firebase Storage

Hiện My Home chưa dùng Firebase Storage cho học liệu. Các trường Storage giữ bằng 0. Khi bổ sung upload trực tiếp, file phải có `ownerUid` và trigger cập nhật usage.

### 9.3 Google Drive

Firestore chỉ lưu URL Drive. Bảng usage hiển thị:

- số link tài nguyên;
- số submission;
- không tính byte Drive vào `storageBytes`.

Muốn tính dung lượng Drive cần Drive API và mô hình ownership riêng; chưa thuộc phiên bản này.

---

## 10. Migration từ schema hiện tại

Hiện tại:

- role thật: `admin`, `mod`, `user`;
- `member` chỉ là preview;
- status: `pending`, `active`, `disabled`;
- profile chưa có `accountType`, `title`, `approvedAt`, `approvedBy`, `lastLoginAt`, `lastActiveAt`, `schemaVersion`.

### Bước 1: tương thích đọc

Client dùng giá trị mặc định khi field thiếu:

```text
accountType = personal
titleCode = custom
title = ""
schemaVersion = 1
```

Không chạy migration ghi ngay khi mở app.

### Bước 2: cập nhật Rules và tests trên Dev

- Thêm enum mới.
- Giữ profile cũ đọc được trong giai đoạn migration.
- Chặn client tự nâng quyền.
- Thêm Rules unit tests trước deploy.

### Bước 3: migration backend idempotent

Với từng profile cũ:

- thêm field mặc định còn thiếu;
- không đổi role/status hiện tại;
- bootstrap Admin nhận `accountType: staff`, title mặc định nếu Admin xác nhận;
- ghi `schemaVersion: 2`;
- lưu báo cáo số profile đã đổi/bỏ qua/lỗi.

### Bước 4: bật `member` thật

- Cập nhật access policy, UI, Admin và Rules.
- Member mặc định được lưu dữ liệu cá nhân và gửi submission.
- Bỏ nhãn “Chưa cấu hình quyền”.
- Preview vẫn không thay role thật.

### Bước 5: chuyển thao tác Admin qua backend

- Tạo callable/HTTP Cloud Function cho thay role/status/type/title/grant.
- Backend xác thực Admin, validate payload, cập nhật transaction/batch và ghi audit.
- Thu hồi quyền update trực tiếp từ frontend.

### Rollback

- Feature flag ẩn Admin mới.
- Client cũ bỏ qua field mới.
- Không xóa field khi rollback.
- Grant có thể chuyển toàn bộ sang `revoked`; không xóa lịch sử.
- Rules rollback phải giữ khả năng đọc profile schema v2.

---

## 11. Kế hoạch triển khai

### Giai đoạn A — mô hình và Rules

1. Viết test RED cho enum `member`, `suspended` và field mới.
2. Cập nhật `src/modules/access-policy.js`.
3. Cập nhật `firestore.rules`.
4. Thêm Rules Emulator tests cho năm vai trò và bốn trạng thái.
5. Kiểm tra bootstrap recovery và immutable fields.
6. Deploy Rules lên Dev, đọc lại ruleset.

### Giai đoạn B — Admin tài khoản

1. Tách `admin-users.js` thành dashboard, list và detail module.
2. Thêm thống kê và bộ lọc.
3. Thêm màn chi tiết account.
4. Thêm modal thay role/status/type/title có lý do.
5. Thêm grant UI theo scope.
6. Kiểm tra desktop/mobile và accessibility.

### Giai đoạn C — backend audit

1. Nâng riêng project Dev lên Blaze sau một xác nhận có hiệu ứng phụ riêng.
2. Tạo budget/cảnh báo/spend cap và xác minh trước khi deploy Function.
3. Thêm Cloud Functions tối thiểu cho user mutation và grants với `minInstances: 0`, `maxInstances: 1`.
4. Ghi audit cùng thao tác quản trị.
5. Chặn client ghi audit.
6. Thêm rate limit, retry hữu hạn và idempotency bằng `requestId`.
7. Thêm recursion guard, batch limit, kill switch và monitoring.
8. Test denied/failed/success, request lặp và trigger không tự gọi vòng.

### Giai đoạn D — usage

1. Thêm `userUsage` snapshot.
2. Viết aggregator idempotent.
3. Hiển thị document count và byte ước tính.
4. Tách rõ Firebase data và Drive links.
5. Kiểm tra số liệu mẫu bằng cách đếm độc lập.

---

## 12. Test cases bắt buộc

### Profile và trạng thái

- User mới chỉ tạo được `user/pending/personal`.
- Pending/suspended/disabled không đọc hoặc ghi private data.
- Active User/Member/Mod/Admin ghi được dữ liệu riêng của chính mình.
- Không tài khoản nào sửa UID/email/createdAt.

### Role

- Guest không có write.
- User không gửi submission nếu không có grant.
- User có `contribute_resources` gửi được submission đúng scope.
- Member gửi được submission nhưng không tự approve.
- Mod chỉ duyệt/sửa trong scope còn hiệu lực.
- Mod không sửa ACL hoặc quản lý tài khoản.
- Admin quản lý được tài khoản và grant.

### Bootstrap

- Bootstrap Admin không tự demote/suspend/disable.
- Recovery chỉ phục hồi `admin/active` cho đúng UID/email.
- Không tài khoản khác dùng recovery.

### Audit

- Client không create/update/delete audit log quản trị.
- Mỗi thay đổi quyền thành công có đúng một audit event.
- Thao tác thất bại không để profile và audit lệch nhau.
- Audit không chứa token, verification code hoặc nội dung riêng tư.

### Usage

- User chỉ đọc usage của mình.
- Admin đọc/list toàn bộ.
- Client không sửa usage.
- Tổng byte/document khớp phép kiểm đếm độc lập trong fixture.
- Drive URL không bị tính thành dung lượng file Drive.
- Scheduled aggregator không chạy song song hoặc lặp vô hạn.

---

## 13. Tiêu chí PASS trước khi deploy Dev

- Ma trận quyền có test tương ứng.
- Rules Emulator phủ allow và deny cho mọi role/status chính.
- Không còn `member` chỉ tồn tại ở UI preview.
- Admin mutation không update trực tiếp từ client khi audit bất biến được bật.
- Bootstrap Admin không thể bị lockout.
- Profile cũ vẫn đọc được và migration chạy lặp không đổi kết quả.
- Không có secret, token, service account hoặc credential trong source/build.
- Budget/cảnh báo/spend cap, `maxInstances`, rate limit, idempotency và kill switch đã được xác minh trên Dev.
- `npm test`, Rules tests, Production build, Dev build, audit và `git diff --check` đều PASS.

## 14. Tiêu chí PASS trước Production

- Local PASS.
- Dev Rules, Hosting, Auth và Firestore read-back PASS.
- Kiểm thử bằng tài khoản thật: Admin, Mod, Member, User, pending, suspended, disabled và Guest.
- Hai phiên trình duyệt độc lập xác nhận quyền không chỉ bị ẩn ở UI mà bị Rules từ chối.
- Audit và usage được đọc lại từ đúng project Dev.
- Anh xác nhận riêng bằng câu “Phát hành chính thức”.

---

## 15. Quyết định đã chốt

| Nội dung | Quyết định |
|---|---|
| Backend quản trị | Blaze + Cloud Functions; chỉ nâng Dev sau xác nhận riêng |
| Kiểm soát chi phí | Budget thấp nhất Console chấp nhận, cảnh báo sớm, spend cap nếu hỗ trợ, `minInstances: 0`, `maxInstances: 1`, rate limit, idempotency, retry hữu hạn, recursion guard, batch limit, kill switch và monitoring |
| User đóng góp | Mặc định không; chỉ khi có grant `contribute_resources` |
| Member đóng góp | Được gửi tài liệu chờ duyệt |
| Quyền Mod | Sửa link và metadata trong scope; chưa sửa hồ sơ giảng viên |
| Guest | Thấy đủ 4 biểu tượng, không mở được tài nguyên nào của giảng viên (cập nhật 15/10/2026) |
| User trong Thư viện | Chỉ mở Drive; Audio/Docs/Anki chỉ dành cho Member/Mod/Admin (cập nhật 15/10/2026) |
| Retention | Audit quản trị giữ lâu dài; activity chi tiết 90 ngày; số liệu tổng hợp giữ lâu dài |
| Chức danh | Preset + tùy chỉnh; lưu `titleCode` và `title` |

Mọi thay đổi các quyết định này phải cập nhật lại Rules matrix và test cases trước khi sửa runtime.
