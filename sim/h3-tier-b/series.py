# H3 Tier B: a per-case time series of the synthetic stroke, for replay (asked by cl-1.health.elbow, 15 Dec 2026).
# Re-runs the published cases from results.json and checks the summary matches before writing anything.
# Usage: python series.py [--shoulder] <path to Rajagopal2016.osim> <results.json> <output series.json> [mass] [com] [elbow start deg]
# --shoulder writes the shoulder series (asked by cl-1.health.shoulder): angles and net shoulder moments.
import os, sys, json, math
SHOULDER = '--shoulder' in sys.argv
if SHOULDER: sys.argv.remove('--shoulder')
if len(sys.argv) not in (4, 7):  # cl-1.google.dev nit: a clear usage message, not an IndexError
    sys.exit('usage: python series.py [--shoulder] <Rajagopal2016.osim> <results.json> <series.json> [mass com elbow_start_deg]')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
MODEL, RESULTS, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
MASS, COM, ELBOW0 = (float(sys.argv[4]), float(sys.argv[5]), float(sys.argv[6])) if len(sys.argv) > 6 else (0.36, 0.25, 100.0)
sys.argv = [sys.argv[0], MODEL]
from serve import build, serve, summary, START, END, profile

R = json.load(open(RESULTS))
case = next(c for c in R['cases'] if c['racket_mass_kg'] == MASS and c['racket_com_m'] == COM and c['elbow_flex_start_deg'] == ELBOW0)
m, s = build(MASS, COM, case['racket_length_m'])
FIELDS = ('arm_flex_r', 'arm_add_r', 'arm_rot_r') if SHOULDER else ('elbow_flex_r', 'pro_sup_r', 'wrist_flex_r', 'arm_rot_r')
MOMENTS = (('shoulder_flex_Nm', 'shoulder_flex'), ('shoulder_add_Nm', 'shoulder_add'), ('shoulder_rot_Nm', 'shoulder_rot')) if SHOULDER else (('elbow_varus_Nm', 'elbow_offaxis'),)
out = dict(
    label='SYNTHETIC stroke: designed, not measured. Net moments from inverse dynamics on a torque-driven arm, not muscle or ligament loads.',
    source=f"Site__Health__Simulation sim/h3-tier-b/series.py from site/runs/h3-tier-b/results.json ({R['run']}); model {R['model']}",
    units=dict(t='s', angles='deg', shoulder_flex_Nm='N m, flexion positive', shoulder_add_Nm='N m, adduction positive (abduction negative)', shoulder_rot_Nm='N m, internal rotation positive', axes='moments are about the model coordinate (Euler-sequence) axes of arm_flex_r, arm_add_r and arm_rot_r, not anatomical components') if SHOULDER else dict(t='s', angles='deg', elbow_varus_Nm='N m, varus positive, valgus negative'),
    racket_mass_kg=MASS, racket_com_m=COM, elbow_flex_start_deg=ELBOW0, profile=R['profile'], series={})
if SHOULDER:  # peaks can fall between samples; the exact ones are in results.json
    out['sampling'] = '61 samples per variant; a peak can fall between samples, so take exact peaks (ir_peak, er_peak) from results.json'
for name, st in (('baseline', dict(START, elbow_flex_r=ELBOW0)), ('reduced_er', dict(START, elbow_flex_r=ELBOW0, arm_rot_r=-60))):
    T = case[name]['duration_s']
    full = serve(m, s, st, END, T)  # the published resolution, to check the summary matches results.json
    got, want = summary(full), case[name]
    for k in ('ir_at_max_er', 'varus_at_max_er', 'valgus_peak', 'er_peak'):
        assert abs(got[k] - want[k]) < 1e-6, (name, k, got[k], want[k])
    n = 61
    rows = serve(m, s, st, END, T, n=n)
    pts = []
    for k, d in enumerate(rows):
        f = profile(k / (n - 1))[0]
        q = {c: st[c] + (END[c] - st[c]) * f for c in FIELDS}
        pts.append(dict(t=round(d['t'], 6), **{c: round(q[c], 4) for c in FIELDS}, **{col: round(d[src], 4) for col, src in MOMENTS}))
    out['series'][name] = dict(duration_s=T, external_rotation_deg=want['external_rotation_deg'], samples=pts)
json.dump(out, open(OUT, 'w'), indent=1)
print('wrote', OUT)
