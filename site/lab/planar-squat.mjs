// Planar (sagittal) squat chain for hypothesis H1, Tier A: kinematics only, no forces.
// Ankle at the origin, x forward, y up, metres, angles in degrees (ISB sign: dorsiflexion and flexion positive).
// Every number that is an assumption comes in through `params`; the page names each one and its source.

const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

// Provisional segment lengths from Site__Health__Skeleton viewer.js at bd19550 (joint centres:
// hip y 0.886, z -0.012; knee y 0.45, z -0.018; ankle y 0.073, z -0.022; forefoot y 0.032, z 0.145).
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
  const phi = Math.asin(Math.max(-1, sinPhi)); // trunk lean forward from vertical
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

// The solver's rule (stated on the page): use all the dorsiflexion available, up to `limitDeg`,
// because more shank lean always lets the trunk stay more upright at the same depth (see tests).
export function squat(limitDeg, hipHeight, params) {
  return pose(limitDeg, hipHeight, params);
}

// Deepest hip height (lowest y) reachable with the trunk at or under maxLeanDeg, by bisection.
export function deepest(limitDeg, params, maxLeanDeg = 90) {
  const ok = (y) => { const p = pose(limitDeg, y, params); return p.feasible && p.trunkLean <= maxLeanDeg; };
  let hi = params.shank * Math.cos(rad(limitDeg)) + params.thigh; // standing on that shank angle
  let lo = 0;
  if (!ok(hi - 1e-6)) return null;
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (ok(m)) hi = m; else lo = m; }
  return pose(limitDeg, hi, params);
}
