# Vesiliikenne

Six separate loops carry one 23 m passenger ferry, three 7.4 m cabin launches and two 9.2 m sloops. All models and routes are original. No service timetable or navigational accuracy is implied.

## Build and stage

After a complete city bake and the landing pass, run these from the project root in the compiler environment.

```sh
python -m compiler.marine --city web/city
python -m unittest discover -s tests -p test_marine.py
node --test tests/marine.test.mjs
```

Include the resulting marine.rc in the optional city files. Register it in the city extras for the loader and offline package. Import createMarine from web/marine/index.js. Construct once per stage with the decoded file, or undefined for a city without the layer. Add its group to the scene and call update(ctx,camera.position) after sky.update and before reflections and main rendering. Call dispose() at teardown. Keep the group independent of streamed tiles. The compiler does not change manifests or paths. No external service, texture or new runtime dependency is needed.

## Geometry checks

The compiler uses the same completed municipal water polygons and shoreline overrides as terrain, OSM piers, groynes and breakwaters, landing rings from piers.rc, bridges and secondary crossings from paths.rc and the centimetre heights of intersecting compiled tiles. The payload includes a SHA-256 digest of these source files, city metadata and sampled tiles. Terrain heights use N2000. All positions are in local metres east and south of the EPSG:3879 city origin.

The periodic cubic coefficients are shared with playback. A derivative bound limits chord spacing to one metre. Sweeps include a further metre beyond the 13, 17 or 28 m radius reserved for the hull, current and foam. All six sweeps must be mutually disjoint, inside water and free of landing conflicts. Loaded terrain needs 1.25 m of depth plus a two-metre horizontal sampling margin. The full bake omits some completely wet cells, where the source polygon remains authoritative. The ferry passes under the cable bridge twice. The swept area must clear each support centre by 18 m and the pylon by 38 m. Reserve 3 m below the alignment for structure and margin above the vessel's air draft. Other bridge corridors are excluded entirely.

## Budget and acceptance

Before the handrail and passenger refinement, the initial bake produced a 1,760-byte gzip payload. A ferry uses 2,144 triangles, a launch 860 and a sloop 804 including foam. The six boats total 6,332 triangles. Each has two opaque batches and one transparent wake within 640 m. Only hull batches cast shadows. Reflections and shadow maps incur additional passes. The distance limits are 2,100 m for the ferry and 1,250 m for the other craft. No frame-rate claim follows from these counts.

Both line 12 camera sweeps at 14 m/s matched at all shared timestamps for 15 and 60 updates per second. The local Node checks also sampled the whole day at one-second intervals, midnight, weather, winter, culling and disposal. The Python suite checked the real city, spline continuity, route separation and synthetic support and soffit failures. Data-dependent tests skip without their local inputs.

Reproduce the painted-city captures with the qa/stage.py scene, reflections and PCF shadows enabled. In the capture hook override ctx.clock only for the boats. Use summer, clear skies, 37° vertical FOV and 1440 × 900. The inspection ran on Chromium WebGL 2 through ANGLE Metal on an Apple M1 Max.

| View | Eye | Aim | Hour | Boat seconds |
| --- | --- | --- | --- | --- |
| Ferry under deck | 3030,6,-548 | 2980,3,-590 | 13 and 1 | 0 |
| Sunset | 2940,4,-550 | 2980,3,-590 | 21.6 | 0 |
| Wash | 2994,34,-475 | 2960,0,-493 | 15 | -20 |
| Launch | 1819,4,-807 | 1800,1,-824 | 16 | 0 |
| Sloop | 2700,5,-535 | 2680,5,-565 | 16 | 0 |

Foam remains flat and faint at shallow angles. Its three tapered strips rotate with the hull instead of retaining a curved history. The deck is unoccupied and close-up glazing is opaque. Navigation lamps are small coloured geometry without directional sectors. Currents, sail trim, roll and pitch are artistic approximations. The winter layer is empty. Sloops disappear outside 06–22 or during rain and snow. Changes of visibility are immediate. The GPU inspection covered fixed cameras, while the two full route sweeps exercised simulation and culling without drawing.
