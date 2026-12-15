// Builds the H3 Tier B results table and headline ranges from results.json, so the page and its test agree
// (cl-1.google.dev H3-5). Signs: internal rotation and varus positive; valgus and external rotation negative.
const minus = (s) => s.replace(/^-/, '−');
const f = (v, d = 1) => minus(v.toFixed(d));
const pct = (a, b) => 100 * (b / a - 1);
const sg = (v) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1) + '%';

export function h3Table(R) {
  const rows = R.cases.map((c) => {
    const b = c.baseline, l = c.reduced_er;
    return `<tr><td>${c.racket_mass_kg.toFixed(2)} / ${c.racket_com_m.toFixed(2)}</td><td>${c.elbow_flex_start_deg}</td>` +
      `<td>${f(b.duration_s * 1000)} / ${f(l.duration_s * 1000)}</td><td>${f(b.racket_head_speed_at_impact)}</td>` +
      `<td>${f(b.ir_at_max_er)}</td><td>${f(b.varus_at_max_er)}</td><td>${(b.varus_at_max_er / b.ir_at_max_er).toFixed(2)}</td>` +
      `<td>${f(b.valgus_peak)}</td><td>${f(b.er_peak)}</td>` +
      `<td>${sg(pct(b.ir_at_max_er, l.ir_at_max_er))}</td><td>${sg(pct(b.varus_at_max_er, l.varus_at_max_er))}</td><td>${sg(pct(b.valgus_peak, l.valgus_peak))}</td></tr>`;
  }).join('');
  return '<table tabindex="0"><caption>Baseline (90° external rotation) and reduced (60°), at the same racket head speed at impact. ' +
    'Net moments in N m from inverse dynamics: internal rotation and varus positive; valgus and external rotation negative.</caption>' +
    '<thead><tr><th>Racket mass (kg) / centre of mass from the wrist centre (m)</th><th>Elbow flexion at start (°)</th>' +
    '<th>Duration, baseline / reduced (ms)</th><th>Racket head speed at impact (m/s)</th><th>Shoulder IR at max ER</th>' +
    '<th>Elbow varus at max ER</th><th>Varus / IR</th><th>Elbow valgus peak (at impact)</th><th>Shoulder ER peak (late in the stroke, before impact)</th>' +
    '<th>Shoulder IR at max ER, change</th><th>Elbow varus at max ER, change</th><th>Elbow valgus peak, change</th></tr></thead>' +
    `<tbody>${rows}</tbody></table>`;
}

export function h3Ranges(R) {
  const C = R.cases, r = (fn) => { const v = C.map(fn); return [Math.min(...v), Math.max(...v)]; };
  return {
    ratio: r((c) => c.baseline.varus_at_max_er / c.baseline.ir_at_max_er),
    valgus: r((c) => c.baseline.valgus_peak),
    erPeak: r((c) => c.baseline.er_peak),
    head: r((c) => c.baseline.racket_head_speed_at_impact),
    com: r((c) => c.baseline.racket_com_speed_at_impact),
    dIr: r((c) => pct(c.baseline.ir_at_max_er, c.reduced_er.ir_at_max_er)),
    dVarus: r((c) => pct(c.baseline.varus_at_max_er, c.reduced_er.varus_at_max_er)),
    dValgus: r((c) => pct(c.baseline.valgus_peak, c.reduced_er.valgus_peak)),
    allLower: C.every((c) => c.reduced_er.ir_at_max_er < c.baseline.ir_at_max_er && c.reduced_er.varus_at_max_er < c.baseline.varus_at_max_er && c.reduced_er.valgus_peak > c.baseline.valgus_peak),
    n: C.length,
  };
}
