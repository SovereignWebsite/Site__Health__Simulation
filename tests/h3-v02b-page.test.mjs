// The H3 v0.2b page says what its results.json says, and states why the verdict is inconclusive.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { baselineTable, variantTable, numbers, f } from '../sim/h3-v0.2/table_b.mjs';

const dir = 'site/runs/h3-v0.2b/';
const R = JSON.parse(readFileSync(dir + 'results.json', 'utf8'));
const page = readFileSync(dir + 'index.html', 'utf8');
const n = numbers(R);

test('both tables on the page are exactly the ones built from results.json', () => {
  assert.ok(page.includes(baselineTable(R))); assert.ok(page.includes(variantTable(R)));
});
test('case counts: 2 baselines, 72 sweep cases, 20 variants', () => {
  assert.equal(R.baseline.length, 2); assert.equal(R.sweep.length, 72); assert.equal(R.variants.length, 20);
});
test('every value is pinned (regenerating with backhand_ball.py gives identical cases, checked in review)', () => {
  const h = createHash('sha256').update(JSON.stringify([R.baseline, R.sweep, R.variants, R.fit])).digest('hex');
  assert.equal(h, 'a5f76ce6441abe03a0c7994aa1e77612f65fd416bcf32891aa3e580d0258b989');
});
test('accelerations are reproduced and the ball impulse integrates to within 1%', () => {
  for (const c of [...R.baseline, ...R.sweep, ...R.variants]) {
    assert.ok(c.max_accel_error_rad_s2 < 1e-8);
    assert.ok(Math.abs(c.impulse_integrated_Ns - c.impulse_Ns) / c.impulse_Ns < 0.01);
  }
});
test('the fit verdict follows the pre-registered rule, and the page calls it inconclusive', () => {
  assert.equal(R.fit, R.baseline.every((b) => b.contact_negative_fraction >= 0.5));
  assert.ok(R.fit);
  assert.match(page, /fit by the rule, but inconclusive/);
  assert.ok(page.includes('c0a809c'));
});
test('the reason it is inconclusive is in the data: with no ball the rule is already met', () => {
  for (const b of R.baseline) assert.ok(b.no_ball.contact_negative_fraction >= 0.5);
  assert.match(page, /With no ball at all, the moment is an extension moment at exactly half/);
  for (const b of R.baseline) assert.equal(b.no_ball.contact_negative_samples * 2, b.no_ball.contact_samples);
});
test('the headline numbers match results.json', () => {
  assert.ok(page.includes(`${n.b100.contact_negative_samples} of ${n.b100.contact_samples} contact samples at 100 ms`));
  assert.ok(page.includes(`reaches ${f(n.b100.wrist_extension_peak_contact)} N m at 100 ms and ${f(n.b150.wrist_extension_peak_contact)} N m at 150 ms`));
  assert.ok(page.includes(`reaches ${f(n.b100.elbow_valgus_peak_near)} N m (valgus)`));
  assert.ok(page.includes(`peak ball forces of ${f(n.sweepForce[0], 0)} to ${f(n.sweepForce[1], 0)} N`));
  assert.ok(page.includes(`wrist extension peaks of ${f(n.sweepExt[1])} to ${f(n.sweepExt[0])} N m`));
  const pc = n.sweepFraction.map((x) => Math.round(x * 100) + '%');
  assert.ok(page.includes(`the share is ${pc[0]} to ${pc[1]}`));
});
test('the series files carry units, signs and the elbow keeper columns', () => {
  for (const b of R.baseline) for (const name of [b.series, b.series_no_ball]) {
    const s = JSON.parse(readFileSync(dir + name, 'utf8'));
    assert.equal(s.t_impact, b.duration_s);
    for (const c of ['t', 'ball_contact', 'elbow_flex_r', 'pro_sup_r', 'wrist_flex_r', 'wrist_dev_r', 'arm_rot_r', 'wrist_flex_moment_Nm', 'elbow_flex_moment_Nm', 'elbow_varus_Nm']) assert.ok(s.columns.includes(c), c);
    assert.match(s.signs, /wrist_flex_moment_Nm > 0 flexion/); assert.match(s.signs, /elbow_varus_Nm > 0 varus/);
    assert.ok(page.includes(`/runs/h3-v0.2b/${name}`));
    const ti = s.columns.indexOf('t'), wi = s.columns.indexOf('wrist_flex_moment_Nm');
    const atImpact = s.rows.find((r) => Math.abs(r[ti] - b.duration_s) < 1e-9);
    assert.ok(Math.abs(atImpact[wi] - b.wrist_moment_at_impact) < 1e-5);  // the series agrees with results.json at impact
  }
});
test('the page warns against using the moment sizes as loads', () => {
  assert.match(page, /Do not use the moment sizes on this page, or in its series files, as loads/);
  assert.match(page, /not a diagnosis/);
});
