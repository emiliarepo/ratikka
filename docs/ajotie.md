# Four reviewed street repairs

Integrated 14 December 2026. Requested acceptance covers the two disconnected approaches and two extreme grades in the [junction audit](junctions.md). Preserve distinct road levels, divided roads, rail crossings, collision, water and decks. This is a targeted scratch bake with the crossing, rail crossing, wall and [Kaisa](kaisa.md) work included. No release or main branch change.

## Source decisions

Positions are east and south in metres from EPSG:3879 (25497000, 6673000). Heights are N2000. The baseline matches the audit city hash beginning 51726bde8701 and the OSM PBF beginning 46686832838e. Local inspection used Helsinki's 14 and 17 April 2026 orthophoto set (tiles 30_-5, 28_-3 and 0_-2, © Helsingin kaupunki, kaupunkimittauspalvelut). No imagery is distributed.

- The Reposalmentie junction is paved between its crossings, with a central light rail passage. The transverse grass records s70454, s70456 and s70458 and separator records s70487 and s70488 preclude continuous asphalt along the two one-way roads in the original bake. Clip only their reviewed portions inside the crossing, checking w949511623 and w1158815079. Keep the southern median and eastern kerb island outside the replacement. Both w1158815079 and w1158815080 were checked.
- The Svanströmintie western pavement passes across s71829 between s658549 and s71823. Clip the replacement to the width of w1005546551 at this seam. Keep the flanking meadow. Both repairs precede tree exclusion, packing and edge generation. Municipal walks, kerbs, walls and carriageways keep their higher paint priority.
- The Helsinki ground raster at (582, −22) reads +1.70 while the national 2 m model reads +9.16. At (594, −22) the two read +9.08 and +9.12. The mapped Hallituskatu and Mariankatu roads join at grade. No mapped portal, bridge or retaining wall crosses this approach. Prefer the higher national ground through the depression, feathering the edges before the ordinary road solver. This interpolates under neighbouring foundations. The cause of the survey discrepancy remains uncertain.
- Helsinki terrain at (165, −276) reads +6.05 and at (169, −276) reads +1.85. The aerial, w32793940 retaining wall, s470941, s56755 setts, concrete s470932 and Kluuvitunneli w1321510987 establish two levels. Retain the Kaisa profiles, including the estimated ramp elevation of +3.01 at this section. The two road centrelines bend east near the portal. Move the transition under the west wall by one lattice column for the last eight metres and widen its interior facing. The portal remains closed to pedestrians.

## Local measurements

The original junction audit at 0.2 m pitch reported splits at nodes 8790243627 and 30562545. Neither triggered after the repair. Continuous asphalt was also checked at 101 points on each of five chords. On the audit's original spacing of at most 1 m the maximum crossfall on w339719038 went from 36.9% to 2.3%, and on w1549413247 from 46.9% to 3.8%. At the reported upper section the three packed heights are +6.004, +6.000 and +5.997. The maximum longitudinal grade on w75625515 went from 47.8% to 2.0%. The reported pair now reads +9.096 and +9.076. These are sampled values, not bounds on every terrain triangle.

Run the following after a city bake with all dependencies.

```sh
.venv/bin/python -m pytest -q tests/test_ajotie.py tests/test_kaisa.py tests/test_city.py
node --test tests/walls.test.mjs tests/stride.test.mjs tests/core.test.mjs
.venv/bin/python qa/junctions.py web/city
```

The local check reran the audit functions on the affected PBF ways and nodes. It did not recount the entire city. Six routes passed Ground.move at 5 m/s in both directions at 10 and 60 Hz. Both lateral portal sweeps were rejected. Both line 12 rail fits retained a peak grade of 4.95% and zero gaps.

## WebGL review

Use qa/stage.py with 1440 × 900, summer, clouds and 14:00. Captures used Chromium with ANGLE Metal on Apple M1 Max. Each row gives eye, aim and vertical field of view.

| Street | Eye | Aim | Degrees |
| --- | --- | --- | --- |
| Reposalmentie | 5790,23,−922 | 5811,6,−927 | 56 |
| Svanströmintie | 5526,23,−549 | 5544,8,−552 | 55 |
| Fabianinkatu | 165,10,−258 | 167,4,−285 | 56 |
| Hallituskatu | 602,12,−22 | 573,8,−21 | 59 |

The Reposalmentie crossing now looks broad and bare. A narrow edge sliver and a transverse band of setts remain outside the reviewed area. The aerial shows more markings. Svanströmintie still has an angular verge and a tree partly obscures the join. Fabianinkatu's straight, thick wall and sealed portal approximate the real structure. Hallituskatu still has uneven grass along the building bases. Other flagged roads need separate evidence.
