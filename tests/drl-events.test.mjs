import assert from 'node:assert/strict';
import { DRL_CSV_URL, drlEventDays, drlEventsOn, groupEvents, isoFromVnDate, parseCsv, parseDrlCsv, pointsLabel, shortTitle, similarTitle, upcomingDrlEvents, loadDrlEvents, drlNeedsReload } from '../src/modules/drl-events.js';

// CSV đúng chuẩn: dấu phẩy, xuống dòng, ngoặc kép trong ô.
assert.deepEqual(parseCsv('a,b\n"x, y","dòng 1\ndòng 2"\n"nói ""chào""",\r\n'), [['a', 'b'], ['x, y', 'dòng 1\ndòng 2'], ['nói "chào"', '']]);
assert.equal(isoFromVnDate('13/12/2026'), '2026-12-13');
assert.equal(isoFromVnDate('5/1/2027'), '2027-01-05');
assert.equal(isoFromVnDate(''), '');

// Tên ngắn: dòng đầu có chữ, bỏ emoji và phần trong ngoặc.
assert.equal(shortTitle('[HỖ TRỢ TRUYỀN THÔNG]\n💜 CHẠM 2026 – LIGHTING HEARTS | MUA MỘT CHIẾC VÉ'), 'CHẠM 2026 – LIGHTING HEARTS');
assert.equal(shortTitle('🌱🌱|CHAI NHỰA TÁI SINH - HÀNH TRÌNH TIẾP NỐI || CHIẾN DỊCH THU GOM'), 'CHAI NHỰA TÁI SINH - HÀNH TRÌNH TIẾP NỐI');
assert.equal(shortTitle('🔥 Đếm ngược đến Đêm chung kết Business Fitness Star (BFS 2026)\nChi tiết…'), 'Đếm ngược đến Đêm chung kết Business Fitness Star');
assert.deepEqual(pointsLabel('3'), { text: '+3', negative: false });
assert.deepEqual(pointsLabel('-5'), { text: '-5', negative: true });
assert.deepEqual(pointsLabel(''), { text: '', negative: false });
assert.ok(similarTitle('CHẠM 2026 – LIGHTING HEARTS', 'Chạm 2026 - Lighting Hearts | đêm nhạc'));
assert.ok(!similarTitle('CHẠM 2026 – LIGHTING HEARTS', 'Business Fitness Star'));

const csv = [
  'Ngày quét,CLB,Link bài,Ngày đăng,Nội dung,Số điểm,Tiêu chí,Bắt đầu,Kết thúc,Học kì',
  '03/12/2026,Đoàn Thanh niên - Hội Sinh viên HIU,https://fb.com/youth/1,01/12/2026,"[HỖ TRỢ TRUYỀN THÔNG]\n💜 CHẠM 2026 – LIGHTING HEARTS | MUA MỘT CHIẾC VÉ, LAN TOẢ YÊU THƯƠNG",3,TC3,13/12/2026,13/12/2026,HKII',
  '03/12/2026,CLB Truyền thông,https://fb.com/media/2,02/12/2026,"💜 Chạm 2026 - Lighting Hearts\nCùng mua vé nhé",3,TC3,13/12/2026,13/12/2026,HKII',
  '03/12/2026,CLB Tình nguyện,https://fb.com/vol/3,03/12/2026,"CHẠM 2026 LIGHTING HEARTS ✨",3,TC3,13/12/2026,13/12/2026,HKII',
  '03/12/2026,HIU - Đại học Quốc tế Hồng Bàng,https://fb.com/hiu/4,03/12/2026,"🔥 Đêm chung kết Business Fitness Star",3,TC3,05/12/2026,05/12/2026,HKI',
  '03/12/2026,Phòng CTSV,https://fb.com/ctsv/5,02/12/2026,"Nộp giấy khám sức khoẻ trước 31/12, không nộp bị trừ điểm",-5,TC2,01/12/2026,31/12/2026,HKI',
  '03/12/2026,Đoàn Thanh niên - Hội Sinh viên HIU,https://fb.com/youth/6,29/11/2026,"🌱🌱|CHAI NHỰA TÁI SINH - HÀNH TRÌNH TIẾP NỐI || CHIẾN DỊCH",1,TC3,02/12/2026,02/12/2026,HKII',
  '03/12/2026,HIU - Đại học Quốc tế Hồng Bàng,https://fb.com/hiu/7,01/12/2026,"Sáng tạo nội dung, lan tỏa an toàn số",,,01/12/2026,25/12/2026,HKI'
].join('\n');
const items = parseDrlCsv(csv);
assert.equal(items.length, 7);
assert.equal(items[0].start, '2026-12-13');
assert.equal(items[0].club, 'Đoàn Thanh niên - Hội Sinh viên HIU');
assert.ok(items[0].content.includes('\n'));

const today = '2026-12-04';
const list = upcomingDrlEvents(items, today);
// Đang diễn ra (giấy khám sức khoẻ) trước, rồi Business Fitness Star 05/12, rồi CHẠM 13/12; Chai nhựa (đã qua) và bài không có ĐRL bị bỏ.
assert.deepEqual(list.map(item => item.title), ['Nộp giấy khám sức khoẻ trước 31/12, không nộp bị trừ điểm', 'Đêm chung kết Business Fitness Star', 'CHẠM 2026 – LIGHTING HEARTS']);
assert.equal(list[0].ongoing, true);
assert.equal(list[2].others.length, 2);
assert.equal(list[2].link, 'https://fb.com/youth/1');
assert.equal(upcomingDrlEvents(items, today, { onlyDrl: false }).length, 4);

// Ngày có sự kiện: trong khoảng Bắt đầu–Kết thúc.
const days = drlEventDays(items);
assert.ok(days.has('2026-12-13') && days.has('2026-12-20') && days.has('2026-12-02'));
assert.ok(!days.has('2027-01-01'));
assert.deepEqual(drlEventsOn(items, '2026-12-13').map(item => [item.title, item.others.length]), [['Nộp giấy khám sức khoẻ trước 31/12, không nộp bị trừ điểm', 0], ['CHẠM 2026 – LIGHTING HEARTS', 2]]);
assert.equal(groupEvents(items).length, 5);

// Sheet chưa chia sẻ: Google trả trang HTML → báo lỗi, không vỡ.
await assert.rejects(loadDrlEvents({ force: true, fetcher: async () => ({ ok: true, text: async () => '<!DOCTYPE html><html>' }) }), /Chưa tải được/);
await assert.rejects(loadDrlEvents({ force: true, fetcher: async () => ({ ok: false, text: async () => '' }) }), /Chưa tải được/);
const loaded = await loadDrlEvents({ force: true, fetcher: async () => ({ ok: true, text: async () => csv }) });
assert.equal(loaded.items.length, 7);
assert.ok(loaded.fetchedAt);

assert.match(DRL_CSV_URL, /tqx=out:csv&headers=1&sheet=/, 'luôn lấy đúng 1 dòng tiêu đề');
// Không tự tải lại theo giờ: chỉ khi chưa có bản lưu hoặc Admin cập nhật sau lần tải đó.
const cache = { items: [], fetchedAt: '2026-12-05T06:00:00.000Z' };
assert.equal(drlNeedsReload(null, ''), true);
assert.equal(drlNeedsReload(cache, ''), false);
assert.equal(drlNeedsReload(cache, '2026-12-05T05:59:00.000Z'), false);
assert.equal(drlNeedsReload(cache, '2026-12-05T06:30:00.000Z'), true);
console.log('drl-events: ok');
