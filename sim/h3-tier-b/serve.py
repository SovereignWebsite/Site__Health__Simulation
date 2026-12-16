# H3 Tier B v0.1, part of Site__Health__Simulation (cl-1.health.simulation@dinis), run offline.
# A SYNTHETIC overhead stroke, designed here, not measured.
# Sign conventions: shoulder_rot > 0 is an internal rotation moment; elbow_offaxis > 0 is varus.
# net joint moments by inverse dynamics on the Rajagopal 2016 arms, plus the elbow's
# off-axis (varus-valgus) reaction moment. Torso, pelvis and legs are held still; only the right arm moves.
import opensim as osim, numpy as np, math, sys, json, time
MODEL = sys.argv[1]
RACKET_HALF = [0.0]  # half the racket length, set by build()
ARM = ('arm_flex_r', 'arm_add_r', 'arm_rot_r', 'elbow_flex_r', 'pro_sup_r', 'wrist_flex_r', 'wrist_dev_r')

def build(racket_mass, racket_com, racket_len):
    m = osim.Model(MODEL)
    cs = m.getCoordinateSet()
    for i in range(cs.getSize()): cs.get(i).set_clamped(False)
    for c in ARM: cs.get(c).set_locked(False)  # the wrist is locked in the distributed model; the serve moves it
    RACKET_HALF[0] = racket_len / 2
    if racket_mass > 0:
        I = racket_mass * racket_len ** 2 / 12  # slender rod about its centre, axes across the rod
        b = osim.Body('racket', racket_mass, osim.Vec3(0, 0, 0), osim.Inertia(I, 1e-6, I))
        hand = m.getBodySet().get('hand_r')
        j = osim.WeldJoint('racket_weld', hand, osim.Vec3(0, -racket_com, 0), osim.Vec3(0, 0, 0), b, osim.Vec3(0, 0, 0), osim.Vec3(0, 0, 0))
        m.addBody(b); m.addJoint(j)
    for i in range(cs.getSize()):  # an ideal actuator on every coordinate, so the inverse dynamics torques can be applied
        a = osim.CoordinateActuator(cs.get(i).getName()); a.setName('id_' + cs.get(i).getName()); a.setOptimalForce(1)
        a.setMinControl(-1e6); a.setMaxControl(1e6); m.addForce(a)
    s = m.initSystem()
    return m, s

def profile(x):  # synthetic: zero speed at the start, peak speed at impact (x = 1); f, f', f''
    return (3 * x**2 - x**3) / 2, (6 * x - 3 * x**2) / 2, (6 - 6 * x) / 2

def serve(m, s, start, end, T, n=201):
    cs = m.getCoordinateSet(); order = [cs.get(i).getName() for i in range(cs.getSize())]
    idx = {}
    for nm in order:  # the mobility (u) index of each coordinate, found by marking its speed
        for c in order: cs.get(c).setSpeedValue(s, 0)
        cs.get(nm).setSpeedValue(s, 1.0); u = s.getU()
        hits = [i for i in range(u.size()) if u.get(i) == 1.0]; assert len(hits) == 1, nm; idx[nm] = hits[0]
    solver = osim.InverseDynamicsSolver(m)
    ulna = m.getBodySet().get('ulna_r'); elbow = m.getJointSet().get('elbow_r')
    out = []
    for k in range(n):
        x = k / (n - 1); f, df, ddf = profile(x)
        for i in range(cs.getSize()): cs.get(i).setValue(s, 0, False); cs.get(i).setSpeedValue(s, 0)
        cs.get('pelvis_ty').setValue(s, 0.94, False)
        udot = osim.Vector(s.getNU(), 0.0)
        for c in ARM:
            d = math.radians(end[c] - start[c])
            cs.get(c).setValue(s, math.radians(start[c]) + d * f, False)
            cs.get(c).setSpeedValue(s, d * df / T)
            udot.set(idx[c], d * ddf / T**2)
        m.realizeVelocity(s)
        tau = solver.solve(s, udot)
        # apply every generalised force through the ideal actuators, then read the elbow reaction moment
        for c in order:
            act = osim.CoordinateActuator.safeDownCast(m.getForceSet().get('id_' + c))
            act.overrideActuation(s, True); act.setOverrideActuation(s, tau.get(idx[c]))
        m.realizeAcceleration(s)
        err = max(abs(cs.get(c).getAccelerationValue(s) - udot.get(idx[c])) for c in ARM)
        R = elbow.calcReactionOnChildExpressedInGround(s)
        M = np.array([R.get(0).get(i) for i in range(3)])
        axis = elbow.getChildFrame().getTransformInGround(s).R()
        zc = np.array([axis.get(i, 2) for i in range(3)])  # pin axis = child frame z
        wrist = m.getJointSet().get('radius_hand_r').getChildFrame().getPositionInGround(s)
        ep = elbow.getChildFrame().getPositionInGround(s)
        fa = np.array([wrist.get(i) - ep.get(i) for i in range(3)]); fa /= np.linalg.norm(fa)
        vv = np.cross(zc, fa); vv /= np.linalg.norm(vv)
        com_v = head_v = None
        if m.getBodySet().contains('racket'):  # racket centre of mass, and its head end (half a length further out)
            rk = m.getBodySet().get('racket')
            v = rk.getVelocityInGround(s).get(1); com_v = float(np.linalg.norm([v.get(i) for i in range(3)]))
            hv_ = rk.findStationVelocityInGround(s, osim.Vec3(0, -RACKET_HALF[0], 0)); head_v = float(np.linalg.norm([hv_.get(i) for i in range(3)]))
        hv = m.getBodySet().get('hand_r').getVelocityInGround(s).get(1)
        out.append(dict(t=x * T, shoulder_rot=tau.get(idx['arm_rot_r']), shoulder_add=tau.get(idx['arm_add_r']), shoulder_flex=tau.get(idx['arm_flex_r']),
                        elbow_flex=tau.get(idx['elbow_flex_r']), wrist_flex=tau.get(idx['wrist_flex_r']), wrist_dev=tau.get(idx['wrist_dev_r']), pro_sup=tau.get(idx['pro_sup_r']), elbow_offaxis=float(np.dot(M, vv)), elbow_offaxis_total=float(np.linalg.norm(M - np.dot(M, zc) * zc)),
                        racket_com_speed=com_v, racket_head_speed=head_v, hand_speed=float(np.linalg.norm([hv.get(i) for i in range(3)])), accel_err=err))
        for c in order:
            osim.CoordinateActuator.safeDownCast(m.getForceSet().get('id_' + c)).overrideActuation(s, False)
    return out

ELLIOTT_IR = 64.9      # N m, shoulder internal rotation torque at maximum external rotation, male players (Elliott et al. 2003)
ELLIOTT_VARUS = 67.6   # N m, elbow varus torque at the same instant (same source)
# pro_sup_r: 0 is full supination in this model and its range ends at neutral (90), so 0 -> 60 never pronates.
START = dict(arm_flex_r=0, arm_add_r=-100, arm_rot_r=-90, elbow_flex_r=100, pro_sup_r=0, wrist_flex_r=-30, wrist_dev_r=0)
END = dict(arm_flex_r=20, arm_add_r=-100, arm_rot_r=10, elbow_flex_r=20, pro_sup_r=60, wrist_flex_r=10, wrist_dev_r=0)

def at_max_er(r): return r[0]  # the stroke starts at maximum external rotation

def bisect(fn, target, lo, hi, increasing):
    for _ in range(40):
        mid = (lo * hi) ** 0.5
        if (fn(mid) > target) == increasing: hi = mid
        else: lo = mid
    return (lo * hi) ** 0.5

def summary(r):
    # Signs kept (cl-1.google.dev H3-1): shoulder_rot > 0 is internal rotation; elbow_offaxis > 0 is varus.
    a = at_max_er(r)
    assert a['elbow_offaxis'] > 0 and a['shoulder_rot'] > 0, 'expected varus and internal rotation at maximum external rotation'
    assert max(d['accel_err'] for d in r) < 1e-8, 'inverse dynamics did not reproduce the accelerations (rad/s^2)'
    return dict(ir_at_max_er=a['shoulder_rot'], varus_at_max_er=a['elbow_offaxis'],
                ir_peak=max(d['shoulder_rot'] for d in r), er_peak=min(d['shoulder_rot'] for d in r),
                varus_peak=max(d['elbow_offaxis'] for d in r), valgus_peak=min(d['elbow_offaxis'] for d in r),
                racket_com_speed_at_impact=r[-1]['racket_com_speed'], racket_head_speed_at_impact=r[-1]['racket_head_speed'],
                hand_speed_at_impact=r[-1]['hand_speed'], max_accel_error_rad_s2=max(d['accel_err'] for d in r))

if __name__ == '__main__':
    import platform
    OUTP = sys.argv[2] if len(sys.argv) > 2 else 'results.json'
    t0 = time.time(); cases = []
    for mass, com in ((0.30, 0.25), (0.36, 0.25), (0.42, 0.25), (0.36, 0.20), (0.36, 0.30)):
        m, s = build(mass, com, 0.45)
        for elbow0 in (80, 100, 120):
            st = dict(START, elbow_flex_r=elbow0)
            # calibrate the duration so the baseline matches Elliott's shoulder torque at maximum external rotation
            T = bisect(lambda T: at_max_er(serve(m, s, st, END, T, n=3))['shoulder_rot'], ELLIOTT_IR, 0.02, 1.0, increasing=False)
            base = serve(m, s, st, END, T)
            v0 = base[-1]['racket_head_speed']
            # the limitation: external rotation reduced from 90 to 60 degrees, same racket head speed at impact
            lim_st = dict(st, arm_rot_r=-60)
            T2 = bisect(lambda T: serve(m, s, lim_st, END, T, n=2)[-1]['racket_head_speed'], v0, 0.02, 1.0, increasing=False)
            lim = serve(m, s, lim_st, END, T2)
            cases.append(dict(racket_mass_kg=mass, racket_com_m=com, racket_length_m=0.45, elbow_flex_start_deg=elbow0,
                              baseline=dict(duration_s=T, external_rotation_deg=90, **summary(base)),
                              reduced_er=dict(duration_s=T2, external_rotation_deg=60, **summary(lim))))
            print(cases[-1]['racket_mass_kg'], com, elbow0, round(T, 4), round(T2, 4), flush=True)
    json.dump(dict(run='H3 Tier B v0.1 (synthetic stroke)', opensim=osim.GetVersionAndDate(), python=platform.python_version(), numpy=np.__version__,
                   model='Rajagopal2016.osim from opensim-org/opensim-models d9b05d4 (MIT Use Agreement, https://simtk.org/projects/full_body)',
                   synthetic_start=START, synthetic_end=END, profile='q = q0 + d (3x^2 - x^3)/2, x = t/T: zero speed at maximum external rotation, peak speed at impact',
                   elliott_2003=dict(ir_at_max_er=ELLIOTT_IR, varus_at_max_er=ELLIOTT_VARUS, doi='10.1016/s1440-2440(03)80011-7'),
                   total_run_seconds=time.time() - t0, cases=cases), open(OUTP, 'w'), indent=1)
