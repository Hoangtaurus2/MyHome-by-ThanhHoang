import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const desktopCss = css.split('@media (max-width: 900px)')[0];
const rule = selector => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return desktopCss.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`))?.[1] || '';
};

assert.match(rule('.page-heading h1'), /font-size:\s*clamp\(42px,\s*5vw,\s*64px\)/);
assert.match(rule('.library-section-heading h2'), /font-size:\s*clamp\(28px,\s*3vw,\s*40px\)/);
assert.match(rule('.semester-name'), /font-size:\s*28px/);
assert.match(rule('.semester-course-item strong'), /font-size:\s*14px/);
assert.match(rule('.semester-course-lecturers'), /font-size:\s*12px/);
assert.match(rule('.course-credit'), /font-size:\s*calc\(14px \* 2 \/ 3\)/);
assert.match(rule('.study-deck-name strong'), /font-size:\s*13px/);
assert.match(rule('.study-count'), /font-size:\s*12px/);
assert.match(rule('.preview-role strong'), /font-size:\s*14px/);
assert.match(desktopCss, /\.preview-role small\s*\{[^}]*font-size:\s*11px/);
assert.ok(css.includes('@media (max-width: 600px)'));
assert.match(css, /@media \(max-width: 600px\)[\s\S]*?\.page-heading h1\s*\{\s*font-size:\s*44px;/);

console.log('PASS typography scale');

// Nút bấm có hiệu ứng khi rê chuột (đổi màu + phóng to nhẹ).
{
  const styles = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(styles, /\.text-btn:not\(:disabled\):hover[^{]*\{[^}]*background: #f6e3da; transform: scale\(var\(--hover-frame\)\);/);
  assert.match(styles, /\.icon-btn:not\(:disabled\):hover/);
  assert.match(styles, /\.outline-btn:not\(:disabled\):hover/);
  console.log('PASS buttons have hover feedback');
}

// Zoom nhẹ kiểu macOS cho mọi thứ bấm được (0.6.53), ghi trong DESIGN.md.
{
  const styles = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(styles, /@media \(hover: hover\) and \(pointer: fine\) and \(prefers-reduced-motion: no-preference\) \{\s*:where\(button, a\[href\]/);
  assert.match(styles, /:not\(:disabled, \[aria-disabled="true"\]\):hover \{ transform: scale\(var\(--hover-frame\)\); \}/);
  assert.match(styles, /--hover-frame: 1\.02;/);
  assert.match(styles, /--hover-text: 1\.0392;/);
  assert.match(styles, /--hover-solo: 1\.06;/);
  assert.match(styles, /\):hover > :where\(span, b, strong, small, em, i, svg, img\) \{ transform: scale\(var\(--hover-text\)\); \}/);
  assert.match(styles, /\.hz-t \{ pointer-events: none; \}/);
  const design = readFileSync(new URL('../docs/DESIGN.md', import.meta.url), 'utf8');
  assert.match(design, /Hover toàn web: khung phóng 2%, chữ phóng 6%/);
  console.log('PASS global hover zoom');
}

// Thẻ có khung: khung phóng 2%, nội dung phóng đủ 6% tại chỗ (anh chốt 2026-12-12). Hàng không khung (bộ thẻ): hàng đứng yên.
{
  const styles = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(styles, /\.semester-course-link:hover \{[^}]*transform: scale\(var\(--hover-frame\)\);/);
  assert.match(styles, /\.semester-course-link:hover > strong,[^{]*\{ transform: scale\(var\(--hover-text\)\); \}/);
  assert.doesNotMatch(styles, /\.study-deck-row:hover \{ transform: scale/);
  assert.match(styles, /\.study-deck-row:hover \.study-deck-name \{ transform: scale\(var\(--hover-solo\)\); \}/);
  console.log('PASS cards stay still, content zooms');
}

// Ô lựa chọn trắc nghiệm rộng cả thẻ: khung phóng 2%, chữ phóng tổng 6% (anh báo 2026-12-12, 0.6.65).
{
  const styles = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(styles, /\.study-choice:hover, \.practice-choice:hover, \.anki-choice-row:hover, [^{]*\{ transform: scale\(var\(--hover-frame\)\); \}/);
  assert.match(styles, /\.study-choice:not\(:disabled\):not\(\[aria-disabled="true"\]\):hover > span,[^{]*\{ transform: scale\(var\(--hover-text\)\); \}/);
  const quiz = readFileSync(new URL('../src/modules/practice-quiz.js', import.meta.url), 'utf8');
  assert.match(quiz, /`<span>\$\{escapeHtml\(card\.choices\[index\]\)\}<\/span>`/);
  console.log('PASS choice frames zoom 2%, text 6%');
}

// Chữ trần trong nút được bọc để phóng được (0.6.65).
{
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(main, /^startHoverText\(\);$/m);
  const helper = readFileSync(new URL('../src/modules/hover-text.js', import.meta.url), 'utf8');
  assert.match(helper, /span\.className = 'hz-t'/);
  console.log('PASS bare button text is wrapped for hover zoom');
}
