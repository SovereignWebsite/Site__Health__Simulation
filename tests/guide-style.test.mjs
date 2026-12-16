// The site's own styles leave the shared family bar to /family/, add no generated words, and the home page's link lists
// hold one link per item (cl-8 review of cg-1 PR #3, S3-1 and S3-2; widened for cl-8.programme.dev S3-R2, after the
// hub's bar test, Site__Health b52b7df).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const strip = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '');
const split = (sel) => { const out = []; let depth = 0, cur = ''; for (const ch of sel) { if (ch === '(') depth++; if (ch === ')') depth--; if (ch === ',' && !depth) { out.push(cur.trim()); cur = ''; } else cur += ch; } out.push(cur.trim()); return out.filter(Boolean); };
// Innermost rules only (selector { declarations }), so rules inside @media are found too.
const rules = (t) => [...strip(t).matchAll(/([^{}]*)\{([^{}]*)\}/g)].map(([, sel, body]) => [split(sel), body]);
const sheets = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? sheets(`${dir}/${e.name}`) : e.name.endsWith('.css') ? [`${dir}/${e.name}`] : []);

test('no stylesheet under site/assets/ styles the family bar, in any selector of any rule', () => {
  const files = sheets('site/assets');
  assert.ok(files.includes('site/assets/guide.css'), 'guide.css is checked');
  for (const file of files) for (const [sels] of rules(readFileSync(file, 'utf8')))
    for (const sel of sels) assert.ok(!sel.includes('health-sites'), `${file}: ${sel}: the family bar is styled only in /family/health-family.css`);
});

test('no stylesheet under site/assets/ generates words with content:', () => {
  for (const file of sheets('site/assets')) for (const [sels, body] of rules(readFileSync(file, 'utf8'))) {
    for (const m of body.matchAll(/(?:^|[;\s])content:\s*("([^"]*)"|'([^']*)'|[^;]+)/g)) {
      const text = m[2] ?? m[3] ?? m[1];
      if (/^\s*(none|normal)\s*$/.test(text)) continue;
      assert.doesNotMatch(text, /[\p{L}\p{N}]/u, `${file}: ${sels.join(', ')}: generated text "${text.trim()}"`);
    }
  }
});

test('every menu item on the home page (a list item made only of links) holds exactly one link', () => {
  const page = readFileSync('site/index.html', 'utf8');
  const items = [...page.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map((m) => m[1]);
  // A sentence that mentions two pages is prose, not a menu item: only items with nothing but links are checked.
  const menu = items.filter((li) => /<a\b/.test(li) && !li.replace(/<a\b[\s\S]*?<\/a>/g, '').replace(/<[^>]+>/g, '').trim());
  assert.ok(menu.length >= 10, 'the menu items are found');
  for (const li of menu) assert.equal((li.match(/<a\b/g) || []).length, 1, `one link per item: ${li.trim().slice(0, 80)}`);
});

test('the site focus ring stays off the family bar (programme.dev FR-1): every :focus-visible rule is scoped to the site', () => {
  // Allowed: a ring inside the site's own header, main, credit menu, study or switcher. Not allowed: one that reaches
  // the whole page (nothing before it, or only body, html or :root), which also lands on the teal bar's links.
  // A name inside :has() or :not() only tests the page, it does not scope the ring (programme.dev SM-N2:
  // `body:has(main) :focus-visible` reaches the bar), so those are removed before the check.
  const site = /(header\.guide-head|\bmain\b|\.family-credit|\.study|\.switcher)/;
  const unscoped = (s) => s.replace(/:(has|not)\((?:[^()]|\([^()]*\))*\)/g, '');
  let found = 0;
  for (const file of sheets('site/assets')) for (const [sels] of rules(readFileSync(file, 'utf8')))
    for (const sel of sels.filter((x) => x.includes(':focus-visible'))) {
      found++;
      const scope = unscoped(sel.slice(0, sel.indexOf(':focus-visible')));
      assert.match(scope, site, `${file}: ${sel}: scope the ring to the site, not the whole page`);
    }
  assert.ok(found >= 2, 'the focus rules are found');
});
