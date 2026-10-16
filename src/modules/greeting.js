// Lời chào và ngày tháng cho Phòng khách, lấy theo giờ máy và tài khoản đang dùng.
const WEEKDAYS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

export function formatVietnameseDate(date = new Date()) {
  return `${WEEKDAYS[date.getDay()]}, ${date.getDate()} tháng ${date.getMonth() + 1}`;
}

export function formatShortVietnameseDate(date = new Date()) {
  return `${date.getDate()} tháng ${date.getMonth() + 1}`;
}

export function timeOfDayGreeting(date = new Date()) {
  const hour = date.getHours();
  if (hour >= 4 && hour < 11) return 'Chào buổi sáng';
  if (hour >= 11 && hour < 13) return 'Chào buổi trưa';
  if (hour >= 13 && hour < 18) return 'Chào buổi chiều';
  return 'Chào buổi tối';
}

// Tài khoản Google: gọi bằng tên (chữ cuối của họ tên). Tài khoản con: dùng đúng tên đã đặt. Khách: không gọi tên.
export function greetingName(account) {
  if (!account || account.role === 'guest') return '';
  const name = String(account.name || '').trim();
  if (!name) return '';
  if (account.isManaged || !account.email) return name;
  return name.split(/\s+/).at(-1);
}

export function greetingFor(account, date = new Date()) {
  const name = greetingName(account);
  return `${timeOfDayGreeting(date)}${name ? `, ${name}` : ''}.`;
}
