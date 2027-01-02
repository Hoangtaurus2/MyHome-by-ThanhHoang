import assert from 'node:assert/strict';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment
} from '@firebase/rules-unit-testing';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  Timestamp,
  setDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  where,
  writeBatch
} from 'firebase/firestore';

const projectId = process.env.GCLOUD_PROJECT || 'demo-my-home-local';
const [host = '127.0.0.1', port = '8080'] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
const env = await initializeTestEnvironment({ projectId, firestore: { host, port: Number(port) } });

const auth = (uid, email = `${uid}@example.com`) => env.authenticatedContext(uid, {
  email,
  email_verified: true,
  firebase: { sign_in_provider: 'google.com' }
}).firestore();
const guest = () => env.unauthenticatedContext().firestore();
const stamp = new Date('2026-10-14T00:00:00Z');

function profile(uid, role = 'user', status = 'active', email = `${uid}@example.com`, managed = {}) {
  return {
    uid, email, displayName: uid, photoURL: '', role, status,
    accountType: role === 'admin' || role === 'mod' ? 'staff' : 'personal',
    titleCode: role === 'admin' ? 'administrator' : role === 'mod' ? 'moderator' : 'student',
    title: role, createdAt: stamp, updatedAt: stamp, approvedAt: stamp,
    approvedBy: 'seed', lastLoginAt: null, lastActiveAt: null,
    isManaged: managed.isManaged === true,
    parentUid: managed.parentUid || null,
    rootUid: managed.rootUid || uid,
    depth: Number(managed.depth || 0),
    ancestorUids: managed.ancestorUids || [],
    createdBy: managed.createdBy || null,
    schemaVersion: managed.isManaged ? 3 : 2
  };
}

function submission(ownerUid, scope = {}) {
  return {
    ownerUid,
    resourceType: 'sources',
    semesterId: scope.semesterId || 'hk4',
    courseId: scope.courseId || 'rh3002',
    lecturerId: scope.lecturerId || 'rh3002-gv-1',
    url: 'https://drive.google.com/file/d/example',
    description: 'Tài liệu kiểm thử',
    status: 'pending',
    createdAt: stamp,
    updatedAt: stamp,
    reviewedBy: null,
    reviewedAt: null,
    reviewNote: ''
  };
}

async function seed(path, value) {
  await env.withSecurityRulesDisabled(context => setDoc(doc(context.firestore(), path), value));
}

try {
  await env.clearFirestore();
  await seed('shared/libraryPublic', { driveLinks: {} });
  await seed('shared/libraryPrivate', { driveLinks: { private: 'hidden' } });

  await assertSucceeds(getDoc(doc(guest(), 'shared/libraryPublic')));
  await assertFails(getDoc(doc(guest(), 'shared/libraryPrivate')));

  await seed('users/user-active', profile('user-active'));
  await seed('users/user-suspended', profile('user-suspended', 'user', 'suspended'));
  // 0.7.57: Thư viện, Phòng học chỉ cho User/Member thuộc lớp (classMembers/{uid}).
  await seed('users/user-noclass', profile('user-noclass'));
  await assertFails(getDoc(doc(auth('user-active'), 'shared/libraryPrivate')));
  await seed('classMembers/user-active', { at: stamp, by: 'seed' });
  await assertSucceeds(getDoc(doc(auth('user-active'), 'shared/libraryPrivate')));
  await assertFails(getDoc(doc(auth('user-noclass'), 'shared/libraryPrivate')));
  await assertFails(getDoc(doc(auth('user-suspended'), 'shared/libraryPrivate')));

  // Đăng kí bằng Google: tự tạo hồ sơ User đang hoạt động; không tự cho mình làm Member.
  const signUp = (uid, role, status, email = `${uid}@gmail.com`) => ({ uid, email, displayName: uid, photoURL: '', role, status, accountType: 'personal', titleCode: 'student', title: 'Sinh viên', createdAt: stamp, updatedAt: stamp, approvedAt: null, approvedBy: null, lastLoginAt: null, lastActiveAt: null, schemaVersion: 2 });
  await assertSucceeds(setDoc(doc(auth('new-google', 'new-google@gmail.com'), 'users/new-google'), signUp('new-google', 'user', 'active')));
  await assertFails(setDoc(doc(auth('new-member', 'new-member@gmail.com'), 'users/new-member'), signUp('new-member', 'member', 'active')));
  // Chỉ nhận Gmail (0.7.4): email khác, email chưa xác minh, đăng nhập không qua Google đều bị chặn; hoa thường không sao.
  await assertFails(setDoc(doc(auth('school-1', 'school-1@hiu.vn'), 'users/school-1'), signUp('school-1', 'user', 'active', 'school-1@hiu.vn')));
  await assertFails(setDoc(doc(auth('fake-1', 'fake-1@gmail.com.vn'), 'users/fake-1'), signUp('fake-1', 'user', 'active', 'fake-1@gmail.com.vn')));
  await assertSucceeds(setDoc(doc(auth('caps-1', 'Caps-1@GMAIL.com'), 'users/caps-1'), signUp('caps-1', 'user', 'active', 'Caps-1@GMAIL.com')));
  const unverified = env.authenticatedContext('unv-1', { email: 'unv-1@gmail.com', email_verified: false, firebase: { sign_in_provider: 'google.com' } }).firestore();
  await assertFails(setDoc(doc(unverified, 'users/unv-1'), signUp('unv-1', 'user', 'active')));
  const password = env.authenticatedContext('pw-1', { email: 'pw-1@gmail.com', email_verified: true, firebase: { sign_in_provider: 'password' } }).firestore();
  await assertFails(setDoc(doc(password, 'users/pw-1'), signUp('pw-1', 'user', 'active')));
  await seed('users/member-1', profile('member-1', 'member'));
  await seed('classMembers/member-1', { at: stamp, by: 'seed' });
  // Audio/Docs/Anki (shared/libraryMember): tài khoản active đọc (User giới hạn số link mở thử ở web); Guest, tài khoản bị khóa bị chặn.
  await seed('shared/libraryMember', { driveLinks: { 'course:x:lecturer:y:resource:audio': 'hidden' } });
  await seed('users/mod-lib', profile('mod-lib', 'mod'));
  await assertSucceeds(getDoc(doc(auth('member-1'), 'shared/libraryMember')));
  await assertSucceeds(getDoc(doc(auth('mod-lib'), 'shared/libraryMember')));
  await assertSucceeds(getDoc(doc(auth('user-active'), 'shared/libraryMember')));
  await assertFails(getDoc(doc(auth('user-suspended'), 'shared/libraryMember')));
  await assertFails(getDoc(doc(guest(), 'shared/libraryMember')));
  // Lượt dùng thử của User nằm trong tài khoản của chính họ.
  await assertSucceeds(setDoc(doc(auth('user-active'), 'users/user-active/trialUsage/main'), { links: ['k'] }));
  await assertFails(setDoc(doc(auth('member-1'), 'users/user-active/trialUsage/main'), { links: [] }));
  await assertFails(setDoc(doc(auth('member-1'), 'shared/libraryMember'), { driveLinks: {} }));
  await assertSucceeds(setDoc(doc(auth('member-1'), 'resourceSubmissions/member-ok'), submission('member-1')));

  // Danh sách buổi học: bản đã Đăng ai cũng đọc; bản làm việc chỉ Admin.
  await seed('shared/lessonPlans', { plans: {} });
  await seed('shared/lessonPlansAdmin', { plans: {} });
  await assertSucceeds(getDoc(doc(guest(), 'shared/lessonPlans')));
  await assertSucceeds(getDoc(doc(auth('user-active'), 'shared/lessonPlans')));
  await assertFails(setDoc(doc(auth('member-1'), 'shared/lessonPlans'), { plans: {} }));
  await assertFails(getDoc(doc(auth('member-1'), 'shared/lessonPlansAdmin')));
  await assertFails(getDoc(doc(guest(), 'shared/lessonPlansAdmin')));
  // Đề xuất đổi tag buổi học: Mod gửi, Admin duyệt; Member/User/Guest không đọc, không ghi.
  // Đề xuất tag: Mod thêm/sửa của mình, không xoá; Admin xoá (duyệt/từ chối).
  await seed('users/admin-1', profile('admin-1', 'admin'));
  const tagProposal = { planKey: 'p', sessionKey: 'k', tag: 'practical', byUid: 'mod-lib', byName: 'Mod', at: '2026-11-11' };
  await assertSucceeds(setDoc(doc(auth('mod-lib'), 'lessonTagProposals/p__k'), tagProposal));
  await assertSucceeds(getDoc(doc(auth('mod-lib'), 'lessonTagProposals/p__k')));
  await assertFails(deleteDoc(doc(auth('mod-lib'), 'lessonTagProposals/p__k')));
  await assertFails(setDoc(doc(auth('mod-lib'), 'lessonTagProposals/p__x'), tagProposal));
  await assertFails(setDoc(doc(auth('mod-lib'), 'shared/lessonTagProposals'), { plans: {} }));
  await assertFails(setDoc(doc(auth('member-1'), 'lessonTagProposals/p__k'), { ...tagProposal, byUid: 'member-1' }));
  await assertFails(getDoc(doc(auth('user-active'), 'lessonTagProposals/p__k')));
  await assertFails(getDoc(doc(guest(), 'lessonTagProposals/p__k')));
  await assertSucceeds(deleteDoc(doc(auth('admin-1'), 'lessonTagProposals/p__k')));

  await seed('users/user-1', profile('user-1'));
  await assertFails(setDoc(doc(auth('user-1'), 'resourceSubmissions/user-no-grant'), submission('user-1')));
  await seed('accessGrants/user-1_contribute_resources_course_rh3002', {
    uid: 'user-1', permission: 'contribute_resources', scopeType: 'course', scopeId: 'rh3002',
    status: 'active', reason: 'test', grantedBy: 'admin-1', grantedAt: stamp,
    expiresAt: null, revokedBy: null, revokedAt: null
  });
  await assertSucceeds(setDoc(doc(auth('user-1'), 'resourceSubmissions/user-in-scope'), submission('user-1')));
  await assertFails(setDoc(doc(auth('user-1'), 'resourceSubmissions/user-out-scope'), submission('user-1', { courseId: 'outside' })));

  await seed('users/mod-1', profile('mod-1', 'mod'));
  await seed('accessGrants/mod-1_review_submissions_course_rh3002', {
    uid: 'mod-1', permission: 'review_submissions', scopeType: 'course', scopeId: 'rh3002',
    status: 'active', reason: 'test', grantedBy: 'admin-1', grantedAt: stamp,
    expiresAt: null, revokedBy: null, revokedAt: null
  });
  await seed('resourceSubmissions/in-scope', submission('member-1'));
  await seed('resourceSubmissions/out-scope', submission('member-1', { courseId: 'outside' }));
  const modDb = auth('mod-1');
  await assertSucceeds(getDoc(doc(modDb, 'resourceSubmissions/in-scope')));
  await assertFails(getDoc(doc(modDb, 'resourceSubmissions/out-scope')));
  await assertSucceeds(getDocs(query(collection(modDb, 'resourceSubmissions'), where('courseId', '==', 'rh3002'))));
  await assertFails(getDocs(query(collection(modDb, 'resourceSubmissions'), where('courseId', '==', 'outside'))));
  await assertSucceeds(updateDoc(doc(modDb, 'resourceSubmissions/in-scope'), {
    status: 'approved', reviewedBy: 'mod-1', reviewedAt: serverTimestamp(), reviewNote: 'Đạt', updatedAt: serverTimestamp()
  }));
  await assertFails(updateDoc(doc(modDb, 'resourceSubmissions/out-scope'), {
    status: 'approved', reviewedBy: 'mod-1', reviewedAt: serverTimestamp(), reviewNote: 'Sai scope', updatedAt: serverTimestamp()
  }));
  await assertFails(updateDoc(doc(modDb, 'resourceSubmissions/in-scope'), {
    ownerUid: 'mod-1', status: 'approved', reviewedBy: 'mod-1', reviewedAt: serverTimestamp(), reviewNote: 'Chiếm owner', updatedAt: serverTimestamp()
  }));

  await assertFails(updateDoc(doc(auth('member-1'), 'resourceSubmissions/member-ok'), {
    injectedAdminFlag: true,
    updatedAt: serverTimestamp()
  }));

  const ownerEmail = 'your-admin@gmail.com';
  await seed('users/bootstrap-admin', profile('bootstrap-admin', 'admin', 'active', ownerEmail));
  const adminDb = auth('bootstrap-admin', ownerEmail);
  await seed('resourceSubmissions/admin-review', submission('member-1'));
  await assertSucceeds(updateDoc(doc(adminDb, 'resourceSubmissions/admin-review'), {
    status: 'approved', reviewedBy: 'bootstrap-admin', reviewedAt: serverTimestamp(), reviewNote: 'Đạt', updatedAt: serverTimestamp()
  }));
  await seed('resourceSubmissions/admin-takeover', submission('member-1'));
  await assertFails(updateDoc(doc(adminDb, 'resourceSubmissions/admin-takeover'), {
    ownerUid: 'bootstrap-admin', status: 'approved', reviewedBy: 'bootstrap-admin', reviewedAt: serverTimestamp(), reviewNote: 'Không được đổi owner', updatedAt: serverTimestamp()
  }));
  await assertFails(updateDoc(doc(auth('bootstrap-admin', ownerEmail), 'users/bootstrap-admin'), {
    role: 'user', status: 'disabled', updatedAt: serverTimestamp()
  }));

  await seed('managedAccounts/mod-child', {
    displayName: 'Mod con', parentUid: 'bootstrap-admin', rootUid: 'bootstrap-admin', role: 'mod',
    status: 'active', depth: 1, ancestorUids: ['bootstrap-admin'], createdBy: 'bootstrap-admin', createdAt: stamp
  });
  await seed('managedAccounts/foreign-child', {
    displayName: 'Ngoài cây', parentUid: 'foreign-admin', rootUid: 'foreign-admin', role: 'user',
    status: 'active', depth: 1, ancestorUids: ['foreign-admin'], createdBy: 'foreign-admin', createdAt: stamp
  });
  await assertSucceeds(getDoc(doc(adminDb, 'managedAccounts/mod-child')));
  await assertFails(getDoc(doc(adminDb, 'managedAccounts/foreign-child')));
  await assertFails(setDoc(doc(adminDb, 'managedAccounts/client-created'), {
    parentUid: 'bootstrap-admin', rootUid: 'bootstrap-admin', role: 'user', status: 'active'
  }));
  await assertFails(setDoc(doc(adminDb, 'functionRequests/client-write'), { status: 'completed' }));
  await assertFails(setDoc(doc(adminDb, 'rateLimits/client-write'), { count: 0 }));

  // Anki trên web: Admin/Mod soạn; Member chỉ đọc bộ thẻ đã đăng; User/Guest không đọc được gì.
  const deck = (status = 'published') => ({
    courseId: 'rh3002', lecturerId: 'rh3002-gv-1', slug: '20260926-0730', number: 3, date: '2026-09-26',
    title: 'Phức hợp vai', status, version: 1, cards: [{ id: 'card1', type: 'flip', front: 'A', back: 'B' }], updatedBy: 'x'
  });
  await seed('ankiDecks/published', deck('published'));
  await seed('ankiDecks/draft', deck('draft'));
  await seed('shared/ankiIndex', { decks: {} });
  await seed('ankiImages/img_seeded', { data: 'data:image/webp;base64,AAAA', width: 1, height: 1 });
  await assertSucceeds(getDoc(doc(auth('member-1'), 'ankiDecks/published')));
  await assertFails(getDoc(doc(auth('member-1'), 'ankiDecks/draft')));
  await assertSucceeds(getDoc(doc(auth('mod-1'), 'ankiDecks/draft')));
  await assertSucceeds(getDoc(doc(auth('user-active'), 'ankiDecks/published')));
  await assertFails(getDoc(doc(guest(), 'ankiDecks/published')));
  // 0.7.68: User ngoài lớp vẫn học được bộ thẻ đã đăng (chỉ Thư viện khoá theo lớp).
  await assertSucceeds(getDoc(doc(auth('user-noclass'), 'ankiDecks/published')));
  await assertFails(getDoc(doc(auth('user-noclass'), 'shared/libraryPrivate')));
  await assertFails(getDoc(doc(auth('user-active'), 'ankiDecks/draft')));
  await assertSucceeds(getDoc(doc(auth('member-1'), 'shared/ankiIndex')));
  await assertSucceeds(getDoc(doc(auth('user-active'), 'shared/ankiIndex')));
  await assertSucceeds(getDoc(doc(guest(), 'shared/ankiIndex')));
  // Guest: chỉ bản xem trước của bộ thẻ đã đăng.
  await seed('ankiPreviews/published', { status: 'published', version: 1, itemIds: ['a'], cards: [] });
  await seed('ankiPreviews/draft', { status: 'draft', version: 1, itemIds: [], cards: [] });
  await assertSucceeds(getDoc(doc(guest(), 'ankiPreviews/published')));
  await assertFails(getDoc(doc(guest(), 'ankiPreviews/draft')));
  await assertFails(setDoc(doc(auth('member-1'), 'ankiPreviews/published'), { status: 'published', version: 2, itemIds: [], cards: [] }));
  await assertSucceeds(setDoc(doc(auth('mod-1'), 'ankiPreviews/published'), { courseId: 'c', lecturerId: 'l', slug: 's', status: 'published', version: 2, size: 300, itemIds: ['a'], cards: [] }));
  await assertFails(setDoc(doc(auth('mod-1'), 'ankiPreviews/too-many'), { status: 'published', version: 1, itemIds: Array.from({ length: 301 }, (_, index) => String(index + 1)), cards: [] }));
  await assertSucceeds(getDoc(doc(auth('member-1'), 'ankiImages/img_seeded')));
  await assertSucceeds(getDoc(doc(auth('user-active'), 'ankiImages/img_seeded')));
  await assertSucceeds(getDoc(doc(guest(), 'ankiImages/img_seeded')));
  // Câu hỏi Phòng tập (0.6.42): ai cũng đọc, chỉ Admin ghi/xoá.
  const practice = { topic: 'bone', card: { id: 'c1', type: 'flip', front: 'a', back: 'b' }, createdBy: 'admin', createdAt: serverTimestamp() };
  await assertSucceeds(setDoc(doc(adminDb, 'practiceQuestions/pq_1'), practice));
  await assertFails(setDoc(doc(adminDb, 'practiceQuestions/pq_extra'), { ...practice, owner: 'x' }));
  await assertSucceeds(setDoc(doc(adminDb, 'practiceQuestions/pq_titled'), { ...practice, title: 'Các lỗ ở nền sọ: Nhìn từ trên xuống' }));
  await assertFails(setDoc(doc(adminDb, 'practiceQuestions/pq_long_title'), { ...practice, title: 'x'.repeat(121) }));
  await assertSucceeds(updateDoc(doc(adminDb, 'practiceQuestions/pq_titled'), { hidden: true }));
  await assertFails(updateDoc(doc(adminDb, 'practiceQuestions/pq_titled'), { hidden: 'yes' }));
  // 0.7.4 (anh chốt 2026-12-22): chỉ Admin ghi câu, gói, mục lục; mọi tài khoản đang hoạt động gửi đề xuất, Admin duyệt.
  await assertFails(updateDoc(doc(auth('mod-1'), 'practiceQuestions/pq_titled'), { hidden: false }));
  await assertFails(setDoc(doc(auth('mod-1'), 'practiceQuestions/pq_mod'), practice));
  await assertFails(setDoc(doc(auth('mod-1'), 'practicePacks/netter1'), { version: 1, questions: {} }));
  await assertFails(setDoc(doc(auth('mod-1'), 'shared/practiceIndex'), { packs: {} }));
  await assertSucceeds(setDoc(doc(adminDb, 'practicePacks/netter1'), { version: 1, questions: {} }));
  await assertSucceeds(setDoc(doc(adminDb, 'shared/practiceIndex'), { packs: {} }));
  const edit = (uid, extra = {}) => ({ uid, name: uid, questionId: 'pq_titled', topic: 'bone', title: '', proposed: { question: 'Q', choices: ['a', 'b', 'c', 'd', ''], correct: 2 }, note: '', status: 'pending', createdAt: serverTimestamp(), ...extra });
  const editDoc = (db, uid, question = 'pq_titled') => doc(db, `practiceProposals/${uid}__${question}`);
  for (const uid of ['user-active', 'member-1', 'mod-1']) await assertSucceeds(setDoc(editDoc(auth(uid), uid), edit(uid)));
  await assertSucceeds(setDoc(editDoc(auth('user-active'), 'user-active'), edit('user-active', { note: 'gửi lại' })));
  await assertFails(setDoc(editDoc(guest(), 'x'), edit('x')));
  await assertFails(setDoc(editDoc(auth('user-suspended'), 'user-suspended'), edit('user-suspended')));
  await assertFails(setDoc(editDoc(auth('user-active'), 'member-1'), edit('member-1')));
  await assertFails(setDoc(editDoc(auth('user-active'), 'user-active', 'pq_none'), edit('user-active', { questionId: 'pq_none' })));
  await assertFails(setDoc(editDoc(auth('user-active'), 'user-active'), edit('user-active', { status: 'approved' })));
  await assertFails(setDoc(editDoc(auth('user-active'), 'user-active'), edit('user-active', { proposed: { question: 'Q', choices: ['x'.repeat(2501)], correct: 0 } })));
  await assertFails(getDocs(query(collection(auth('mod-1'), 'practiceProposals'), where('status', '==', 'pending'))));
  await assertSucceeds(getDocs(query(collection(adminDb, 'practiceProposals'), where('status', '==', 'pending'))));
  await assertFails(updateDoc(editDoc(auth('mod-1'), 'member-1'), { status: 'approved', reviewedBy: 'mod-1', reviewedAt: serverTimestamp() }));
  await assertFails(updateDoc(editDoc(adminDb, 'member-1'), { proposed: {} }));
  await assertSucceeds(updateDoc(editDoc(adminDb, 'member-1'), { status: 'approved', reviewedBy: 'bootstrap-admin', reviewedAt: serverTimestamp() }));
  await assertFails(setDoc(doc(auth('member-1'), 'practicePacks/netter1'), { version: 2, questions: {} }));
  await assertFails(setDoc(doc(auth('member-1'), 'shared/practiceIndex'), { packs: {} }));
  await assertFails(setDoc(doc(auth('member-1'), 'practiceQuestions/pq_member'), practice));
  // 0.7.4: bản gốc có đáp án và gói đủ đáp án chỉ Admin đọc; gói công khai ai cũng đọc.
  await assertFails(getDoc(doc(guest(), 'practiceQuestions/pq_1')));
  await assertFails(getDoc(doc(auth('member-1'), 'practiceQuestions/pq_1')));
  await assertFails(getDocs(query(collection(auth('user-active'), 'practiceQuestions'), where('topic', 'in', ['anatomy', 'bone']))));
  await assertSucceeds(getDoc(doc(adminDb, 'practiceQuestions/pq_1')));
  await assertSucceeds(getDoc(doc(guest(), 'practicePacks/netter1')));
  await assertSucceeds(setDoc(doc(adminDb, 'practiceAdminPacks/netter1'), { version: 1, questions: {} }));
  await assertFails(setDoc(doc(auth('mod-1'), 'practiceAdminPacks/netter1'), { version: 1, questions: {} }));
  await assertFails(getDoc(doc(guest(), 'practiceAdminPacks/netter1')));
  await assertFails(getDoc(doc(auth('member-1'), 'practiceAdminPacks/netter1')));
  await assertSucceeds(getDoc(doc(adminDb, 'practiceAdminPacks/netter1')));
  // Khoá câu đang thi chỉ máy chủ đọc/ghi.
  await seed('battleLocks/ABC234', { ids: ['pq_1'], hostUid: 'user-active', until: stamp });
  await assertFails(getDoc(doc(auth('user-active'), 'battleLocks/ABC234')));
  await assertFails(deleteDoc(doc(adminDb, 'battleLocks/ABC234')));
  // Đề xuất kiểu mới: giữ đáp án (correct −1) kèm seen.
  await assertSucceeds(setDoc(editDoc(auth('user-active'), 'user-active'), edit('user-active', { proposed: { question: 'Q', choices: ['a', 'b', 'c', 'd', ''], correct: -1, seen: ['a', 'b', 'c', 'd', ''] } })));
  await assertFails(setDoc(editDoc(auth('user-active'), 'user-active'), edit('user-active', { proposed: { question: 'Q', choices: ['a'], correct: -2 } })));
  await assertFails(setDoc(editDoc(auth('user-active'), 'user-active'), edit('user-active', { proposed: { question: 'Q', choices: ['a'], correct: 0, seen: 'abc' } })));
  await assertFails(deleteDoc(doc(auth('member-1'), 'practiceQuestions/pq_1')));
  await assertFails(deleteDoc(doc(auth('mod-1'), 'practiceQuestions/pq_titled')));
  await assertSucceeds(deleteDoc(doc(adminDb, 'practiceQuestions/pq_1')));
  await assertFails(setDoc(doc(auth('member-1'), 'ankiDecks/member-write'), deck()));
  await assertSucceeds(setDoc(doc(auth('mod-1'), 'ankiDecks/mod-write'), deck('draft')));
  await assertSucceeds(setDoc(doc(adminDb, 'ankiDecks/admin-write'), deck()));
  await assertFails(setDoc(doc(adminDb, 'ankiDecks/bad-status'), { ...deck(), status: 'secret' }));
  await assertFails(setDoc(doc(adminDb, 'ankiDecks/extra-field'), { ...deck(), owner: 'x' }));
  await assertFails(setDoc(doc(auth('member-1'), 'shared/ankiIndex'), { decks: {} }));
  await assertSucceeds(setDoc(doc(auth('mod-1'), 'shared/ankiIndex'), { decks: { a: { status: 'draft' } } }));
  await assertSucceeds(setDoc(doc(auth('mod-1'), 'ankiImages/img_mod'), { data: 'data:image/webp;base64,AAAA', width: 1, height: 1 }));
  await assertFails(setDoc(doc(auth('mod-1'), 'ankiImages/img_bad'), { data: 'javascript:alert(1)', width: 1, height: 1 }));
  // Member dán ảnh vào bản sửa đề xuất (0.6.6); User chưa được.
  await assertSucceeds(setDoc(doc(auth('member-1'), 'ankiImages/img_member'), { data: 'data:image/webp;base64,AAAA', width: 1, height: 1 }));
  await assertFails(setDoc(doc(auth('user-active'), 'ankiImages/img_user'), { data: 'data:image/webp;base64,AAAA', width: 1, height: 1 }));
  await assertFails(updateDoc(doc(auth('mod-1'), 'ankiImages/img_mod'), { width: 2 }));
  // Mod: sửa/ẩn thẻ được nhưng phải cất bản cũ vào lịch sử; không xoá thẻ, bộ thẻ, ảnh hay mục lục.
  const seededDeck = deck('published');
  const history = (overrides = {}) => ({
    deckId: 'published', version: 1, courseId: seededDeck.courseId, lecturerId: seededDeck.lecturerId, slug: seededDeck.slug,
    number: 3, date: seededDeck.date, title: seededDeck.title, status: 'published', cards: seededDeck.cards,
    savedBy: 'mod-1', savedByName: 'Mod', action: 'edit', savedAt: stamp, ...overrides
  });
  const modAnki = auth('mod-1');
  const nextDeck = (cards = seededDeck.cards) => ({ ...seededDeck, version: 2, cards, updatedBy: 'mod-1' });
  await assertFails(setDoc(doc(modAnki, 'ankiDecks/published'), nextDeck([{ id: 'card1', type: 'flip', front: 'A sửa', back: 'B' }])));
  {
    const batch = writeBatch(modAnki);
    batch.set(doc(modAnki, 'ankiDeckHistory/published__v1'), history({ cards: [{ id: 'fake', type: 'flip', front: 'x', back: 'y' }] }));
    batch.set(doc(modAnki, 'ankiDecks/published'), nextDeck([{ id: 'card1', type: 'flip', front: 'A sửa', back: 'B' }]));
    await assertFails(batch.commit());
  }
  {
    const batch = writeBatch(modAnki);
    batch.set(doc(modAnki, 'ankiDeckHistory/published__v1'), history());
    batch.set(doc(modAnki, 'ankiDecks/published'), nextDeck([]));
    await assertFails(batch.commit());
  }
  {
    const batch = writeBatch(modAnki);
    batch.set(doc(modAnki, 'ankiDeckHistory/published__v1'), history({ action: 'hide' }));
    batch.set(doc(modAnki, 'ankiDecks/published'), nextDeck([{ id: 'card1', type: 'flip', front: 'A', back: 'B', hidden: true }]));
    await assertSucceeds(batch.commit());
  }
  await assertSucceeds(getDoc(doc(modAnki, 'ankiDeckHistory/published__v1')));
  await assertFails(getDocs(query(collection(modAnki, 'ankiDeckHistory'), where('deckId', '==', 'published'))));
  await assertSucceeds(getDocs(query(collection(adminDb, 'ankiDeckHistory'), where('deckId', '==', 'published'))));
  await assertFails(updateDoc(doc(adminDb, 'ankiDeckHistory/published__v1'), { action: 'edit' }));
  await assertFails(deleteDoc(doc(modAnki, 'ankiDeckHistory/published__v1')));
  await assertSucceeds(deleteDoc(doc(adminDb, 'ankiDeckHistory/published__v1')));
  await assertFails(getDoc(doc(auth('member-1'), 'ankiDeckHistory/published__v1')));
  await assertFails(deleteDoc(doc(modAnki, 'ankiDecks/draft')));
  await assertSucceeds(deleteDoc(doc(adminDb, 'ankiDecks/admin-write')));
  await assertFails(deleteDoc(doc(modAnki, 'ankiImages/img_mod')));
  await assertSucceeds(deleteDoc(doc(adminDb, 'ankiImages/img_mod')));
  await seed('shared/ankiIndex', { decks: { published: { status: 'published' }, draft: { status: 'draft' } } });
  await assertFails(setDoc(doc(modAnki, 'shared/ankiIndex'), { decks: { published: { status: 'published' } } }));
  await assertSucceeds(setDoc(doc(modAnki, 'shared/ankiIndex'), { decks: { draft: { status: 'published' } } }, { merge: true }));
  await assertSucceeds(setDoc(doc(adminDb, 'shared/ankiIndex'), { decks: { published: { status: 'published' } } }));
  // Mod duyệt đề xuất sửa thẻ của Member; khi từ chối chỉ được bỏ bản sửa riêng, không thêm/đổi.
  const proposalId = 'member-1__published__card1';
  await seed(`ankiCardProposals/${proposalId}`, { uid: 'member-1', name: 'Member', deckId: 'published', cardId: 'card1', original: {}, proposed: {}, status: 'pending', createdAt: stamp });
  await seed('users/member-1/ankiCardEdits/published', { cards: { card1: { base: {}, card: {} }, card2: { base: {}, card: {} } }, updatedAt: stamp });
  await assertSucceeds(getDocs(query(collection(modAnki, 'ankiCardProposals'), where('status', '==', 'pending'))));
  await assertFails(updateDoc(doc(auth('user-active'), `ankiCardProposals/${proposalId}`), { status: 'approved', reviewedBy: 'user-active', reviewedAt: stamp }));
  await assertSucceeds(updateDoc(doc(modAnki, `ankiCardProposals/${proposalId}`), { status: 'rejected', reviewedBy: 'mod-1', reviewedAt: stamp }));
  await assertFails(setDoc(doc(modAnki, 'users/member-1/ankiCardEdits/published'), { cards: { card3: { base: {}, card: {} } }, updatedAt: stamp }, { merge: true }));
  await assertFails(setDoc(doc(modAnki, 'users/member-1/ankiCardEdits/published'), { cards: { card2: { base: { x: 1 }, card: {} } }, updatedAt: stamp }, { merge: true }));
  await assertSucceeds(updateDoc(doc(modAnki, 'users/member-1/ankiCardEdits/published'), { 'cards.card1': deleteField(), updatedAt: stamp }));
  await assertFails(getDoc(doc(modAnki, 'users/member-1/ankiCardEdits/published')));
  // Ẩn / Xoá thẻ (0.6.71): Member tự ghi danh sách thẻ ẩn của mình và gửi yêu cầu xoá; Mod duyệt yêu cầu.
  const member = auth('member-1');
  await assertSucceeds(setDoc(doc(member, 'users/member-1/ankiHidden/published'), { cards: { card1: 'deleted' }, updatedAt: stamp }));
  await assertFails(setDoc(doc(modAnki, 'users/member-1/ankiHidden/published'), { cards: {}, updatedAt: stamp }));
  const deleteId = 'member-1__published__card1__delete';
  const deleteRequest = { uid: 'member-1', name: 'Member', deckId: 'published', cardId: 'card1', kind: 'delete', original: {}, status: 'pending', createdAt: serverTimestamp() };
  await assertSucceeds(setDoc(doc(member, `ankiCardProposals/${deleteId}`), deleteRequest));
  await assertFails(setDoc(doc(member, 'ankiCardProposals/member-1__published__card2__delete'), deleteRequest));
  await assertFails(setDoc(doc(auth('user-active'), 'ankiCardProposals/user-active__published__card1__delete'), { ...deleteRequest, uid: 'user-active' }));
  await assertSucceeds(updateDoc(doc(modAnki, `ankiCardProposals/${deleteId}`), { status: 'approved', reviewedBy: 'mod-1', reviewedAt: stamp }));

  // Tiến độ học: chỉ chủ tài khoản (và Admin).
  await assertSucceeds(setDoc(doc(auth('member-1'), 'users/member-1/ankiProgress/rh3002__rh3002-gv-1'), { decks: { s: { card1: { s: 'l' } } } }));
  await assertFails(getDoc(doc(auth('mod-1'), 'users/member-1/ankiProgress/rh3002__rh3002-gv-1')));

  assert.ok(true);
  // Tài khoản con (0.5.80): Admin chỉ đổi được chức danh; vai trò, trạng thái và trường riêng giữ nguyên. Tài khoản Google giữ luật cũ.
  await seed('users/child-1', profile('child-1', 'user', 'active', '', { isManaged: true, parentUid: 'admin-1', rootUid: 'admin-1', depth: 1, ancestorUids: ['admin-1'], createdBy: 'admin-1' }));
  const child = uid => doc(auth(uid), 'users/child-1');
  await assertSucceeds(updateDoc(child('admin-1'), { titleCode: 'lecturer', title: 'Giảng viên', updatedAt: serverTimestamp() }));
  for (const change of [{ role: 'mod' }, { status: 'disabled' }, { isManaged: false }, { parentUid: 'x' }, { ancestorUids: [] }, { email: 'x@example.com' }, { accountType: 'staff' }, { schemaVersion: 2 }, { extra: 1 }, { title: 'x'.repeat(81) }, { titleCode: 'lạ' }]) {
    await assertFails(updateDoc(child('admin-1'), { title: 'Sinh viên', updatedAt: serverTimestamp(), ...change }));
  }
  for (const uid of ['member-1', 'mod-1', 'user-active', 'child-1']) await assertFails(updateDoc(child(uid), { title: 'Sinh viên', updatedAt: serverTimestamp() }));
  const google = { uid: 'google-1', email: 'google-1@example.com', displayName: 'g', photoURL: '', role: 'user', status: 'active', accountType: 'personal', titleCode: 'student', title: 'Sinh viên', createdAt: stamp, updatedAt: stamp, approvedAt: null, approvedBy: null, lastLoginAt: null, lastActiveAt: null, schemaVersion: 2 };
  await seed('users/google-1', google);
  await assertSucceeds(updateDoc(doc(auth('admin-1'), 'users/google-1'), { role: 'member', status: 'suspended', titleCode: 'class_leader', title: 'Ban cán sự', updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(doc(auth('admin-1'), 'users/google-1'), { isManaged: true }));
  await assertFails(updateDoc(doc(auth('mod-1'), 'users/google-1'), { title: 'Giảng viên' }));
  // Bản làm sẵn Dịch + Hướng dẫn (cardAids): mọi tài khoản đang hoạt động đọc; chỉ Admin ghi bản Claude soạn ở Bộ câu hỏi, đúng dạng.
  const aid = (by = 'admin-1') => ({ deckId: 'c__l__s', cardId: 'card9', reverse: false, hash: 'h12345678', lang: 'vi', kind: 'mcq', translations: [], hints: ['a', 'b', 'c', 'd'], guide: '**1. Đề hỏi gì?**', model: 'claude-sonnet-5-5', by, updatedAt: serverTimestamp() });
  await assertSucceeds(setDoc(doc(auth('admin-1'), 'cardAids/c__l__s__card9'), aid()));
  await assertSucceeds(getDoc(doc(auth('member-1'), 'cardAids/c__l__s__card9')));
  await assertFails(setDoc(doc(auth('mod-1'), 'cardAids/c__l__s__card9'), aid('mod-1')));
  await assertFails(setDoc(doc(auth('member-1'), 'cardAids/c__l__s__card9'), aid('member-1')));
  await assertFails(setDoc(doc(auth('admin-1'), 'cardAids/khac__card9'), aid()));
  await assertFails(setDoc(doc(auth('admin-1'), 'cardAids/c__l__s__card9'), aid('someone-else')));
  await assertFails(setDoc(doc(auth('admin-1'), 'cardAids/c__l__s__card9'), { ...aid(), guide: '' }));
  await assertFails(setDoc(doc(auth('admin-1'), 'cardAids/c__l__s__card9'), { ...aid(), extra: 1 }));
  await assertFails(deleteDoc(doc(auth('admin-1'), 'cardAids/c__l__s__card9')));
  // Thi đấu Phòng tập (0.6.52): ai cũng đọc phòng; người chơi không đăng nhập khai tên lúc chờ, chỉ thêm lựa chọn cho câu đang hỏi.
  const room = (uid, extra = {}) => ({ hostUid: uid, status: 'lobby', topic: 'anatomy', label: 'Netter', questions: [{ question: 'Q', choices: ['a', 'b'], image: '', title: '' }], current: -1, startedAt: null, answer: null, board: [], createdAt: serverTimestamp(), ...extra });
  await assertSucceeds(setDoc(doc(auth('user-active'), 'battles/ABC234'), room('user-active')));
  await assertFails(setDoc(doc(guest(), 'battles/ABC235'), room('x')));
  await assertFails(setDoc(doc(auth('user-suspended'), 'battles/ABC237'), room('user-suspended'))); // tài khoản bị khoá không mở phòng
  await assertFails(setDoc(doc(auth('member-1'), 'battles/ABC236'), room('someone-else')));
  await assertFails(setDoc(doc(auth('member-1'), 'battles/abc'), room('member-1')));
  await assertSucceeds(getDoc(doc(guest(), 'battles/ABC234')));
  const pid = 'Pq7x2AbCdEfGhIjKlMnO';
  const player = db => doc(db, `battles/ABC234/players/${pid}`);
  await assertSucceeds(setDoc(player(guest()), { name: 'An', joinedAt: serverTimestamp(), answers: {} }));
  await assertFails(setDoc(doc(guest(), 'battles/ABC234/players/short'), { name: 'An', joinedAt: serverTimestamp(), answers: {} }));
  await assertFails(setDoc(doc(guest(), 'battles/ABC234/players/Zq7x2AbCdEfGhIjKlMnO'), { name: '', joinedAt: serverTimestamp(), answers: {} }));
  await assertFails(getDoc(player(guest())));
  await assertSucceeds(getDoc(player(auth('user-active'))));
  await assertFails(getDoc(player(auth('member-1'))));
  await assertFails(updateDoc(player(guest()), { 'answers.0': { choice: 1, at: serverTimestamp() } })); // chưa bắt đầu
  await assertFails(updateDoc(doc(auth('member-1'), 'battles/ABC234'), { status: 'question' }));
  await assertSucceeds(updateDoc(doc(auth('user-active'), 'battles/ABC234'), { status: 'question', current: 0, startedAt: serverTimestamp() }));
  await assertFails(updateDoc(doc(auth('user-active'), 'battles/ABC234'), { questions: [] }));
  await assertFails(setDoc(doc(guest(), 'battles/ABC234/players/Zq7x2AbCdEfGhIjKlMnO'), { name: 'Muộn', joinedAt: serverTimestamp(), answers: {} }));
  await assertFails(updateDoc(player(guest()), { 'answers.1': { choice: 1, at: serverTimestamp() } }));
  await assertFails(updateDoc(player(guest()), { 'answers.0': { choice: 1, at: new Date() } }));
  await assertFails(updateDoc(player(guest()), { name: 'Đổi', 'answers.0': { choice: 1, at: serverTimestamp() } }));
  await assertSucceeds(updateDoc(player(guest()), { 'answers.0': { choice: 1, at: serverTimestamp() } }));
  await assertFails(updateDoc(player(guest()), { 'answers.0': { choice: 0, at: serverTimestamp() } })); // không đổi được lựa chọn
  await assertSucceeds(updateDoc(doc(auth('user-active'), 'battles/ABC234'), { status: 'reveal', answer: 1, board: [] }));
  await assertFails(updateDoc(doc(auth('user-active'), 'battles/ABC234'), { answer: 'b' }));
  // Chống gian lận học thẻ (0.6.53): không giảm số lần, không rút ngắn khoá; đang khoá thì không ghi tiến độ, lịch học.
  const strikes = db => doc(db, 'users/user-active/guard/strikes');
  await assertSucceeds(setDoc(strikes(auth('user-active')), { week: '2026-12-07', count: 1, lockedUntil: null, penaltyDay: null, updatedAt: serverTimestamp() }));
  await assertFails(setDoc(strikes(auth('user-active')), { week: '2026-12-07', count: 0, lockedUntil: null, penaltyDay: null }));
  await assertFails(setDoc(strikes(auth('user-active')), { week: '2026-11-30', count: 5, lockedUntil: null, penaltyDay: null }));
  await assertFails(setDoc(strikes(auth('member-1')), { week: '2026-12-07', count: 9, lockedUntil: null, penaltyDay: null }));
  await assertSucceeds(setDoc(doc(auth('user-active'), 'users/user-active/ankiActivity/2026'), { days: { '2026-12-10': { cards: 1 } } }, { merge: true }));
  const until = Timestamp.fromMillis(Date.now() + 86_400_000);
  await assertSucceeds(setDoc(strikes(auth('user-active')), { week: '2026-12-07', count: 4, lockedUntil: until, penaltyDay: '2026-12-10', updatedAt: serverTimestamp() }));
  await assertFails(setDoc(strikes(auth('user-active')), { week: '2026-12-07', count: 4, lockedUntil: null, penaltyDay: '2026-12-10' }));
  await assertFails(setDoc(strikes(auth('user-active')), { week: '2026-12-14', count: 1, lockedUntil: Timestamp.fromMillis(Date.now()), penaltyDay: null }));
  await assertFails(deleteDoc(strikes(auth('user-active'))));
  await assertFails(setDoc(doc(auth('user-active'), 'users/user-active/ankiActivity/2026'), { days: { '2026-12-10': { cards: 2 } } }, { merge: true }));
  await assertFails(setDoc(doc(auth('user-active'), 'users/user-active/ankiProgress/g'), { decks: {} }, { merge: true }));
  // Mốc lửa chỉ máy chủ ghi (0.7.4); số lần học hết bộ thẻ (completions) chủ tài khoản vẫn ghi. Ngày phạt không bỏ được.
  await assertFails(setDoc(doc(auth('user-active'), 'users/user-active/ankiStats/fire'), { fire: 99, day: '2026-12-10' }));
  await assertSucceeds(setDoc(doc(auth('user-active'), 'users/user-active/ankiStats/completions'), { decks: {} }));
  await assertFails(setDoc(doc(auth('member-1'), 'users/user-active/ankiStats/completions'), { decks: {} }));
  await assertFails(setDoc(strikes(auth('user-active')), { week: '2026-12-07', count: 5, lockedUntil: Timestamp.fromMillis(until.toMillis() + 1000), penaltyDay: null }));
  await assertSucceeds(getDoc(strikes(auth('user-active'))));
  await assertSucceeds(deleteDoc(strikes(auth('admin-1'))));
  await assertSucceeds(setDoc(doc(auth('user-active'), 'users/user-active/ankiActivity/2026'), { days: { '2026-12-10': { cards: 2 } } }, { merge: true }));
  // Số liệu học cho Bảng xếp hạng (studyProof, 0.7.4): chỉ hôm nay/hôm qua theo giờ VN, tăng không quá thời gian thật, không xoá.
  {
    const vnDay = ms => new Date(ms + 7 * 3_600_000).toISOString().slice(0, 10);
    const today = vnDay(Date.now()), yesterday = vnDay(Date.now() - 86_400_000), old = vnDay(Date.now() - 2 * 86_400_000), tomorrow = vnDay(Date.now() + 86_400_000);
    const proof = (db, day, uid = 'user-active') => doc(db, `users/${uid}/studyProof/${day}`);
    const value = (studySec, practiceSec = 0, cards = 0) => ({ cards, studySec, practiceSec, at: serverTimestamp() });
    const me = auth('user-active');
    await assertFails(setDoc(proof(me, old), value(10)));
    await assertFails(setDoc(proof(me, tomorrow), value(10)));
    await assertFails(setDoc(proof(me, today), value(1300)));
    await assertFails(setDoc(proof(me, today), { ...value(100), at: Timestamp.fromMillis(Date.now()) }));
    await assertFails(setDoc(proof(me, today), value(100, 0, 101)));
    await assertFails(setDoc(proof(me, today), { ...value(100), extra: 1 }));
    await assertFails(setDoc(proof(auth('member-1'), today, 'user-active'), value(10)));
    await assertFails(setDoc(proof(guest(), today), value(10)));
    // Lần đầu: tối đa 20 phút.
    await assertSucceeds(setDoc(proof(me, today), value(1200, 0, 50)));
    // Ngay sau đó: không tăng thêm được (chỉ vài giây dung sai), kể cả ghi sang hôm qua cùng lúc.
    await assertFails(setDoc(proof(me, today), value(1260, 0, 50)));
    await assertFails(setDoc(proof(me, yesterday), value(600)));
    const pair = writeBatch(me);
    pair.set(proof(me, today), value(1201, 0, 50));
    pair.set(proof(me, yesterday), value(0, 600));
    await assertFails(pair.commit());
    // Thêm thẻ (không thêm giây) thì được; không giảm số; không xoá.
    await assertSucceeds(setDoc(proof(me, today), value(1200, 0, 60)));
    await assertFails(setDoc(proof(me, today), value(1200, 0, 59)));
    await assertFails(setDoc(proof(me, today), value(1100, 100, 60)));
    await assertFails(deleteDoc(proof(me, today)));
    await assertSucceeds(getDoc(proof(me, today)));
    // Lần ghi trước cách đây 10 phút: tăng được tối đa ~10 phút, chia cho cả 2 ngày.
    await seed(`users/user-active/studyProof/${today}`, { cards: 60, studySec: 1200, practiceSec: 0, at: Timestamp.fromMillis(Date.now() - 600_000) });
    const ok = writeBatch(me);
    ok.set(proof(me, today), value(1500, 0, 60));
    ok.set(proof(me, yesterday), value(0, 290));
    await assertSucceeds(ok.commit());
    await seed(`users/user-active/studyProof/${today}`, { cards: 60, studySec: 1500, practiceSec: 0, at: Timestamp.fromMillis(Date.now() - 600_000) });
    await seed(`users/user-active/studyProof/${yesterday}`, { cards: 0, studySec: 0, practiceSec: 290, at: Timestamp.fromMillis(Date.now() - 600_000) });
    await assertFails(setDoc(proof(me, today), value(1500, 700, 60)));
    await assertSucceeds(setDoc(proof(me, today), value(1500, 595, 60)));
    // Mỗi ngày tối đa 16 giờ.
    await seed(`users/user-active/studyProof/${today}`, { cards: 0, studySec: 57000, practiceSec: 0, at: Timestamp.fromMillis(Date.now() - 3_600_000) });
    await seed(`users/user-active/studyProof/${yesterday}`, { cards: 0, studySec: 0, practiceSec: 290, at: Timestamp.fromMillis(Date.now() - 3_600_000) });
    await assertFails(setDoc(proof(me, today), value(57700)));
    await assertSucceeds(setDoc(proof(me, today), value(57600)));
    // Đang bị khoá 24 giờ thì không ghi được.
    await seed('users/user-active/guard/strikes', { week: '2026-12-07', count: 4, lockedUntil: Timestamp.fromMillis(Date.now() + 86_400_000), penaltyDay: null });
    await seed(`users/user-active/studyProof/${today}`, { cards: 0, studySec: 0, practiceSec: 0, at: Timestamp.fromMillis(Date.now() - 3_600_000) });
    await assertFails(setDoc(proof(me, today), value(60)));
    await env.withSecurityRulesDisabled(context => deleteDoc(doc(context.firestore(), 'users/user-active/guard/strikes')));
    await assertSucceeds(setDoc(proof(me, today), value(60)));
  }
  // Tag bộ thẻ (shared/deckFlags.tags, 0.6.76): Admin, Mod ghi; Mod chỉ đổi trường tags; Admin lưu cờ không xoá tags.
  const deckFlags = db => doc(db, 'shared/deckFlags');
  await assertSucceeds(setDoc(deckFlags(auth('mod-lib')), { tags: { d1: 'cung-co' }, updatedAt: serverTimestamp(), updatedBy: 'mod-lib' }, { merge: true }));
  await assertSucceeds(setDoc(deckFlags(auth('admin-1')), { nodes: { x: { important: true } }, updatedAt: serverTimestamp(), updatedBy: 'admin-1' }, { mergeFields: ['nodes', 'updatedAt', 'updatedBy'] }));
  assert.equal((await getDoc(deckFlags(guest()))).data().tags.d1, 'cung-co');
  await assertSucceeds(setDoc(deckFlags(auth('mod-lib')), { tags: { d1: deleteField() }, updatedAt: serverTimestamp(), updatedBy: 'mod-lib' }, { merge: true }));
  await assertFails(setDoc(deckFlags(auth('mod-lib')), { nodes: {} }, { merge: true }));
  await assertFails(setDoc(deckFlags(auth('member-1')), { tags: { d2: 'thu-suc' } }, { merge: true }));
  // Nút Cập nhật ĐRL (drl-import.js): Admin đọc cả kho drlPosts (getDocs), ghi bài, sự kiện, file đã nhập, giờ quét.
  await assertSucceeds(setDoc(doc(auth('admin-1'), 'drlPosts/12'), { posts: [{ id: 'p1', c: '12', t: 'a' }], updatedAt: serverTimestamp() }, { merge: true }));
  await assertSucceeds(getDocs(collection(auth('admin-1'), 'drlPosts')));
  await assertFails(getDocs(collection(auth('member-1'), 'drlPosts')));
  await assertFails(setDoc(doc(auth('admin-1'), 'drlPosts/' + 'x'.repeat(21)), { posts: [] }));
  await assertSucceeds(getDocs(collection(guest(), 'drlEvents')));
  await assertSucceeds(setDoc(doc(auth('admin-1'), 'drlEvents/e1'), { key: 'e1', content: 'x', updateOf: '', updatedAt: serverTimestamp() }));
  await assertSucceeds(setDoc(doc(auth('admin-1'), 'shared/drlImports'), { files: ['a.json'], updatedAt: serverTimestamp() }, { merge: true }));
  await assertSucceeds(setDoc(doc(auth('admin-1'), 'shared/drlScan'), { scannedAt: '2026-12-17T00:00:00Z', updatedAt: serverTimestamp() }));
  // Bảng xếp hạng: công khai, không ai ghi từ web.
  // Bảng xếp hạng ĐRL (0.7.18): Member đọc + tự ghi điểm mình; User không đọc; không ghi hộ người khác.
  await seed('users/member-1', profile('member-1', 'member'));
  const drlScore = { name: 'An', semester: 'HKII 2026-2027', total: 91, rank: 'Xuất sắc' };
  await assertSucceeds(setDoc(doc(auth('member-1'), 'drlScores/member-1'), drlScore));
  await assertSucceeds(getDoc(doc(auth('member-1'), 'drlScores/member-1')));
  await assertFails(setDoc(doc(auth('member-1'), 'drlScores/user-active'), drlScore));
  await assertFails(setDoc(doc(auth('member-1'), 'drlScores/member-1'), { ...drlScore, extra: 1 }));
  // 0.7.25: User xem bảng và tự ghi điểm của mình; Khách chỉ đọc bản rút gọn shared/drlRanking, không ai ghi từ web.
  await assertSucceeds(getDoc(doc(auth('user-active'), 'drlScores/member-1')));
  await assertSucceeds(setDoc(doc(auth('user-active'), 'drlScores/user-active'), drlScore));
  await assertFails(setDoc(doc(auth('user-active'), 'drlScores/member-1'), drlScore));
  await assertFails(getDoc(doc(guest(), 'drlScores/member-1')));
  await seed('shared/drlRanking', { semester: 'HKII 2026-2027', rows: [] });
  await assertSucceeds(getDoc(doc(guest(), 'shared/drlRanking')));
  await assertFails(setDoc(doc(auth('admin-1'), 'shared/drlRanking'), { semester: 'x', rows: [] }));
  await assertSucceeds(setDoc(doc(auth('admin-1'), 'drlScores/user-active'), drlScore));
  // 0.7.20: tài khoản thử nghiệm (isManaged) vẫn tự lên bảng; Admin xoá được, Member không.
  await seed('users/member-managed', { ...profile('member-managed', 'member'), isManaged: true });
  await assertSucceeds(setDoc(doc(auth('member-managed'), 'drlScores/member-managed'), drlScore));
  await assertFails(deleteDoc(doc(auth('member-1'), 'drlScores/member-1')));
  await assertSucceeds(deleteDoc(doc(auth('admin-1'), 'drlScores/user-active')));
  await seed('shared/leaderboard', { day: '2026-12-09', focus: [], discipline: [], endurance: [] });
  await assertSucceeds(getDoc(doc(auth('user-active'), 'shared/leaderboard')));
  await assertSucceeds(getDoc(doc(guest(), 'shared/leaderboard')));
  await assertFails(setDoc(doc(auth('admin-1'), 'shared/leaderboard'), { day: 'x' }));
  // Lớp: Admin tick / bỏ tick và đổi tên lớp; người khác chỉ đọc bản ghi của mình, không tự thêm mình vào lớp.
  await assertFails(getDoc(doc(auth('user-noclass'), 'shared/libraryMember')));
  await assertSucceeds(getDoc(doc(auth('user-noclass'), 'ankiDecks/published'))); // 0.7.68
  await assertSucceeds(getDoc(doc(auth('mod-1'), 'ankiDecks/published')));
  await assertFails(setDoc(doc(auth('user-noclass'), 'classMembers/user-noclass'), { at: stamp, by: 'user-noclass' }));
  await assertSucceeds(getDoc(doc(auth('user-active'), 'classMembers/user-active')));
  await assertFails(getDoc(doc(auth('user-active'), 'classMembers/member-1')));
  await assertFails(getDocs(collection(auth('user-active'), 'classMembers')));
  await assertSucceeds(setDoc(doc(adminDb, 'classMembers/user-noclass'), { at: serverTimestamp(), by: 'bootstrap-admin' }));
  await assertSucceeds(getDoc(doc(auth('user-noclass'), 'ankiDecks/published')));
  await assertFails(setDoc(doc(adminDb, 'classMembers/extra'), { at: stamp, role: 'x' }));
  await assertSucceeds(getDocs(collection(adminDb, 'classMembers')));
  await assertSucceeds(deleteDoc(doc(adminDb, 'classMembers/user-noclass')));
  await assertSucceeds(setDoc(doc(adminDb, 'shared/classInfo'), { name: 'K25-KP2', updatedAt: serverTimestamp() }));
  await assertFails(setDoc(doc(adminDb, 'shared/classInfo'), { name: '' }));
  await assertFails(setDoc(doc(auth('member-1'), 'shared/classInfo'), { name: 'X' }));
  await assertSucceeds(getDoc(doc(auth('user-active'), 'shared/classInfo')));
  console.log('PASS Firestore Rules behavior matrix');
} finally {
  await env.cleanup();
}
