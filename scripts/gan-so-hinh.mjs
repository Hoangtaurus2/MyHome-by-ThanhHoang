// Sách dịch – chế độ Điện thoại: đọc vị trí các số chú thích trên hình (Apple Vision, chỉ chạy trên Mac)
// rồi ghi vào thẻ <img data-bk-pins="[[số,x,y,w,h],…]"> (toạ độ 0..1) để app đặt tên chú thích đúng chỗ số.
// Chạy: node scripts/gan-so-hinh.mjs <chương.html> [<chương-đã-gắn.html>] — không ghi tên ra thì ghi đè file vào.
// Hình đã có data-bk-pins thì không đọc lại, chỉ sửa (0.7.69: xét lại 6/9 theo nét chữ, bỏ số bé bất thường).
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pinsFromOcr, answerCount, fixPins, readPins } from '../src/modules/translated-books-pins.js';

const [input, output = input] = process.argv.slice(2);
if (!input) { console.error('Cách dùng: node scripts/gan-so-hinh.mjs <chương.html> [<ra.html>]'); process.exit(1); }
const work = mkdtempSync(join(tmpdir(), 'gan-so-hinh-'));
const ocrBin = join(work, 'doc-so-hinh');
execFileSync('swiftc', ['-O', join(dirname(fileURLToPath(import.meta.url)), 'doc-so-hinh.swift'), '-o', ocrBin]);

let html = readFileSync(input, 'utf8');
const sections = [...html.matchAll(/<section\b[\s\S]*?<\/section>/g)];
// Mặt hình = trang có <img> đứng ngay trước trang có danh sách đáp án.
const jobs = [];
sections.forEach((section, index) => {
  const count = answerCount(section[0]);
  if (!count || index === 0) return;
  const front = sections[index - 1];
  // Lấy hình lớn nhất trên mặt hình (bỏ qua hình nhỏ trang trí ở đầu thẻ).
  const img = [...front[0].matchAll(/<img\b[^>]*?src="data:image\/([a-z]+);base64,([^"]+)"[^>]*>/g)].sort((a, b) => b[2].length - a[2].length)[0];
  if (!img) return;
  const old = img[0].match(/data-bk-pins="([^"]*)"/);
  const file = join(work, `h${jobs.length}.${img[1]}`);
  writeFileSync(file, Buffer.from(img[2], 'base64'));
  jobs.push({ file, count, tag: img[0], at: front.index + front[0].indexOf(img[0]), old: old ? readPins(old[1]) : null });
});
const fresh = jobs.filter(job => !job.old);
const lines = fresh.length ? execFileSync(ocrBin, fresh.map(job => job.file), { maxBuffer: 64 << 20 }).toString().split('\n') : [];
const byFile = new Map();
let current = null;
for (const line of lines) {
  const cells = line.split('\t');
  if (cells[0] === 'FILE') { current = []; byFile.set(cells[1], current); }
  else if (current && cells.length >= 5) current.push({ text: cells[0], x: +cells[1], y: +cells[2], w: +cells[3], h: +cells[4], box: cells[5] === 'box' });
}
// Vòng kín của các số 6/9 (xem fixPins).
const inkFor = job => {
  const pins = job.old || pinsFromOcr(byFile.get(job.file) || [], job.count);
  const asked = pins.filter(pin => pin[0] === 6 || pin[0] === 9);
  const out = asked.length ? execFileSync(ocrBin, ['--ink', job.file], { input: asked.map(pin => pin.slice(1).join(' ')).join('\n') + '\n' }).toString().trim().split('\n') : [];
  const ink = new Map(asked.map((pin, i) => [pin, (out[i] || '').split(' ').map(Number)]));
  return { pins, inkOf: pin => ink.get(pin)?.length === 2 ? ink.get(pin) : null };
};
let found = 0, wanted = 0, changed = 0;
// Ghi từ cuối lên để vị trí các thẻ phía trước không lệch.
for (const job of [...jobs].sort((a, b) => b.at - a.at)) {
  const { pins: raw, inkOf } = inkFor(job);
  const pins = fixPins(raw, job.count, inkOf);
  if (JSON.stringify(pins) !== JSON.stringify(raw)) changed += 1;
  found += new Set(pins.map(pin => pin[0])).size; wanted += job.count;
  const tag = job.tag.replace(/ ?data-bk-pins="[^"]*"/, '').replace(/^<img\b/, `<img data-bk-pins="${JSON.stringify(pins)}"`);
  html = html.slice(0, job.at) + tag + html.slice(job.at + job.tag.length);
}
writeFileSync(output, html);
rmSync(work, { recursive: true, force: true });
console.log(`${jobs.length} hình (sửa ${changed}), tìm được ${found}/${wanted} số chú thích (${wanted ? Math.round(found / wanted * 100) : 0}%) → ${output}`);
