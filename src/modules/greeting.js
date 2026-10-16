// Lời chào và ngày tháng cho Phòng khách, lấy theo giờ máy và tài khoản đang dùng.
const WEEKDAYS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

export function formatVietnameseDate(date = new Date()) {
  return `${WEEKDAYS[date.getDay()]}, ${date.getDate()} tháng ${date.getMonth() + 1}`;
}

// "Thứ Tư, 14 tháng 10, năm 2026"
export function formatFullVietnameseDate(date = new Date()) {
  return `${formatVietnameseDate(date)}, năm ${date.getFullYear()}`;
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
  return givenName(name) || name;
}

// Tên gọi từ họ tên đầy đủ: bỏ biệt danh trong ngoặc / sau dấu gạch, lấy chữ cuối có chữ cái.
// "Trần Thanh Hoàng (Taurus)" → "Hoàng".
export function givenName(fullName) {
  const cleaned = String(fullName || '')
    .replace(/\([^)]*\)|\[[^\]]*\]|\{[^}]*\}/g, ' ')
    .split(/\s[-–—|·]\s|[,|]/)[0];
  const words = cleaned.split(/\s+/).map(word => word.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '')).filter(word => /\p{L}/u.test(word));
  return words.at(-1) || '';
}

export function greetingFor(account, date = new Date()) {
  const name = greetingName(account);
  return `${timeOfDayGreeting(date)}${name ? `, ${name}` : ''}.`;
}
