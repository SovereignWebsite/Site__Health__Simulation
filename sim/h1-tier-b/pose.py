# H1 Tier B, part of Site__Health__Simulation (cl-1.health.simulation@dinis), run offline, not in the browser.
# Static squat posture in the Rajagopal 2016 model: feet flat, ankle at a set dorsiflexion,
# hip joint centre at a set height above the ankle joint centre, whole-body COM over mid-foot.
import opensim as osim, numpy as np, math, sys
def load(path):
    m = osim.Model(path)
    cs = m.getCoordinateSet()
    for i in range(cs.getSize()): cs.get(i).set_clamped(False)
    s = m.initSystem(); return m, s
def setq(m, s, q):
    cs = m.getCoordinateSet()
    for k, v in q.items(): cs.get(k).setValue(s, v, False)
    m.assemble(s); m.realizePosition(s)
FOOT0 = math.atan2(-0.002, 0.1788)  # calcn-to-toes direction in the calcaneus frame (mtp offset)
def vec(v): return np.array([v.get(0), v.get(1), v.get(2)])
def state_for(m, s, ankle, knee, hip, ground_heel, tilt=None):
    # pelvis tilt so the calcaneus is level: the sagittal chain angles add up.
    q = {}
    for side in 'rl':
        q[f'ankle_angle_{side}'] = ankle; q[f'knee_angle_{side}'] = knee; q[f'hip_flexion_{side}'] = hip
    q['pelvis_tilt'] = -(hip - knee + ankle) if tilt is None else tilt
    q['pelvis_tx'] = 0.0; q['pelvis_ty'] = 0.94
    setq(m, s, q)
    heel = vec(m.getBodySet().get('calcn_r').getPositionInGround(s))
    q['pelvis_tx'] -= heel[0] - ground_heel[0]; q['pelvis_ty'] -= heel[1] - ground_heel[1]
    setq(m, s, q)
    return q
# 'heel' below is the calcaneus body origin, used as the heel point (cl-1.google.dev T1B-6).
def measures(m, s):
    b = m.getBodySet(); j = m.getJointSet()
    heel = vec(b.get('calcn_r').getPositionInGround(s)); toes = vec(b.get('toes_r').getPositionInGround(s))
    ankle = vec(j.get('ankle_r').getParentFrame().getPositionInGround(s))
    hip = vec(j.get('hip_r').getParentFrame().getPositionInGround(s))
    com = vec(m.calcMassCenterPosition(s))
    v = toes - heel
    return dict(heel=heel, toes=toes, ankle=ankle, hip=hip, com=com, calcn_rz=math.atan2(v[1], v[0]) - FOOT0)
def solve(m, s, ankle_deg, hip_above_ankle, ground_heel, balance_frac=0.5):
    a = math.radians(ankle_deg)
    def level(k, h):
        t = -(h - k + a)
        for _ in range(20):
            state_for(m, s, a, k, h, ground_heel, t); r = measures(m, s)
            if abs(r['calcn_rz']) < 1e-12: break
            state_for(m, s, a, k, h, ground_heel, t + 1e-7); d = (measures(m, s)['calcn_rz'] - r['calcn_rz']) / 1e-7
            t -= r['calcn_rz'] / d
        state_for(m, s, a, k, h, ground_heel, t); return t, measures(m, s)
    def F(x):
        k, h = x
        t, r = level(k, h)
        bx = r['heel'][0] + balance_frac * (r['toes'][0] - r['heel'][0])
        return np.array([r['hip'][1] - r['ankle'][1] - hip_above_ankle, r['com'][0] - bx])
    x = np.array([math.radians(100), math.radians(90)])
    for _ in range(60):
        f = F(x)
        if np.max(np.abs(f)) < 1e-10: break
        J = np.zeros((2, 2)); e = 1e-6
        for i in range(2):
            d = np.zeros(2); d[i] = e; J[:, i] = (F(x + d) - f) / e
        step = np.linalg.solve(J, f); n = np.max(np.abs(step))
        x = x - (step if n < 0.2 else step * 0.2 / n)
    t, _ = level(*x); x = np.array([x[0], x[1], t])
    f = F(x[:2])
    return x, f
