# H3 v0.2: the elbow first

Stage 1 (`backhand.py`) is a SYNTHETIC one-handed backhand on the Rajagopal 2016 arm, with no ball, run as a sanity check. It reuses the inverse dynamics of `../h3-tier-b/serve.py`, which now also reports the net wrist moment (`wrist_flex`, flexion positive), `wrist_dev` and `pro_sup`. Those added fields leave H3 v0.1's results.json unchanged; rerunning it gives identical cases.

Run it with `pip install --require-hashes -r requirements.txt`, then `python backhand.py <path>/Rajagopal2016.osim <results.json>`. It takes about 6 s. The result is published at /runs/h3-v0.2/: not fit, because the model has no ball. Stage 2 (v0.2b) will add a ball-impact force with sourced ball parameters.

Signs: `wrist_flex_r` positive is flexion and `wrist_dev_r` positive is ulnar deviation, both checked by posing the model. The script asserts the wrist sign before running. results.json records only the wrist flexion moment. The `wrist_dev` and `pro_sup` moments are in serve()'s output but are not written to the results. The timing profile has zero acceleration at impact, so the moments at impact are gravity and velocity terms only.
