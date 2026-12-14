# Line 5 crossings

Local implementation and two-window fixture, 14 December 2026. This has not been validated on the full network or released.

## Integration

Call `kanava.prepare(city)` after `olympiaranta.prepare(city)` and before `protect_railheads`. The two grade fits must already be finished. The hook replaces only matching generic decks or matching member ways in the crossing and shore layers, preserves other canals and registers the analytic audit surfaces with `land.canals`. The shared secondary renderer builds the deck, underside, bearings, railings and walk mesh. Keep `addVallila` for the abutments and call `addKanava(this.crossings.root,paths)` from `../kanava/index.js` alongside it for the towers, stays and bank edges.

## Evidence and assumptions

Stations include the lead and refer to 5-0. The etela municipal terrain, water and YLRE layers are in EPSG:3879 and N2000. The compiler works in local east/south metres after ingestion. The matched 5-1 can be checked at approximately 5740.45 minus the Crusell station or 5729.05 minus the canal station. Those offsets only drive the fixture. The production deck interpolates the two solved heights by projection, with a 35 mm railhead allowance.

- OSM w205322688 and tram w60823590 run from Jätkäsaari to Ruoholahti at approximately 945.3–1088.6 m. City samples at 920, 940, 950, 1080, 1090 and 1100 m are 5.18, 5.91, 6.24, 5.93, 5.62 and 5.14 m. The municipal DEM is empty over the channel. The [construction study, pp. 13–15](https://www.theseus.fi/bitstream/10024/14647/1/RakMitCrusel.pdf#page=13) gives the convex 1300 m radius, spans of 51.5 and 92 m, 11° inclination toward Jätkäsaari and 5.25 m clearance over a 10 m strip. The pier lies about 996.6 m from the route start. [Rakennuslehti](https://www.rakennuslehti.fi/2009/02/rautaruukilta-terasrakenteet-crusellin-siltaan-helsingissa/) gives the tower height as 49 m above sea level. The simulation sea is +0.20. YLRE separator parts s502079, s502080, s502003 and s502004 locate the two cable planes. The exact apex, cable count and attachments, box section, support dimensions and 0.93 m slab depth are estimates. The north quay follows w332398894 and its exits at an estimated +1.90, below the approach. No new upper-level road bridge on the shared Itämerenkatu corridor was found.
- Kanavakatu uses w203854915 and tram w28592528 at 4690.7–4702.4 m. The water polygon extends beyond the bridge outline on both banks. Extend the slab 4.8 m each way and carry the width of s48393 through to s481782. Municipal samples at 4685 and 4710 m are 4.44 and 4.69 m. The 0.62 m depth is estimated.
- The short extensions behind the abutments cover dry terrain triangles. No water cell changes elevation. The coping is visual and follows the clipped municipal water boundary. The lower footway stays on dry terrain.

## Repeatable checks

Build browser modules with `node_modules/.bin/tsc -p tsconfig.json`, then run `RATIKKA_LINES=12,13,11,2,3 python -m pytest -q tests/test_kanava.py` in the project environment with the etela and matched rail caches. This uses the measured approach levels and an estimated crest of 7.82 m at 1012 m. It checks the inner and outer rail edges on both tracks, the wet lattice, four upper walking paths, the 2.4 m centre strip below the north end, membership and unrelated crossings. The browser Levels lookup reads the same triangles that are rendered.

The isolated WebGL 2 study used Chromium on Metal, 1000 × 610, vertical field of view 54°. Repeat with these local eye and target coordinates.

| View | Eye | Target |
| --- | --- | --- |
| Crusellinsilta overview | −1977, 31, 1010 | −2094, 16, 1060 |
| Northbound | −2064, 8, 1125 | −2094, 11, 1051 |
| Southbound | −2126, 6.9, 979 | −2095, 10, 1060 |
| Side window | −2096, 9.3, 1049 | −2140, 7, 1040 |
| Upper path | −2061, 8.05, 1114 | −2087, 8.7, 1050 |
| Lower path | −2136, 3.55, 1001.8 | −2108, 3.65, 987 |
| Canal | 638, 9, 203 | 669, 3, 171 |
| Eastbound | 652, 6.4, 163 | 683, 5, 183 |
| Westbound | 685, 7.05, 181 | 655, 5.1, 161 |
| Canal window | 669, 6.35, 171 | 652, 5.1, 198 |

The fixture used production deck, railing, wall and cable rendering with plain test ground, water and rail strips. At 3,755 sampled gauge-edge positions the deck was 34.4–36.7 mm below the running grade. No missing contacts. The quays still show faceted terrain beyond the ends of the coping. The extended north slab has a short patch of different paving at the road joint. Check the unified solver, tiled pointwork, wires, street materials, adjacent walls, tower collision and both walking transitions in the integrated game. There is no frame-rate or device claim.
