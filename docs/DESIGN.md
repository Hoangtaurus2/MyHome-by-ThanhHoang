# DESIGN.md — Phong cách giao diện My Home

File này chốt phong cách đang dùng để mỗi lần thêm tính năng, giao diện mới trông giống phần cũ. **Dùng lại cái đã có trước khi tạo cái mới.** Toàn bộ CSS nằm trong `src/styles.css`.

## 1. Tinh thần chung
- Giấy ấm, mực đậm, nhiều khoảng trắng; trông như sổ tay học tập, không như bảng điều khiển công nghệ.
- Góc bo tròn mềm, viền mảnh, bóng rất nhẹ. Không dùng màu chói, gradient sặc sỡ hay viền đậm.
- Chữ tiếng Việt phải đủ dấu trên cả macOS và Windows.

## 2. Màu (biến trong `:root`)
| Biến | Mã | Dùng cho |
|---|---|---|
| `--paper` | `#f5f1e9` | Nền trang |
| `--paper-2` | `#eee8dc` | Nền phụ, vùng nhấn nhẹ |
| `--white` | `#fffefa` | Nền thẻ, hộp thoại, ô nhập |
| `--ink` | `#252722` | Chữ chính, nút chính (nền đen) |
| `--muted` | `#77776f` | Chữ phụ, nhãn, chú thích |
| `--line` | `rgba(45,45,39,.12)` | Mọi đường viền, đường kẻ |
| `--terracotta` | `#ae6248` | Màu nhấn: tab đang chọn, nút chữ, cảnh báo nhẹ |
| `--sage` | `#6f8069` | Avatar, trạng thái tốt, ô đang chọn |
| `--indigo` | `#667188` | Nhấn phụ |
| `--gold` | `#b28a43` | Nhấn phụ |

**Màu hover chung** (khi rê chuột vào nút): nền `#f6e3da` hoặc `#fbf1ec`, viền `#e6bfae`, chữ `#8d4835`.

**Màu trạng thái**
- Đúng / đã đăng: chữ `#3f7a3a`, nền `#e9f0e4`.
- Có thay đổi / chờ: chữ `#9a7413`, nền `#fbf1d6`.
- Ẩn / lỗi / xoá: chữ `#a2453d`, nền `#f3e4e2`.
- Lịch thi: vàng `#e4b22b`.

**Màu theo loại tài nguyên** (`.session-resource.is-*`, mỗi loại có `--tone` đậm và `--soft` nhạt):
Slide cam `#e8930c` · Photo xanh lá `#2e9d63` · Audio tím `#8a5cf0` · Docs xanh dương `#3c82ee` · Anki hồng `#ec5b84` · Soạn bài xanh rêu `#6b7a52` · Obsidian tím đậm `#7b4fd6` · Drive xanh `#1f8a5b`.
Thêm loại mới thì thêm một dòng `--tone`/`--soft` theo đúng mẫu này, không tô màu trực tiếp.

## 3. Chữ
- `--serif`: **Playfair Display** (nét 600/700), dùng cho tiêu đề `h1`, `h2`, tiêu đề panel, chữ cái avatar. Không đổi sang DM Serif Display (thiếu dấu tiếng Việt).
- `--sans`: **Inter** (400–700), dùng cho mọi chữ còn lại. Nạp từ Google Fonts trong `index.html`.
- Cỡ chữ: nền 14px. Hay dùng nhất 12–13px (nội dung phụ, danh sách), 11px (chú thích, nhãn), 10px chỉ cho huy hiệu. Tiêu đề panel 24px, tiêu đề mục `clamp(28px, 3vw, 40px)`.
- `.eyebrow`: chữ in hoa nhỏ 12px, giãn chữ `.14em`, đậm 700, đặt phía trên tiêu đề.
- Số đếm dùng `font-variant-numeric: tabular-nums` để thẳng cột.

## 4. Kích thước và bo góc
- Nút tròn hẳn (pill): `999px`. Nút icon tròn: 36–40px, `border-radius: 50%`.
- Ô nhập, nút nhỏ, hàng danh sách: `10–12px`.
- Thẻ trong danh sách, khung chọn: `14–18px`.
- Panel lớn (`.panel`, Phòng học): `22px`. Ảnh bìa trang chủ: `28px`. Popover tài khoản: `30px`.
- Chiều cao: nút chính 46px, ô nhập 40px (hộp thoại) hoặc 52px (đăng nhập).
- Trang rộng tối đa `1240px`, lề 24px mỗi bên; trang học thẻ tối đa `760px`.
- Bóng: `--shadow` (rất nhẹ) cho thẻ lớn; hộp nổi dùng `0 20px 60px rgba(40,35,25,.16)`.

## 5. Thành phần có sẵn (dùng lại, đừng viết mới)
| Cần | Dùng |
|---|---|
| Nút chính | `.primary-btn` (nền mực, chữ trắng) |
| Nút phụ | `.outline-btn` (nền trắng, viền mảnh) |
| Nút dạng chữ | `.text-btn` (chữ terracotta) |
| Nút icon | `.icon-btn` |
| Khung nội dung | `.panel` + `.panel-header` + `.panel-kicker` |
| Hộp thoại | `.admin-dialog-backdrop` > `section.admin-dialog` (trên điện thoại tự thành tấm trượt từ dưới lên) |
| Menu chuột phải gọn (vd lệnh bảng Soạn bài) | `.lesson-table-menu` > `.lesson-table-menu-item` (icon + chữ, nền trắng, bo 14px, bóng hộp nổi) |
| Hỏi xác nhận | `askConfirm()` trong `src/modules/ask-confirm.js` — **không dùng `window.confirm`** (app Mac không hiện được) |
| Icon | `icon(name, size)` trong `src/components/icons.js`: nét mảnh 1.7, không tô, kiểu đường viền. Thêm icon mới theo đúng kiểu này |
| Link tài nguyên buổi học | `.session-resource.is-<loại>` |
| Nhãn trạng thái | `.session-plan-status.is-published / is-changed / is-hidden` |

## 6. Chuyển động
- **Hover toàn web: khung phóng 2%, chữ phóng 6%** (anh chốt 2026-12-12, thay cho "phóng cả nút 8%" của 2026-12-10): mọi thứ bấm được (nút, link, tab, ô chọn, `role="button"`, thẻ học phần, ô trắc nghiệm…) khi rê chuột thì khung phóng `scale(var(--hover-frame))` = 1.02, chữ/icon bên trong phóng thêm `scale(var(--hover-text))` = 1.0392 để tổng cộng đúng 6%, trong `.16s`, kèm đổi màu nhẹ như cũ. Quy tắc chung nằm trong `src/styles.css` (khối `:where(button, a[href], …)`), thành phần mới tự có. Chữ trần ngay trong nút được `src/modules/hover-text.js` tự bọc vào `<span class="hz-t">` (không nhận chuột) để phóng được. Chữ/icon đứng một mình không có khung dùng `scale(var(--hover-solo))` = 1.06. Thành phần tự đặt hiệu ứng riêng thì dùng các biến này, không viết số (trừ ô bản đồ học tập `.study-heat-cell` phóng 1.6 để soi ô nhỏ). Chỉ bật khi dùng chuột, tắt khi máy bật giảm chuyển động.
- **Hàng không có khung thì hàng đứng yên, chỉ chữ phóng 6% tại chỗ** (`--hover-solo`): hàng tiêu chí Điểm rèn luyện, hàng bộ thẻ Phòng học (anh thấy cỡ ĐRL rất phù hợp, 2026-12-12). Chữ neo bên trái, chữ căn phải neo bên phải để không chữ nào bị dịch đi.
- Trang mới hiện ra bằng hiệu ứng `page-in` (mờ → rõ, trượt 7px).
- Luôn tắt chuyển động trong `@media (prefers-reduced-motion: reduce)`.
- Viền focus bàn phím: `3px solid rgba(93,110,87,.28)`.

## 7. Màn hình nhỏ
- Mốc chính: `max-width: 640px` (điện thoại) và `760px` (máy tính bảng dọc).
- Trên điện thoại: hộp thoại thành tấm trượt dưới đáy, lưới nhiều cột gộp thành một cột.

## 8. Điều không làm
- Không thêm font, thư viện giao diện (Tailwind, Bootstrap…) hay bộ icon khác.
- Không đặt màu mã cứng khi đã có biến hoặc mẫu tương tự ở trên.
- Không dùng `alert`/`confirm`/`prompt` của trình duyệt.
- Không làm chế độ tối khi anh chưa yêu cầu (hiện app chỉ có giao diện sáng).
