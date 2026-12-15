# RATIKKA vegetation

The optional `FLORA_TILE` test pins two versions of tile `9_-10`. The expanded city's [triangle contact pass](burial.md) changed only the heights of 124 of 536 plants on this tile. The test pairs each exact input digest with its own rendered buffer and canvas digest. An unreviewed tile fails even if the number of plants stays the same.

Import `createFlora` from `web/flora/index.js` in the browser with Three r187 resolved as `three`. All geometry and canvas artwork are original procedural content. No asset downloads or third-party artwork are used.

```js
const flora = createFlora()
const tile = flora.makeTile([[12, 0, -7, 16, 'birch', 583]], 0)
scene.add(tile)
// Each frame, with elapsed time in seconds and scalar wind strength (0 calm, 1 breeze).
flora.update({ time, season: 'summer', wind: 1 })
// On eviction
scene.remove(tile)
tile.userData.dispose()
// At scene shutdown
flora.dispose()
```

Supply local world metres, Y up, in [x, y, z, nominal height, type, integer seed] order. The foot stays at the supplied position. Use birch, linden, pine, spruce, maple, oak, rowan, willow, cherry, bush, grass or flower. The compiler maps Puurekisteri genera (Acer, Quercus, Sorbus, Salix, Prunus and Malus) onto the new kinds. Each seed also fixes crown width, depth, height and a hue within the species. Seasonal tints (blossom, crimson maple, golden birch, frosted conifers, dormant undergrowth) are instance colours, so a season change recolours loaded tiles without extra draw calls. Maples, oaks and cherries share the linden spray, rowan and willow share the birch spray, and distant crowns map onto the four horizon classes. Keep tile groups untransformed. Seasonal changes repaint one shared 2048² atlas synchronously. Supported values are spring, summer, autumn and winter. Pass the same season every frame or omit unchanged values.

The city selects terrain per 192 m tile. Each time the viewer moves over 34 m, the existing work queue also rechecks plants on retained level-zero tiles. This keeps full trees near the tram even when terrain stays loaded for a whole block. Full trees use a 46/91/108 m circle on Low/Medium/High and one instanced draw per species plus woody shadow passes. High caps the circle below the terrain radius to limit dense stands. Background trees retain a single instanced quad. Intermediate trees share one instanced draw with three eye-facing slices. The trunk occupies only the centre slice. Panning about a stationary eye leaves the slices fixed. All four projections share the original atlas allocation. Use a hemisphere light and directional sun with a tightly fitted shadow frustum. Standard Three fog applies. The wind and atlas shader hooks target WebGLRenderer.

## Local verification

The untracked fixture runs with `PYTHONPATH=. .venv/bin/python .local/flora/test.py`. The synthetic avenue uses seed 1234, a 51° vertical field of view, 1440 × 900 pixels and time 3 s for captures. The street camera at (0, 1.8, 13) looks at (0, 4, −8). The reverse camera at (0, 1.8, −90) looks at (0, 4, −68). The species study uses (0, 4, 30) looking at (0, 7, 0). The elevated camera uses (0, 82, 60) looking at (0, 0, −410).

On M1 Max, Chromium 160 ANGLE Metal, antialiasing and a 2048² PCF shadow map, the spring street view ran at 60 fps over 180 requestAnimationFrame intervals with 16.7 ms p95. Three reported 84 calls and 637,920 triangles including shadows and two ground planes. The fixture contains 200 near, 1,000 mid and 5,000 distant trees plus 1,300 near plants. The lifecycle check confirmed that releasing one tile twice left shared geometry intact until kit shutdown.

## City comparison

Birch and linden use shallow folded sprays centred on branch joints. The birch has longer hanging clusters and pale, horizontally marked bark. Linden has a wider crown with overlapping round lobes. A shared upward bias in the normals lets each crown catch light across adjacent sprays. Lower detail levels reuse the painted sprays with graded shade and consume the same seeded colour samples as the near mesh.

The local comparison used the line 12 QA stage on the same GPU at 1440 × 900. Playwright intercepted only the flora modules to switch between the original and revised kit. Run the summer clouds cameras in the order below with time 80 s and wind 0.4. Counts include the entire scene.

| Camera | Eye → target in metres | Vertical FOV | Hour | Calls both | Triangles before | Triangles after |
|---|---|---:|---:|---:|---:|---:|
| Square | (−55, 4.14, −156) → (−151, 19, −115) | 63° | 17.1 | 109 | 1,321,336 | 1,318,876 |
| Granite | (228, 7, −689) → (234, 9, −780) | 52° | 14.9 | 154 | 1,603,512 | 1,598,508 |
| Zoo | (2024, 7.36, −799) → (2048, 8.5, −768) | 57° | 14 | 83 | 1,782,674 | 1,779,418 |
| Kaisa | (203, 7.48, −425) → (210, 8, −605) | 61° | 17.2 | 139 | 1,328,843 | 1,326,229 |

After warmup, 45 requestAnimationFrame intervals per static view gave 16.7 ms p95 for both versions at all four cameras. These measurements exclude tile loading, season changes and driving. Initial three-frame stage timings varied substantially. Square took 351 ms before and 596 ms after in the capture run, including shader setup. No cold-start improvement is established.

Square still shows only the upper station tower above the crowns. The nominal tops of the 10 m tree at (−83.02, 2.08, −151.09) and the 6.9 m tree at (−71.04, 2.06, −151.88) project to (887, 348) and (829, 343) pixels in both runs. The kit preserves these inputs. At Granite the bright yellow-green step is reduced, though far crowns still look softer and lose directional shadows. At street level some sprays still show narrow edges, especially on pine. Winter twigs break up at distance and there is no snow. The measurements above predate the moving comparisons below.

## Moving comparison, local daylight build

Run `python qa/foliage.py final` with the city and tracks installed. Compare the same script on baseline 624256b. Chromium at 800 × 500 takes a seat view, then nine rail-relative samples 9 m apart looking left across the street. Each sample advances 0.2 s in 15 or 60 Hz simulation steps. The first frame can still show the seat. The suite also includes autumn on 11, winter on 13 and a spring bridge control. Touch uses Chromium touch emulation on Low. These are short camera sweeps, not full trips or device timings.

Peak values over both step rates, before → after. Vertices count active plant instances times their vertex counts. Bytes include active plant instance arrays plus each used shared geometry once, excluding textures, skyline, driver copies and JS overhead. Calls cover the whole frame. Streaming can change the number of loaded tiles between samples.

| Line 12 start | Profile | Plant vertices | Buffer bytes | Calls |
|---|---|---:|---:|---:|
| 12-1 1400 m | Low | 136444 → 115500 | 1183926 → 1131478 | 320 → 320 |
| 12-1 1400 m | High | 1650888 → 989096 | 1973870 → 2029266 | 553 → 557 |
| 12-1 1400 m | Touch | 136444 → 115500 | 1183926 → 1131478 | 333 → 333 |
| 12-0 5318 m | Low | 113824 → 149252 | 966028 → 970070 | 347 → 346 |
| 12-0 5318 m | High | 1184524 → 602968 | 2010730 → 1972722 | 739 → 728 |
| 12-0 5318 m | Touch | 113824 → 149252 | 966028 → 970070 | 362 → 361 |

On Low the 5318 m sweep ends with a vertical seam through a tree across the road in the baseline. The new view shows separate limbs and an open crown. For trees over 3 m tall within 22 m, peak simplified counts fell from 3 and 2 to zero on both Low and touch. High already had full trees there. The bridge at 3834 m had no nearby trees and unchanged peak Low/touch calls (236/234). At 3525 m on 13, two layered crowns still entered that radius briefly between selections. Switching can still be visible, especially against bright sky. Close sprays can show angular folds. The smaller 256 px projections soften fine winter branches.

For the 536 plants in 9_-10.rc, 100 warm Node makeTile calls with disposal between builds gave median near/middle/far times of 0.195/0.195/0.120 ms before and 0.154/0.136/0.123 ms after. These exclude painting and GPU uploads and are sensitive to background load. Near geometry fell from 357840 to 287736 vertices with 199958 triangles unchanged. Intermediate geometry rose from 8 to 12 vertices per plant. Far stayed at 4. GPU frame cost needs a separate isolated timing run.

## Rolling daylight comparison, December 2026

Use the same prepared city, tracks and revised QA script on dcc15e4 and the candidate. Run `.venv/bin/python qa/foliage.py before --rolling` and repeat with label `final`. Each run uses one headless Chromium at 800 × 500, clear skies at 13:00, summer and winter, Light and High, 15 and 60 Hz simulation. Follow 12-1 from 1400 m, 12-0 from 5318 m and 13-0 from 3525 m. The 25 lateral views are 3 m apart with 0.2 s simulated per view. The camera looks 12 m ahead and 42 m left with a 64° vertical field. Compare the saved eye positions and exclude sample zero for warm measurements.

The near broadleaf mesh folds its leaf sprays back toward the branch. Painting every spray at full width made the simpler trees look swollen. Birch and linden projections now account for the fold, droop and spray direction. Birch bark is lighter. The middle and far trees share an eye-relative bearing and a position-based mirror choice, so panning no longer turns the distant quad and adjacent crowns have more varied outlines. The atlas size, geometry, instance data, seasonal redraw and lighting uniforms are unchanged.

On 13-0 Light at 15 Hz in summer, inspect samples 15 and 16. For each row from y=120 through 209, measure the span from first through last green-dominant pixel (G > R and G > B) between x=450 and 699. This isolates the upper birch against sky. Average widths were 105.4 and 86.8 px before, 87.6 and 86.7 px after. This is a local visual check across moving cameras. Branch shape, light and shadow still change on promotion. Up to two simplified trees over 3 m tall still come within 22 m on Light. The 34 m selection cadence is unchanged.

All 600 eye positions matched. Values below are before → after. Each tier has 2,160 timed simulation steps per version. Refresh counts are samples containing city plant builds, including streamed tiles. Refresh CPU sums synchronous grow calls per such sample. Uploads count new active-tile plant matrices and colours passed to WebGL bufferData during the sweep. They exclude horizon plants and instances built before the sweep.

| Tier | Peak vertices | Peak upload bytes per sample | Refresh samples | Refresh p95 ms | Frame submission p95 / p99 ms | Consecutive step absolute difference p95 ms |
|---|---:|---:|---:|---:|---:|---:|
| Light | 148312 → 148312 | 289256 → 289256 | 12 → 12 | 1.5 → 1.4 | 3.0 / 3.7 → 2.8 / 3.4 | 0.9 → 1.0 |
| High | 988936 → 984688 | 293132 → 293132 | 13 → 14 | 2.0 → 2.0 | 5.4 / 6.6 → 5.3 / 6.8 | 1.6 → 1.4 |

Peak scene calls stayed at 377 and 767. Total measured uploads stayed at 1,919,000 bytes on Light and rose from 2,966,204 to 3,037,112 on High with one extra refresh sample. Streaming changes residency. These short wall-clock measurements include browser and driver stalls in frame submission, exclude screenshot readback and do not establish GPU cost, presented frame rate or phone performance.
