# H1 Tier B: static squat hold in OpenSim (Rajagopal 2016): static optimisation, then joint reaction loads.
# Usage: python run_static.py <path to Rajagopal2016.osim> <output folder> [results.json path]
# (Run without -I: pose.py is imported from this script's own folder, added to sys.path below.)
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import opensim as osim, numpy as np, math, time, json, platform
from pose import load, solve, measures, vec

MODEL = os.path.abspath(sys.argv[1]); OUT = os.path.abspath(sys.argv[2]); os.makedirs(OUT, exist_ok=True)
RESULTS = os.path.abspath(sys.argv[3]) if len(sys.argv) > 3 else os.path.join(OUT, 'results.json')
MODELS = {  # the models this script has been run on, with their sources and licences
    'Rajagopal2016.osim': 'Rajagopal2016.osim from opensim-org/opensim-models d9b05d4 (MIT Use Agreement, https://simtk.org/projects/full_body)',
    'RajagopalLaiUhlrich2023.osim': 'RajagopalLaiUhlrich2023.osim from opensim-org/opensim-models d9b05d4: Rajagopal 2016 with Lai et al. 2017 (deep flexion) and Uhlrich et al. 2022 (passive calibration) changes; each MIT Use Agreement (https://simtk.org/projects/full_body, https://simtk.org/projects/model-high-flex, https://simtk.org/projects/fbmodpassivecal)',
}
SATURATED = 0.99      # a muscle at or above this activation counts as saturated (cl-1.google.dev T1B-2)
CONVERGED = 1e-8      # posture solve: largest residual (m) allowed (T1B-7)

def write_sto(path, names, rows, degrees, name='data'):
    with open(path, 'w') as f:
        f.write(f"{name}\nversion=1\nnRows={len(rows)}\nnColumns={len(names)+1}\ninDegrees={'yes' if degrees else 'no'}\nendheader\n")
        f.write('time\t' + '\t'.join(names) + '\n')
        for r in rows: f.write('\t'.join(f'{v:.10g}' for v in r) + '\n')

def read_mid(path):
    L = open(path).read().splitlines(); i = L.index('endheader'); h = L[i+1].split('\t')
    rows = [[float(x) for x in l.split('\t')] for l in L[i+2:] if l.strip()]; return dict(zip(h, rows[len(rows)//2]))

def run(case, ankle_deg, hip_above=0.45, balance_frac=0.5):
    t0 = time.time()
    m, s = load(MODEL)
    gh = measures(m, s)['heel']
    x, f = solve(m, s, ankle_deg, hip_above, gh, balance_frac)
    if max(abs(v) for v in f) > CONVERGED:
        return dict(case=case, ankle_deg=ankle_deg, hip_above_ankle=hip_above, balance_frac=balance_frac,
                    converged=False, solve_residual=[float(v) for v in f])
    r = measures(m, s)
    cs = m.getCoordinateSet()
    names = [cs.get(i).getName() for i in range(cs.getSize())]
    vals, out_of_range = [], []
    for n in names:
        c = cs.get(n); v = c.getValue(s)
        if v < c.getRangeMin() - 1e-9 or v > c.getRangeMax() + 1e-9:
            out_of_range.append(dict(coordinate=n, value_deg=math.degrees(v), range_deg=[math.degrees(c.getRangeMin()), math.degrees(c.getRangeMax())]))
        vals.append(math.degrees(v) if c.getMotionType() == 1 else v)  # 1 = rotational
    knee = vec(m.getJointSet().get('walker_knee_r').getParentFrame().getPositionInGround(s))
    shin = knee - r['ankle']; shin_tilt = math.degrees(math.atan2(shin[0], shin[1]))  # shin from vertical, forward positive
    times = [i * 0.1 for i in range(11)]
    write_sto(f'{OUT}/{case}_q.mot', names, [[t] + vals for t in times], True, 'coordinates')
    g = -m.getGravity().get(1)  # gravity from the model (T1B-3)
    W = m.getTotalMass(s) * g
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
    # Actuators: pelvis residuals and weak lower-limb reserves, so muscles carry the load.
    m2 = osim.Model(MODEL)
    for i in range(m2.getCoordinateSet().getSize()): m2.getCoordinateSet().get(i).set_clamped(False)
    for n, opt in [(p, 10) for p in ('pelvis_tx', 'pelvis_ty', 'pelvis_tz', 'pelvis_tilt', 'pelvis_list', 'pelvis_rotation')] + \
                  [(f'{j}_{sd}', 1) for sd in 'rl' for j in ('hip_flexion', 'hip_adduction', 'hip_rotation', 'knee_angle', 'ankle_angle')]:
        a = osim.CoordinateActuator(n); a.setName(('residual_' if n.startswith('pelvis') else 'reserve_') + n)
        a.setOptimalForce(opt); a.setMinControl(-1e4); a.setMaxControl(1e4); m2.addForce(a)
    for sd in 'rl':
        for j in ('subtalar_angle', 'mtp_angle'): m2.getCoordinateSet().get(f'{j}_{sd}').set_locked(True)
    m2.finalizeConnections(); m2.printToXML(f'{OUT}/{case}_model.osim')
    muscles = set(m2.getMuscles().get(i).getName() for i in range(m2.getMuscles().getSize()))
    tool = osim.AnalyzeTool(); tool.setName(case); tool.setModelFilename(f'{OUT}/{case}_model.osim')
    tool.setCoordinatesFileName(f'{OUT}/{case}_q.mot'); tool.setExternalLoadsFileName(f'{OUT}/{case}_grf.xml')
    tool.setLowpassCutoffFrequency(-1); tool.setInitialTime(0.2); tool.setFinalTime(0.8); tool.setResultsDir(OUT)
    so = osim.StaticOptimization(); so.setStartTime(0.2); so.setEndTime(0.8); so.setUseModelForceSet(True)
    so.setActivationExponent(2); so.setUseMusclePhysiology(True); so.setConvergenceCriterion(1e-4); so.setMaxIterations(500)
    tool.getAnalysisSet().cloneAndAppend(so)
    tool.printToXML(f'{OUT}/{case}_so_setup.xml'); osim.AnalyzeTool(f'{OUT}/{case}_so_setup.xml').run()
    jr = osim.JointReaction(); jr.setStartTime(0.2); jr.setEndTime(0.8); jr.setName('JR')
    jr.setForcesFileName(f'{OUT}/{case}_StaticOptimization_force.sto')
    jn = osim.ArrayStr(); [jn.append(n) for n in ('walker_knee_r', 'hip_r', 'ankle_r')]
    onb = osim.ArrayStr(); onb.append('child'); inf = osim.ArrayStr(); inf.append('child')
    jr.setJointNames(jn); jr.setOnBody(onb); jr.setInFrame(inf)
    tool2 = osim.AnalyzeTool(f'{OUT}/{case}_so_setup.xml'); tool2.setName(case + '_jr')
    tool2.getAnalysisSet().clearAndDestroy(); tool2.getAnalysisSet().cloneAndAppend(jr)
    tool2.printToXML(f'{OUT}/{case}_jr_setup.xml'); osim.AnalyzeTool(f'{OUT}/{case}_jr_setup.xml').run()
    # Results
    fo = read_mid(f'{OUT}/{case}_StaticOptimization_force.sto'); ac = read_mid(f'{OUT}/{case}_StaticOptimization_activation.sto')
    j = read_mid(f'{OUT}/{case}_jr_JR_ReactionLoads.sto')
    res = dict(case=case, converged=True, ankle_deg=ankle_deg, shin_from_vertical_deg=shin_tilt,
               knee_deg=math.degrees(x[0]), hip_deg=math.degrees(x[1]), pelvis_tilt_deg=math.degrees(x[2]),
               hip_above_ankle=hip_above, balance_frac=balance_frac, gravity=g, body_weight_N=W,
               solve_residual=[float(v) for v in f], out_of_range=out_of_range, in_range=not out_of_range)
    for name, child in (('walker_knee_r', 'tibia_r'), ('hip_r', 'femur_r'), ('ankle_r', 'talus_r')):
        F = [j[f'{name}_on_{child}_in_{child}_f{c}'] for c in 'xyz']; res[name + '_resultant_N'] = math.sqrt(sum(v * v for v in F))
    res['max_reserve'] = max(abs(v) for k, v in fo.items() if k.startswith('reserve_'))
    res['max_residual'] = max(abs(v) for k, v in fo.items() if k.startswith('residual_'))
    act = {k: v for k, v in ac.items() if k in muscles}  # muscles only (T1B-5)
    top = max(act, key=act.get)
    res.update(max_muscle_activation=act[top], max_muscle=top, saturated=act[top] >= SATURATED, seconds=time.time() - t0)
    return res

if __name__ == '__main__':
    t0 = time.time()
    # Pair A stays inside the Rajagopal 2016 ankle range (-40 to 30 degrees); at these shallower depths the hip mostly
    # stays under 120 degrees too. Pair B uses the published group means: beyond that ankle range (T1B-1), but inside
    # the RajagopalLaiUhlrich2023 range (-50 to 50 degrees).
    pairs = [(30.0, 25.0, (0.55, 0.60, 0.65), 'A: inside the model ankle range'),
             (46.6, 41.1, (0.40, 0.45, 0.50), 'B: published group means' + ('' if 'Lai' in os.path.basename(MODEL) else ', beyond the model ankle range'))]
    out = []
    for hi, lo, depths, _ in pairs:
        for d in (hi, lo):
            for ha in depths:
                for bf in (0.4, 0.5, 0.6):
                    c = f'd{d}_h{ha}_b{bf}'.replace('.', 'p')
                    out.append(run(c, d, ha, bf))
    meta = dict(run='H1 Tier B v0.3' if 'Lai' in os.path.basename(MODEL) else 'H1 Tier B v0.2', opensim=osim.GetVersionAndDate(), python=platform.python_version(), numpy=np.__version__,
                model=MODELS.get(os.path.basename(MODEL), os.path.basename(MODEL)),
                saturated_threshold=SATURATED, converged_threshold=CONVERGED,
                pairs=[dict(more=hi, less=lo, hip_above_ankle=list(dp), note=n) for hi, lo, dp, n in pairs], total_run_seconds=time.time() - t0, cases=out)
    json.dump(meta, open(RESULTS, 'w'), indent=1)
    print(f'{len(out)} cases, {sum(1 for c in out if c.get("converged"))} converged, {meta["total_run_seconds"]:.1f} s -> {RESULTS}')
