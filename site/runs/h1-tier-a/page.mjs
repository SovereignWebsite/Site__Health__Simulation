// H1 Tier A page: redraws two stick figures from the planar squat model. No data leaves the page.
import { squat, PROVISIONAL } from '../../lab/planar-squat.mjs';

const REF = 46.6;
const $ = (id) => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
const f = (v) => v.toFixed(1);

function line(svg, a, b, cls) {
  const l = document.createElementNS(NS, 'line');
  l.setAttribute('x1', a.x); l.setAttribute('y1', -a.y); l.setAttribute('x2', b.x); l.setAttribute('y2', -b.y);
  l.setAttribute('stroke', cls === 'floor' ? 'currentColor' : 'var(--accent)');
  l.setAttribute('stroke-width', cls === 'floor' ? 0.004 : 0.018); l.setAttribute('stroke-linecap', 'round');
  svg.append(l);
}
function dot(svg, p, r) {
  const c = document.createElementNS(NS, 'circle');
  c.setAttribute('cx', p.x); c.setAttribute('cy', -p.y); c.setAttribute('r', r); c.setAttribute('fill', 'currentColor');
  svg.append(c);
}
function draw(svg, cap, df, params, depth) {
  svg.replaceChildren();
  line(svg, { x: -0.5, y: 0 }, { x: 0.35, y: 0 }, 'floor');
  line(svg, { x: -0.05, y: 0 }, { x: PROVISIONAL.forefoot, y: 0 });
  const p = squat(df, depth, params);
  if (!p.feasible) { cap.textContent = `${f(df)}°: not reachable (${p.reason})`; if (p.knee) line(svg, { x: 0, y: 0 }, p.knee); return p; }
  const { ankle, knee, hip, com } = p.joints;
  line(svg, ankle, knee); line(svg, knee, hip); line(svg, hip, com);
  dot(svg, com, 0.02);
  cap.textContent = `limit ${f(df)}°, used ${f(p.ankleDorsiflexion)}°: knee ${f(p.kneeFlexion)}°, hip ${f(p.hipFlexion)}°, trunk lean ${f(p.trunkLean)}°`;
  return p;
}
let timer;
function update() {
  const df = +$('df').value, depth = +$('depth').value;
  const params = { shank: PROVISIONAL.shank, thigh: PROVISIONAL.thigh, trunkCom: +$('com').value, balanceX: +$('bal').value };
  $('df-out').value = f(df); $('depth-out').value = depth.toFixed(2);
  $('com-out').value = params.trunkCom.toFixed(2); $('bal-out').value = params.balanceX.toFixed(2);
  const a = draw($('fig-ref'), $('cap-ref'), REF, params, depth);
  const b = draw($('fig-lim'), $('cap-lim'), df, params, depth);
  const summary = a.feasible && b.feasible
    ? `Against the reference: trunk lean ${b.trunkLean >= a.trunkLean ? '+' : ''}${f(b.trunkLean - a.trunkLean)}°, knee flexion ${b.kneeFlexion >= a.kneeFlexion ? '+' : ''}${f(b.kneeFlexion - a.kneeFlexion)}°.`
    : 'At least one pose is not reachable at this depth with these assumptions.';
  clearTimeout(timer);
  timer = setTimeout(() => { $('live').textContent = summary; }, 400); // spoken once the slider settles (SIM-5)
}
for (const id of ['df', 'depth', 'com', 'bal']) $(id).addEventListener('input', update);
update();
