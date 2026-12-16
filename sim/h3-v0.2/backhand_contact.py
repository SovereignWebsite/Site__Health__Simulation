# H3 v0.2c: the v0.2b synthetic backhand, but the racket can give way. Up to the start of ball contact the arm follows
# its prescribed path; from then on the seven arm coordinates are integrated forward (RK4) with each arm generalised
# force held at its no-ball inverse dynamics value at that time, plus the ball force. Every other coordinate is held
# still (zero acceleration). Reports the forced change from the no-ball path (Δ), chiefly the wrist flexion.
# Rule and controls fixed before the first run: Site__Agent__Health c9d4ca6, h3-v0.2-plan.md, "v0.2c".
# Usage: python backhand_contact.py <path to Rajagopal2016.osim> <out dir>
import os, sys, json, time, math, platform
if len(sys.argv) != 3:
    sys.exit('usage: python backhand_contact.py <Rajagopal2016.osim> <out dir>')
OUT = sys.argv[2]
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import backhand_ball as bb  # reads the model path from argv, as when run directly
import opensim as osim, numpy as np
from serve import ARM

THRESHOLD_DEG = 1.0   # fit: forced wrist flexion at the end of contact, baseline, both durations
CONTROL_TOL_DEG = 0.01
REPORT = ('wrist_flex_r', 'wrist_dev_r', 'pro_sup_r', 'elbow_flex_r', 'arm_rot_r')

class Contact(bb.Arm):
    def ball_history(self, start, end, T, ball, sign=1.0):
        """The v0.2b force history (half-sine, centred on impact, at the rod tip, against the prescribed head velocity)."""
        tau = ball['tau_s']
        self.pose(start, end, T, T); v_imp = float(np.linalg.norm(self.head_velocity()))
        J = ball['m_ball_kg'] * (ball['k_out'] * v_imp + ball['v_in_m_s']); F0 = math.pi * J / (2 * tau)
        n = round(tau / bb.DT_CONTACT) + 1
        ct = [round(T - tau / 2 + tau * k / (n - 1), 12) for k in range(n)]
        knots = [0.0, ct[0] - 1e-6] + ct + [ct[-1] + 1e-6, T + bb.FOLLOW + 1.0]
        forces = []
        for t in knots:
            if ct[0] <= t <= ct[-1]:
                self.pose(start, end, T, t); v = self.head_velocity()
                forces.append(-sign * v / np.linalg.norm(v) * F0 * math.sin(math.pi * (t - T + tau / 2) / tau))
            else:
                forces.append(np.zeros(3))
        self.set_ball(knots, forces)
        fine = np.linspace(ct[0], ct[-1], 4001)  # integrate the force function the model applies (as v0.2b, V2B-2)
        imp = float(np.trapezoid([float(np.linalg.norm([self.ball.getForceAtTime(float(t)).get(i) for i in range(3)])) for t in fine], fine))
        assert abs(imp - J) / J < 0.01, ('impulse', imp, J)
        return ct, dict(head_speed_at_impact=v_imp, v_out_m_s=ball['k_out'] * v_imp, impulse_Ns=J, impulse_integrated_Ns=imp, peak_force_N=F0)

    def ai(self): return [self.idx[c] for c in ARM]

    def held(self, start, end, T, t):
        """The no-ball inverse dynamics arm forces on the prescribed path at time t (the ball switched off)."""
        udot = self.pose(start, end, T, t)
        self.ball.setAppliesForce(self.s, False)
        tau = osim.InverseDynamicsSolver(self.m).solve(self.s, udot)
        self.ball.setAppliesForce(self.s, True)
        return np.array([tau.get(i) for i in self.ai()])

    def set_arm(self, start, end, T, t, q, u):
        self.pose(start, end, T, t)  # the other coordinates at their prescribed (still) values
        cs = self.m.getCoordinateSet()
        for k, c in enumerate(ARM):
            cs.get(c).setValue(self.s, q[k], False); cs.get(c).setSpeedValue(self.s, u[k])
        self.m.realizeVelocity(self.s)

    def accel(self, start, end, T, t, q, u, ball_on):
        """Arm accelerations with the held forces: M_aa a = tau_held - tau_ID(udot = 0), other coordinates not accelerating."""
        th = self.held(start, end, T, t)
        self.set_arm(start, end, T, t, q, u)
        self.ball.setAppliesForce(self.s, ball_on)
        b = osim.InverseDynamicsSolver(self.m).solve(self.s, osim.Vector(self.s.getNU(), 0.0))
        M = osim.Matrix(); self.m.getMatterSubsystem().calcM(self.s, M)
        ai = self.ai()
        Maa = np.array([[M.get(i, j) for j in ai] for i in ai])
        rhs = th - np.array([b.get(i) for i in ai])
        self.ball.setAppliesForce(self.s, True)
        return np.linalg.solve(Maa, rhs)

    def reaction(self, start, end, T, t, q, u, a, ball_on):
        """Elbow off-axis reaction (varus +) and the head speed, with every generalised force applied so the state's
        accelerations are the arm's a and zero elsewhere; also returns the acceleration error."""
        m, s = self.m, self.s
        self.set_arm(start, end, T, t, q, u)
        self.ball.setAppliesForce(s, ball_on)
        udot = osim.Vector(s.getNU(), 0.0)
        for k, i in enumerate(self.ai()): udot.set(i, float(a[k]))
        tau = osim.InverseDynamicsSolver(m).solve(s, udot)
        for c in self.order:
            act = osim.CoordinateActuator.safeDownCast(m.getForceSet().get('id_' + c))
            act.overrideActuation(s, True); act.setOverrideActuation(s, tau.get(self.idx[c]))
        m.realizeAcceleration(s)
        cs = m.getCoordinateSet()
        err = max(abs(cs.get(c).getAccelerationValue(s) - udot.get(self.idx[c])) for c in ARM)
        elbow = m.getJointSet().get('elbow_r')
        R = elbow.calcReactionOnChildExpressedInGround(s); M = np.array([R.get(0).get(i) for i in range(3)])
        ax = elbow.getChildFrame().getTransformInGround(s).R(); zc = np.array([ax.get(i, 2) for i in range(3)])
        wp = m.getJointSet().get('radius_hand_r').getChildFrame().getPositionInGround(s); ep = elbow.getChildFrame().getPositionInGround(s)
        fa = np.array([wp.get(i) - ep.get(i) for i in range(3)]); fa /= np.linalg.norm(fa)
        vv = np.cross(zc, fa); vv /= np.linalg.norm(vv)
        hs = float(np.linalg.norm(self.head_velocity()))
        for c in self.order: osim.CoordinateActuator.safeDownCast(m.getForceSet().get('id_' + c)).overrideActuation(s, False)
        self.ball.setAppliesForce(s, True)
        return float(np.dot(M, vv)), hs, err

    def prescribed(self, start, end, T, t):
        q, u = [], []
        for c in ARM:
            a, b, _ = bb.kin(math.radians(start[c]), math.radians(end[c] - start[c]), T, t)
            q.append(a); u.append(b)
        return np.array(q), np.array(u)

    def run(self, start, end, T, ball, mode='ball', step_scale=1.0):
        """mode: 'ball', 'none' (control a: zero force) or 'reversed' (control b: force along the head velocity)."""
        ct, info = self.ball_history(start, end, T, ball, sign=-1.0 if mode == 'reversed' else 1.0)
        on = mode != 'none'
        t0, t1, tend = ct[0], ct[-1], T + bb.FOLLOW
        q, u = self.prescribed(start, end, T, t0)
        per = max(1, math.ceil(200 / step_scale / (len(ct) - 1)))  # integration steps per contact sample interval
        nc = per * (len(ct) - 1)
        n2 = int(round((tend - t1) / (0.00005 * step_scale)))
        ts = list(np.linspace(t0, t1, nc + 1)) + list(np.linspace(t1, tend, n2 + 1))[1:]
        every = int(round(0.0005 / (0.00005 * step_scale)))  # after contact, record every 0.5 ms
        keep = set(range(0, nc + 1, per)) | set(nc + j for j in range(every, n2 + 1, every)) | {nc + n2}
        out = []
        def record(t, q, u):
            qp, up = self.prescribed(start, end, T, t)
            a = self.accel(start, end, T, t, q, u, on)
            var, hs, err = self.reaction(start, end, T, t, q, u, a, on)
            t = float(t)
            d = dict(t=t, ball_contact=bool(t0 - 1e-12 <= t <= t1 + 1e-12), head_speed=hs, elbow_varus_Nm=var, accel_err=err)
            for k, c in enumerate(ARM):
                if c in REPORT:
                    d[c] = math.degrees(q[k]); d['d_' + c] = math.degrees(q[k] - qp[k]); d['d_' + c + '_speed'] = math.degrees(u[k] - up[k])
            out.append(d)
        record(t0, q, u)
        for i in range(1, len(ts)):
            ta, tb = ts[i - 1], ts[i]; h = tb - ta
            f = lambda t, q, u: self.accel(start, end, T, t, q, u, on)
            k1q, k1u = u, f(ta, q, u)
            k2q, k2u = u + h / 2 * k1u, f(ta + h / 2, q + h / 2 * k1q, u + h / 2 * k1u)
            k3q, k3u = u + h / 2 * k2u, f(ta + h / 2, q + h / 2 * k2q, u + h / 2 * k2u)
            k4q, k4u = u + h * k3u, f(tb, q + h * k3q, u + h * k3u)
            q = q + h / 6 * (k1q + 2 * k2q + 2 * k3q + k4q); u = u + h / 6 * (k1u + 2 * k2u + 2 * k3u + k4u)
            if i in keep: record(tb, q, u)
        assert max(d['accel_err'] for d in out) < 1e-6, 'reaction pass did not reproduce the accelerations'
        end_c = min(out, key=lambda d: abs(d['t'] - t1)); end_f = out[-1]
        assert abs(end_c['t'] - t1) < 1e-9 and abs(end_f['t'] - tend) < 1e-9
        summ = dict(mode=mode, contact_start_s=t0, contact_end_s=t1,
                    end_of_contact={k: end_c[k] for k in end_c if k.startswith('d_')},
                    end_of_follow={k: end_f[k] for k in end_f if k.startswith('d_')},
                    head_speed_end_of_contact=end_c['head_speed'], head_speed_at_impact_prescribed=info['head_speed_at_impact'],
                    elbow_varus_peak=max(d['elbow_varus_Nm'] for d in out), elbow_valgus_peak=min(d['elbow_varus_Nm'] for d in out),
                    max_accel_error=max(d['accel_err'] for d in out))
        return out, dict(**info, **summ)

def series_file(r, T, name):
    keys = ['t', 'ball_contact'] + list(REPORT) + ['d_' + c for c in REPORT] + ['d_' + c + '_speed' for c in REPORT] + ['elbow_varus_Nm', 'head_speed']
    doc = dict(stroke='backhand (synthetic, one-handed), v0.2c forward dynamics through contact', t_impact=T,
               units=dict(t='s', angles='deg', d_angles='deg, simulated minus the no-ball prescribed path', d_speeds='deg/s', elbow_varus_Nm='N m', head_speed='m/s'),
               signs='wrist_flex_r > 0 flexion (so d_wrist_flex_r > 0 is forced flexion); wrist_dev_r > 0 ulnar deviation; pro_sup_r 0 is full supination; '
                     'arm_rot_r > 0 internal rotation; elbow_varus_Nm > 0 varus',
               columns=keys, rows=[[round(d[k], 6) if isinstance(d[k], float) else d[k] for k in keys] for d in r])
    json.dump(doc, open(os.path.join(OUT, name), 'w'), indent=0); return name

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    t0 = time.time()
    arm = Contact(bb.BASE['racket_mass_kg'], bb.BASE['racket_com_m'])
    bb.check_sign(bb.Arm(bb.BASE['racket_mass_kg'], bb.BASE['racket_com_m']))  # the v0.2b sign check, on its own arm
    base_ball = {k: bb.BASE[k] for k in ('m_ball_kg', 'tau_s', 'v_in_m_s', 'k_out')}
    dw = lambda s, at='end_of_contact': s[at]['d_wrist_flex_r']
    baseline, controls = [], []
    for T in bb.DURATIONS:
        r, s = arm.run(bb.START, bb.END, T, base_ball)
        s['series'] = series_file(r, T, f'series-contact-T{int(T * 1000)}ms.json')
        _, half = arm.run(bb.START, bb.END, T, base_ball, step_scale=0.5)
        assert abs(dw(half) - dw(s)) <= 0.01 * abs(dw(s)), ('step halving', dw(half), dw(s))
        s['half_step_d_wrist_flex_end_of_contact'] = dw(half)
        baseline.append(dict(duration_s=T, **s))
        for mode in ('none', 'reversed'):
            _, c = arm.run(bb.START, bb.END, T, base_ball, mode=mode); controls.append(dict(duration_s=T, **c))
        print('baseline', T, round(dw(s), 3), 'controls', [round(dw(c), 4) for c in controls[-2:]], flush=True)
    control_none_fails = all(abs(dw(c)) < CONTROL_TOL_DEG for c in controls if c['mode'] == 'none')
    control_rev_fails = all(dw(c) <= 0 for c in controls if c['mode'] == 'reversed')
    method_ok = control_none_fails and control_rev_fails
    fit = method_ok and all(dw(b) >= THRESHOLD_DEG for b in baseline)
    sweep = []
    for T in bb.DURATIONS:
        for mb in (0.0560, 0.0594):
            for tau in (0.004, 0.0053, 0.006):
                for vin in (14.5, 20.0):
                    for k in (0.8, 1.0, 1.2):
                        b = dict(m_ball_kg=mb, tau_s=tau, v_in_m_s=vin, k_out=k)
                        _, s = arm.run(bb.START, bb.END, T, b); sweep.append(dict(duration_s=T, **b, **s))
    assert len(baseline) == 2 and len(controls) == 4 and len(sweep) == 72
    variants = []
    if fit:
        for mass, com in ((0.30, 0.25), (0.36, 0.25), (0.42, 0.25), (0.36, 0.20), (0.36, 0.30)):
            a = Contact(mass, com)
            for T in bb.DURATIONS:
                for name, end in bb.WRIST.items():
                    _, s = a.run(bb.START, end, T, base_ball)
                    variants.append(dict(racket_mass_kg=mass, racket_com_m=com, duration_s=T, variant=name, **s))
        assert len(variants) == 20
    res = dict(run='H3 v0.2c: synthetic backhand, forward dynamics through ball contact with the no-ball joint moments held',
               opensim=osim.GetVersionAndDate(), python=platform.python_version(), numpy=np.__version__,
               model='Rajagopal2016.osim from opensim-org/opensim-models d9b05d4 (MIT Use Agreement, https://simtk.org/projects/full_body)',
               plan='Site__Agent__Health c9d4ca6, site/factory/dinis-cruz/cl-1/health.simulation/h3-v0.2-plan.md (v0.2c)',
               synthetic_start=bb.START, synthetic_end=bb.END, baseline_parameters=bb.BASE,
               fit_rule=f'fit if, at both T = 0.10 s and 0.15 s, the baseline wrist is forced into flexion by at least {THRESHOLD_DEG} deg at the end of contact',
               controls_rule=f'no ball: |d wrist| < {CONTROL_TOL_DEG} deg; reversed ball: d wrist <= 0; both must fail the fit rule',
               control_none_fails=control_none_fails, control_reversed_fails=control_rev_fails, method_ok=method_ok, fit=fit,
               total_run_seconds=time.time() - t0, baseline=baseline, controls=controls, sweep=sweep, variants=variants)
    json.dump(res, open(os.path.join(OUT, 'results.json'), 'w'), indent=1)
    print('method ok' if method_ok else 'METHOD BROKEN', 'fit' if fit else 'not fit', len(sweep), 'sweep', len(variants), 'variants ->', OUT)
