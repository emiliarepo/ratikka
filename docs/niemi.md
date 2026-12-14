# Koirasaaret terminal loop

This pass covers H0881, H0880, the diagonal, the construction streets and the bay out to approximately 330 m on 11-0 and the same area on 11-1. The northern tie is at local z = 553 m. Service, traffic and turnout behaviour belong to the network pass. The public edition is unchanged.

## Site evidence

The [inspection manifest](../sources/koirasaaret/manifest.tsv) contains the sheet and exact WMS crop URLs and SHA-256 digests. The orthophoto and Kantakartta requests cover EPSG:3879 E 25500740–25501080, N 6672070–6672440 at 2040 × 2220. © Helsingin kaupunki, kaupunkimittauspalvelut. Keep both images local. The runtime generates all materials and meshes without imagery.

- The [street plan](https://www.hel.fi/static/hkr/nahtavilla/030516/30094_100_Haakoninlahdenkatu_koostepiirustus.pdf) shows the street sections, planting rhythm and stop connections. See the [earlier street and grade pass](koirasaaret.md) for 30094/102, 31278/1 and the N2000 controls. The 2026 orthophoto shows the bare reclamation, diagonal path, rock knoll, stockpiles, machinery, rows of parked vehicles, cabins and stone shore. The [city's 2026 update](https://www.hel.fi/fi/uutiset/asunto-katu-ja-puistorakentaminen-etenee-kruunuvuorenrannassa-vuonna-2026) gives district construction context.
- The model combines operating stops and planned street planting with the unfinished building plots visible in that image. No future block massing or speculative canal was added. The original north water polygon determines the bay. Local grades between the street controls are estimates. Machinery, railings, lamp positions, sapling species, parking and temporary access gates are illustrative. Renew the comparison when the plots are built.
- © OpenStreetMap contributors, ODbL. The local way IDs refer to the [north extracts](north.md). The OSM, normalized streets and water hashes match [the corridor inventory](koirasaaret.md). The normalized tree file SHA-256 was `cfdb23bf7df9e20f1523c7739a19f108712f1071c8bd8b0f5a628907e8137a29`. Municipal trees take precedence over additional saplings.

## Integration

Call `niemi.prepare(city)` directly after `koirasaaret.grade(city)` in the bake, before the final railhead pass, supports and Space. It leaves water, both alignments, island geometry, the first 11 m around the tracks and the northern tie intact. It adds classified surfaces, trees and a local crossing by way w1194422855. It requires both line 11 routes and skips builds without them. The affected cells are 19 and 20 by 2, 3 and 4.

Include `niemi_blocks` among the Space exclusions. In the tile builder call `niemi.detail(space.city,raw)` before compiling edges. Full walking outlines for railings, fencing, barriers, parked vehicles and larger equipment repeat in a 1 m seam margin. Lamps use the normal street kit. Tree stakes follow surviving plant IDs. Small signs, individual stones and stakes are scenery. The RC extension is optional. Its rows hold kind, local x, N2000 height, local z, heading in radians, span, rise or width, and stable ID.

Register `createNiemi()` in the decoration kits and compile the strict TypeScript client with the shared view mesh module. The kit batches a cell into one draw at each detail level and adds wet stone feet, granular surface colour and winter caps. The compiler supplies every placement. Rebuild the usual distant ground and crown summaries with the integrated city.

## Reproduction and observations

Run these checks from an expanded checkout with the north and matched route caches. The browser and live geometry checks require freshly compiled cells.

```sh
npm run build
npm run typecheck
.venv/bin/python -m pytest -q tests/test_niemi.py tests/test_koirasaaret.py
node tests/niemi.test.mjs
node tests/niemi.test.mjs --live
.venv/bin/python -m compiler.validate
.venv/bin/python qa/niemi.py --samples 120
```

The six-cell scratch rebuild validated 1,071 cells and 1,994 joins. On 330 outbound and 481 inbound metre samples through this area, the rail was 34.7–37.1 mm above ground before centimetre packing. The two island support checks were unchanged. The six compressed cells grew by 48,891 bytes in total. The custom meshes sum to 55,564 / 41,858 / 8,049 triangles at near, middle and far detail, across four occupied cells. These counts exclude shared trees, standard lights and road surfaces.

The 58 local WebGL captures cover both platform spawns, both directions down Saaristolaivastonkuja, the Laivakoirankatu route back to H0881, the bay railing, both window sides and cab views at 53.5, 113, 175, 252 and 310 m outbound and 9175, 9235, 9298, 9378, 9458 and 9517 m inbound. Both direct walks and the outer walk reached their destinations. The railing rejected the waterward move. The cameras use summer clouds at 14:24, quality 2 at a 1/60 s simulation step and quality 0 at 1/30 s.

Short local frame intervals on Metal ANGLE, M1 Max, Chromium 160 at 1000 × 625, in milliseconds. Each sample advances a prescribed cab position by 6 m per simulated second for 120 animation frames after ten warm frames. This measures browser frame pacing, including the display cadence. It cannot establish full-trip performance or mobile thermal behaviour.

| Quality | Cab start | Median | p95 |
| --- | --- | ---: | ---: |
| 2 | 11-0 at 53.5 m | 16.7 | 22.3 |
| 2 | 11-1 at 9235 m | 16.5 | 18.4 |
| 0 | 11-0 at 53.5 m | 16.9 | 20.0 |
| 0 | 11-1 at 9235 m | 16.8 | 18.7 |

The long view down Laivakoirankatu remains sparse beyond the yards. Haul routes and soil boundaries look angular from above. The temporary drainage pools and individual piles are simplified. Recheck road vehicles against the shared-running bend and stop approaches in the integrated traffic pass. These captures exercise the local geometry and camera views only. A complete passenger and driver journey still belongs to integration.
