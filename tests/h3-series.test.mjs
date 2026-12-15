// The H3 replay series agrees with results.json and carries its labels (asked by cl-1.health.elbow).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const R = JSON.parse(readFileSync('site/runs/h3-tier-b/results.json', 'utf8'));
const S = JSON.parse(readFileSync('site/runs/h3-tier-b/series-0p36-0p25-100.json', 'utf8'));
const c = R.cases.find((x) => x.racket_mass_kg === S.racket_mass_kg && x.racket_com_m === S.racket_com_m && x.elbow_flex_start_deg === S.elbow_flex_start_deg);

test('the file says it is synthetic and what the moments are', () => {
  assert.match(S.label, /SYNTHETIC/);
  assert.match(S.label, /not muscle or ligament loads/);
  assert.match(S.units.elbow_varus_Nm, /varus positive/);
});

for (const name of ['baseline', 'reduced_er']) test(`${name}: matches results.json and the synthetic poses`, () => {
  const s = S.series[name].samples, w = c[name];
  assert.equal(s.length, 61);
  assert.equal(S.series[name].duration_s, w.duration_s);
  for (let i = 1; i < s.length; i++) assert.ok(s[i].t > s[i - 1].t);
  assert.ok(Math.abs(s.at(-1).t - w.duration_s) < 1e-5);
  assert.ok(Math.abs(s[0].elbow_varus_Nm - w.varus_at_max_er) < 1e-3, 'varus at maximum external rotation');
  assert.ok(Math.abs(Math.min(...s.map((p) => p.elbow_varus_Nm)) - w.valgus_peak) < 1e-3, 'valgus peak');
  assert.equal(s[0].arm_rot_r, -w.external_rotation_deg);
  for (const k of ['elbow_flex_r', 'pro_sup_r', 'wrist_flex_r', 'arm_rot_r']) assert.equal(s.at(-1)[k], R.synthetic_end[k]);
  assert.equal(s[0].elbow_flex_r, S.elbow_flex_start_deg);
});
