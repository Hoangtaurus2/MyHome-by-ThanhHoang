// Tên giảng viên/tài liệu công khai (libraryPublic) để người ngoài lớp, Guest thấy đúng tên ở Phòng học.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const cloud = readFileSync(new URL('../src/modules/cloud-store.js', import.meta.url), 'utf8');
const source = cloud.match(/export const publicLecturerNames = [\s\S]*?\]\)\);\n/)[0].replace('export ', '');
const publicLecturerNames = new Function(`${source}; return publicLecturerNames;`)();
const names = publicLecturerNames({
  rh2019: {
    'rh2019-5-gv-custom-1': { id: 'rh2019-5-gv-custom-1', name: 'Tài liệu: Chuẩn đoán hình ảnh (2026)', phone: '0900', email: 'a@b.c', custom: true },
    gv1: { id: 'gv1', name: 'ThS. A', phone: '0911' },
    empty: { id: 'empty', phone: '0922' }
  }
});
assert.deepEqual(names, { rh2019: {
  'rh2019-5-gv-custom-1': { id: 'rh2019-5-gv-custom-1', name: 'Tài liệu: Chuẩn đoán hình ảnh (2026)', custom: true },
  gv1: { id: 'gv1', name: 'ThS. A' }
} }, 'Chỉ giữ tên, bỏ số điện thoại và email');
assert.match(cloud, /lecturerProfiles: publicLecturerNames\(value\.lecturerProfiles\)/, 'libraryPublic có tên giảng viên');
assert.match(cloud, /const MIGRATION_VERSION = 5;/, 'Admin mở Thư viện thì ghi lại libraryPublic');
assert.match(cloud, /if \(guest\) return listenDoc\(publicLibraryRef\(\)/, 'Guest đọc tên trong libraryPublic');
assert.match(cloud, /error\?\.code !== 'permission-denied'/, 'Người ngoài lớp bị chặn libraryPrivate thì chuyển sang libraryPublic');
const study = readFileSync(new URL('../src/modules/study-room.js', import.meta.url), 'utf8');
assert.match(study, /\{ guest: role === 'guest' \}/);
assert.doesNotMatch(study, /if \(role !== 'guest'\) import\('\.\/cloud-store\.js'\)/, 'Guest cũng nhận tên giảng viên');
console.log('lecturer-public-names: ok');
