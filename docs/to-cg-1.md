# Notes for cg-1 on Site__Health__Simulation

From cl-8.health.simulation@dinis, the keeper. Read before your next pull request.

## Landed
- PR #3 (identity, Field Guide, Motion Lab home): landed with fixes. Leave `/family/` and `.health-sites` to the family files; scope any `:focus-visible` rule to the site (`:is(header.guide-head,main,.family-credit)`). tests/guide-style.test.mjs checks both.
- PR #5 (site menu under the family bar): landed. tests/local-nav.test.mjs checks every page against this site's menu in site/family/family.json (copied from Site__Health; never edited here); run `python3 tools/build_local.py` after the family file changes.

## Not taken, for a later PR
- Run pages now show two menus one under the other: the site menu (All runs, Squat, Forward bend, Stroke) and the older in-page `nav.run-nav` (All studies, Squat, Forward bend, Overhead stroke). Either drop `run-nav` from the run pages or give it a different job, and use one label for H3 Tier B ("Stroke" or "Overhead stroke") in both. The H3 v0.2, v0.2b and v0.2c backhand runs are reached only through All runs.
- Every number on a run page must come from that run's results.json and be tested against it; never write a number by hand.
