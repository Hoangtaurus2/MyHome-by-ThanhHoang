import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const auth = readFileSync(new URL('../src/modules/auth.js', import.meta.url), 'utf8');
const cloud = readFileSync(new URL('../src/modules/cloud-store.js', import.meta.url), 'utf8');
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
const config = readFileSync(new URL('../firebase.json', import.meta.url), 'utf8');
const prodEnv = readFileSync(new URL('../.env.production', import.meta.url), 'utf8');

assert.ok(!auth.includes('PASSWORD_HASH'));
assert.ok(!auth.includes('type="password"'));
assert.ok(!auth.includes('Người nhà mẫu'));
assert.match(auth, /GoogleAuthProvider/);
assert.match(auth, /ensureUserProfile/);
assert.match(auth, /data-google-login/);
assert.match(cloud, /doc\(db, 'shared', 'library'\)/);
assert.match(cloud, /driveLinks/);
assert.match(cloud, /lecturerProfiles/);
assert.match(cloud, /migrateLocalLibraryIfEmpty/);
assert.match(cloud, /migrateLocalLibraryIfEmpty\(isAdmin = false\)/);
assert.match(cloud, /runTransaction/);
assert.match(cloud, /migrationVersion/);
assert.match(cloud, /updateDriveLinks/);
assert.match(cloud, /updateLecturerProfiles/);
assert.ok(!cloud.includes('Object.keys(cloud.driveLinks).length'));
assert.match(rules, /request\.auth\.token\.email == 'your-admin@gmail\.com'/);
assert.match(rules, /request\.auth\.token\.email_verified == true/);
assert.match(rules, /request\.auth\.token\.firebase\.sign_in_provider == 'google.com'/);
assert.match(rules, /match \/shared\/library/);
const hosting = JSON.parse(config).hosting;
assert.ok(Array.isArray(hosting));
assert.deepEqual(hosting.map(site => site.target).sort(), ['dev', 'production']);
assert.ok(hosting.every(site => site.public === 'dist'));
assert.ok(!prodEnv.includes('MEASUREMENT'));

console.log('PASS Firebase cloud integration');
