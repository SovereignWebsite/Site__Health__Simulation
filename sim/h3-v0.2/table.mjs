// Builds the H3 v0.2 stage 1 table and headline numbers from results.json, so the page and its test agree.
const f = (v) => (v < 0 && v.toFixed(1) !== '-0.0' ? '−' : '') + Math.abs(v).toFixed(1);
const X = ['0', '0.25', '0.5', '0.75', '1'];
const key = (x) => (x === '0' ? '0.0' : x === '1' ? '1.0' : x);

export function v2Table(R) {
  const rows = R.cases.map((c) => `<tr><td>${c.racket_mass_kg.toFixed(2)}</td><td>${(c.duration_s * 1000).toFixed(0)}</td>` +
    `<td>${c.variant === 'wrist_extended' ? 'extended' : 'flexing'}</td><td>${f(c.racket_head_speed_at_impact ?? c.hand_speed_at_impact)}</td>` +
    X.map((x) => `<td>${f(c.wrist_moment_at[key(x)])}</td>`).join('') +
    `<td>${c.first_flexion_fraction === null ? 'never' : Math.round(c.first_flexion_fraction * 100) + '%'}</td></tr>`).join('');
  return '<table tabindex="0"><caption>Net wrist moment (N m) through a synthetic backhand with no ball: negative is extension, positive is flexion. ' +
    'Speed is the racket head at impact, or the hand where there is no racket.</caption><thead><tr><th>Racket mass (kg)</th><th>Duration (ms)</th>' +
    '<th>Wrist at impact</th><th>Speed at impact (m/s)</th><th>Start</th><th>25%</th><th>50%</th><th>75%</th><th>Impact</th><th>Turns to flexion at</th></tr></thead>' +
    `<tbody>${rows}</tbody></table>`;
}

export function v2Numbers(R) {
  const racket = R.cases.filter((c) => c.racket_mass_kg > 0), none = R.cases.filter((c) => c.racket_mass_kg === 0);
  const rng = (cs, fn) => { const v = cs.map(fn); return [Math.min(...v), Math.max(...v)]; };
  const ext = racket.filter((c) => c.variant === 'wrist_extended'), flex = racket.filter((c) => c.variant === 'wrist_flexing');
  const ref = R.cases.find((c) => c.racket_mass_kg === 0.36 && c.duration_s === 0.15 && c.variant === 'wrist_extended');
  return {
    startRacket: rng(racket, (c) => c.wrist_moment_at['0.0']), startNone: rng(none, (c) => c.wrist_moment_at['0.0']),
    impactExtended: rng(ext, (c) => c.wrist_moment_at['1.0']), impactFlexing: rng(flex, (c) => c.wrist_moment_at['1.0']),
    allRacketStartExtension: racket.every((c) => c.wrist_moment_at['0.0'] < 0), allRacketImpactFlexion: racket.every((c) => c.wrist_moment_at['1.0'] > 0),
    ref, f,
  };
}
