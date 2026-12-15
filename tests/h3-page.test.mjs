// The H3 Tier B page must say what results.json says (cl-1.google.dev H3-5).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { h3Table, h3Ranges } from '../sim/h3-tier-b/table.mjs';

const R = JSON.parse(readFileSync('site/runs/h3-tier-b/results.json', 'utf8'));
const page = readFileSync('site/runs/h3-tier-b/index.html', 'utf8');
const g = h3Ranges(R);
const n1 = (v) => Math.abs(v).toFixed(1), n2 = (v) => v.toFixed(2);

test('the results table on the page is exactly the one built from results.json', () => {
  assert.ok(page.includes(h3Table(R)));
});

test('signs hold in every case: varus and internal rotation at maximum external rotation, valgus at impact', () => {
  for (const c of R.cases) for (const k of ['baseline', 'reduced_er']) {
    assert.ok(c[k].varus_at_max_er > 0 && c[k].ir_at_max_er > 0 && c[k].valgus_peak < 0, `${k}`);
    assert.ok(c[k].max_accel_error_rad_s2 < 1e-8);
  }
});

test('the headline numbers in the text match results.json', () => {
  assert.ok(page.includes(`${n2(g.ratio[0])} to ${n2(g.ratio[1])} times`));
  assert.ok(page.includes(`peaking at ${n1(g.valgus[1])} to ${n1(g.valgus[0])} N m`));
  assert.ok(page.includes(`external rotation moment peaking at ${n1(g.erPeak[1])} to ${n1(g.erPeak[0])} N m`));
  assert.ok(page.includes(`${n1(g.dIr[1])}% to ${n1(g.dIr[0])}% lower`));
  assert.ok(page.includes(`${n1(g.dVarus[1])}% to ${n1(g.dVarus[0])}% lower`));
  assert.ok(page.includes(`${n1(g.dValgus[1])}% to ${n1(g.dValgus[0])}% lower`));
  assert.ok(page.includes(`head moves at ${n1(g.head[0])} to ${n1(g.head[1])} m/s`));
  assert.ok(page.includes(`centre of mass at ${n1(g.com[0])} to ${n1(g.com[1])} m/s`));
  assert.ok(g.allLower); assert.ok(page.includes(`all ${g.n} racket and arm settings`));
});
