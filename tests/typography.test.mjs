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
assert.match(rule('.account-switch-row strong'), /font-size:\s*13px/);
assert.match(desktopCss, /\.account-switch-row small\s*\{[^}]*font-size:\s*11px/);
assert.ok(css.includes('@media (max-width: 600px)'));
assert.match(css, /@media \(max-width: 600px\)[\s\S]*?\.page-heading h1\s*\{\s*font-size:\s*44px;/);

console.log('PASS typography scale');
