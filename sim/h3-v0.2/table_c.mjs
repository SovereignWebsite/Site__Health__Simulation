// Builds the H3 v0.2c tables and headline numbers from results.json, so the page and its test agree.
export const f = (v, d = 1) => (Number(v.toFixed(d)) < 0 ? '−' : Number(v.toFixed(d)) > 0 ? '+' : '') + Math.abs(v).toFixed(d);
export const u = (v, d = 1) => (Number(v.toFixed(d)) < 0 ? '−' : '') + Math.abs(v).toFixed(d);
const ms = (s) => (s * 1000).toFixed(0);
const rng = (cs, fn) => { const v = cs.map(fn); return [Math.min(...v), Math.max(...v)]; };
const MODE = { ball: 'ball (baseline)', none: 'control: no ball', reversed: 'control: reversed ball' };

export function runTable(R) {
  const rows = [...R.baseline.map((b) => ({ ...b, mode: 'ball' })), ...R.controls]
    .sort((a, b) => a.duration_s - b.duration_s || Object.keys(MODE).indexOf(a.mode) - Object.keys(MODE).indexOf(b.mode))
    .map((c) => `<tr><td>${ms(c.duration_s)}</td><td>${MODE[c.mode]}</td><td>${f(c.end_of_contact.d_wrist_flex_r, 2)}</td>` +
      `<td>${f(c.end_of_contact.d_wrist_flex_r_speed, 0)}</td><td>${f(c.end_of_contact.d_wrist_dev_r, 2)}</td><td>${f(c.end_of_contact.d_pro_sup_r, 2)}</td>` +
      `<td>${f(c.end_of_contact.d_elbow_flex_r, 2)}</td><td>${f(c.end_of_follow.d_wrist_flex_r, 1)}</td>` +
      `<td>${u(c.head_speed_at_impact_prescribed)} → ${u(c.head_speed_end_of_contact)}</td><td>${u(c.elbow_varus_peak)}</td><td>${u(c.elbow_valgus_peak)}</td></tr>`).join('');
  return '<table tabindex="0"><caption>Forced change from the no-ball path (Δ, simulated minus prescribed), at the end of contact unless stated. ' +
    'Positive Δ wrist is flexion, positive Δ deviation is ulnar. Head speed is at impact on the prescribed path, then at the end of contact. ' +
    'Elbow off-axis moments in N m, through contact and the 30 ms after impact.</caption>' +
    '<thead><tr><th>Duration (ms)</th><th>Run</th><th>Δ wrist (°)</th><th>Δ wrist speed (°/s)</th><th>Δ deviation (°)</th><th>Δ forearm (°)</th>' +
    '<th>Δ elbow (°)</th><th>Δ wrist at 30 ms (°)</th><th>Head speed (m/s)</th><th>Varus peak</th><th>Valgus peak</th></tr></thead>' + `<tbody>${rows}</tbody></table>`;
}

export function variantTable(R) {
  if (!R.variants.length) return '';
  const rows = R.variants.map((v) => `<tr><td>${v.racket_mass_kg.toFixed(2)}</td><td>${v.racket_com_m.toFixed(2)}</td><td>${ms(v.duration_s)}</td>` +
    `<td>${v.variant === 'wrist_extended' ? 'extended' : 'flexing'}</td><td>${f(v.end_of_contact.d_wrist_flex_r, 2)}</td>` +
    `<td>${f(v.end_of_contact.d_wrist_flex_r_speed, 0)}</td><td>${u(v.head_speed_at_impact_prescribed)} → ${u(v.head_speed_end_of_contact)}</td>` +
    `<td>${u(v.elbow_varus_peak)}</td></tr>`).join('');
  return '<table tabindex="0"><caption>Variants with the baseline ball: forced wrist flexion at the end of contact.</caption>' +
    '<thead><tr><th>Racket mass (kg)</th><th>Grip to centre of mass (m)</th><th>Duration (ms)</th><th>Wrist at impact</th><th>Δ wrist (°)</th>' +
    '<th>Δ wrist speed (°/s)</th><th>Head speed (m/s)</th><th>Varus peak (N m)</th></tr></thead>' + `<tbody>${rows}</tbody></table>`;
}

export function numbers(R) {
  const b100 = R.baseline.find((b) => b.duration_s === 0.1), b150 = R.baseline.find((b) => b.duration_s === 0.15);
  const ctl = (mode) => R.controls.filter((c) => c.mode === mode);
  return {
    b100, b150, fit: R.fit, methodOk: R.method_ok,
    none: ctl('none'), reversed: ctl('reversed'),
    sweepWrist: rng(R.sweep, (c) => c.end_of_contact.d_wrist_flex_r),
    sweepSpeedEnd: rng(R.sweep, (c) => c.head_speed_end_of_contact),
    sweepAllFlex: R.sweep.every((c) => c.end_of_contact.d_wrist_flex_r > 0),
    sweepAboveThreshold: R.sweep.filter((c) => c.end_of_contact.d_wrist_flex_r >= 1).length,
    variantWrist: R.variants.length ? rng(R.variants, (c) => c.end_of_contact.d_wrist_flex_r) : null,
  };
}
