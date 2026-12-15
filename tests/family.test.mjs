// The health family bar and list (cl-1.health.conductor, 15 Dec 2026, from Site__Health 67e7ace).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const PINNED = { // byte-for-byte copies of Site__Health overlay/files/family at 67e7ace
  'family.json': 'daf623b050d113962516d4add271ee85baa9eb486aeeb431e8a71adcc073bc72',
  'health-family.mjs': '282ad6929e2d03b08c6cc59c3ca73f3754983c30538f86d41ccc05c3f06b8fea',
  'health-family.css': '1cb5441838fda3b3f477c35073f27d9e072e1cec8af9ec9bd91c3e369a5339f7',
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
