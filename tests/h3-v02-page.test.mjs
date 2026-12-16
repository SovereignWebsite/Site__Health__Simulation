// The H3 v0.2 stage 1 page says what its results.json says.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { v2Table, v2Numbers } from '../sim/h3-v0.2/table.mjs';

const R = JSON.parse(readFileSync('site/runs/h3-v0.2/results.json', 'utf8'));
const page = readFileSync('site/runs/h3-v0.2/index.html', 'utf8');
const n = v2Numbers(R), f = n.f;

test('the table on the page is exactly the one built from results.json', () => assert.ok(page.includes(v2Table(R))));
test('accelerations are reproduced in every case', () => { for (const c of R.cases) assert.ok(c.max_accel_error_rad_s2 < 1e-8); });
test('the not-fit verdict follows from the numbers: extension at the start, flexion at impact, with every racket', () => {
  assert.ok(n.allRacketStartExtension); assert.ok(n.allRacketImpactFlexion);
  assert.match(page, /not fit/i);
});
test('the headline numbers match results.json', () => {
  assert.ok(page.includes(`${f(n.startRacket[1])} to ${f(n.startRacket[0])} N m at the start`));
  assert.ok(page.includes(`+${f(n.impactExtended[0])} to +${f(n.impactExtended[1])} N m`));
  assert.ok(page.includes(`+${f(n.impactFlexing[0])} to +${f(n.impactFlexing[1])} N m`));
  assert.ok(page.includes(`only ${f(n.startNone[1])} to ${f(n.startNone[0])} N m`));
  assert.ok(page.includes(`it is ${f(n.ref.wrist_moment_at['0.0'])} N m at the start and turns to flexion at ${Math.round(n.ref.first_flexion_fraction * 100)}%`));
});

// cl-1.google.dev gen 8, L3: the case count and every value are pinned, so an edit to results.json that the page
// follows still fails. Regenerating with sim/h3-v0.2/backhand.py gives identical cases (checked in review).
import { createHash } from 'node:crypto';
test('results.json: 16 cases, with every value pinned', () => {
  assert.equal(R.cases.length, 16);
  assert.equal(createHash('sha256').update(JSON.stringify(R.cases)).digest('hex'), 'd155a7b7eb4a39166f1fa4a5cdb18bbdb5bebed8b5fcec211e02e2aaf84db548');
});
test('the page states the timing-profile limitation and the recorded check', () => {
  assert.match(page, /zero acceleration at impact/);
  assert.ok(page.includes('3fe507c'));
});
