// Builds the H3 v0.2b tables and headline numbers from results.json, so the page and its test agree.
export const f = (v, d = 1) => (Number(v.toFixed(d)) < 0 ? '−' : '') + Math.abs(v).toFixed(d);
const ms = (s) => (s * 1000).toFixed(0);
const rng = (cs, fn) => { const v = cs.map(fn); return [Math.min(...v), Math.max(...v)]; };

export function baselineTable(R) {
  const rows = R.baseline.map((b) => `<tr><td>${ms(b.duration_s)}</td><td>${f(b.head_speed_at_impact)}</td><td>${f(b.impulse_Ns, 2)}</td>` +
    `<td>${f(b.peak_force_N, 0)}</td><td>${b.contact_negative_samples} of ${b.contact_samples}</td>` +
    `<td>${b.no_ball.contact_negative_samples} of ${b.no_ball.contact_samples}</td><td>${f(b.wrist_extension_peak_contact)}</td>` +
    `<td>${f(b.no_ball.wrist_extension_peak_contact)}</td><td>${f(b.elbow_valgus_peak_near)}</td><td>${f(b.no_ball.elbow_valgus_peak_near)}</td></tr>`).join('');
  return '<table tabindex="0"><caption>Baseline backhand (racket 0.36 kg, wrist extended), with the ball and with no ball. Moments in N m: ' +
    'a negative wrist moment is extension, a negative elbow off-axis moment is valgus. The no-ball rows are counted over the same contact window.</caption>' +
    '<thead><tr><th>Duration (ms)</th><th>Head speed at impact (m/s)</th><th>Impulse (N s)</th><th>Peak ball force (N)</th>' +
    '<th>Contact samples with an extension moment</th><th>Same, no ball</th><th>Wrist extension peak in contact</th><th>Same, no ball</th>' +
    '<th>Elbow valgus peak near impact</th><th>Same, no ball</th></tr></thead>' + `<tbody>${rows}</tbody></table>`;
}

export function variantTable(R) {
  const rows = R.variants.map((v) => `<tr><td>${v.racket_mass_kg.toFixed(2)}</td><td>${v.racket_com_m.toFixed(2)}</td><td>${ms(v.duration_s)}</td>` +
    `<td>${v.variant === 'wrist_extended' ? 'extended' : 'flexing'}</td><td>${f(v.head_speed_at_impact)}</td>` +
    `<td>${v.contact_negative_samples} of ${v.contact_samples}</td><td>${f(v.wrist_extension_peak_contact)}</td><td>${f(v.wrist_flexion_peak_near)}</td>` +
    `<td>${f(v.elbow_valgus_peak_near)}</td></tr>`).join('');
  return '<table tabindex="0"><caption>Variants with the baseline ball (not findings: see the limits above). Moments in N m.</caption>' +
    '<thead><tr><th>Racket mass (kg)</th><th>Grip to centre of mass (m)</th><th>Duration (ms)</th><th>Wrist at impact</th><th>Head speed at impact (m/s)</th>' +
    '<th>Contact samples with an extension moment</th><th>Wrist extension peak in contact</th><th>Wrist flexion peak near impact</th>' +
    '<th>Elbow valgus peak near impact</th></tr></thead>' + `<tbody>${rows}</tbody></table>`;
}

export function numbers(R) {
  const b100 = R.baseline.find((b) => b.duration_s === 0.1), b150 = R.baseline.find((b) => b.duration_s === 0.15);
  return {
    b100, b150, fit: R.fit,
    sweepFraction: rng(R.sweep, (c) => c.contact_negative_fraction),
    sweepExt: rng(R.sweep, (c) => c.wrist_extension_peak_contact),
    sweepForce: rng(R.sweep, (c) => c.peak_force_N),
    sweepValgus: rng(R.sweep, (c) => c.elbow_valgus_peak_near),
    noBallFractions: R.baseline.map((b) => b.no_ball.contact_negative_fraction),
  };
}
