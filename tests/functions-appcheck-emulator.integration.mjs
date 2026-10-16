import assert from 'node:assert/strict';

const projectId = process.env.GCLOUD_PROJECT || 'demo-my-home-appcheck';
const functionsHost = process.env.FUNCTIONS_EMULATOR_HOST || '127.0.0.1:5001';
const endpoint = `http://${functionsHost}/${projectId}/asia-southeast1/createManagedAccount`;
const appId = '1:997839560894:web:ab3200a3a1fbe7ec167eef';

function unsignedJwt(payload) {
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${encode({ alg: 'none', typ: 'JWT' })}.${encode(payload)}.`;
}

function appCheckToken(source) {
  const now = Math.floor(Date.now() / 1000);
  return unsignedJwt({
    aud: [projectId],
    app_id: appId,
    exp: now + 3600,
    iat: now,
    iss: `https://firebaseappcheck.googleapis.com/${projectId}`,
    sub: appId,
    source
  });
}

async function call(headers = {}) {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ data: {} })
  });
  return { status: response.status, body: await response.json() };
}

const missing = await call();
assert.equal(missing.status, 401);
assert.equal(missing.body.error.status, 'UNAUTHENTICATED');
assert.equal(missing.body.error.message, 'Unauthenticated');

for (const source of ['root', 'managed-secondary']) {
  const accepted = await call({ 'X-Firebase-AppCheck': appCheckToken(source) });
  assert.equal(accepted.status, 401, `${source}: handler should require Firebase Auth`);
  assert.equal(accepted.body.error.status, 'UNAUTHENTICATED');
  assert.equal(accepted.body.error.message, 'Cần đăng nhập.');
}

console.log('PASS Functions Emulator App Check enforcement');
