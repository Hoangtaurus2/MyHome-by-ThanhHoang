// Cloud Functions: tài khoản con (tạo, chuyển, khoá) và việc chạy mỗi đêm (bảng xếp hạng, mốc lửa, dọn phòng thi đấu).
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { deleteOldBattles } from './src/battle-cleanup.js';
import { buildLeaderboard } from './src/leaderboard-job.js';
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

// Bảng xếp hạng (Phòng khách → Sự kiện): mỗi ngày 0:05 giờ Việt Nam tính cho ngày hôm qua, ghi vào shared/leaderboard.
export const nightlyLeaderboard = onSchedule({ schedule: '5 0 * * *', timeZone: 'Asia/Ho_Chi_Minh', region: 'asia-southeast1', memory: '256MiB', timeoutSeconds: 300, maxInstances: 1, retryCount: 1 }, async () => {
  const board = await buildLeaderboard(db);
  await db.doc('shared/leaderboard').set({ ...board, updatedAt: FieldValue.serverTimestamp() });
  // Dọn hỏng thì đêm sau dọn lại, không ảnh hưởng bảng xếp hạng.
  await deleteOldBattles(db).catch(error => console.error('deleteOldBattles', error));
});
