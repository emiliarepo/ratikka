# Street life

Import `createLife` from `web/life/index.js` with Three.js r187 mapped to `three`. Add the returned group to the scene once, with its identity transform. On each frame call `life.update({time,season,night,people,cars})` with the full visible sets. Remove the group and call `life.dispose()` at teardown. All meshes and colours are original procedural work. There are no external textures, models, reference game dependencies or downloads.

Both lists take stable integer IDs, world x/y/z in metres, Three Y yaw in radians (zero faces −Z), and speed in m/s. Ground is y even for sitting, with a nominal seat at y + 0.45 m. The seat belongs to the city. People take pose stand, walk, sit or cycle. Cars take type car, van or bus and boolean braking. Cars are centred longitudinally. Passenger cars span 4.26–4.72 m, vans 5.32 m and buses 11.86 m. Allow extra width for mirrors. Season is spring, summer, autumn or winter. Night is a fraction from zero to one. The host supplies illumination, fog, shadows, actor visibility and ground alignment.

Time is absolute seconds. Adjacent frames integrate speed per ID to avoid snapping wheel and gait angles during acceleration. A missing actor loses its history immediately. A seek backwards or by at least one second restarts phase from time and current speed. Appearance is a separate hash of ID. The kit does no routing, collision avoidance, spawning or encounter design.

Rigid pieces share indexed geometry and instance buffers. Only populated batches draw. Growth doubles capacity, and buffer uploads cover the used range. The host should pass nearby actors only. Per-instance frustum culling and distance LOD are absent. All details also draw in distant crowds.

## Isolated checks on 2026-12-13

Headless Chromium 160 with ANGLE Metal on Apple M1 Max, WebGL2, 1440 × 810 antialiased, 36° vertical FOV, 2048² PCF directional shadow, hemisphere fill and exponential fog. The ignored local harness uses qa/browser.py. Run from the project root on the original test machine.

```sh
PYTHONPATH=. .venv/bin/python .local/life/test.py group people poses auto cars winter bus perf night
node .local/life/test.mjs
```

For the summer group, at t=2 look from (0.47,1.41,−5.7) towards (0,1,0). IDs in array order are 20,12,22,54,8,2,7. For zero-based i use x=(i−3)×0.84, y=0, z=0.45 sin(i), yaw=0.33i−0.94 and speed 1.27. The last actor cycles, indices 0 and 3 walk and the rest stand. For the vehicle pair look from (0,1.53,−8.6) towards (1.6,0.81,−0.4). IDs 1 and 3 at (0,0,0) and (3,0,−2) have yaw 0.52 and −2.5, speed 5 and brakes on.

The 110-person, 60-vehicle stress scene measured 130 animation frames in 2.137 seconds, about 60 fps. Median update cost was 1.2 ms and p95 was 2.9 ms. Three reported 83 calls and 1,480,106 triangles including the test ground in the main pass. This short isolated sample excludes the city and tram. A separate test compared 3,700 instance transforms after a second at 20 and 60 Hz with constant speed, exercised growth, empty sets, shrinkage and disposal.

Remaining issues include occasional clothing intersections at hips and shoulders, simplified hair, fingers and faces, and some shoe sliding near the ends of strides. Bicycle hands approximate the grip position. Car interiors use simplified seats and drivers. Windscreen highlights use a fixed sky gradient and Phong lighting, with no live reflection map. Transparent glass can sort incorrectly across overlapping vehicles. Lamps do not illuminate the road. No route-level performance or platform clearance claim follows from these checks.
