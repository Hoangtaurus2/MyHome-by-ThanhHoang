import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

// Frontend: emulator mode connects every Firebase app (root + managed secondary) to local emulators.
const firebaseSource = read('src/firebase.js');
assert.match(firebaseSource, /connectAuthEmulator/);
assert.match(firebaseSource, /connectFirestoreEmulator/);
assert.match(firebaseSource, /connectFunctionsEmulator/);
assert.match(firebaseSource, /const useEmulators = import\.meta\.env\.MODE === 'emulator'/);
assert.match(firebaseSource, /function createSession\(app\)/);
assert.match(firebaseSource, /createSession\(rootApp\)/);
assert.match(firebaseSource, /createSession\(app\)/);
assert.match(firebaseSource, /if \(useEmulators\) return null;/, 'emulator mode must not call real App Check');

// Emulator env uses a demo- project so nothing can reach real Firebase resources.
const emulatorEnv = read('.env.emulator');
assert.match(emulatorEnv, /^VITE_FIREBASE_PROJECT_ID=demo-my-home-local$/m);
assert.doesNotMatch(emulatorEnv, /APPCHECK/);
assert.doesNotMatch(emulatorEnv, /my-home-by-thanh-hoang/);

// Functions: App Check stays enforced everywhere except the local emulator project.
const functionsSource = read('functions/index.js');
assert.match(functionsSource, /process\.env\.FUNCTIONS_EMULATOR === 'true'/);
assert.match(functionsSource, /process\.env\.MYHOME_LOCAL_SKIP_APPCHECK === 'true'/);
assert.match(functionsSource, /enforceAppCheck: !skipLocalAppCheck/);
const functionsLocalEnv = read('functions/.env.demo-my-home-local');
assert.match(functionsLocalEnv, /^MYHOME_LOCAL_SKIP_APPCHECK=true$/m);
assert.ok(!existsSync(new URL('../functions/.env', import.meta.url)), 'no project-wide functions .env that could reach Dev/Production');
assert.ok(!existsSync(new URL('../functions/.env.my-home-by-thanh-hoang-dev', import.meta.url)));
assert.ok(!existsSync(new URL('../functions/.env.my-home-by-thanh-hoang', import.meta.url)));

// firebase.json emulator ports and npm scripts.
const firebaseJson = JSON.parse(read('firebase.json'));
assert.equal(firebaseJson.emulators.auth.port, 9099);
assert.equal(firebaseJson.emulators.firestore.port, 8080);
assert.equal(firebaseJson.emulators.functions.port, 5001);
assert.equal(firebaseJson.emulators.ui.enabled, true);
const pkg = JSON.parse(read('package.json'));
assert.match(pkg.scripts.local, /scripts\/local\.mjs/);
assert.match(pkg.scripts['dev:emulator'], /--mode emulator/);
const localScript = read('scripts/local.mjs');
assert.match(localScript, /demo-my-home-local/);
assert.match(localScript, /--export-on-exit/);
assert.doesNotMatch(localScript, /my-home-by-thanh-hoang/);

// Local data and env exceptions in .gitignore.
const gitignore = read('.gitignore');
assert.match(gitignore, /^\.emulator-data\/$/m);
assert.match(gitignore, /^!\.env\.emulator$/m);
assert.match(gitignore, /^!functions\/\.env\.demo-my-home-local$/m);

console.log('PASS local emulator environment');

// Popup bị chặn → fallback signInWithRedirect.
const authSource = read('src/modules/auth.js');
assert.match(authSource, /error\?\.code === 'auth\/popup-blocked'/);
assert.match(authSource, /await signInWithRedirect\(auth, provider, signInResolver\)/);
console.log('PASS popup-blocked redirect fallback');

// Emulator traffic is proxied through the Vite origin (single port for the browser).
const viteConfig = read('vite.config.js');
for (const prefix of ['/identitytoolkit.googleapis.com', '/securetoken.googleapis.com', '/emulator', '/google.firestore.v1.Firestore', '/v1/projects']) {
  assert.ok(viteConfig.includes(`'${prefix}'`), prefix);
}
assert.match(viteConfig, /mode === 'emulator'/);
assert.match(viteConfig, /demo-my-home-local/);
console.log('PASS emulator proxy through Vite');
