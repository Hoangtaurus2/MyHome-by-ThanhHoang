import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  canUseLibraryResource,
  filterPublicDriveLinks,
  isPublicDriveLinkKey,
  resourceDeniedMessage,
  splitLibraryLinks,
  visibleLibraryResources
} from '../src/modules/library-resource-access.js';

const links = {
  'root:library': 'https://drive.google.com/drive/folders/root',
  'course:rh3002': 'https://drive.google.com/drive/folders/legacy-course',
  'course:rh3002:lecturer:gv-1': 'https://drive.google.com/drive/folders/legacy-lecturer',
  'course:rh3002:lecturer:gv-1:resource:sources': 'https://drive.google.com/drive/folders/sources',
  'course:rh3002:lecturer:gv-1:resource:audio': 'https://drive.google.com/drive/folders/audio',
  'course:rh3002:lecturer:gv-1:resource:docs': 'https://drive.google.com/drive/folders/docs',
  'course:rh3002:lecturer:gv-1:resource:anki': 'https://drive.google.com/drive/folders/anki'
};

// Guest: không đọc được link tài nguyên nào của giảng viên (chỉ còn link thư mục chung/học phần).
assert.equal(isPublicDriveLinkKey('root:library'), true);
assert.equal(isPublicDriveLinkKey('course:rh3002'), true);
for (const key of Object.keys(links).filter(key => key.includes(':lecturer:'))) assert.equal(isPublicDriveLinkKey(key), false, key);
assert.deepEqual(Object.keys(filterPublicDriveLinks(links)).sort(), ['course:rh3002', 'root:library']);

// User đọc phần "private" (không có Audio/Docs/Anki); Member+ đọc thêm phần "member".
const { privateLinks, memberLinks } = splitLibraryLinks(links);
assert.deepEqual(Object.keys(privateLinks).sort(), [
  'course:rh3002',
  'course:rh3002:lecturer:gv-1',
  'course:rh3002:lecturer:gv-1:resource:sources',
  'root:library'
]);
assert.deepEqual(Object.keys(memberLinks).sort(), [
  'course:rh3002:lecturer:gv-1:resource:anki',
  'course:rh3002:lecturer:gv-1:resource:audio',
  'course:rh3002:lecturer:gv-1:resource:docs'
]);

// Mọi loại tài khoản đều thấy đủ 4 biểu tượng
for (const role of ['guest', 'user', 'member', 'mod', 'admin']) {
  assert.deepEqual(visibleLibraryResources(role), ['sources', 'audio', 'docs', 'anki']);
}
// Quyền dùng
for (const resource of ['sources', 'audio', 'docs', 'anki']) {
  assert.equal(canUseLibraryResource('guest', resource), false, `guest ${resource}`);
  for (const role of ['member', 'mod', 'admin']) assert.equal(canUseLibraryResource(role, resource), true, `${role} ${resource}`);
}
assert.equal(canUseLibraryResource('user', 'sources'), true);
for (const resource of ['slide', 'photo']) assert.equal(canUseLibraryResource('user', resource), true, `user ${resource}`);
for (const resource of ['audio', 'docs', 'anki']) assert.equal(canUseLibraryResource('user', resource), false, `user ${resource}`);
assert.equal(resourceDeniedMessage('guest'), 'Tài nguyên này chỉ hỗ trợ cho Member');
assert.equal(resourceDeniedMessage('user'), 'Tài nguyên này chỉ hỗ trợ cho Member');

// Thư viện hiển thị nút bị khóa + thông báo khi bấm
const library = readFileSync(new URL('../src/modules/library.js', import.meta.url), 'utf8');
assert.match(library, /canUseLibraryResource\(role, resource\)/);
assert.match(library, /data-resource-denied/);
assert.match(library, /resourceDeniedMessage\(/);

// Database: Audio/Docs/Anki nằm ở shared/libraryMember, chỉ Member/Mod/Admin đọc được
const cloud = readFileSync(new URL('../src/modules/cloud-store.js', import.meta.url), 'utf8');
assert.match(cloud, /const memberLibraryRef = \(\) => doc\(db, 'shared', 'libraryMember'\)/);
assert.match(cloud, /splitLibraryLinks/);
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
assert.match(rules, /match \/shared\/libraryMember \{\s*allow read: if isActive\(\) && profile\(request\.auth\.uid\)\.data\.role in \['admin', 'mod', 'member'\];\s*allow write: if isAdmin\(\);/s);

console.log('PASS library resource access');

const { sessionResourceKey, SESSION_RESOURCES, isMemberResourceKey: isMember } = await import('../src/modules/library-resource-access.js');
assert.deepEqual(SESSION_RESOURCES, ['slide', 'photo', 'audio', 'docs', 'anki']);
const sessionKey = sessionResourceKey('rh3002', 'gv-1', { date: '2026-09-22', start: '07:30' }, 'audio');
assert.equal(sessionKey, 'course:rh3002:lecturer:gv-1:session:20260922-0730:resource:audio');
assert.equal(isMember(sessionKey), true, 'Audio của buổi học chỉ dành cho Member trở lên');
assert.equal(isMember(sessionResourceKey('rh3002', 'gv-1', { date: '2026-09-22', start: '07:30' }, 'slide')), false);
assert.equal(isPublicDriveLinkKey(sessionKey), false);
console.log('PASS session resource links');
