// Planar (sagittal) forward bend for hypothesis H2, Tier A: kinematics plus quasi-static net joint moments.
// Body: the Rajagopal 2016 model's segment geometry and masses (./rajagopal2016-planar.mjs).
// Degrees of freedom: ankle (shank tilt, foot flat), knee, hip, one lumbar joint (the model's "back" joint);
// arms hang straight down. Angles in degrees, ISB signs: dorsiflexion and flexion positive. x forward, y up,
// origin on the floor under the ankle.
import { R16 } from './rajagopal2016-planar.mjs';

const G = 9.80665; // standard gravity
const rad = (d) => (d * Math.PI) / 180;
// Tilt a body-frame vector forward by `deg` (its top moves towards +x).
const rot = ([x, y], deg) => { const c = Math.cos(rad(deg)), s = Math.sin(rad(deg)); return [x * c + y * s, -x * s + y * c]; };
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];

// The floor is taken at the heel (the calcaneus origin), so the ankle sits this high above it.
export const ANKLE_HEIGHT = -R16.subtalarInTalus[1];
export const SUPPORT = Object.freeze({ heel: R16.subtalarInTalus[0], mtp: R16.subtalarInTalus[0] + R16.mtpInCalcn[0] });

// Forward kinematics and static moments for one pose { ankle, knee, hip, lumbar } in degrees.
export function body(q) {
  const ts = q.ankle, tt = q.ankle - q.knee, tp = tt + q.hip, tr = tp + q.lumbar;
  const A = [0, ANKLE_HEIGHT];
  const tibiaO = sub(A, rot(R16.ankleInTibia, ts));
  const K = add(tibiaO, rot(R16.kneeInTibia, ts));
  const H = sub(K, rot(R16.kneeInFemur, tt));
  const pelvisO = sub(H, rot(R16.hipInPelvis, tp));
  const B = add(pelvisO, rot(R16.backInPelvis, tp));
  const S = add(B, rot(R16.shoulderInTorso, tr));
  const E = add(S, R16.elbowInHumerus);
  const radiusO = add(E, R16.radioulnarInUlna);
  const W = add(radiusO, R16.wristInRadius);
  const C = add(A, R16.subtalarInTalus);
  const T = add(C, R16.mtpInCalcn);
  const parts = [ // [name, mass (both sides where paired), centre of mass, level: 0 foot, 1 shank, 2 thigh, 3 pelvis, 4 upper]
    ['talus', 2 * R16.talus.m, A, 0], ['calcn', 2 * R16.calcn.m, add(C, R16.calcn.com), 0], ['toes', 2 * R16.toes.m, add(T, R16.toes.com), 0],
    ['tibia', 2 * R16.tibia.m, add(tibiaO, rot(R16.tibia.com, ts)), 1],
    ['patella', 2 * R16.patella.m, K, 2], ['femur', 2 * R16.femur.m, add(H, rot(R16.femur.com, tt)), 2],
    ['pelvis', R16.pelvis.m, add(pelvisO, rot(R16.pelvis.com, tp)), 3],
    ['torso', R16.torso.m, add(B, rot(R16.torso.com, tr)), 4],
    ['humerus', 2 * R16.humerus.m, add(S, R16.humerus.com), 4], ['ulna', 2 * R16.ulna.m, add(E, R16.ulna.com), 4],
    ['radius', 2 * R16.radius.m, add(radiusO, R16.radius.com), 4], ['hand', 2 * R16.hand.m, add(W, R16.hand.com), 4],
  ];
  const mass = parts.reduce((s, p) => s + p[1], 0);
  const com = [parts.reduce((s, p) => s + p[1] * p[2][0], 0) / mass, parts.reduce((s, p) => s + p[1] * p[2][1], 0) / mass];
  // External static flexion moment at the back and at the hips (both hips together): the weight of every part above
  // the joint times its forward lever arm (N m). Positive: the weight in front of the joint tends to flex it forward.
  // (Knee and ankle are not reported: their sign conventions differ and this run does not use them.)
  const moment = (joint, minLevel) => G * parts.filter((p) => p[3] >= minLevel).reduce((s, p) => s + p[1] * (p[2][0] - joint[0]), 0);
  return {
    q, mass, com, joints: { ankle: A, knee: K, hip: H, back: B, shoulder: S, wrist: W, heel: C, mtp: T },
    parts: parts.map(([name, m, c, level]) => ({ name, m, com: c, level })),
    moments: { back: moment(B, 4), hip: moment(H, 3) },
  };
}

// The smallest x in [lo, hi] where f(x) reaches target from below: scan in `step` increments for the first
// bracket, then bisect inside it. Works without assuming f is monotone over the whole range. null if none.
function firstCrossing(f, target, lo, hi, step = 1) {
  let a = lo, fa = f(a);
  if (fa >= target) return a;
  for (let b = Math.min(hi, lo + step); ; b = Math.min(hi, b + step)) {
    const fb = f(b);
    if (!Number.isNaN(fa) && !Number.isNaN(fb) && fb >= target) {
      for (let i = 0; i < 50; i++) { const m = (a + b) / 2, fm = f(m); if (!Number.isNaN(fm) && fm >= target) b = m; else a = m; }
      return b;
    }
    if (b >= hi) return null;
    a = b; fa = fb;
  }
}

// Ankle angle that puts the whole-body centre of mass over balanceX, for the other joints fixed.
export function balance(q, balanceX) {
  const [lo, hi] = R16.range.ankle;
  return firstCrossing((a) => body({ ...q, ankle: a }).com[0], balanceX, lo, hi);
}

// The bend. The lumbar spine flexes by `lumbar`; the knees stay straight; the ankle keeps the centre of mass
// over `balanceX` (the least plantarflexed angle that
// does); the hip flexes, as little as reaches, until the wrists are at `wristHeight`. Returns the pose or { feasible: false, reason }.
export function bend(lumbar, wristHeight, balanceX = (SUPPORT.heel + SUPPORT.mtp) / 2) {
  const at = (hip, knee) => { const q = { ankle: 0, knee, hip, lumbar }; const a = balance(q, balanceX); return a === null ? null : body({ ...q, ankle: a }); };
  const wristDrop = (hip, knee) => { const b = at(hip, knee); return b ? -b.joints.wrist[1] : NaN; };
  const [, hipMax] = R16.range.hipFlexion;
  // The hip flexes, as little as reaches, with the knees straight. Flexing the knees at the hip limit tilts the
  // trunk back and raises the wrists in this chain, so it never helps here (cl-1.google.dev H2-1).
  const upright = wristDrop(0, 0);
  if (Number.isNaN(upright)) return { feasible: false, reason: 'cannot keep balance within the model\'s ankle range' };
  if (-wristHeight < upright) return { feasible: false, reason: 'the wrists are already below that height' };
  const h = firstCrossing((x) => wristDrop(x, 0), -wristHeight, 0, hipMax);
  if (h !== null) return { feasible: true, ...at(h, 0) };
  return { feasible: false, reason: 'out of reach within the model\'s hip range (120 degrees) with straight knees and balance kept' };
}
