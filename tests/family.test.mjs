// The health family bar and list (cl-1.health.conductor; files from Site__Health 924e835, 16 Dec 2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const PINNED = { // byte-for-byte copies of Site__Health site/family at 924e835 (menus; bar focus from 7c73a03); fonts unchanged since 3b60e77
  'family.json': '85464596b2071920eb3ea8962386caaa471eb24322b1c1dd8c5cb764e01871a7',
  'health-family.mjs': '282ad6929e2d03b08c6cc59c3ca73f3754983c30538f86d41ccc05c3f06b8fea',
  'health-family.css': '74939987f5257e38b41e9545583fa2ba53df7ce7ca0682db7cf6fbea22ba29c6',
  'fonts/DMSans_400Regular.woff': '526a747ed43de2b823a6678ca214cb691be0a75b9ed8fc40cd92e8809b881427',
  'fonts/DMSans_700Bold.woff': '0d9f38fa8d524dacae577263afa3df290c80deef2ae0b0c211800013881c4a79',
  'fonts/OFL.txt': '9af36190332437f5ecd09974de43c1f7c77a310a996cdd8ceb25628b458840e1',
};
const pages = [];
const walk = (d) => { for (const x of readdirSync(d, { withFileTypes: true })) { const p = join(d, x.name); if (x.isDirectory()) walk(p); else if (x.name.endsWith('.html')) pages.push(p); } };
walk('site');

test('the family files are the pinned copies', () => {
  for (const [f, h] of Object.entries(PINNED)) assert.equal(createHash('sha256').update(readFileSync(join('site/family', f))).digest('hex'), h, f);
});

for (const p of pages) test(`${p}: one family bar, its stylesheet and script`, () => {
  const s = readFileSync(p, 'utf8');
  const count = (x) => s.split(x).length - 1;
  assert.equal(count('<nav class="health-sites" aria-label="Health family" data-health-family></nav>'), 1);
  assert.equal(count('<link rel="stylesheet" href="/family/health-family.css">'), 1);
  assert.equal(count('<script type="module" src="/family/health-family.mjs"></script>'), 1);
  assert.ok(!/mykneescore/i.test(s), 'no link to My Knee Score');
});

test('the home page lists exactly the live family sites, in order', () => {
  const F = JSON.parse(readFileSync('site/family/family.json', 'utf8'));
  const home = readFileSync('site/index.html', 'utf8');
  const list = home.slice(home.indexOf('<ul class="plain" data-family-list>'), home.indexOf('</ul>', home.indexOf('data-family-list')));
  const urls = [...list.matchAll(/<a href="([^"]+)">/g)].map((m) => m[1]);
  assert.deepEqual(urls, F.sites.filter((x) => x.live === true).map((x) => x.url));
});
