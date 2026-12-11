import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { buildLeaderboard } from './src/leaderboard-job.js';
import { normalizeWrite, writeTab } from './src/drl-sheet.js';
import { PREP_SCHEMA, aidDocId, canUseGemini, guideInstruction, guideLimitFor, normalizeGeminiKey, normalizeGuideRequest, parsePrep } from './src/card-guide-prompt.js';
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

// ---- Nút Dịch ở Phòng học: Gemini dạy cách làm câu hỏi ----
// Mỗi tài khoản Member, Mod, Admin tự thêm khoá Gemini của mình (Tài khoản › Khoá Gemini); không có khoá thì không dùng được.
// Khoá cất ở aiKeys/{uid} (luật Firestore chặn mọi đọc/ghi từ trang web), chỉ hàm máy chủ đọc; trang web chỉ biết 4 ký tự cuối.
// gemini-flash-lite-latest trả lời trong vài giây; gemini-flash-latest đo ngày 2026-11-16 có lúc treo quá 90 giây nên chỉ dùng model khác làm dự phòng khi bản lite bận.
const GEMINI_MODELS = (process.env.GEMINI_MODELS || 'gemini-flash-lite-latest,gemini-2.5-flash').split(',').map(item => item.trim()).filter(Boolean);
const GEMINI_TIMEOUT_MS = 35_000;
const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const vnDay = (now = new Date()) => new Date(now.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
const aiCallableOptions = { ...callableOptions, timeoutSeconds: 90, maxInstances: 3 };

async function geminiActor(uid) {
  const actor = await profile(uid);
  if (actor.status !== 'active' || !canUseGemini(actor.role)) throw new HttpsError('permission-denied', 'Chỉ tài khoản Member, Mod, Admin dùng được Gemini.');
  return actor;
}

export const geminiKey = onCall(aiCallableOptions, async request => {
  const uid = requireAuth(request);
  await geminiActor(uid);
  const ref = db.doc(`aiKeys/${uid}`);
  const action = String(request.data?.action || 'status');
  if (action === 'remove') { await ref.delete(); return { hasKey: false }; }
  if (action === 'save') {
    const key = normalizeGeminiKey(request.data?.key);
    if (!key) throw new HttpsError('invalid-argument', 'Khoá không đúng dạng. Anh copy lại nguyên khoá ở Google AI Studio.');
    // Gọi thử Gemini để biết ngay khoá đúng hay sai.
    const check = await fetch(`${GEMINI_BASE}/models?pageSize=1`, { headers: { 'x-goog-api-key': key } });
    if (!check.ok) throw new HttpsError('invalid-argument', check.status === 429 ? 'Khoá đúng nhưng Gemini đang bận, anh lưu lại sau ít phút.' : 'Google báo khoá này không dùng được. Anh kiểm tra lại khoá.');
    await ref.set({ key, last4: key.slice(-4), updatedAt: FieldValue.serverTimestamp() });
    return { hasKey: true, last4: key.slice(-4) };
  }
  const saved = await ref.get();
  return saved.exists ? { hasKey: true, last4: saved.data().last4 || '' } : { hasKey: false };
});

export const cardGuide = onCall(aiCallableOptions, async request => {
  const uid = requireAuth(request);
  const input = normalizeGuideRequest(request.data);
  if (!input) throw new HttpsError('invalid-argument', 'Nội dung thẻ không hợp lệ.');
  const actor = await geminiActor(uid);
  const key = (await db.doc(`aiKeys/${uid}`).get()).data()?.key;
  if (!key) throw new HttpsError('failed-precondition', 'Anh chưa thêm khoá Gemini. Vào Tài khoản › Khoá Gemini để thêm.');
  // Khoá của chính người dùng nên chỉ chặn bấm dồn dập (giữ chi phí máy chủ thấp).
  const usageRef = db.doc(`guideUsage/${uid}_${vnDay()}`);
  const limit = guideLimitFor(actor.role);
  await db.runTransaction(async tx => {
    const used = Number((await tx.get(usageRef)).data()?.count || 0);
    if (used >= limit) throw new HttpsError('resource-exhausted', `Hôm nay đã dùng hết ${limit} lượt hướng dẫn.`);
    tx.set(usageRef, { uid, count: used + 1, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  });
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: guideInstruction(input) }] },
    contents: [{ role: 'user', parts: [{ text: input.content }] }],
    generationConfig: input.mode === 'prep'
      ? { temperature: 0.3, maxOutputTokens: 8192, responseMimeType: 'application/json', responseSchema: PREP_SCHEMA }
      : input.mode === 'hints'
      ? { temperature: 0.2, maxOutputTokens: 1024, responseMimeType: 'application/json' }
      : { temperature: 0.4, maxOutputTokens: 4096 }
  });
  // Model đầu bận (503/429/500) hoặc quá 35 giây thì thử model sau.
  let last = null;
  const limits = [];
  for (const model of GEMINI_MODELS) {
    let response;
    try {
      response = await fetch(`${GEMINI_BASE}/models/${model}:generateContent`, { method: 'POST', signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS), headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body });
    } catch (error) { last = { status: 'timeout', model }; console.error('Gemini timeout', model, String(error)); continue; }
    const data = await response.json().catch(() => ({}));
    if (response.ok) {
      const text = (data.candidates?.[0]?.content?.parts || []).filter(part => !part.thought).map(part => part.text || '').join('').trim();
      if (text && input.mode === 'prep') return savePrep(uid, input, text, data.modelVersion || model);
      if (text) return { text, model: data.modelVersion || model };
      last = { status: 'empty', model };
      continue;
    }
    console.error('Gemini error', model, response.status, JSON.stringify(data).slice(0, 600));
    if (response.status === 400 || response.status === 401 || response.status === 403) throw new HttpsError('failed-precondition', 'Khoá Gemini không còn dùng được. Vào Tài khoản › Khoá Gemini để thay khoá mới.');
    last = { status: response.status, model, ...(response.status === 429 ? geminiQuota(data) : {}) };
    if (response.status === 429) limits.push(last);
  }
  if (limits.length) {
    // Mọi model đều hết lượt. Hết lượt theo NGÀY thì phải chờ sang ngày (giờ Mỹ), hết theo PHÚT thì chờ vài chục giây.
    const daily = limits.every(item => item.daily);
    const retryAfter = daily ? 0 : Math.max(5, Math.min(...limits.map(item => item.retryAfter || 60)));
    throw new HttpsError('resource-exhausted', daily
      ? 'Khoá Gemini của anh đã hết lượt miễn phí hôm nay (Google đặt lại lúc nửa đêm giờ Mỹ, khoảng 15 giờ chiều giờ Việt Nam).'
      : `Gemini giới hạn số lượt mỗi phút của gói miễn phí, anh chờ khoảng ${retryAfter} giây rồi thử lại.`, { daily, retryAfter });
  }
  throw new HttpsError('unavailable', 'Gemini đang quá tải, anh bấm Thử lại sau ít giây.');
});

// Google trả 429 kèm chi tiết: QuotaFailure (quotaId có "PerDay" là hết lượt trong ngày) và RetryInfo (chờ bao lâu, vd "37s").
function geminiQuota(data) {
  const details = Array.isArray(data?.error?.details) ? data.error.details : [];
  const ids = details.flatMap(item => (item.violations || []).map(violation => String(violation.quotaId || violation.quotaMetric || '')));
  const delay = details.find(item => item.retryDelay)?.retryDelay;
  const retryAfter = Math.ceil(Number.parseFloat(String(delay || '').replace(/s$/, '')) || 0);
  return { daily: ids.some(id => /PerDay/i.test(id)), retryAfter, quota: ids.join(',') };
}

// Lưu bản làm sẵn để mọi người học thẻ này dùng lại (trang web chỉ được đọc, không được ghi: xem firestore.rules).
async function savePrep(uid, input, text, model) {
  const parsed = parsePrep(text, { pieces: input.pieces, choices: input.choices });
  if (!parsed.guide) throw new HttpsError('unavailable', 'Gemini trả về thiếu phần hướng dẫn, anh bấm Thử lại.');
  const aid = { deckId: input.deckId, cardId: input.cardId, reverse: input.reverse, hash: input.hash, lang: input.lang, kind: input.kind, ...parsed, model, by: uid };
  await db.doc(`cardAids/${aidDocId(input.deckId, input.cardId, input.reverse)}`).set({ ...aid, updatedAt: FieldValue.serverTimestamp() });
  return { aid, model };
}

// Bảng xếp hạng (Phòng khách → Sự kiện): mỗi ngày 0:05 giờ Việt Nam tính cho ngày hôm qua, ghi vào shared/leaderboard.
// Quét ĐRL trên trình duyệt (tiện ích MyHome): web gửi các dòng, máy chủ ghi vào sheet ĐRL. Chỉ Admin.
export const drlWriteTab = onCall({ ...callableOptions, timeoutSeconds: 60 }, async request => {
  const uid = requireAuth(request);
  const actor = await profile(uid);
  if (actor.status !== 'active' || actor.role !== 'admin') throw new HttpsError('permission-denied', 'Chỉ Admin ghi được sheet ĐRL.');
  const input = normalizeWrite(request.data);
  if (!input) throw new HttpsError('invalid-argument', 'Dữ liệu ghi sheet không hợp lệ.');
  try { return { written: await writeTab(input) }; }
  catch (error) { throw new HttpsError('failed-precondition', String(error?.message || error)); }
});

export const nightlyLeaderboard = onSchedule({ schedule: '5 0 * * *', timeZone: 'Asia/Ho_Chi_Minh', region: 'asia-southeast1', memory: '256MiB', timeoutSeconds: 300, maxInstances: 1, retryCount: 1 }, async () => {
  const board = await buildLeaderboard(db);
  await db.doc('shared/leaderboard').set({ ...board, updatedAt: FieldValue.serverTimestamp() });
});
