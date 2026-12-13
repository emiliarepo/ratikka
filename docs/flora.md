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

On M1 Max, Chromium 160 ANGLE Metal, antialiasing and a 2048² PCF shadow map, the spring street view ran at 60 fps over 180 requestAnimationFrame intervals with 16.7 ms p95. Three reported 84 calls and 652,616 triangles including shadows and two ground planes. The fixture contains 200 near, 1,000 mid and 5,000 distant trees plus 1,300 near plants. The lifecycle check confirmed that releasing one tile twice left shared geometry intact until kit shutdown.

This short standalone measurement excludes the city, moving tile loads and season changes. Line 12 and low-frame-rate driving remain untested. The closest leaf sprays can reveal flat edges, fine winter twigs break up at distance and distant crowns repeat. Level changes can pop, especially where near shadows end. Winter removes deciduous leaves but adds no snow.
