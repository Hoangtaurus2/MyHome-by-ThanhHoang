// Mức đọc sách ghi vào phiên đăng nhập (custom claim "bk", 0.7.59): luật Storage xem bk thay vì tra hồ sơ users/{uid}
// → mở hình/chương sách không tốn lượt đọc Firestore. Hồ sơ vẫn là gốc: luật còn dự phòng tra hồ sơ khi bk không cho phép.
//   'member' = Admin/Mod/Member đang hoạt động, 'user' = User đang hoạt động, không có bk = khách / chờ duyệt / bị khoá.
export function bookLevel(profile) {
  if (profile?.status !== 'active') return null;
  if (['admin', 'mod', 'member'].includes(profile.role)) return 'member';
  return profile.role === 'user' ? 'user' : null;
}

// Claim mới: giữ các claim khác, chỉ đổi bk. Trả về null nếu không cần ghi.
export function nextClaims(current = {}, profile) {
  const level = bookLevel(profile);
  if ((current.bk ?? null) === level) return null;
  const next = { ...current };
  if (level) next.bk = level; else delete next.bk;
  return next;
}
