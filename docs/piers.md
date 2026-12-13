# Line 12 landings

Run after the city bake. This reads the normal OSM cache and the finished RC v1 city. It writes one deterministic gzip JSON file. Keep that file and the QA captures local.

```sh
.venv/bin/python -B -m compiler.piers --city web/city --output .local/piers/piers.rc
```

The standard build includes this step. It writes the file to the city bundle
and records it in the extension manifest. CityView installs the decks for
drawing and ground queries, removes the overlapping inferred ramp
`w1032714874` from its deck list and suppresses generic shed `b831889`. Both
source records remain available to the inspector.

The query uses the Ground 1.65 m vertical tolerance and the same piecewise planar grades as the mesh. It returns null outside the deck or for another level. Hits carry x, y, z, tile, source, kind pier, material 21 and blocked. Rail and gate strips use 0.27 m clearance. Water, buildings beyond the landing, bridges and other layers retain the base query. Ground.move stays unchanged.

## Inputs and interpretation

© OpenStreetMap contributors, ODbL 1.0, [copyright and attribution](https://www.openstreetmap.org/copyright). City of Helsinki open data, see [municipal inventory](helsinki-sources.md) for source layers and licences. Plan coordinates come from EPSG:3879 and use local metres east and south of (25497000, 6673000). Raw gate positions are transformed from WGS84. Heights use N2000. The municipal imagery in the [waterfront inspection](coastcheck.md) was used only to check the scene.

* Korkeasaari uses floating w122522041, fixed w1571371700, walks w688861634–638 and a short apron along w123263492 and w123263501. Nodes n1375221198 and n1375221354 share a closed gate. Fences w965902555 and w965902556 leave openings at permissive n6461325192 and n8935618296. Municipal b832854 overlaps the eastern part of w688861637. Its footprint remains solid. Approach from w688861638 or around the south side of the booth.
* Horisontti uses w480191028 and the baked outline of w1032714874. Node n13056089621 is locked. The deck is modelled on both sides for continuity. There is no through walk from shore.
* The southern pair uses wooden platforms w576081576 and w1293087515, with short land ties along w1164347708 and w1293087514. Both have shelter, bench and lighting tags. The southern pair falls beyond the local aerial coverage.
* Freeboard, slopes, shore widths, railing extents, shed appearance, shelter placement, lights, rings, fenders and cleats are design estimates. They do not establish real equipment locations or public access. No boats, service, timetable or encounters are added.

## Local verification, 13 December 2026

The scratch harness under `.local/piers/` uses the Helsinki qa/stage.py scene, production decoration, hardware Chromium on Apple M1 Max and 1440 × 900. With the local scratch overlay still present, run `.venv/bin/python -B .local/piers/render.py`, `walk.py` and `geometry.py` from the same directory using the same interpreter and script prefix. The replay settings below also work with the standard stage harness after integration. Use summer clouds at 15.2 h except night, which uses summer clear at 23 h.

| Camera | Eye x,y,z | Aim x,y,z | Vertical FOV |
| --- | --- | --- | --- |
| west | 1815,12,−598 | 1874,2,−595 | 62 |
| deck | 1856,2.7,−563.5 | 1877,1.9,−563.7 | 65 |
| float | 1849,2.7,−575 | 1849,2,−602 | 67 |
| night | 1862,3.8,−599 | 1872,2,−608 | 61 |
| ferry | 3509,12,105 | 3541,2,85 | 58 |
| gate | 3570,5.55,80.5 | 3558,4,82 | 65 |
| south | 3659,10,398 | 3663,1,421 | 66 |
| bench | 3674.9,2.75,424.9 | 3675.7,1.9,417 | 66 |

Ground.move traversed the main southern zoo entrance to the north float, the booth detour, the north shore approach up to its gate and both southern platforms in both directions at 0.10 and 0.30 m maximum displacements. The largest measured step was 0.125 m. These are movement probes, not measured frame rates. Both northern gates and the Horisontti gate stopped all 12 directed attempts. The straight w688861637 trace still stops at the booth. The detour uses (1894, −557.5), (1892, −557.6), (1887, −558.5), (1886.5, −561.8), then the western portion of w688861637.

At 0.29 m grid spacing, 18,840 vertical ray hits on the four deck meshes matched the surface query within 0.000028 m. No sampled hit was missing on either side. A height hint 1.66 m above each hit consistently returned null.

The captures show an abrupt brown cut in the baked terrain at Horisontti and simple block buildings behind the zoo gate. The crest makes the last few metres of the approach steep. The timber is more uniform at a distance than close up. Lamps brighten the decking only. The floats are static and the kit stays resident. Gate collision constrains walking across the mapped lines but does not implement a global spawn or fast-travel access policy.
