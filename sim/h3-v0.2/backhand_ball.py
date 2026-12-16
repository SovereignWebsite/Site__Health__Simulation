# H3 v0.2b: a SYNTHETIC one-handed backhand on the Rajagopal 2016 arm, with a ball-impact force at the racket head.
# Net wrist moment by inverse dynamics (wrist_flex_r > 0 is flexion, so a negative moment is a net extension moment).
# Every choice and the fit rule were fixed before the first run: Site__Agent__Health
# site/factory/dinis-cruz/cl-1/health.simulation/h3-v0.2-plan.md, "v0.2b: choices fixed before the first run" (c0a809c).
# Usage: python backhand_ball.py <path to Rajagopal2016.osim> <out dir>
import os, sys, json, time, math, platform, hashlib
if len(sys.argv) != 3:
    sys.exit('usage: python backhand_ball.py <Rajagopal2016.osim> <out dir>')
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'h3-tier-b'))
MODEL, OUT = sys.argv[1], sys.argv[2]
sys.argv = [sys.argv[0], MODEL]
import opensim as osim, numpy as np
from serve import build, ARM, RACKET_HALF

# Designed here, not measured (the stage 1 poses): from the end of the backswing to impact.
START = dict(arm_flex_r=60, arm_add_r=40, arm_rot_r=30, elbow_flex_r=30, pro_sup_r=70, wrist_flex_r=0, wrist_dev_r=0)
END = dict(arm_flex_r=70, arm_add_r=-30, arm_rot_r=-30, elbow_flex_r=10, pro_sup_r=70, wrist_flex_r=-20, wrist_dev_r=0)
WRIST = {'wrist_extended': END, 'wrist_flexing': dict(END, wrist_flex_r=10)}
FOLLOW = 0.030        # s of follow-through after impact, at the impact joint speeds
DT_CONTACT = 0.00025  # s, contact sample spacing (about)
N_SWING = 61
BASE = dict(racket_mass_kg=0.36, racket_com_m=0.25, racket_length_m=0.45, m_ball_kg=0.0577, tau_s=0.0053, v_in_m_s=14.5, k_out=1.0)
DURATIONS = (0.10, 0.15)

def profile(x):  # f(x) = x^2: still accelerating at impact (f''(1) = 2 > 0); f, f', f''
    return x * x, 2 * x, 2.0

def times(T, tau):
    sw = [T * k / (N_SWING - 1) for k in range(N_SWING)]
    ft = [T + FOLLOW * k / 30 for k in range(1, 31)]
    n = round(tau / DT_CONTACT) + 1
    ct = [T - tau / 2 + tau * k / (n - 1) for k in range(n)]
    ts = sorted(set(round(t, 12) for t in sw + ft + ct))
    return ts, [round(t, 12) for t in ct]

def kin(c, d, T, t):
    """Angle (rad), speed and acceleration of one coordinate moving d rad, at time t."""
    if t <= T:
        f, df, ddf = profile(t / T)
        return c + d * f, d * df / T, d * ddf / T**2
    w = d * 2 / T  # impact speed, held through the follow-through
    return c + d + w * (t - T), w, 0.0

class Arm:
    def __init__(self, mass, com, length=0.45):
        self.mass, self.com, self.length = mass, com, length
        self.m, self.s = build(mass, com, length)
        self.half = RACKET_HALF[0]
        cs = self.m.getCoordinateSet(); self.order = [cs.get(i).getName() for i in range(cs.getSize())]
        self.idx = {}
        for nm in self.order:  # the mobility (u) index of each coordinate, found by marking its speed
            for c in self.order: cs.get(c).setSpeedValue(self.s, 0)
            cs.get(nm).setSpeedValue(self.s, 1.0); u = self.s.getU()
            hits = [i for i in range(u.size()) if u.get(i) == 1.0]; assert len(hits) == 1, nm; self.idx[nm] = hits[0]
        self.ball = None

    def pose(self, start, end, T, t):
        m, s = self.m, self.s; cs = m.getCoordinateSet()
        s.setTime(t)
        for i in range(cs.getSize()): cs.get(i).setValue(s, 0, False); cs.get(i).setSpeedValue(s, 0)
        cs.get('pelvis_ty').setValue(s, 0.94, False)
        udot = osim.Vector(s.getNU(), 0.0)
        for c in ARM:
            q, u, a = kin(math.radians(start[c]), math.radians(end[c] - start[c]), T, t)
            cs.get(c).setValue(s, q, False); cs.get(c).setSpeedValue(s, u); udot.set(self.idx[c], a)
        m.realizeVelocity(s)
        return udot

    def head_velocity(self):
        v = self.m.getBodySet().get('racket').findStationVelocityInGround(self.s, osim.Vec3(0, -self.half, 0))
        return np.array([v.get(i) for i in range(3)])

    def set_ball(self, ts, forces):
        """A ball force on the racket head, in ground axes, as a function of time (knots at the sample times)."""
        if self.ball is None:
            self.ball = osim.PrescribedForce('ball', self.m.getBodySet().get('racket'))
            self.ball.setPointIsInGlobalFrame(False); self.ball.setForceIsInGlobalFrame(True)
            self.ball.setPointFunctions(osim.Constant(0), osim.Constant(-self.half), osim.Constant(0))
            self.m.addForce(self.ball)
        fns = []
        for axis in range(3):
            f = osim.PiecewiseLinearFunction()
            for t, F in zip(ts, forces): f.addPoint(t, float(F[axis]))
            fns.append(f)
        self.ball.setForceFunctions(*fns)
        self.s = self.m.initSystem()

    def run(self, start, end, T, ball):
        """ball: dict(m_ball_kg, tau_s, v_in_m_s, k_out), or None for no ball. Returns (samples, info)."""
        ts, ct = times(T, ball['tau_s'] if ball else BASE['tau_s'])
        contact = set(ct)  # the evenly spaced contact samples the rule counts
        tau_w = ball['tau_s'] if ball else BASE['tau_s']
        window = lambda t: T - tau_w / 2 - 1e-12 <= t <= T + tau_w / 2 + 1e-12  # every sample inside the contact window (gen 8, V2B-1)
        forces = [np.zeros(3)] * len(ts); info = {}
        if not ball and self.ball is not None:
            self.set_ball(ts, forces)  # a run with no ball after one with a ball: zero the force
        if ball:
            self.set_ball(ts, forces)  # zero force first: the kinematics do not depend on it
            self.pose(start, end, T, T); v_imp = float(np.linalg.norm(self.head_velocity()))
            tau = ball['tau_s']; J = ball['m_ball_kg'] * (ball['k_out'] * v_imp + ball['v_in_m_s']); F0 = math.pi * J / (2 * tau)
            forces = []
            for t in ts:
                if window(t):
                    self.pose(start, end, T, t); v = self.head_velocity()
                    forces.append(-v / np.linalg.norm(v) * F0 * math.sin(math.pi * (t - T + tau / 2) / tau))
                else:
                    forces.append(np.zeros(3))
            self.set_ball(ts, forces)
            # integrate the force function the model applies, not the knots (gen 8, V2B-2)
            fine = np.linspace(T - tau / 2, T + tau / 2, 4001)
            mags = [float(np.linalg.norm([self.ball.getForceAtTime(float(t)).get(i) for i in range(3)])) for t in fine]
            imp = float(np.trapezoid(mags, fine))
            assert abs(imp - J) / J < 0.01, ('impulse', imp, J)
            info = dict(head_speed_at_impact=v_imp, v_out_m_s=ball['k_out'] * v_imp, impulse_Ns=J, impulse_integrated_Ns=imp, peak_force_N=F0)
        m, s = self.m, self.s
        solver = osim.InverseDynamicsSolver(m)
        elbow = m.getJointSet().get('elbow_r')
        out = []
        for t in ts:
            udot = self.pose(start, end, T, t)
            m.realizeDynamics(s)
            tau = solver.solve(s, udot)  # includes the model's applied forces (gravity, the ball)
            for c in self.order:
                act = osim.CoordinateActuator.safeDownCast(m.getForceSet().get('id_' + c))
                act.overrideActuation(s, True); act.setOverrideActuation(s, tau.get(self.idx[c]))
            m.realizeAcceleration(s)
            cs = m.getCoordinateSet()
            err = max(abs(cs.get(c).getAccelerationValue(s) - udot.get(self.idx[c])) for c in ARM)
            R = elbow.calcReactionOnChildExpressedInGround(s)
            M = np.array([R.get(0).get(i) for i in range(3)])
            ax = elbow.getChildFrame().getTransformInGround(s).R()
            zc = np.array([ax.get(i, 2) for i in range(3)])
            wp = m.getJointSet().get('radius_hand_r').getChildFrame().getPositionInGround(s)
            ep = elbow.getChildFrame().getPositionInGround(s)
            fa = np.array([wp.get(i) - ep.get(i) for i in range(3)]); fa /= np.linalg.norm(fa)
            vv = np.cross(zc, fa); vv /= np.linalg.norm(vv)
            fb = self.ball.getForceAtTime(t) if self.ball is not None else None
            out.append(dict(t=t, ball_contact=window(t), contact_sample=t in contact,
                            **{c: math.degrees(cs.get(c).getValue(s)) for c in ('elbow_flex_r', 'pro_sup_r', 'wrist_flex_r', 'wrist_dev_r', 'arm_rot_r')},
                            wrist_flex_moment_Nm=tau.get(self.idx['wrist_flex_r']), elbow_flex_moment_Nm=tau.get(self.idx['elbow_flex_r']),
                            elbow_varus_Nm=float(np.dot(M, vv)),
                            ball_force_N=float(np.linalg.norm([fb.get(i) for i in range(3)])) if fb is not None else 0.0,
                            head_speed=float(np.linalg.norm(self.head_velocity())), accel_err=err))
            for c in self.order:
                osim.CoordinateActuator.safeDownCast(m.getForceSet().get('id_' + c)).overrideActuation(s, False)
        assert max(d['accel_err'] for d in out) < 1e-8, 'inverse dynamics did not reproduce the accelerations (rad/s^2)'
        return out, info

def check_sign(arm):
    """The wrist sign convention: accelerating the wrist into flexion needs a positive wrist moment, into extension a negative one."""
    still = dict((k, 0) for k in START)
    up = arm.run(still, dict(still, wrist_flex_r=30), 0.2, None)[0][0]['wrist_flex_moment_Nm']
    down = arm.run(still, dict(still, wrist_flex_r=-30), 0.2, None)[0][0]['wrist_flex_moment_Nm']
    assert up > 0 > down, ('wrist sign convention', up, down)

def summarise(r, T):
    c = [d for d in r if d['contact_sample']]  # the rule counts these evenly spaced samples
    w = [d for d in r if d['ball_contact']]     # peaks use every sample inside the contact window
    near = [d for d in r if 0.9 * T - 1e-12 <= d['t'] <= T + FOLLOW + 1e-12]
    neg = sum(1 for d in c if d['wrist_flex_moment_Nm'] < 0)
    return dict(contact_samples=len(c), contact_negative_samples=neg, contact_negative_fraction=neg / len(c),
                wrist_moment_at_impact=next(d for d in r if abs(d['t'] - T) < 1e-12)['wrist_flex_moment_Nm'],
                wrist_extension_peak_contact=min(d['wrist_flex_moment_Nm'] for d in w), wrist_flexion_peak_contact=max(d['wrist_flex_moment_Nm'] for d in w),
                wrist_extension_peak_near=min(d['wrist_flex_moment_Nm'] for d in near), wrist_flexion_peak_near=max(d['wrist_flex_moment_Nm'] for d in near),
                elbow_varus_peak_near=max(d['elbow_varus_Nm'] for d in near), elbow_valgus_peak_near=min(d['elbow_varus_Nm'] for d in near),
                max_accel_error_rad_s2=max(d['accel_err'] for d in r))

def series_file(r, T, name):
    keys = ('t', 'ball_contact', 'elbow_flex_r', 'pro_sup_r', 'wrist_flex_r', 'wrist_dev_r', 'arm_rot_r',
            'wrist_flex_moment_Nm', 'elbow_flex_moment_Nm', 'elbow_varus_Nm', 'ball_force_N', 'head_speed')
    doc = dict(stroke='backhand (synthetic, one-handed)', t_impact=T, units=dict(t='s', angles='deg', moments='N m', ball_force_N='N', head_speed='m/s'),
               signs='wrist_flex_r > 0 flexion; wrist_dev_r > 0 ulnar deviation; pro_sup_r 0 is full supination; arm_rot_r > 0 internal rotation; '
                     'wrist_flex_moment_Nm > 0 flexion; elbow_flex_moment_Nm > 0 flexion; elbow_varus_Nm > 0 varus',
               columns=list(keys), rows=[[round(d[k], 6) if isinstance(d[k], float) else d[k] for k in keys] for d in r])
    p = os.path.join(OUT, name); json.dump(doc, open(p, 'w'), indent=0); return name

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    t0 = time.time()
    arm = Arm(BASE['racket_mass_kg'], BASE['racket_com_m'])
    check_sign(arm)
    base_ball = {k: BASE[k] for k in ('m_ball_kg', 'tau_s', 'v_in_m_s', 'k_out')}
    baseline, sweep = [], []
    for T in DURATIONS:
        r, info = arm.run(START, END, T, base_ball)
        nb, _ = arm.run(START, END, T, None)
        sm = summarise(r, T)
        baseline.append(dict(duration_s=T, **info, **sm, no_ball=summarise(nb, T),
                             series=series_file(r, T, f'series-baseline-T{int(T * 1000)}ms.json'),
                             series_no_ball=series_file(nb, T, f'series-noball-T{int(T * 1000)}ms.json')))
        print('baseline', T, round(sm['contact_negative_fraction'], 3), flush=True)
        for mb in (0.0560, 0.0594):
            for tau in (0.004, 0.0053, 0.006):
                for vin in (14.5, 20.0):
                    for k in (0.8, 1.0, 1.2):
                        b = dict(m_ball_kg=mb, tau_s=tau, v_in_m_s=vin, k_out=k)
                        r, info = arm.run(START, END, T, b)
                        sweep.append(dict(duration_s=T, **b, **info, **summarise(r, T)))
    assert len(baseline) == 2 and len(sweep) == 72
    fit = all(b['contact_negative_fraction'] >= 0.5 for b in baseline)
    variants = []
    if fit:
        for mass, com in ((0.30, 0.25), (0.36, 0.25), (0.42, 0.25), (0.36, 0.20), (0.36, 0.30)):
            a = Arm(mass, com)
            for T in DURATIONS:
                for name, end in WRIST.items():
                    r, info = a.run(START, end, T, base_ball)
                    variants.append(dict(racket_mass_kg=mass, racket_com_m=com, duration_s=T, variant=name, **info, **summarise(r, T)))
        assert len(variants) == 20
    res = dict(run='H3 v0.2b: synthetic backhand with a ball-impact force', opensim=osim.GetVersionAndDate(), python=platform.python_version(),
               numpy=np.__version__, model='Rajagopal2016.osim from opensim-org/opensim-models d9b05d4 (MIT Use Agreement, https://simtk.org/projects/full_body)',
               plan='Site__Agent__Health c0a809c, site/factory/dinis-cruz/cl-1/health.simulation/h3-v0.2-plan.md',
               synthetic_start=START, synthetic_end=END, wrist_variants={k: v['wrist_flex_r'] for k, v in WRIST.items()}, baseline_parameters=BASE,
               profile='q = q0 + d x^2, x = t/T (accelerating at impact), then 30 ms at the impact joint speeds',
               ball='half-sine force over tau, centred on impact, at the racket head (0, -L/2, 0), along minus the head velocity; J = m_ball (k v_head + v_in)',
               fit_rule='fit if, at both T = 0.10 s and 0.15 s, the baseline wrist moment is negative at no fewer than half of the contact samples',
               fit=fit, signs='wrist moment > 0 flexion, < 0 extension; elbow_varus > 0 varus, < 0 valgus',
               total_run_seconds=time.time() - t0, baseline=baseline, sweep=sweep, variants=variants)
    json.dump(res, open(os.path.join(OUT, 'results.json'), 'w'), indent=1)
    print('fit' if fit else 'not fit', len(sweep), 'sweep cases', len(variants), 'variants ->', OUT)
