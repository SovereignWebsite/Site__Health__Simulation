# H1 Tier B: static squat hold in OpenSim (Rajagopal 2016): static optimisation, then joint reaction loads.
import opensim as osim, numpy as np, math, sys, os, time, json
from pose import load, solve, measures, vec
MODEL = os.path.abspath(sys.argv[1]); OUT = os.path.abspath(sys.argv[2]); os.makedirs(OUT, exist_ok=True)
G = 9.81

def write_sto(path, names, rows, degrees, name='data'):
    with open(path, 'w') as f:
        f.write(f"{name}\nversion=1\nnRows={len(rows)}\nnColumns={len(names)+1}\ninDegrees={'yes' if degrees else 'no'}\nendheader\n")
        f.write('time\t' + '\t'.join(names) + '\n')
        for r in rows: f.write('\t'.join(f'{v:.10g}' for v in r) + '\n')

def run(case, ankle_deg, hip_above=0.45, balance_frac=0.5):
    t0 = time.time()
    m, s = load(MODEL)
    gh = measures(m, s)['heel']
    x, f = solve(m, s, ankle_deg, hip_above, gh, balance_frac)
    r = measures(m, s)
    cs = m.getCoordinateSet()
    names = [cs.get(i).getName() for i in range(cs.getSize())]
    vals = []
    for n in names:
        c = cs.get(n); v = c.getValue(s)
        vals.append(math.degrees(v) if c.getMotionType() == 1 else v)  # 1 = rotational
    times = [i * 0.1 for i in range(11)]
    write_sto(f'{OUT}/{case}_q.mot', names, [[t] + vals for t in times], True, 'coordinates')
    # Ground reaction: half the weight under each foot, at the centre of mass (x), the foot's own z.
    W = m.getTotalMass(s) * G
    zr = vec(m.getBodySet().get('calcn_r').getPositionInGround(s))[2]; zl = vec(m.getBodySet().get('calcn_l').getPositionInGround(s))[2]
    cols = ['r_vx', 'r_vy', 'r_vz', 'r_px', 'r_py', 'r_pz', 'l_vx', 'l_vy', 'l_vz', 'l_px', 'l_py', 'l_pz']
    row = [0, W / 2, 0, r['com'][0], 0, zr, 0, W / 2, 0, r['com'][0], 0, zl]
    write_sto(f'{OUT}/{case}_grf.mot', cols, [[t] + row for t in times], False, 'grf')
    el = osim.ExternalLoads(); el.setName('grf'); el.setDataFileName(f'{OUT}/{case}_grf.mot')
    for side, body in (('r', 'calcn_r'), ('l', 'calcn_l')):
        ef = osim.ExternalForce(); ef.setName(f'grf_{side}'); ef.set_applied_to_body(body)
        ef.set_force_expressed_in_body('ground'); ef.set_point_expressed_in_body('ground')
        ef.set_force_identifier(f'{side}_v'); ef.set_point_identifier(f'{side}_p'); el.cloneAndAppend(ef)
    el.printToXML(f'{OUT}/{case}_grf.xml')
    # Actuators: pelvis residuals and lower-limb reserves (weak, so muscles carry the load).
    m2 = osim.Model(MODEL)
    for i in range(m2.getCoordinateSet().getSize()): m2.getCoordinateSet().get(i).set_clamped(False)
    for n, opt in [('pelvis_tx', 10), ('pelvis_ty', 10), ('pelvis_tz', 10), ('pelvis_tilt', 10), ('pelvis_list', 10), ('pelvis_rotation', 10)] + \
                  [(f'{j}_{sd}', 1) for sd in 'rl' for j in ('hip_flexion', 'hip_adduction', 'hip_rotation', 'knee_angle', 'ankle_angle')]:
        a = osim.CoordinateActuator(n); a.setName('res_' + n); a.setOptimalForce(opt); a.setMinControl(-1e4); a.setMaxControl(1e4); m2.addForce(a)
    for sd in 'rl':
        for j in ('subtalar_angle', 'mtp_angle'): m2.getCoordinateSet().get(f'{j}_{sd}').set_locked(True)
    m2.finalizeConnections(); m2.printToXML(f'{OUT}/{case}_model.osim')
    tool = osim.AnalyzeTool(); tool.setName(case); tool.setModelFilename(f'{OUT}/{case}_model.osim')
    tool.setCoordinatesFileName(f'{OUT}/{case}_q.mot'); tool.setExternalLoadsFileName(f'{OUT}/{case}_grf.xml')
    tool.setLowpassCutoffFrequency(-1); tool.setInitialTime(0.2); tool.setFinalTime(0.8); tool.setResultsDir(OUT)
    so = osim.StaticOptimization(); so.setStartTime(0.2); so.setEndTime(0.8); so.setUseModelForceSet(True)
    so.setActivationExponent(2); so.setUseMusclePhysiology(True); so.setConvergenceCriterion(1e-4); so.setMaxIterations(500)
    tool.getAnalysisSet().cloneAndAppend(so)
    jr = osim.JointReaction(); jr.setStartTime(0.2); jr.setEndTime(0.8); jr.setName('JR')
    jr.setForcesFileName(f'{OUT}/{case}_StaticOptimization_force.sto')
    names_j = osim.ArrayStr(); [names_j.append(n) for n in ('walker_knee_r', 'hip_r', 'ankle_r', 'back')]
    onb = osim.ArrayStr(); onb.append('child'); inf = osim.ArrayStr(); inf.append('child')
    jr.setJointNames(names_j); jr.setOnBody(onb); jr.setInFrame(inf)
    tool.printToXML(f'{OUT}/{case}_so_setup.xml')
    osim.AnalyzeTool(f'{OUT}/{case}_so_setup.xml').run()
    # second pass: joint reaction with the SO forces
    tool2 = osim.AnalyzeTool(f'{OUT}/{case}_so_setup.xml'); tool2.setName(case + '_jr')
    tool2.getAnalysisSet().clearAndDestroy(); tool2.getAnalysisSet().cloneAndAppend(jr)
    tool2.printToXML(f'{OUT}/{case}_jr_setup.xml'); osim.AnalyzeTool(f'{OUT}/{case}_jr_setup.xml').run()
    return dict(case=case, ankle_deg=ankle_deg, knee_deg=math.degrees(x[0]), hip_deg=math.degrees(x[1]), pelvis_tilt_deg=math.degrees(x[2]),
                hip_above_ankle=hip_above, balance_frac=balance_frac, body_weight_N=W, solve_residual=[float(v) for v in f], seconds=time.time() - t0)

def loads(case):
    def read(p):
        L = open(p).read().splitlines(); i = L.index('endheader'); h = L[i+1].split('\t')
        rows = [[float(x) for x in l.split('\t')] for l in L[i+2:] if l.strip()]; return dict(zip(h, rows[len(rows)//2]))
    f = read(f'{OUT}/{case}_StaticOptimization_force.sto'); a = read(f'{OUT}/{case}_StaticOptimization_activation.sto')
    j = read(f'{OUT}/{case}_jr_JR_ReactionLoads.sto')
    CH = {'walker_knee_r': 'tibia_r', 'hip_r': 'femur_r', 'ankle_r': 'talus_r'}
    r = {}
    for jn, ch in CH.items():
        F = [j[f'{jn}_on_{ch}_in_{ch}_f{c}'] for c in 'xyz']; r[jn + '_N'] = math.sqrt(sum(v * v for v in F))
    r['max_reserve_or_residual'] = max(abs(v) for k, v in f.items() if k.startswith('res_'))
    r['max_activation'] = max(v for k, v in a.items() if not k.startswith('res_') and k != 'time' and k.endswith(('_r', '_l')))
    r['max_activation_muscle'] = max(((v, k) for k, v in a.items() if not k.startswith('res_') and k != 'time' and k.endswith(('_r', '_l'))))[1]
    return r

if __name__ == '__main__':
    cases = []
    for d in (46.6, 41.1):
        for ha in (0.40, 0.45, 0.50):
            for bf in (0.4, 0.5, 0.6):
                cases.append((f'd{d}_h{ha}_b{bf}'.replace('.', 'p'), d, ha, bf))
    out = []
    for c, d, ha, bf in cases:
        try:
            r = run(c, d, ha, bf); r.update(loads(c))
        except Exception as e:
            r = dict(case=c, ankle_deg=d, hip_above_ankle=ha, balance_frac=bf, error=str(e)[:200])
        out.append(r)
    json.dump(out, open(f'{OUT}/summary.json', 'w'), indent=1); print(json.dumps(out, indent=1))
