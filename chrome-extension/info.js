// Thông tin tiện ích (menu › Thông tin). Mỗi lần sửa tiện ích: tăng "version" trong manifest.json và thêm một mục lên đầu.
export const AUTHOR = { name: 'Trần Thanh Hoàng', note: 'Hồng Bàng · K25-KP2', web: 'https://thanhhoang.web.app' };
export const EXT_CHANGELOG = [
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
