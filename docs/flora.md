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

The caller chooses the level per 192 m tile. Use distance to the nearest tile edge, with hysteresis to limit swaps. Level 0 through 160 m batches one instanced draw per species plus shadow passes for trees and bushes. Level 1 through 460 m uses one instanced draw with two crossed cards per plant. Level 2 through 1500 m uses one upright camera-facing card per plant in one draw. Omit small herbs at distance. Use a hemisphere light and directional sun with a tightly fitted shadow frustum. Standard Three fog applies. The wind and atlas shader hooks target WebGLRenderer.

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

Square still shows only the upper station tower above the crowns. The nominal tops of the 10 m tree at (−83.02, 2.08, −151.09) and the 6.9 m tree at (−71.04, 2.06, −151.88) project to (887, 348) and (829, 343) pixels in both runs. The kit preserves these inputs. At Granite the bright yellow-green step is reduced, though far crowns still look softer and lose directional shadows. At street level some sprays still show narrow edges, especially on pine. Winter twigs break up at distance and there is no snow. Both line 12 driving directions and lower frame rates remain untested here.
