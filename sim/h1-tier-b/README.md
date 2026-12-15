# H1 Tier B: static squat hold in OpenSim

This runs offline, in Python, not in the browser. Its results are published at /runs/h1-tier-b/ (site/runs/h1-tier-b/results.json).

- **Model:** Rajagopal2016.osim from https://github.com/opensim-org/opensim-models (commit d9b05d4, Models/Rajagopal). Its licence is the MIT Use Agreement (https://simtk.org/projects/full_body). The model file is not copied into this repository.
- **Software:** OpenSim 4.6 (PyPI wheel `opensim` 4.6, Apache 2.0), Python 3.13, numpy 2.5.

## Method
1. **Posture** (`pose.py`):
   - The feet are flat (the heel-to-toes line is level) and the ankle is at a set dorsiflexion.
   - The hip joint centre is at a set height above the ankle joint centre.
   - The whole-body centre of mass sits over a set fraction of the heel-to-toes length.
   - Knee and hip flexion are solved by Newton's method, and pelvis tilt by an inner solve that keeps the foot level. Both sides are equal; lumbar, arms and the other coordinates stay at the model's defaults.
2. **Loads** (`run_static.py`):
   - Static hold: the coordinates are constant over 1 s.
   - Half the body weight acts under each foot, vertically, at the centre of mass's forward position.
   - Static optimisation (activation squared, muscle physiology on) uses the model's muscles and upper-body torque actuators, plus weak reserve actuators on the hip, knee and ankle (optimal force 1 N m) and pelvis residuals (optimal force 10).
   - Joint reaction analysis then reports the loads at the right knee (`walker_knee_r` on the tibia), hip and ankle, each in the child body's frame.
3. **Cases:** dorsiflexion 46.6 and 41.1 degrees, hip heights 0.40, 0.45 and 0.50 m, and balance fractions 0.4, 0.5 and 0.6. That makes 18 runs, about 47 s in all on 4 cores.

Run it: `pip install opensim==4.6`, then `python run_static.py <path>/Rajagopal2016.osim <output folder>`.
