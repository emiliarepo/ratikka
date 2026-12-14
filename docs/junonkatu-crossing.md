# Junonkatu bridge pedestrian interfaces

This is a terrain QA fixture for Junonkadun silta (`w637973481`), not a
geometry edit. Unlike the large fitted spans, its rendered deck comes from
the separately packed crossing face polygons. Its walking level is computed
from the crossing's packed axis. The check compares both representations
on the same nine traces (west walk, west cycle and east walk, three probes
per band), traces movement across the entire span in both directions, and
then checks both landings out and back with the fitted bridge movement gate.
A second query 2.25 m below the walking reference must never select the upper
crossing. It does not certify water navigation or under-bridge clearance.

After building, run these against a matching packed public or local web
edition with `city/tiles/9_-8.rc` and `city/tiles/9_-7.rc`:

```sh
node qa/junonkatu-crossing.mjs web
RATIKKA_JUNONKATU_WEB=web node --test tests/junonkatu-crossing.test.mjs
```

On the checked public edition, all 1,215 samples matched within 0.51 mm.
All 18 directed span walks and all 18 bidirectional landing traces passed.
Three western bank traces ended on traversable granite; none were failures.
None of the 1,215 lower-level queries selected the upper deck. These are
sampled geometry and movement results, not a moving-cab render or a
complete check of every path entering the surrounding streets.
