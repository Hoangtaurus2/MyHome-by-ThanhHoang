import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  canOpenLibraryLink,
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
// User: chỉ mở link Slide và học Anki ở Phòng học; còn lại báo chỉ dành cho Member. Guest bấm gì cũng báo.
for (const resource of ['slide', 'anki']) assert.equal(canUseLibraryResource('user', resource), true, `user ${resource}`);
for (const resource of ['sources', 'photo', 'audio', 'docs']) assert.equal(canUseLibraryResource('user', resource), false, `user ${resource}`);
assert.equal(canOpenLibraryLink('user', 'slide'), true);
for (const resource of ['sources', 'photo', 'audio', 'docs', 'anki']) assert.equal(canOpenLibraryLink('user', resource), false, `user link ${resource}`);
for (const resource of ['slide', 'photo', 'sources']) assert.equal(canOpenLibraryLink('guest', resource), false);
for (const resource of ['slide', 'photo', 'sources', 'anki']) assert.equal(canOpenLibraryLink('member', resource), true);
assert.equal(resourceDeniedMessage('guest'), 'Chỉ dành cho Member.');
const librarySource = readFileSync(new URL('../src/modules/library.js', import.meta.url), 'utf8');
assert.match(librarySource, /document\.addEventListener\('click', guardGuest, true\)/, 'Guest bấm link nào trong Thư viện cũng bị chặn');
assert.equal(resourceDeniedMessage('user'), 'Tài nguyên này chỉ dành cho tài khoản Member.');

// Thư viện hiển thị nút bị khóa + thông báo khi bấm
const library = readFileSync(new URL('../src/modules/library.js', import.meta.url), 'utf8');
assert.match(library, /canUseLibraryResource\(role, resource\)/);
assert.match(library, /data-resource-denied/);
assert.match(library, /resourceDeniedMessage\(/);
assert.match(library, /canOpenLibraryLink\(role, resource\)/);
assert.doesNotMatch(library, /onTrialLink/);

// Database: Audio/Docs/Anki nằm ở shared/libraryMember, tài khoản active đọc được (Guest thì không)
const cloud = readFileSync(new URL('../src/modules/cloud-store.js', import.meta.url), 'utf8');
assert.match(cloud, /const memberLibraryRef = \(\) => doc\(db, 'shared', 'libraryMember'\)/);
assert.match(cloud, /splitLibraryLinks/);
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
assert.match(rules, /match \/shared\/libraryMember \{\s*allow read: if classAccess\(\);\s*allow write: if isAdmin\(\);/s);

console.log('PASS library resource access');

const { sessionResourceKey, SESSION_RESOURCES, isMemberResourceKey: isMember } = await import('../src/modules/library-resource-access.js');
assert.deepEqual(SESSION_RESOURCES, ['slide', 'photo', 'audio', 'docs', 'anki']);
const sessionKey = sessionResourceKey('rh3002', 'gv-1', { date: '2026-09-22', start: '07:30' }, 'audio');
assert.equal(sessionKey, 'course:rh3002:lecturer:gv-1:session:20260922-0730:resource:audio');
assert.equal(isMember(sessionKey), true, 'Audio của buổi học chỉ dành cho Member trở lên');
assert.equal(isMember(sessionResourceKey('rh3002', 'gv-1', { date: '2026-09-22', start: '07:30' }, 'slide')), false);
assert.equal(isPublicDriveLinkKey(sessionKey), false);
console.log('PASS session resource links');

{
  const { sessionResourceKey, lessonSlug, isMemberResourceKey, splitLibraryLinks } = await import('../src/modules/library-resource-access.js');
  const item = { date: '2026-10-23', start: '07:30' };
  // Bài đầu tiên giữ đúng khoá cũ để link đã có không mất.
  assert.equal(sessionResourceKey('gpcn', 'gv1', item, 'slide'), 'course:gpcn:lecturer:gv1:session:20261023-0730:resource:slide');
  assert.equal(sessionResourceKey('gpcn', 'gv1', item, 'slide', 0), 'course:gpcn:lecturer:gv1:session:20261023-0730:resource:slide');
  assert.equal(sessionResourceKey('gpcn', 'gv1', item, 'audio', 1), 'course:gpcn:lecturer:gv1:session:20261023-0730:lesson:2:resource:audio');
  assert.equal(lessonSlug(item), '20261023-0730');
  assert.equal(lessonSlug(item, 2), '20261023-0730-b3');
  // Phân quyền Audio/Docs/Anki không đổi với bài thứ 2 trở đi.
  assert.equal(isMemberResourceKey(sessionResourceKey('gpcn', 'gv1', item, 'docs', 1)), true);
  assert.equal(isMemberResourceKey(sessionResourceKey('gpcn', 'gv1', item, 'slide', 1)), false);
  const split = splitLibraryLinks({ [sessionResourceKey('c', 'g', item, 'audio', 2)]: 'a', [sessionResourceKey('c', 'g', item, 'photo', 2)]: 'p' });
  assert.equal(Object.keys(split.memberLinks).length, 1);
  assert.equal(Object.keys(split.privateLinks).length, 1);
  console.log('PASS resource keys per lesson');
}
