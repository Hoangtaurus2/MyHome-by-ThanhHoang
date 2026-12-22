// Hồ sơ tài khoản users/{uid} trên Firestore: tạo lần đầu khi đăng nhập và đọc lại.
import { doc, getDoc, runTransaction, serverTimestamp } from './firestore-metered.js';
import { db } from '../firebase.js';
import { GMAIL_ONLY_MESSAGE, createProfileFromGoogleUser, isGmailAddress } from './access-policy.js';

const BOOTSTRAP_EMAIL = 'your-admin@gmail.com';

export async function ensureUserProfile(user) {
  const ref = doc(db, 'users', user.uid);
  return runTransaction(db, async transaction => {
    const existing = await transaction.get(ref);
    if (existing.exists()) return existing.data();
    const profile = createProfileFromGoogleUser(user);
    const bootstrap = user.email?.toLowerCase() === BOOTSTRAP_EMAIL
      && user.emailVerified
      && user.providerData?.some(provider => provider.providerId === 'google.com');
    // Đăng kí mới chỉ nhận Gmail (luật Firestore cũng chặn). auth.js thấy mã này thì đăng xuất và báo ở màn đăng nhập.
    if (!bootstrap && !isGmailAddress(user.email)) throw Object.assign(new Error(GMAIL_ONLY_MESSAGE), { code: 'myhome/gmail-only' });
    const created = {
      ...profile,
      role: bootstrap ? 'admin' : 'user',
      // Đăng kí là dùng ngay với quyền User; Admin chỉ duyệt khi nâng lên Member, Mod.
      status: 'active',
      accountType: bootstrap ? 'staff' : profile.accountType,
      titleCode: bootstrap ? 'administrator' : profile.titleCode,
      title: bootstrap ? 'Quản trị viên' : profile.title,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    transaction.set(ref, created);
    return created;
  });
}

export async function getUserProfile(uid) {
  const snapshot = await getDoc(doc(db, 'users', uid));
  return snapshot.exists() ? snapshot.data() : null;
}
