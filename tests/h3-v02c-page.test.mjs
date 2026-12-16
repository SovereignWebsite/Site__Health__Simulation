// The H3 v0.2c page says what its results.json says, the controls fail the rule, and the caveat is stated.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { runTable, variantTable, numbers, f, u } from '../sim/h3-v0.2/table_c.mjs';

const dir = 'site/runs/h3-v0.2c/';
const R = JSON.parse(readFileSync(dir + 'results.json', 'utf8'));
const page = readFileSync(dir + 'index.html', 'utf8');
const n = numbers(R);
const dw = (c) => c.end_of_contact.d_wrist_flex_r;

test('both tables on the page are exactly the ones built from results.json', () => {
  assert.ok(page.includes(runTable(R))); assert.ok(page.includes(variantTable(R)));
});
test('case counts: 2 baselines, 4 controls, 72 sweep cases, 20 variants', () => {
  assert.equal(R.baseline.length, 2); assert.equal(R.controls.length, 4); assert.equal(R.sweep.length, 72); assert.equal(R.variants.length, 20);
});
test('every value is pinned (regenerating with backhand_contact.py gives identical cases, checked in review)', () => {
  const h = createHash('sha256').update(JSON.stringify([R.baseline, R.controls, R.sweep, R.variants, R.fit, R.method_ok])).digest('hex');
  assert.equal(h, 'a88a4dc3fe69ef8e26c6375d27f845b23d5a9f69680ed725e558402cc0a96bea');
});
test('both series files are pinned by sha256', () => {
  const pins = { 'series-contact-T100ms.json': '0fe6cb3edfe3e715b2e13117b982fe22dbcf68b86779b3f15d688ae98b884eb0', 'series-contact-T150ms.json': 'ea81d88acab92fae2874851b05ab92d5b0d2f175f3ea43e86bd140af74d691ef' };
  for (const [name, h] of Object.entries(pins)) assert.equal(createHash('sha256').update(readFileSync(dir + name)).digest('hex'), h, name);
});
test('the controls fail the rule: no ball stays on the path, the reversed ball forces extension', () => {
  for (const c of n.none) assert.ok(Math.abs(dw(c)) < 0.01);
  for (const c of n.reversed) assert.ok(dw(c) <= 0);
  assert.ok(R.method_ok);
});
test('the verdict follows the pre-registered rule', () => {
  assert.equal(R.fit, R.method_ok && R.baseline.every((b) => dw(b) >= 1.0));
  assert.ok(R.fit);
  assert.ok(page.includes('c9d4ca6'));
  assert.match(page, /Fit, with a large caveat/);
});
test('the half-step rerun agrees within 1%, and the impulse integrates to within 1%', () => {
  for (const b of R.baseline) assert.ok(Math.abs(b.half_step_d_wrist_flex_end_of_contact - dw(b)) <= 0.01 * Math.abs(dw(b)));
  for (const c of [...R.baseline, ...R.controls, ...R.sweep, ...R.variants]) {
    assert.ok(Math.abs(c.impulse_integrated_Ns - c.impulse_Ns) / c.impulse_Ns < 0.01);
    assert.ok(c.max_accel_error < 1e-6);
  }
});
test('"every case with the ball forces flexion" is true', () => {
  assert.ok(n.sweepAllFlex);
  assert.ok(R.variants.every((v) => dw(v) > 0));
  assert.ok(R.baseline.every((b) => dw(b) > 0));
});
test('the headline numbers match results.json', () => {
  assert.ok(page.includes(`${f(dw(n.b100), 2)}° into flexion at 100 ms and ${f(dw(n.b150), 2)}° at 150 ms`));
  assert.ok(page.includes(`racket head falls from ${u(n.b100.head_speed_at_impact_prescribed)} to ${u(n.b100.head_speed_end_of_contact)} m/s at 100 ms`));
  assert.ok(page.includes(`forced flexion is ${f(n.sweepWrist[0], 2)} to ${f(n.sweepWrist[1], 2)}°`));
  assert.ok(page.includes(`(${f(dw(n.reversed.find((c) => c.duration_s === 0.1)), 2)}° at 100 ms`));
});
test('the page states the caveat and warns against using the sizes', () => {
  assert.match(page, /the racket slows far too much/);
  assert.match(page, /Do not use the sizes as loads or angles of real play/);
  assert.match(page, /not a diagnosis/);
});
test('every other number in the text matches results.json (V2C-R1)', () => {
  const none = Math.max(...n.none.map((c) => Math.abs(dw(c))));
  const rev = (T) => dw(n.reversed.find((c) => c.duration_s === T));
  const flexSpeed = (b) => f(b.end_of_contact.d_wrist_flex_r_speed, 0).replace('+', '');
  assert.ok(page.includes(`ends contact at ${u(n.sweepSpeedEnd[0])} to ${u(n.sweepSpeedEnd[1])} m/s`));
  assert.ok(page.includes(`ranges over ${f(n.variantWrist[0], 2)} to ${f(n.variantWrist[1], 2)}°`));
  assert.ok(page.includes(`on its path (${none.toFixed(4)}° at most)`));
  assert.ok(page.includes(`(${f(rev(0.1), 2)}° at 100 ms, ${f(rev(0.15), 2)}° at 150 ms)`));
  assert.ok(page.includes(`flexing ${flexSpeed(n.b100)}°/s and ${flexSpeed(n.b150)}°/s faster`));
  assert.ok(page.includes(`(from ${u(n.b150.head_speed_at_impact_prescribed)} to ${u(n.b150.head_speed_end_of_contact)} m/s at 150 ms)`));
  assert.ok(page.includes(`to ${f(n.b100.end_of_follow.d_wrist_flex_r, 1)}° (extension) at 100 ms and ${f(n.b150.end_of_follow.d_wrist_flex_r, 1)}° at 150 ms`));
  for (const b of R.baseline) assert.equal(f(b.half_step_d_wrist_flex_end_of_contact, 2), f(dw(b), 2), 'the half-step rerun gives the page value');
});
test('the page says why the series leave out the v0.2b moment and force columns (V2C-R2)', () => {
  assert.match(page, /they carry no wrist or elbow flexion moment and no ball force: here those are inputs, not results/);
});
