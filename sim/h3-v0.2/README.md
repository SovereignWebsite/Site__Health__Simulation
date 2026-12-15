# H3 v0.2: the elbow first

Stage 1 (`backhand.py`) is a SYNTHETIC one-handed backhand on the Rajagopal 2016 arm, with no ball, run as a sanity check. It reuses the inverse dynamics of `../h3-tier-b/serve.py`, which now also reports the net wrist moment (`wrist_flex`, flexion positive), `wrist_dev` and `pro_sup`. Those added fields leave H3 v0.1's results.json unchanged; rerunning it gives identical cases.

Run it with `pip install --require-hashes -r requirements.txt`, then `python backhand.py <path>/Rajagopal2016.osim <results.json>`. It takes about 6 s. The result is published at /runs/h3-v0.2/: not fit, because the model has no ball. Stage 2 (v0.2b) will add a ball-impact force with sourced ball parameters.
