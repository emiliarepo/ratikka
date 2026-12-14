# Solmu • packed branch contacts

The northern city rebuild uses one set of elevated tracks at Hämeentie. Rebuild the city and the renderer together. An earlier build may draw duplicate geometry if the files are mixed.

## What changed

* Hämeentie had eight bad head joints, four at each end of the two tracks. The 20 mm terrain recess at the abutments must not lower the rail ends. Tie the four approaches into the deck over three metres. Keep both upper tracks on the compiled w30262108 profile plus 35 mm throughout the crossing, even where the planar separation from line 13 is zero. Tiled pointwork owns all four heads. The Vallila structure keeps its explicit suspension and contact wires.
* The eastern Pasilansilta turnout w729373321 crossed a bicycle underpass. Interpolating between ground samples lowered steel by up to 1.447 m below terrain. Follow the longitudinal slab profile and tie into street grade at the eastern return. The two Sompasaari curves w1242064148 and w986960991 also followed a steep raster transition. Extend high samples at a maximum 5% fall. The packed check covers both offsets on all three ways.
* At overlapping services, choose the actual rail owner using the same shared intervals as the renderer. Interpolate both tips from its stock chord. Using a different service for the elevation caused millimetre steps in the six-route replay.
* After generating the heads, check the actual triangles at 1 m and 2 m resolution. The extrema of a linear chord over each triangle occur at its endpoints or a grid crossing. Cut only protruding vertices, with room for centimetre packing. The extra pass covers all running heads and the nearby branches. It runs in local_lines before the surface and tile bake. The earlier safety report precedes this pass, so the replay repeated land.verify afterwards.

## Acceptance

The packed test still checks every tile seam and every unmatched head within 25 m, with horizontal and vertical errors strictly below one millimetre. It checks way counts as well as total contacts. Terrain probes include all running heads and both branch offsets within 12 m at eight subdivisions per chord.

| Lines | Bonded heads | Max plan / height error in mm | Minimum 1 m / 2 m clearance in mm |
| --- | ---: | ---: | ---: |
| 12 original packed city | 70 | 0.080 / 0.097 | 23.46 / 17.16 |
| 12, 13 replay | 106 | 0.099 / 0.047 | 17.15 / 17.12 |
| 12, 13, 11 replay | 98 | 0.099 / 0.047 | 16.93 / 17.12 |

Line 13 occupies all of w1307476766 and w986960993 plus both ends of the Nihti loop w987231683. These replace eight of the original 70 head contacts. The remaining 62 plus 44 new heads give 106. Line 11 occupies w1144476444, w1144476445 and both ends of w1242064148 and w986960991. That replaces twelve heads and introduces four at w1194422854. The matched walk intervals and the Nihti extension cover each replaced way in full.

The scratch replay used the actual compiler through protect_railheads, then regenerated the rail layer, terrain samples, route points and sharing intervals in cloned packed cells. The six-route fixture reuses the four-route cell inventory. Timetables, support placement and other assets require the final bake. All replayed running directions passed the repeated support check with zero gaps or at-grade water hits. Maximum running grade was 4.95%.

Run from the appropriate build root with the matching line selection.

```sh
RATIKKA_LINES=12 RATIKKA_POINTWORK_CITY=web/city .venv/bin/python -m pytest -q -s tests/test_pointwork.py
RATIKKA_LINES=12,13 RATIKKA_POINTWORK_CITY=web/city .venv/bin/python -m pytest -q -s tests/test_pointwork.py tests/test_vallila.py
RATIKKA_LINES=12,13,11 RATIKKA_POINTWORK_CITY=web/city .venv/bin/python -m pytest -q -s tests/test_pointwork.py
```

## Visual review

Rendered the real Three.js deck, Vallila fittings and level-zero side rails from cells 4_-18 and 4_-19 in Chromium WebGL 2. Camera at (926, 15, -3467), looking at (918, 11, -3441), 54° vertical field of view, 960 × 540. The four upper rail heads follow the crown continuously. The far overhead line and railings still alias. This isolated view omits terrain, traffic and surrounding buildings. Inspect streamed LOD changes, both approaches and the underpass in motion in the full city. The contact checks do not certify every off-route grade.
