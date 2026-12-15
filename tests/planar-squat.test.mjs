import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pose, squat, deepest, PROVISIONAL } from '../site/lab/planar-squat.mjs';

const P = { shank: PROVISIONAL.shank, thigh: PROVISIONAL.thigh, trunkCom: 0.3, balanceX: 0.06 };
const close = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);

test('provisional lengths come from the skeleton centres', () => {
  close(PROVISIONAL.shank, 0.37709, 1e-4);
  close(PROVISIONAL.thigh, 0.43616, 1e-4);
});

test('standing upright: shank vertical, hip at full height, no flexion', () => {
  const p = pose(0, P.shank + P.thigh, { ...P, balanceX: 0 });
  assert.ok(p.feasible);
  close(p.kneeFlexion, 0, 1e-6); close(p.trunkLean, 0, 1e-6);
});

test('joint positions keep segment lengths', () => {
  const p = pose(30, 0.5, P);
  const { ankle, knee, hip, com } = p.joints;
  close(Math.hypot(knee.x - ankle.x, knee.y - ankle.y), P.shank);
  close(Math.hypot(hip.x - knee.x, hip.y - knee.y), P.thigh);
  close(Math.hypot(com.x - hip.x, com.y - hip.y), P.trunkCom);
  close(com.x, P.balanceX);
});

test('knee flexion is shank plus thigh angle; hip flexion is thigh plus trunk', () => {
  const p = pose(25, 0.55, P);
  const t = Math.acos((0.55 - P.shank * Math.cos(25 * Math.PI / 180)) / P.thigh) * 180 / Math.PI;
  close(p.kneeFlexion, 25 + t); close(p.hipFlexion, t + p.trunkLean);
});

test('the solver rule holds: more shank lean never needs more trunk lean at the same depth', () => {
  for (let y = 0.45; y <= 0.75; y += 0.05) {
    let prev = Infinity;
    for (let s = 0; s <= 45; s += 1) {
      const p = pose(s, y, P);
      if (!p.feasible) continue;
      assert.ok(p.trunkLean <= prev + 1e-9, `y ${y} s ${s}`);
      prev = p.trunkLean;
    }
  }
});

test('squat uses the limit; deepest returns a feasible pose at the lean cap', () => {
  close(squat(30, 0.55, P).ankleDorsiflexion, 30);
  const d = deepest(30, P, 45);
  assert.ok(d.feasible); assert.ok(d.trunkLean <= 45 + 1e-6);
  const lower = pose(30, d.joints.hip.y - 0.01, P);
  assert.ok(!lower.feasible || lower.trunkLean > 45);
});

test('infeasible depths are reported, not invented', () => {
  assert.equal(pose(10, 2, P).feasible, false);
  assert.equal(pose(0, 0.2, { ...P, trunkCom: 0.05 }).feasible, false);
});
