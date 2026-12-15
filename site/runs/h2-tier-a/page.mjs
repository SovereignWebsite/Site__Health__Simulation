// H2 Tier A page: redraws two stick figures from the forward-bend model. No data leaves the page.
import { bend } from '../../lab/forward-bend.mjs';

const $ = (id) => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
const f = (v, d = 1) => v.toFixed(d);

function line(svg, a, b, floor) {
  const l = document.createElementNS(NS, 'line');
  l.setAttribute('x1', a[0]); l.setAttribute('y1', -a[1]); l.setAttribute('x2', b[0]); l.setAttribute('y2', -b[1]);
  l.setAttribute('stroke', floor ? 'currentColor' : 'var(--accent)');
  l.setAttribute('stroke-width', floor ? 0.005 : 0.02); l.setAttribute('stroke-linecap', 'round');
  svg.append(l);
}
function dot(svg, p, r) {
  const c = document.createElementNS(NS, 'circle');
  c.setAttribute('cx', p[0]); c.setAttribute('cy', -p[1]); c.setAttribute('r', r); c.setAttribute('fill', 'currentColor');
  svg.append(c);
}
function draw(svg, cap, lumbar, wy, bx) {
  svg.replaceChildren();
  line(svg, [-0.85, 0], [0.45, 0], true);
  line(svg, [-0.85, wy], [0.45, wy], true);
  const p = bend(lumbar, wy, bx);
  if (!p.feasible) { cap.textContent = `lumbar ${lumbar}°: not reachable (${p.reason})`; return p; }
  const j = p.joints;
  line(svg, j.heel, j.mtp); line(svg, j.ankle, j.knee); line(svg, j.knee, j.hip); line(svg, j.hip, j.back);
  line(svg, j.back, j.shoulder); line(svg, j.shoulder, j.wrist);
  dot(svg, p.com, 0.025);
  cap.textContent = `lumbar ${lumbar}°: hip ${f(p.q.hip)}°, knee ${f(p.q.knee)}°, ankle ${f(p.q.ankle)}°; back moment ${f(p.moments.back)} N m, hip moment ${f(p.moments.hip)} N m`;
  return p;
}
let timer;
function update() {
  const la = +$('la').value, lb = +$('lb').value, wy = +$('wy').value, bx = +$('bx').value;
  $('la-out').value = la; $('lb-out').value = lb; $('wy-out').value = wy.toFixed(2); $('bx-out').value = bx.toFixed(2);
  const a = draw($('fig-a'), $('cap-a'), la, wy, bx);
  const b = draw($('fig-b'), $('cap-b'), lb, wy, bx);
  const summary = a.feasible && b.feasible
    ? `Right against left: hip flexion ${b.q.hip >= a.q.hip ? '+' : ''}${f(b.q.hip - a.q.hip)}°, hip moment ${b.moments.hip >= a.moments.hip ? '+' : ''}${f(b.moments.hip - a.moments.hip)} N m, back moment ${b.moments.back >= a.moments.back ? '+' : ''}${f(b.moments.back - a.moments.back)} N m.`
    : 'At least one pose is not reachable with these settings.';
  clearTimeout(timer);
  timer = setTimeout(() => { $('live').textContent = summary; }, 400);
}
for (const id of ['la', 'lb', 'wy', 'bx']) $(id).addEventListener('input', update);
update();
