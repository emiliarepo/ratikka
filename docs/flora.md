# RATIKKA vegetation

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

Supply local world metres, Y up, in [x, y, z, nominal height, type, integer seed] order. The foot stays at the supplied position. Use birch, linden, pine, spruce, bush, grass or flower. Keep tile groups untransformed. Seasonal changes repaint one shared 2048² atlas synchronously. Supported values are spring, summer, autumn and winter. Pass the same season every frame or omit unchanged values.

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
