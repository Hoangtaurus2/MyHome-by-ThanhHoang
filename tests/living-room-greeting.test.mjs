import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { formatVietnameseDate, greetingFor, greetingName, timeOfDayGreeting } from '../src/modules/greeting.js';

// Ngày theo lịch thật
assert.equal(formatVietnameseDate(new Date(2026, 9, 15)), 'Thứ Năm, 15 tháng 10');
assert.equal(formatVietnameseDate(new Date(2026, 9, 18)), 'Chủ Nhật, 18 tháng 10');
assert.equal(formatVietnameseDate(new Date(2026, 0, 5)), 'Thứ Hai, 5 tháng 1');
assert.equal(formatVietnameseDate(new Date(2026, 9, 10)), 'Thứ Bảy, 10 tháng 10');

// Buổi theo giờ
const at = hour => new Date(2026, 9, 15, hour, 0);
assert.equal(timeOfDayGreeting(at(4)), 'Chào buổi sáng');
assert.equal(timeOfDayGreeting(at(10)), 'Chào buổi sáng');
assert.equal(timeOfDayGreeting(at(11)), 'Chào buổi trưa');
assert.equal(timeOfDayGreeting(at(13)), 'Chào buổi chiều');
assert.equal(timeOfDayGreeting(at(17)), 'Chào buổi chiều');
assert.equal(timeOfDayGreeting(at(18)), 'Chào buổi tối');
assert.equal(timeOfDayGreeting(at(2)), 'Chào buổi tối');

// Tên theo tài khoản: tài khoản Google → tên gọi (chữ cuối); tài khoản con → tên đầy đủ đã đặt; khách → không tên
assert.equal(greetingName({ name: 'Thanh Hoàng', email: 'your-admin@gmail.com', role: 'admin' }), 'Hoàng');
assert.equal(greetingName({ name: 'Giảng Viên Nhật', email: 'a@b.c', role: 'user' }), 'Nhật');
assert.equal(greetingName({ name: 'Mod thử nghiệm', email: '', isManaged: true, role: 'mod' }), 'Mod thử nghiệm');
assert.equal(greetingName({ name: 'Khách', email: '', role: 'guest' }), '');
assert.equal(greetingName(null), '');
assert.equal(greetingFor({ name: 'Thanh Hoàng', email: 'x@y.z', role: 'admin' }, at(9)), 'Chào buổi sáng, Hoàng.');
assert.equal(greetingFor({ name: 'Khách', role: 'guest' }, at(20)), 'Chào buổi tối.');

// Phòng khách dùng dữ liệu thật, không còn chuỗi cố định
const livingRoom = readFileSync(new URL('../src/modules/living-room.js', import.meta.url), 'utf8');
assert.doesNotMatch(livingRoom, /homeData\.(greeting|dateLabel)/);
assert.doesNotMatch(livingRoom, /10 tháng 10/);
assert.match(livingRoom, /export function renderLivingRoom\(account/);
assert.match(livingRoom, /greetingFor\(account, now\)/);
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
assert.match(main, /route\.render\(viewingAccount\)/);

// Menu tài khoản giữ trạng thái mở + thông báo khi danh sách tài khoản con cập nhật
assert.match(main, /let accountMenuOpen = false/);
assert.match(main, /let managedNotice = ''/);
assert.match(main, /popover\.hidden = !accountMenuOpen/);

console.log('PASS living room greeting and account menu state');

{
  const { givenName, greetingName } = await import('../src/modules/greeting.js');
  const { accountInitial, testAccountName } = await import('../src/modules/account-display.js');
  const root = { role: 'admin', name: 'Trần Thanh Hoàng (Taurus)', email: 'a@b.c' };
  assert.equal(givenName('Trần Thanh Hoàng (Taurus)'), 'Hoàng');
  assert.equal(givenName('Thanh Hoàng'), 'Hoàng');
  assert.equal(givenName('Nguyễn Văn A - Lớp YK1'), 'A');
  assert.equal(givenName('(Taurus)'), '');
  assert.equal(greetingName(root), 'Hoàng');
  assert.equal(accountInitial(root), 'H');
  assert.equal(testAccountName(root, 'mod'), 'Hoàng Mod');
  console.log('PASS given name ignores nicknames');
}
