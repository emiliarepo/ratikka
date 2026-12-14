# Isolated running rail joints

Local CPU replay against web-110, 15 December 2026. The importer rollout covers
7, 8 and 9. The source survey, 5T geometry, other services and public edition
are unchanged. This check reuses the packed elevations and surfaces. A fresh
grade solution, terrain build and visual review remain with integration.

## What failed

The 19 failures came from ten route windows on eight physical paths. The table
uses indices on each direction's extended metre grid. Way IDs come from
`rails/walks.json` and `tracks.geojson`. The angles are magnitudes between
adjacent **source chords**, before the matched path is sampled. The final
column measures peak movement of packed samples in the window.

| Place | Direction and index | Tram way | Source bend (rad) | Failures | Peak movement (mm) |
| --- | --- | ---: | ---: | ---: | ---: |
| Kampintori | 7-0 2169, 9-0 2718 | 699860177 | .403 | 2 | 48.8, 54.4 |
| Kampintori | 7-1 9097 | 699860175 | .340 | 1 | 38.7 |
| Asemapäällikönkatu | 7-0 8558 | 1025855053 | .380 | 2 | 74.1 |
| Asemapäällikönkatu | 9-0 7676 | 1076844397 | .373 | 1 | 51.9 |
| Asemapäällikönkatu | 9-1 2331 | 1076844398 | .194 then .235 | 8 | 209.0 |
| Snellmaninkatu | 7-1 6884 | 344803027 | .202 then .263 | 1 | 33.6 |
| Saukonkatu | 9-0 1088 | 124314489 | .333 | 2 | 65.2 |
| Ruusulankatu | 8-0 83, 8-1 5967 | 28580259 | -.462 then +.516 | 2 | 64.6, 64.4 |

At Asemapäällikönkatu the 9-0 walk passes through a diamond with 1076841512.
That crossing way is closer to one sample but follows another rail. On 9-1
two successive bends drive the six-metre curvature to .079379/m, producing
four car yaw failures, two articulation failures, one turn and one curvature
failure. At Snellmaninkatu only the sustained bend exceeded 1/14 per metre.
At Ruusulankatu the tail of 8-1 repeats the departure rail of 8-0. Its
opposite source bends survive as a short reversal in tangent. The other
reports are individual chord turns over .1 rad.

## Import rule

The compiler keeps the original line for survey projections, chainage, calls
and turnbacks. It corrects the horizontal running samples before building the
spatial index, grading or computing poses. Each directed path retains its own
level and sample phase. No closest-track snapping takes place.

Group violations within ten samples. Leave broad defects, abrupt turns over
.16 rad, broken spacing, service boundaries, calls and mapped three-edge
switches for review. Fit a 20 m window for a kink or 34 m for sustained
curvature, fixing both end chords. Minimise squared lateral displacement plus
15 times squared changes of signed curvature, using normal second differences
at metre spacing. The .069/m bound leaves room for resampling. Above .075/m
the tighter .063/m fit gives the articulated cars room through the bend.
Resample only the interior by arc length. Reject failed solves, self-crossings,
movement over 22 cm, spacing errors over 5 mm and residual turn or curvature
violations. These are importer limits. The vehicle checks are unchanged.

The maximum perpendicular difference over the central 17 samples fell from
13.1 to 9.8 mm for 7-0 against 9-0 at Kampintori and from .30 to .21 mm for
8-0 against 8-1. Against 11-0 and 13-0 the 7-0 difference fell from 182 and
200 mm to 125 and 141 mm. These existing paths still differ. The separately
owned 5T paths need a combined replay at Kampintori.

## Reproduce

Run from the checkout with the matched sources in `.local/sources`. Set
`REFERENCE` to the web-110 checkout containing the built web modules, city
and network checker. Use a disposable copy so the normal packed tests retain
their baseline. The copy command uses macOS clone support.

```sh
python -m pytest -q tests/test_{track_joints,ysi,vitoset,seiska,arabia,viikonloppu}.py
export REPLAY=$(mktemp -d .local/joints.XXXXXX)
cp -cR "$REFERENCE/web" "$REPLAY/web"
python - <<'PY'
import gzip, json, os
from pathlib import Path
import numpy as np
from compiler import arabia, ysi
from compiler.geo import CACHE, read

service = read(CACHE/'rails/routes.json')['routes']
path = Path(os.environ['REPLAY'])/'web/city/paths.rc'
data = json.load(gzip.open(path))
for key, route in {**ysi.routes(service), **arabia.routes(service)}.items():
    old = data['routes'][key]
    assert old['stops'] == route.stops
    points = np.array(old['points'])
    points[:, ::2] = route.xy.round(4)
    old['points'] = points.tolist()
with gzip.open(path, 'wt') as out:
    json.dump(data, out)
PY
node "$REFERENCE/qa/network.mjs" "$REPLAY/web/city" > "$REPLAY/network.json"
```

The checker exits 1 on this isolated branch. Across 30 directions, 2,171 cells
and 1,462,848 samples, only 5T-0 at 3129.091404 m (.148829 rad) and 5T-1 at
3016.025146 m (.110011 rad) still fail. All 189 warnings and door reports
match network110.json. The 24 unaffected direction reports match in full.
Only 198 horizontal samples changed. The 9-1 peaks are .064758/m curvature,
.077157 rad/m car yaw and .455987 rad articulation.
