import { test } from 'node:test';
import assert from 'node:assert/strict';
import { body, balance, bend, SUPPORT } from '../site/lab/forward-bend.mjs';
import { R16 } from '../site/lab/rajagopal2016-planar.mjs';

const close = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const len = (v) => Math.hypot(v[0], v[1]);

test('masses add up to the model total', () => close(body({ ankle: 0, knee: 0, hip: 0, lumbar: 0 }).mass, R16.totalMass, 1e-6));

test('segment lengths are kept in any pose', () => {
  for (const q of [{ ankle: 0, knee: 0, hip: 0, lumbar: 0 }, { ankle: -15, knee: 30, hip: 80, lumbar: 40 }]) {
    const j = body(q).joints;
    close(dist(j.knee, j.hip), len(R16.kneeInFemur));
    close(dist(j.hip, j.back), dist(R16.hipInPelvis, R16.backInPelvis));
    close(dist(j.back, j.shoulder), len(R16.shoulderInTorso));
    close(j.ankle[1], -R16.subtalarInTalus[1]);
  }
});

test('static moments: upright back moment matches a hand calculation from the model numbers', () => {
  const u = body({ ankle: 0, knee: 0, hip: 0, lumbar: 0 });
  const sx = R16.shoulderInTorso[0], ex = sx + R16.elbowInHumerus[0], rx = ex + R16.radioulnarInUlna[0], wx = rx + R16.wristInRadius[0];
  const hand = 9.81 * (R16.torso.m * R16.torso.com[0] + 2 * (R16.humerus.m * sx + R16.ulna.m * ex + R16.radius.m * rx + R16.hand.m * wx));
  close(u.moments.back, hand, 1e-9);
  const bent = body({ ankle: -10, knee: 0, hip: 70, lumbar: 30 });
  assert.ok(bent.moments.hip > bent.moments.back && bent.moments.back > 0);
});

test('the centre of mass moves forward as the ankle dorsiflexes (balance bisection is valid)', () => {
  for (const lumbar of [0, 30, 60]) for (const [hip, knee] of [[0, 0], [40, 0], [80, 0], [120, 0], [120, 60], [120, 120]]) {
    let prev = -Infinity;
    for (let a = -40; a <= 30; a += 1) { const x = body({ ankle: a, knee, hip, lumbar }).com[0]; assert.ok(x > prev, `${lumbar} ${hip} ${knee} ${a}`); prev = x; }
  }
});

test('bend uses the least hip flexion that reaches: no smaller hip angle reaches the target', () => {
  for (const L of [0, 30, 60]) for (const y of [0.5, 0.3, 0.15]) {
    const p = bend(L, y); if (!p.feasible) { assert.ok(p.reason); continue; }
    for (let h = 0; h < p.q.hip - 0.5; h += 0.5) {
      const q = { ankle: 0, knee: 0, hip: h, lumbar: L }; const a = balance(q, (SUPPORT.heel + SUPPORT.mtp) / 2);
      if (a !== null) assert.ok(body({ ...q, ankle: a }).joints.wrist[1] > y, `${L} ${y} ${h}`);
    }
  }
});

test('bend reaches the target, keeps balance and respects the stated rule', () => {
  const p = bend(30, 0.3, 0.04);
  assert.ok(p.feasible); close(p.joints.wrist[1], 0.3, 1e-6); close(p.com[0], 0.04, 1e-6);
  close(p.q.lumbar, 30); close(p.q.knee, 0); assert.ok(p.q.hip <= 120);
});

test('less lumbar flexion needs more hip flexion for the same reach', () => {
  let prev = -Infinity;
  for (const L of [60, 45, 30, 15, 0]) { const p = bend(L, 0.3); assert.ok(p.feasible); assert.ok(p.q.hip > prev); prev = p.q.hip; }
});

test('unreachable targets are reported, not invented', () => {
  assert.equal(bend(30, 1.5).feasible, false);
  assert.equal(bend(0, -0.5).feasible, false);
});
