// Cloud Functions: tài khoản con (tạo, chuyển, khoá), đáp án Phòng tập (practiceAnswers, cả phần đáp án phòng thi đấu) và việc chạy mỗi đêm
// (bảng xếp hạng, mốc lửa, dọn phòng thi đấu, bỏ đáp án khỏi gói câu hỏi cũ).
import { createHash } from 'node:crypto';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { deleteOldBattles } from './src/battle-cleanup.js';
import { rebuildDrlRankingPublic, rebuildLatestDrlRankingPublic } from './src/drl-ranking-public.js';
import { buildLeaderboard, ensureStudyProofStart } from './src/leaderboard-job.js';
import { createAnswerService, createLimiter, validBattleCode, validIds } from './src/practice-answers.js';
import { stripOldPracticePacks } from './src/practice-pack-job.js';
import { nextClaims } from './src/book-claims.js';
import {
  canCreateManagedChild,
  canIssueManagedToken,
  normalizeManagedDisplayName,
  validateRequestId
} from './src/managed-account-policy.js';

initializeApp();
const db = getFirestore();
const auth = getAuth();

// App Check is skipped only inside the local Functions Emulator for the demo-my-home-local project
// (flag comes from functions/.env.demo-my-home-local). Deployed Dev/Production always enforce it.
const skipLocalAppCheck = process.env.FUNCTIONS_EMULATOR === 'true'
  && process.env.MYHOME_LOCAL_SKIP_APPCHECK === 'true';

const callableOptions = {
  region: 'asia-southeast1',
  minInstances: 0,
  maxInstances: 1,
  concurrency: 1,
  timeoutSeconds: 30,
  memory: '256MiB',
  enforceAppCheck: !skipLocalAppCheck
};
const MAX_CHILDREN = 10;
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 10;
const PROCESSING_TTL_MS = 60_000;

function requireAuth(request) {
  if (!request.auth?.uid) throw new HttpsError('unauthenticated', 'Cần đăng nhập.');
  return request.auth.uid;
}

async function profile(uid, tx = null) {
  const ref = db.doc(`users/${uid}`);
  const snapshot = tx ? await tx.get(ref) : await ref.get();
  if (!snapshot.exists) throw new HttpsError('permission-denied', 'Không tìm thấy hồ sơ hợp lệ.');
  const data = snapshot.data();
  return {
    ...data,
    uid,
    rootUid: data.rootUid || uid,
    depth: Number(data.depth || 0),
    ancestorUids: Array.isArray(data.ancestorUids) ? data.ancestorUids : []
  };
}

async function assertEnabled() {
  const snapshot = await db.doc('systemConfig/managedAccounts').get();
  if (snapshot.exists && snapshot.data().enabled === false) {
    throw new HttpsError('failed-precondition', 'MANAGED_ACCOUNTS_ENABLED đang tắt.');
  }
}

async function guardRequest(actorUid, action, requestId) {
  if (!validateRequestId(requestId)) throw new HttpsError('invalid-argument', 'requestId không hợp lệ.');
  const requestRef = db.doc(`functionRequests/${actorUid}_${action}_${requestId}`);
  const rateRef = db.doc(`rateLimits/${actorUid}_${action}`);
  const now = Date.now();
  return db.runTransaction(async tx => {
    const [saved, rate] = await Promise.all([tx.get(requestRef), tx.get(rateRef)]);
    if (saved.exists) {
      if (saved.data().status === 'completed') return { repeated: true, result: saved.data().result };
      const expiresAt = saved.data().expiresAt?.toMillis?.() || 0;
      if (expiresAt > now) throw new HttpsError('aborted', 'Yêu cầu này đang được xử lý.');
    }
    const current = rate.exists ? rate.data() : {};
    const inWindow = Number(current.windowStartedAt || 0) > now - RATE_WINDOW_MS;
    const count = inWindow ? Number(current.count || 0) : 0;
    if (count >= RATE_LIMIT) throw new HttpsError('resource-exhausted', 'Thao tác quá nhanh. Vui lòng thử lại sau.');
    tx.set(rateRef, { windowStartedAt: inWindow ? current.windowStartedAt : now, count: count + 1, updatedAt: FieldValue.serverTimestamp() });
    tx.set(requestRef, { action, status: 'processing', createdAt: FieldValue.serverTimestamp(), expiresAt: new Date(now + PROCESSING_TTL_MS) });
    return { repeated: false, requestRef };
  });
}

async function releaseRequest(requestRef) {
  await requestRef.delete().catch(() => {});
}

async function assertActiveLineage(target) {
  if (!target.ancestorUids.length) return;
  const snapshots = await db.getAll(...target.ancestorUids.map(uid => db.doc(`users/${uid}`)));
  if (snapshots.some(snapshot => !snapshot.exists || snapshot.data().status !== 'active')) {
    throw new HttpsError('permission-denied', 'Cây tài khoản đã bị vô hiệu hóa.');
  }
}

function auditRecord(actor, action, targetUid, requestId, after, reason = '') {
  return {
    actorUid: actor.uid,
    actorRole: actor.role,
    targetUid,
    action,
    targetType: 'user',
    targetId: targetUid,
    scopeType: null,
    scopeId: null,
    before: {},
    after,
    reason,
    result: 'success',
    requestId,
    createdAt: FieldValue.serverTimestamp()
  };
}

export const createManagedAccount = onCall(callableOptions, async request => {
  await assertEnabled();
  const actorUid = requireAuth(request);
  const { requestId, role, displayName, reason = '' } = request.data || {};
  const gate = await guardRequest(actorUid, 'create', requestId);
  if (gate.repeated) return gate.result;
  let user = null;
  try {
    const actor = await profile(actorUid);
    if (!canCreateManagedChild(actor, role)) throw new HttpsError('permission-denied', 'Không được tạo role này.');
    const name = normalizeManagedDisplayName(displayName);
    const children = await db.collection('managedAccounts').where('parentUid', '==', actorUid).limit(MAX_CHILDREN + 1).get();
    if (children.size >= MAX_CHILDREN) throw new HttpsError('resource-exhausted', `Mỗi tài khoản chỉ được tối đa ${MAX_CHILDREN} tài khoản con.`);
    user = await auth.createUser({ displayName: name, disabled: false });
    const rootUid = actor.rootUid || actor.uid;
    const depth = Number(actor.depth || 0) + 1;
    const ancestorUids = [...(actor.ancestorUids || []), actor.uid];
    const userData = {
      uid: user.uid, email: '', displayName: name, photoURL: '', role, status: 'active',
      accountType: role === 'mod' ? 'staff' : 'personal', titleCode: 'student',
      title: 'Sinh viên', // chức danh chỉ là ghi chú, không theo vai trò
      isManaged: true, parentUid: actor.uid, rootUid, depth, ancestorUids, createdBy: actor.uid,
      createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), approvedAt: FieldValue.serverTimestamp(),
      approvedBy: actor.uid, lastLoginAt: null, lastActiveAt: null, schemaVersion: 3
    };
    const result = { uid: user.uid, role, displayName: name, parentUid: actor.uid, rootUid, depth };
    const batch = db.batch();
    batch.create(db.doc(`users/${user.uid}`), userData);
    batch.create(db.doc(`managedAccounts/${user.uid}`), { displayName: name, parentUid: actor.uid, rootUid, role, status: 'active', depth, ancestorUids, createdBy: actor.uid, createdAt: FieldValue.serverTimestamp() });
    batch.create(db.collection('auditLogs').doc(), auditRecord(actor, 'managed_account.created', user.uid, requestId, result, reason));
    batch.update(gate.requestRef, { status: 'completed', result, completedAt: FieldValue.serverTimestamp(), expiresAt: new Date(Date.now() + 86_400_000) });
    await batch.commit();
    return result;
  } catch (error) {
    if (user) await auth.deleteUser(user.uid).catch(() => {});
    await releaseRequest(gate.requestRef);
    throw error;
  }
});

export const issueManagedAccountToken = onCall(callableOptions, async request => {
  await assertEnabled();
  const actorUid = requireAuth(request);
  const { requestId, targetUid } = request.data || {};
  const gate = await guardRequest(actorUid, 'token', requestId);
  try {
    const effectiveTargetUid = gate.repeated ? gate.result.uid : String(targetUid || '');
    const [actor, target] = await Promise.all([profile(actorUid), profile(effectiveTargetUid)]);
    if (!canIssueManagedToken(actor, target)) throw new HttpsError('permission-denied', 'Không được chuyển sang tài khoản này.');
    await assertActiveLineage(target);
    const token = await auth.createCustomToken(target.uid, { managed: true, rootUid: target.rootUid, parentUid: target.parentUid });
    if (!gate.repeated) {
      const batch = db.batch();
      batch.create(db.collection('auditLogs').doc(), auditRecord(actor, 'managed_account.session_issued', target.uid, requestId, { role: target.role }));
      batch.update(gate.requestRef, { status: 'completed', result: { uid: target.uid }, completedAt: FieldValue.serverTimestamp(), expiresAt: new Date(Date.now() + 86_400_000) });
      await batch.commit();
    }
    return { token, uid: target.uid };
  } catch (error) {
    if (!gate.repeated) await releaseRequest(gate.requestRef);
    throw error;
  }
});

export const disableManagedAccount = onCall(callableOptions, async request => {
  await assertEnabled();
  const actorUid = requireAuth(request);
  const { requestId, targetUid, reason = '' } = request.data || {};
  const gate = await guardRequest(actorUid, 'disable', requestId);
  if (gate.repeated) return gate.result;
  let disabledUid = null;
  try {
    const [actor, target] = await Promise.all([profile(actorUid), profile(String(targetUid || ''))]);
    if (!canIssueManagedToken(actor, target)) throw new HttpsError('permission-denied', 'Không được vô hiệu hóa tài khoản này.');
    await auth.updateUser(target.uid, { disabled: true });
    disabledUid = target.uid;
    const result = { uid: target.uid, status: 'disabled' };
    const batch = db.batch();
    batch.update(db.doc(`users/${target.uid}`), { status: 'disabled', updatedAt: FieldValue.serverTimestamp() });
    batch.update(db.doc(`managedAccounts/${target.uid}`), { status: 'disabled', updatedAt: FieldValue.serverTimestamp() });
    batch.create(db.collection('auditLogs').doc(), auditRecord(actor, 'managed_account.disabled', target.uid, requestId, result, reason));
    batch.update(gate.requestRef, { status: 'completed', result, completedAt: FieldValue.serverTimestamp(), expiresAt: new Date(Date.now() + 86_400_000) });
    await batch.commit();
    return result;
  } catch (error) {
    if (disabledUid) await auth.updateUser(disabledUid, { disabled: false }).catch(() => {});
    await releaseRequest(gate.requestRef);
    throw error;
  }
});

// ---------- Đáp án Phòng tập (0.7.4) ----------
// Một máy, nhiều yêu cầu cùng lúc (cả lớp làm bài): bộ nhớ tạm đáp án và bộ đếm giới hạn dùng chung trong máy đó.
const answerOptions = { ...callableOptions, memory: '512MiB', cpu: 1, concurrency: 40, timeoutSeconds: 15 };
const answers = createAnswerService({ db });
const limiter = createLimiter();
// Khách không có tài khoản: đếm theo mã băm của địa chỉ IP (không lưu IP).
const visitorKey = request => {
  const ip = String(request.rawRequest?.headers?.['x-forwarded-for'] || request.rawRequest?.ip || '').split(',')[0].trim();
  return `ip:${createHash('sha256').update(`myhome-practice:${ip}`).digest('hex').slice(0, 20)}`;
};

// Admin không giới hạn: vai đọc từ hồ sơ, nhớ 10 phút trong máy.
const roles = new Map();
async function isAdminUid(uid) {
  const saved = roles.get(uid);
  if (saved && saved.at > Date.now() - 10 * 60_000) return saved.admin;
  const data = (await db.doc(`users/${uid}`).get()).data();
  const admin = data?.role === 'admin' && data?.status === 'active';
  roles.set(uid, { admin, at: Date.now() });
  if (roles.size > 5000) roles.delete(roles.keys().next().value);
  return admin;
}
const battleCounted = new Set(); // phòng đã trừ hạn mức (uid:mã phòng)
// Hết hạn mức: details.reason = 'day' (hết câu hôm nay, web báo mai học tiếp) hoặc 'minute' (hỏi dồn, thử lại sau).
const limitError = reason => new HttpsError('resource-exhausted', reason === 'day' ? 'Hôm nay đã luyện quá nhiều câu.' : 'Đang hỏi đáp án quá nhanh. Thử lại sau ít phút.', { reason });

// Một hàm cho cả hai việc để bộ đếm hạn mức (trong bộ nhớ, 1 máy) dùng chung:
//   { ids }: đáp án tối đa 5 câu (ai cũng gọi, kể cả Khách) · { battle: mã phòng }: chủ phòng lấy đáp án cả ván và khoá các câu đó.
export const practiceAnswers = onCall(answerOptions, async request => {
  if (request.data?.battle !== undefined) return battleAnswers(request);
  const ids = request.data?.ids;
  if (!validIds(ids)) throw new HttpsError('invalid-argument', 'Danh sách câu không hợp lệ.');
  const uid = request.auth?.uid;
  if (!(uid && await isAdminUid(uid)) && !limiter.take(uid ? `u:${uid}` : visitorKey(request), uid ? 'user' : 'ip', ids.length)) throw limitError(limiter.reason);
  return answers.practiceAnswers(ids);
});

async function battleAnswers(request) {
  const uid = requireAuth(request);
  const code = request.data?.battle;
  if (!validBattleCode(code)) throw new HttpsError('invalid-argument', 'Mã phòng không hợp lệ.');
  const admin = await isAdminUid(uid);
  if (!admin && !limiter.take(`b:${uid}`, 'battle')) throw limitError(limiter.reason);
  // Câu lấy qua phòng thi đấu trừ chung vào hạn mức mỗi ngày của tài khoản.
  const key = `${uid}:${code}`;
  const result = await answers.battleAnswers(uid, code, count => {
    if (admin || battleCounted.has(key)) return true; // bấm Bắt đầu gọi lại cùng phòng: không tính lần nữa
    if (!limiter.take(`u:${uid}`, 'user', count)) return false;
    battleCounted.add(key);
    if (battleCounted.size > 5000) battleCounted.delete(battleCounted.values().next().value);
    return true;
  });
  if (result.error === 'resource-exhausted') throw limitError(limiter.reason || 'day');
  if (result.error) throw new HttpsError(result.error, 'Chỉ chủ phòng đang mở mới lấy được đáp án.');
  return result;
}

// Bảng xếp hạng (Phòng khách → Sự kiện): mỗi ngày 0:05 giờ Việt Nam tính cho ngày hôm qua, ghi vào shared/leaderboard.
// Từ 0.7.4 số thẻ / số phút lấy từ users/{uid}/studyProof (giới hạn theo giờ máy chủ); lần chạy đầu tiên ghi ngày bắt đầu áp dụng.
export const nightlyLeaderboard = onSchedule({ schedule: '5 0 * * *', timeZone: 'Asia/Ho_Chi_Minh', region: 'asia-southeast1', memory: '256MiB', timeoutSeconds: 300, maxInstances: 1, retryCount: 1 }, async () => {
  const since = await ensureStudyProofStart(db);
  const board = await buildLeaderboard(db, new Date(), { since });
  await db.doc('shared/leaderboard').set({ ...board, updatedAt: FieldValue.serverTimestamp() });
  // Dọn hỏng thì đêm sau dọn lại, không ảnh hưởng bảng xếp hạng.
  await deleteOldBattles(db).catch(error => console.error('deleteOldBattles', error));
  await stripOldPracticePacks(db).catch(error => console.error('stripOldPracticePacks', error));
  await rebuildLatestDrlRankingPublic(db).catch(error => console.error('rebuildLatestDrlRankingPublic', error));
  await syncAllBookClaims().catch(error => console.error('syncAllBookClaims', error));
});

// Mức đọc sách trong phiên đăng nhập (0.7.59, functions/src/book-claims.js): hồ sơ users/{uid} đổi vai trò/trạng thái → ghi lại claim bk.
async function syncBookClaim(uid, profile) {
  let user;
  try { user = await auth.getUser(uid); } catch (error) { if (error?.code === 'auth/user-not-found') return false; throw error; }
  const claims = nextClaims(user.customClaims || {}, profile);
  if (!claims) return false;
  await auth.setCustomUserClaims(uid, claims);
  return true;
}
// Mỗi đêm đối chiếu lại toàn bộ (tài khoản cũ chưa có bk, hoặc lần ghi trước bị lỗi).
async function syncAllBookClaims() {
  const users = await db.collection('users').get();
  let changed = 0;
  for (const doc of users.docs) if (await syncBookClaim(doc.id, doc.data()).catch(error => { console.error('syncBookClaim', doc.id, error); return false; })) changed += 1;
  if (changed) console.log('syncAllBookClaims', changed);
}
export const bookClaims = onDocumentWritten({ document: 'users/{uid}', region: 'asia-southeast1', memory: '256MiB', maxInstances: 2 }, async event => {
  const before = event.data?.before?.data();
  const after = event.data?.after?.data();
  if (before && after && before.role === after.role && before.status === after.status) return;
  await syncBookClaim(event.params.uid, after);
});

// Bảng xếp hạng ĐRL cho Khách (0.7.25): drlScores/{uid} đổi → ghi lại shared/drlRanking (chỉ tên, tổng, xếp loại).
export const drlRankingPublic = onDocumentWritten({ document: 'drlScores/{uid}', region: 'asia-southeast1', memory: '256MiB', maxInstances: 2 }, async event => {
  const semester = event.data?.after?.data()?.semester || event.data?.before?.data()?.semester || '';
  await rebuildDrlRankingPublic(db, semester);
});
