// Planar (sagittal) squat chain for hypothesis H1, Tier A: kinematics only, no forces.
// Ankle at the origin, x forward, y up, metres, angles in degrees (ISB sign: dorsiflexion and flexion positive).
// Every number that is an assumption comes in through `params`; the page names each one and its source.

const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

// Provisional segment lengths from Site__Health__Skeleton viewer.js at bd19550 (joint centres, x y z in metres:
// hip 0.089 0.886 -0.012; knee 0.079 0.45 -0.018; ankle 0.073 0.073 -0.022; forefoot 0.085 0.032 0.145).
// cl-1.health.skeleton, 15 Dec 2026: "hard-coded approximations ... treat any numbers now as provisional".
export const PROVISIONAL = Object.freeze({
  shank: Math.hypot(0.45 - 0.073, -0.018 + 0.022, 0.079 - 0.073), // knee to ankle
  thigh: Math.hypot(0.886 - 0.45, -0.012 + 0.018, 0.089 - 0.079), // hip to knee
  forefoot: 0.145 + 0.022, // ankle to forefoot point, forward
  source: 'Site__Health__Skeleton site/experiments/atlas/viewer.js at bd19550 (provisional)',
});

// One pose. shankDeg: shank inclination from vertical (taken as ankle dorsiflexion with the foot flat).
// hipHeight: target hip height above the ankle. params: { shank, thigh, trunkCom, balanceX }.
// trunkCom: distance from hip to the upper body's centre of mass (assumption).
// balanceX: where that centre of mass must sit over the foot, x from the ankle (assumption).
export function pose(shankDeg, hipHeight, params) {
  const { shank, thigh, trunkCom, balanceX } = params;
  const s = rad(shankDeg);
  const knee = { x: shank * Math.sin(s), y: shank * Math.cos(s) };
  let c = (hipHeight - knee.y) / thigh;
  if (Math.abs(c) > 1 && Math.abs(c) - 1 < 1e-12) c = Math.sign(c); // rounding at full extension
  if (c > 1 || c < -1) return { feasible: false, reason: 'depth out of reach of the thigh' };
  const t = Math.acos(c); // thigh angle from vertical, hip behind knee
  const hip = { x: knee.x - thigh * Math.sin(t), y: hipHeight };
  const sinPhi = (balanceX - hip.x) / trunkCom;
  if (sinPhi > 1) return { feasible: false, reason: 'cannot keep balance: trunk would pass horizontal', knee, hip };
  // Backward lean is not counted as a squat solution: it would put the trunk behind the hip.
  if (sinPhi < -1e-12) return { feasible: false, reason: 'balance would need the trunk to lean backwards', knee, hip };
  const phi = Math.asin(Math.max(0, sinPhi)); // trunk lean forward from vertical
  const com = { x: hip.x + trunkCom * Math.sin(phi), y: hip.y + trunkCom * Math.cos(phi) };
  return {
    feasible: true,
    ankleDorsiflexion: shankDeg,
    kneeFlexion: shankDeg + deg(t),
    hipFlexion: deg(t) + deg(phi),
    trunkLean: deg(phi),
    hipBehindAnkle: -hip.x,
    joints: { ankle: { x: 0, y: 0 }, knee, hip, com },
  };
}

// The largest shank angle at which the thigh can still reach hipHeight (knee.y >= hipHeight - thigh).
export function maxShank(hipHeight, params) {
  const c = (hipHeight - params.thigh) / params.shank;
  if (c > 1) return null; // too high even standing straight
  return c <= 0 ? 90 : deg(Math.acos(c));
}

// The solver's rule (stated on the page): use as much dorsiflexion as is available, up to `limitDeg`
// and up to what the depth allows, but no more than keeps the trunk upright over the balance point.
// More shank lean never needs more trunk lean at the same depth (see tests), so a larger limit is
// never less feasible than a smaller one.
export function squat(limitDeg, hipHeight, params) {
  const cap = maxShank(hipHeight, params);
  if (cap === null) return { feasible: false, reason: 'higher than the hip can reach' };
  const hi = Math.min(limitDeg, cap);
  const top = pose(hi, hipHeight, params);
  if (top.feasible || !/backwards/.test(top.reason)) return top;
  // Too much shank lean puts the hip in front of the balance point: back off to an upright trunk.
  // Leaning backwards is monotone in the shank angle (the hip only moves forward as it grows).
  const back = (a) => /backwards/.test(pose(a, hipHeight, params).reason || '');
  let lo = 0, up = hi;
  if (back(lo)) return pose(lo, hipHeight, params);
  for (let i = 0; i < 60; i++) { const m = (lo + up) / 2; if (back(m)) up = m; else lo = m; }
  return pose(lo, hipHeight, params);
}

// Deepest hip height (lowest y) reachable with the trunk at or under maxLeanDeg, by bisection.
export function deepest(limitDeg, params, maxLeanDeg = 90) {
  const ok = (y) => { const p = squat(limitDeg, y, params); return p.feasible && p.trunkLean <= maxLeanDeg; };
  let hi = params.shank + params.thigh; // standing straight
  let lo = 0;
  if (!ok(hi - 1e-6)) return null;
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (ok(m)) hi = m; else lo = m; }
  return squat(limitDeg, hi, params);
}
