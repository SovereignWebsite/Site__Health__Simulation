# H3 v0.2, stage 1 (sanity check): a SYNTHETIC one-handed backhand on the Rajagopal 2016 arm, with no ball.
# Net wrist moment by inverse dynamics (wrist_flex_r > 0 is flexion, so a negative moment is a net extension moment).
# Usage: python backhand.py <path to Rajagopal2016.osim> <results.json>
import os, sys, json, time, platform
if len(sys.argv) != 3:
    sys.exit('usage: python backhand.py <Rajagopal2016.osim> <results.json>')
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'h3-tier-b'))
MODEL, OUT = sys.argv[1], sys.argv[2]
sys.argv = [sys.argv[0], MODEL]
import opensim as osim, numpy as np
from serve import build, serve, profile

# Designed here, not measured: from the end of the backswing (arm across the body) to impact (arm out to the side).
START = dict(arm_flex_r=60, arm_add_r=40, arm_rot_r=30, elbow_flex_r=30, pro_sup_r=70, wrist_flex_r=0, wrist_dev_r=0)
END = dict(arm_flex_r=70, arm_add_r=-30, arm_rot_r=-30, elbow_flex_r=10, pro_sup_r=70, wrist_flex_r=-20, wrist_dev_r=0)
VARIANTS = {'wrist_extended': END, 'wrist_flexing': dict(END, wrist_flex_r=10)}
FRACTIONS = (0.0, 0.25, 0.5, 0.75, 1.0)

def at(r, x): return r[round(x * (len(r) - 1))]

def check_sign():
    """The wrist sign convention (cl-1.google.dev gen 8, L3): with everything else still, accelerating the wrist into
    flexion must need a positive wrist moment, and into extension a negative one."""
    m, s = build(0.0, 0.25, 0.45)
    still = dict((k, 0) for k in START)
    up = serve(m, s, still, dict(still, wrist_flex_r=30), 0.2, n=2)[0]['wrist_flex']
    down = serve(m, s, still, dict(still, wrist_flex_r=-30), 0.2, n=2)[0]['wrist_flex']
    assert up > 0 > down, ('wrist sign convention', up, down)

check_sign()

t0 = time.time(); cases = []
for mass in (0.0, 0.30, 0.36, 0.42):
    m, s = build(mass, 0.25, 0.45)
    for T in (0.15, 0.10):
        for name, end in VARIANTS.items():
            r = serve(m, s, START, end, T, n=101)
            assert max(d['accel_err'] for d in r) < 1e-8, 'inverse dynamics did not reproduce the accelerations (rad/s^2)'
            wf = [d['wrist_flex'] for d in r]
            first_flex = next((k / (len(r) - 1) for k, w in enumerate(wf) if w > 0), None)
            cases.append(dict(racket_mass_kg=mass, racket_com_m=0.25, duration_s=T, variant=name,
                              wrist_moment_at={str(x): at(r, x)['wrist_flex'] for x in FRACTIONS},
                              wrist_extension_peak=min(wf), wrist_flexion_peak=max(wf), first_flexion_fraction=first_flex,
                              elbow_varus_peak=max(d['elbow_offaxis'] for d in r), elbow_valgus_peak=min(d['elbow_offaxis'] for d in r),
                              racket_head_speed_at_impact=r[-1]['racket_head_speed'], hand_speed_at_impact=r[-1]['hand_speed'],
                              max_accel_error_rad_s2=max(d['accel_err'] for d in r)))
json.dump(dict(run='H3 v0.2 stage 1: synthetic backhand, no ball (sanity check)', opensim=osim.GetVersionAndDate(), python=platform.python_version(),
               numpy=np.__version__, model='Rajagopal2016.osim from opensim-org/opensim-models d9b05d4 (MIT Use Agreement, https://simtk.org/projects/full_body)',
               synthetic_start=START, synthetic_end=END, variants={k: v['wrist_flex_r'] for k, v in VARIANTS.items()},
               profile='q = q0 + d (3x^2 - x^3)/2, x = t/T: every joint shares one timing, zero speed at the start, peak speed at impact',
               signs='wrist moment > 0 flexion, < 0 extension; elbow off-axis > 0 varus, < 0 valgus', total_run_seconds=time.time() - t0, cases=cases),
          open(OUT, 'w'), indent=1)
assert len(cases) == 16
print(len(cases), 'cases ->', OUT)
