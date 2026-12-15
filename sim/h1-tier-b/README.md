# H1 Tier B: static squat hold in OpenSim

This runs offline, in Python, not in the browser. Its results are published at /runs/h1-tier-b/ (site/runs/h1-tier-b/results.json).

- **Model:** Rajagopal2016.osim from https://github.com/opensim-org/opensim-models (commit d9b05d4, Models/Rajagopal). Its licence is the MIT Use Agreement (https://simtk.org/projects/full_body). The model file is not copied into this repository.
- **Software:** OpenSim 4.6 (PyPI wheel `opensim` 4.6, Apache 2.0), Python 3.13, numpy 2.5.5 (`requirements.txt`).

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
3. **Cases:** two pairs of `ankle_angle` values, each at three hip heights and three balance fractions (0.4, 0.5 and 0.6), so 36 runs, about 85 s in all on 4 cores.
   - **Pair A** is 30 and 25 degrees, at hip heights of 0.55, 0.60 and 0.65 m. It is inside the model's ankle range of -40 to 30 degrees.
   - **Pair B** is 46.6 and 41.1 degrees, at hip heights of 0.40, 0.45 and 0.50 m. These are the published group means, beyond the ankle range.
4. **Flags in results.json:**
   - `converged`: the posture solve met 1e-8, and cases without it are refused.
   - `out_of_range` and `in_range`: any coordinate outside its model range.
   - `saturated`: a muscle (muscles only, not torque actuators) at an activation of 0.99 or more.
   - `max_reserve` and `max_residual`, reported separately.
   - The loads are resultant joint reaction forces (`*_resultant_N`), not compressive components.

Run it with `pip install --require-hashes -r requirements.txt` (hashes are for CPython 3.13 on Linux x86_64; on another platform, pin the matching wheels), then `python run_static.py <path>/Rajagopal2016.osim <output folder> [results.json]`. Do not use `python -I`: the script imports `pose.py` from its own folder.
