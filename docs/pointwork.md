# Line 12 pointwork

## Geometry ownership

The city bake imports `local_lines` and `protect_railheads` from the pointwork
module. The final cap follows bridge, building and metro grading. Inside the
2.1 m running corridor it lowers terrain to at least 24 mm below the running
grade before centimetre quantisation. Track and bridge alignments stay fixed.
The renderer consumes these permanent rail contacts in `web/pointwork`.

Rebuild a full city, then run these checks. The packed check is opt-in to
allow local unit tests with no downloaded city.

```sh
.venv/bin/python -m compiler.bake
RATIKKA_POINTWORK_CITY=web/city .venv/bin/python -m pytest -q -s tests/test_pointwork.py
.venv/bin/python -m compiler.validate
node --test tests/crossings.test.mjs
```

## Source and geometry

Use the [rail inventory](rails.md) and its existing acquisition scripts.
The OSM and HSL inputs, attribution and licences are unchanged. The live
PBF digest in the rail network must match the diagnostics. The compiler
uses the matched walk triples for both directions and the graph node IDs
from the same extraction. All source lengths are in EPSG:3879 metres.
The local origin is applied before packing. Grades come from the compiled
N2000 alignments, land and independent shore bridges.

Subtract the union of occupied intervals on each source way. Include the
terminal extensions. This preserves the remaining 11 m of the Hakaniemi
return way and the two Yliskylä tails. It also retains short links, bridge
switches and tracks passing through the operating pair. Split free ways
at shared junction nodes. Snap only known contacts to the rendered route
chord and adopt its bearing at switch toes. The paired arms of a diamond
retain their own bearings. Bound the Hermite interpolation to 220 mm from
the source chords after attachment.

The tile record remains `[wayId, points]`. Each point is
`[x,y,z,tx,tz,negativeY,positiveY,blade,negativeWing,positiveWing]`.
The first three values retain the centreline and original way ID semantics.
Both head elevations follow their respective road crossfall. Close to
running rails they follow the operating grade, including the two Nihti
branches leaving Finkensilta above water. Hiekkasilta uses its independent
deck. Each segment belongs to the tile containing its midpoint, with the
same endpoint frame in adjacent pieces. Old XYZ-only tiles still render
without the extra detail. The current native client draws operating paths
and ignores the supplementary tile rails.

Inside running faces are 1,000 mm apart at both street detail levels.
The near view adds the groove, lip and recessed edges. Blades taper over
1.65 m. Wing and opposing check strips follow intersections of the
individual head paths, omitting nearly parallel contacts and vertically
separated crossings. These are static visual details. There is no change
to switch state, permitted vehicle movements, catenary or simulation.

## Reproducible inspection

Use the scene and renderer from `qa/stage.py` at 1360 × 850, FOV 55°,
summer clouds at 15:00. Attach `streetScene` as `city.customTile`, add
the rail, wire and stop groups from `createTrack` and update them before
rendering. Aim at `route.pose(s)`. Place the eye at
`route.pose(s-back, offset)` and add height to its y. All distances are
metres along the extended route.

| Site | Route | s | back | offset | height |
| --- | --- | ---: | ---: | ---: | ---: |
| Rautatientori toe | 12-0 | 84 | 12 | 2 | 8 |
| Downtown crossing | 12-0 | 112 | 13 | 3 | 7 |
| Kaisaniemenkatu | 12-0 | 555 | 15 | -3 | 6 |
| Pitkäsilta south | 12-0 | 805 | 7 | 1 | 3 |
| Pitkäsilta north | 12-1 | 6818 | 8 | -1 | 3 |
| Hakaniemi south | 12-0 | 918 | 14 | 3 | 6 |
| Hakaniemi return | 12-1 | 6640 | 13 | 3 | 12 |
| Hakaniemi scissors | 12-1 | 6452 | 14 | 1 | 11 |
| Nihti | 12-0 | 2549 | 14 | 2 | 8 |
| Korkeasaari scissors | 12-0 | 2978 | 8 | 1 | 3 |
| Kruunuvuori | 12-0 | 4959 | 16 | 2 | 10 |
| Hopealaakso | 12-1 | 2335 | 13 | -2 | 7 |
| Yliskylä | 12-1 | 60 | 12 | 3 | 8 |

Additionally inspect all six bridge records at both ends in both directions
using the s0/s1 and r0/r1 stations, 16 m back, offsets −2/+2 m and 6 m up.

## Measured scratch results, 2026-12-13

Repacked 689 existing full-city cells with the new rail data and terrain
cap. The independent bundle validator checked 1,262 tile joins. The
compressed tiles grew by 1.29 MB. No source download was needed.

* At 70 bonded rail ends the previous same-way rail geometry stopped
  a median 4.99 m from the intended contact, up to 8.32 m at Nihti.
  The packed geometry now measures at most 0.080 mm horizontally and
  0.097 mm vertically against the running heads. The regression limit
  is 1 mm. This measures joins in the model, not survey accuracy.
* Within 25 m of the route, 69 branch-to-main and 33 branch-to-branch
  transverse head intersections had a maximum vertical mismatch of
  0.224 mm before route export rounding.
* The original terrain rose as much as 216 mm above the rail at
  Pitkäsilta and 21 mm at Korkeasaari. Sampling each packed rail segment
  in eighths on the running pair and nearby branches gave minimum
  terrain clearances of 23.46 mm and 6.57 mm at the 1 m and 2 m mesh
  steps. These checks cover terrain only. They do not measure wire,
  deck, building or vehicle clearance.
* Chromium on Apple M1 Max Metal rendered the inspection views and 24
  bridge approaches. Two 36-frame Hakaniemi camera passes were paced
  at 12 Hz in opposite directions with no browser errors. This was a
  scene replay, not an end-to-end simulation or throughput benchmark.

The baseline still has abrupt material changes where the approach pavement
meets the decks, especially at Pitkäsilta and Nihti. Median poles at outbound
stations 2502.5, 2537.5 and 7612.5 m are only 1.03, 0.32 and 0.34 m from
branch axes. The separate pole-placement pass should avoid those positions.
The optional visual checks do not certify every outlying street or yard.
