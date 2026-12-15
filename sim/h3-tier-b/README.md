# H3 Tier B: a synthetic overhead stroke on the Rajagopal 2016 arms

This runs offline, in Python. Its results are published at /runs/h3-tier-b/ (site/runs/h3-tier-b/results.json).

- **The stroke is synthetic.** Only the right arm moves, from maximum external rotation to impact, along `q = q0 + d(3x^2 - x^3)/2`. The start and end poses (START and END in `serve.py`) are design choices, not measurements.
- **Model:** Rajagopal2016.osim from opensim-models d9b05d4 (MIT Use Agreement). The arms are torque-driven, so the outputs are net moments, with no muscle forces. A racket (a rigid rod) is welded to the hand. The wrist coordinates, which are locked in the distributed model, are unlocked.
- **Method:**
  - OpenSim's InverseDynamicsSolver gives the generalised forces.
  - Ideal coordinate actuators apply them, and the accelerations are checked against the prescribed ones.
  - The elbow's reaction moment is projected onto the axis perpendicular to the elbow's pin axis and to the forearm ("varus").
- **Calibration:** each baseline's duration is set so that the shoulder internal rotation torque at maximum external rotation equals 64.9 N m (Elliott et al. 2003). The limitation (60 instead of 90 degrees of external rotation) is run at the same racket speed at impact.

Run it with `pip install --require-hashes -r requirements.txt`, then `python serve.py <path>/Rajagopal2016.osim [results.json]`. It takes about 35 s.
