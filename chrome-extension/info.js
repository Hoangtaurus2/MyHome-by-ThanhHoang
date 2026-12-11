// Thông tin tiện ích (menu › Thông tin). Mỗi lần sửa tiện ích: tăng "version" trong manifest.json và thêm một mục lên đầu.
export const AUTHOR = { name: 'Trần Thanh Hoàng', note: 'Hồng Bàng · K25-KP2', web: 'https://thanhhoang.web.app' };
export const EXT_CHANGELOG = [
  {
    version: '1.3.0',
    date: '2026-12-11',
    changes: ['Bấm "Lấy bài viết mới" là vào thẳng trung tâm điều khiển.', 'Nghỉ giữa 2 lần cuộn trang cũng ngẫu nhiên trong khoảng từ… đến… giây.', 'Bốn nút: Quét (theo cài đặt), Quét lại (chỉ các CLB báo lỗi), Xuất (file JSON cho app MyHome), Nhập sheet (mở web MyHome, ghi bài mới vào trang của từng CLB, bỏ bài đã có). Bỏ xuất Excel.', 'Kết quả quét gần nhất được giữ lại, mở lại trang vẫn còn.']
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
