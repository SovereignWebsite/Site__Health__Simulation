// The site menu under the family bar (cg-1 PR #5, brief 2a F4): every page with the bar carries exactly the links in
// site/family/family.json (this site's entry), in order, with aria-current on the page it names, and loads local-nav.css; the stylesheet
// leaves the family bar alone. tools/build_local.py writes these headers; this test fails when a page drifts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

// This site's own entry in the family file (Site__Health 924e835), the one source of the menu.
const menu = JSON.parse(readFileSync('site/family/family.json', 'utf8')).sites.find((x) => x.id === 'simulation').menu;
const pages = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? pages(`${dir}/${e.name}`) : e.name === 'index.html' ? [`${dir}/${e.name}`] : []);
const withBar = pages('site').filter((f) => readFileSync(f, 'utf8').includes('data-health-family'));

test('every page with the family bar has the site menu from family.json', () => {
  assert.ok(withBar.length >= 12, 'the pages are found');
  for (const file of withBar) {
    const html = readFileSync(file, 'utf8');
    const path = '/' + file.slice('site/'.length).replace(/index\.html$/, '');
    const nav = html.match(/<nav class="own local-links" aria-label="This site">([\s\S]*?)<\/nav>/);
    assert.ok(nav, `${file}: the site menu`);
    const links = [...nav[1].matchAll(/<a href="([^"]+)"( aria-current="page")?>([^<]+)<\/a>/g)].map((m) => [m[3], m[1], !!m[2]]);
    assert.deepEqual(links.map(([t, u]) => [t, u]), menu.links, `${file}: the menu's links, in order`);
    for (const [, u, current] of links) assert.equal(current, u === path, `${file}: aria-current only on ${path}`);
    assert.ok(html.includes(`<a class="clinic" href="${menu.clinic[1]}">${menu.clinic[0]} <span aria-hidden="true">↗</span></a>`), `${file}: For clinics`);
    assert.ok(html.includes('<link rel="stylesheet" href="/assets/local-nav.css">'), `${file}: local-nav.css`);
    assert.equal((html.match(/class="own local-links"/g) || []).length, 1, `${file}: one site menu`);
  }
});

test('every menu link points at a page that exists, or at the Platform site', () => {
  for (const [, url] of [...menu.links, menu.clinic]) {
    if (url.startsWith('/')) assert.ok(withBar.includes(`site${url}index.html`), `${url} exists`);
    else assert.match(url, /^https:\/\/platform\.health\.sovereignweb\.site\//);
  }
});
