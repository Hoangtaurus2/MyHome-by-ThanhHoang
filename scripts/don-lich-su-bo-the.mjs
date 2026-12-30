// Dọn lịch sử bộ thẻ (ankiDeckHistory) một lần: mỗi bộ thẻ giữ 10 bản lưu mới nhất, xoá bản cũ hơn.
// Trước khi xoá luôn chép TOÀN BỘ ankiDeckHistory ra sao-luu/<ngày>_lich-su-bo-the/ (và lên Drive khi chạy Production).
// usage: node scripts/don-lich-su-bo-the.mjs            (Local emulator 127.0.0.1:8080, phải đang chạy npm run local)
//        node scripts/don-lich-su-bo-the.mjs --production   (CHỈ chạy khi anh gõ "Phát hành chính thức")
//        thêm --dry để chỉ đếm, không xoá.
//        --restore <file.json>: Local thôi, ghi lại các bản trong file sao lưu trước (rồi dọn như thường).
import { createRequire } from 'module';
import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import { execFileSync } from 'child_process';

const KEEP = 10;
const production = process.argv.includes('--production');
const dry = process.argv.includes('--dry');
const PROD = 'my-home-by-thanh-hoang';
const root = production ? `projects/${PROD}/databases/(default)/documents` : 'projects/demo-my-home-local/databases/(default)/documents';

let get, commit;
if (production) {
  const require = createRequire(import.meta.url);
  const FT = '/Users/taurus/.local/lib/node_modules/firebase-tools/lib';
  const { requireAuth } = require(`${FT}/requireAuth`);
  const { Client } = require(`${FT}/apiv2`);
  const account = require(`${FT}/auth`).getGlobalDefaultAccount();
  await requireAuth({ project: PROD, user: account.user, tokens: account.tokens });
  const client = new Client({ urlPrefix: 'https://firestore.googleapis.com', apiVersion: 'v1', auth: true });
  get = async (path, queryParams) => (await client.get(path, { queryParams })).body;
  commit = async writes => client.post(`${root}:commit`, { writes });
} else {
  const base = 'http://127.0.0.1:8080/v1';
  const headers = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
  get = async (path, params) => { const r = await fetch(`${base}/${path}?${new URLSearchParams(params)}`, { headers }); if (!r.ok) throw new Error(`${r.status} ${await r.text()}`); return r.json(); };
  commit = async writes => { const r = await fetch(`${base}/${root}:commit`, { method: 'POST', headers, body: JSON.stringify({ writes }) }); if (!r.ok) throw new Error(`commit ${r.status} ${await r.text()}`); };
}

const restoreAt = process.argv.indexOf('--restore');
if (restoreAt > 0) {
  if (production) throw new Error('--restore chỉ dùng cho Local.');
  const saved = JSON.parse(readFileSync(process.argv[restoreAt + 1], 'utf8'));
  for (let at = 0; at < saved.length; at += 20) await commit(saved.slice(at, at + 20).map(item => ({ update: { name: item.name, fields: item.fields } })));
  console.log(`Đã ghi lại ${saved.length} bản lưu từ sao lưu.`);
}

const docs = [];
let pageToken;
do {
  const body = await get(`${root}/ankiDeckHistory`, { pageSize: '300', ...(pageToken ? { pageToken } : {}) });
  docs.push(...(body.documents || []));
  pageToken = body.nextPageToken;
} while (pageToken);

const version = item => Number(item.fields?.version?.integerValue || 0);
const byDeck = new Map();
for (const item of docs) { const id = item.fields?.deckId?.stringValue || ''; byDeck.set(id, [...(byDeck.get(id) || []), item]); }
const drop = [...byDeck.values()].flatMap(list => list.sort((a, b) => version(b) - version(a)).slice(KEEP));
console.log(`${production ? 'Production' : 'Local'}: ${docs.length} bản lưu của ${byDeck.size} bộ thẻ, mỗi bộ giữ ${KEEP}, xoá ${drop.length}, còn ${docs.length - drop.length}.`);
if (!drop.length || dry) process.exit(0);

// Sao lưu trước khi xoá.
const stamp = new Date().toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '_');
const folder = `sao-luu/${stamp}_lich-su-bo-the-${production ? 'production' : 'local'}`;
mkdirSync(folder, { recursive: true });
writeFileSync(`${folder}/ankiDeckHistory.json`, JSON.stringify(docs));
console.log(`Đã chép ${docs.length} bản lưu vào ${folder}/ankiDeckHistory.json`);
if (production) {
  execFileSync('rclone', ['copy', folder, `myhome-drive:myhome/${folder.replace('sao-luu/', '')}`], { stdio: 'inherit' });
  const listed = execFileSync('rclone', ['lsf', `myhome-drive:myhome/${folder.replace('sao-luu/', '')}`], { encoding: 'utf8' });
  if (!listed.includes('ankiDeckHistory.json')) throw new Error('Chưa thấy bản sao lưu trên Drive, dừng, không xoá.');
  console.log('Đã sao lưu lên Drive.');
}

for (let at = 0; at < drop.length; at += 200) await commit(drop.slice(at, at + 200).map(item => ({ delete: item.name })));
console.log(`Đã xoá ${drop.length} bản lưu cũ, còn ${docs.length - drop.length}.`);
