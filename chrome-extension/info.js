// Thông tin tiện ích (menu › Thông tin). Mỗi lần sửa tiện ích: tăng "version" trong manifest.json và thêm một mục lên đầu.
export const AUTHOR = { name: 'Trần Thanh Hoàng', note: 'Hồng Bàng · K25-KP2', web: 'https://thanhhoang.web.app' };
export const EXT_CHANGELOG = [
  {
    version: '1.6.0',
    date: '2026-12-25',
    changes: ['Quét ĐRL chỉ chạy khi app MyHome yêu cầu (nút Cập nhật ở Phòng khách › Sự kiện): app gửi danh sách CLB và các bài đã có trong sổ DiemRenLuyen.json. Bỏ mục "Lấy bài viết mới" và quét tay (cài đặt số bài, tốc độ, ô tick, Quét lại, Xuất).', 'Tiện ích không đọc Google Sheet và không tự nhớ bài nữa (dọn dữ liệu cũ khi mở trang quét).', 'Quét xong luôn lưu file vào Tải về (kể cả 0 bài mới) để app biết lần quét đã xong.']
  },
  {
    version: '1.5.1',
    date: '2026-12-25',
    changes: ['Cửa sổ quét ĐRL rộng 400px (gấp đôi, dễ nhìn hơn).', 'Đã quét kiểu "Tới 2 bài cũ" rồi chọn N bài trên cùng trang thì lần quét sau theo đúng N bài (trước vẫn bị giữ kiểu Tới 2 bài cũ).', 'Cập nhật TKB là cách duy nhất lấy lịch HIU: bỏ nút "Tải file lịch" khi My Home chưa nhận được lịch, lỗi thì báo bấm lại Cập nhật TKB.']
  },
  {
    version: '1.5.0',
    date: '2026-12-23',
    changes: ['Quét ĐRL chạy phía sau: cửa sổ quét không giành chuột, bàn phím, không tự nhảy lên trên nữa. Cần mở Cốc Cốc bằng biểu tượng "Cốc Cốc (quét ĐRL)" (app MyHome tự mở kiểu đó) thì cửa sổ bị che vẫn quét được; đừng thu nhỏ cửa sổ quét xuống Dock.', 'Cửa sổ quét sát lề trái, bề ngang 200px, không thanh tab (cửa sổ thường của Cốc Cốc không hẹp được dưới ~880px).', 'Số bài mỗi CLB mặc định "Tới 2 bài cũ": quét tới khi gặp 2 bài cũ liên tiếp, tối đa 20 bài. Tiện ích tự nhớ bài mới nhất của từng CLB sau mỗi lần quét (lần đầu mỗi CLB quét 20 bài).', 'Quét xong (hoặc dừng) tự lưu file vào Tải về và hiện thông báo của máy.']
  },
  {
    version: '1.3.0',
    date: '2026-12-11',
    changes: ['Bấm "Lấy bài viết mới" là vào thẳng trung tâm điều khiển.', 'Nghỉ giữa 2 lần cuộn trang cũng ngẫu nhiên trong khoảng từ… đến… giây.', 'Ba nút: Quét (theo cài đặt), Quét lại (chỉ các CLB báo lỗi), Xuất (file JSON cho app MyHome xử lý). Bỏ xuất Excel.', 'Kết quả quét gần nhất được giữ lại, mở lại trang vẫn còn.', 'Thêm dòng Tốc độ delay: Cẩn thận (cuộn 2–4 giây, đổi trang 8–15 giây) · An toàn (1–2,5 / 3–8 giây, mặc định) · Tốc độ (0,5–1 / 0–2 giây). Mặc định quét 5 bài mỗi CLB.', 'Danh sách CLB có cột Quét (ô tick, có ô chọn tất cả): chỉ quét các CLB được tick, thời gian ước tính tính theo số CLB đã tick.', 'Danh sách CLB: trạng thái Sẵn sàng · Đang quét · Đã xong (hoặc Lỗi), thêm cột Số bài và cột ĐRL (số bài có key ĐRL).', 'Tên file xuất theo thứ, giờ, ngày: drl-thu6-14h30-11.12.2026.json.', 'Quét xong tự xuất file JSON. App MyHome bấm Cập nhật mở trang này và tự quét tất cả CLB (5 bài · An toàn).', 'Cửa sổ quét hiện sát lề trái, hẹp, cao hết màn hình (Facebook chỉ tải bài khi trang đang hiện). Trang chỉ ra 1 bài thì tự tải lại 1 lần; bị che thì báo đúng lý do, không báo nhầm Facebook hạn chế.']
  },
  {
    version: '1.2.0',
    date: '2026-12-11',
    changes: ['Thêm thẻ "Lấy bài viết mới" › "Danh sách CLB": mở trung tâm điều khiển quét bài Facebook của các CLB. Chọn số bài mỗi CLB (2, 5, 10 hoặc tự nhập), thời gian nghỉ giữa 2 lần cuộn và giữa 2 trang (có thời gian ước tính), bấm Quét. Xong tự xuất file JSON hoặc Excel vào thư mục Tải về để app MyHome xử lý.']
  },
  {
    version: '1.1.0',
    date: '2026-12-11',
    changes: ['Quét sự kiện ĐRL: bấm Cập nhật ở Phòng khách (thanhhoang.web.app, tài khoản Admin) thì tiện ích mở Facebook trong một cửa sổ riêng, đọc bài của từng CLB bằng đăng nhập Facebook thật của trình duyệt.']
  },
  {
    version: '1.0.1',
    date: '2026-11-10',
    changes: ['Sửa Gemini không tự gửi: gõ chữ kiểu Gemini nhận được, chỉ bấm nút Gửi nằm cạnh ô chat (không nhầm nút "Gửi ý kiến phản hồi").']
  },
  {
    version: '1.0.0',
    date: '2026-11-10',
    changes: [
      'Hỏi AI từ Phòng học: mở Gemini, Claude, Perplexity, DeepSeek, ChatGPT, Grok trong một cửa sổ Chrome riêng, tự dán và gửi.',
      'Cập nhật TKB: đọc lịch student.hiu.vn và gửi về My Home (thay nút dấu trang).',
      'Sửa prompt hỏi AI ngay trong tiện ích; web và app Mac MyHome đều lấy prompt từ đây.',
      'Biểu tượng chữ H giống app MyHome.'
    ]
  }
];
