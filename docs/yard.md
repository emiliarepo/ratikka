# Helsinki Central rail yard

Local compiler and combined scratch scene, 14 December 2026. Requested acceptance covers 19 OSM terminal tracks, their staggered starts and tapers, raised platforms, boarding edges, buffer equipment, walkable surfaces, an open western undercroft and placements for Sm5 sets. Main-branch and public integration remain separate.

## Host contract

Call `paths['yard'] = yard.prepare(city)` after grading and before constructing Space. It adjusts the DEM under the decks and troughs. Use `createYard(paths.yard)` from [the yard module](../web/landmarks/yard/index.js) once. Attach its group beside Asema and Laiturikatos, pass the usual context to update, detach and dispose on unload. Skip exported `replacedIds` (b739969, RATU 47206) in both building passes and any corresponding survey model. Keep b740047 and b880513. Platform 19 stops at x −147 before their facades. The new block spans the western track ends with the occupied floors starting above the collector envelope.

Call `surface(x,z,y)` with **world** coordinates before generic ground blocking, including the municipal western block. Outside the yard and inside the four entrance lobbies the result is null. A platform returns +4.10 m, track troughs including the full braking runout return +3.55 m and block movement. The underside columns also block. The yard is single-level. Roof columns, catenary, access through station doors and furniture collision belong to the host. The five meshes have combined world bounds x −392.35…−194.18, z −599.91…−144.56, y +3…+35.5 m. Use floor division when indexing negative cells.

The station frame is (−200,0,−100) with rotation.y = 0.052. Each entry of `tracks` has the mapped `ids`, `buffer` node, `stop` position, `platform` way, `end` z and ordered local `points` as [x,z]. Each pad uses a **passenger-facing** ref and name such as Raide 4. Positive side opens +X. The train centre is 42 m north of bufferZ, leaving 4.4 m coupler clearance. platformX is a suggested lateral position at the pad centre. Check poles and furniture separately.

```js
const pad = paths.yard.pads[track - 1]
yard.group.add(train.group)
train.group.position.set(pad.x, pad.y, pad.z)
train.group.rotation.y = pad.yaw
train.update({night, time, doors, side: pad.side, leading: true})
```

| Track | Local x | Local z | Yaw (rad) | Side | platformX |
|---:|---:|---:|---:|---:|---:|
| 1 | 5.976 | -329.241 | 0.000443 | -1 | 2.076 |
| 2 | -5.042 | -317.250 | 0.000470 | 1 | -1.142 |
| 3 | -10.052 | -317.247 | 0.000222 | -1 | -13.952 |
| 4 | -21.207 | -141.846 | -0.000547 | 1 | -17.307 |
| 5 | -25.973 | -141.850 | 0.001165 | -1 | -29.873 |
| 6 | -37.113 | -141.851 | 0.000134 | 1 | -33.213 |
| 7 | -42.214 | -141.854 | -0.000339 | -1 | -46.114 |
| 8 | -53.201 | -141.855 | -0.000084 | 1 | -49.301 |
| 9 | -58.050 | -141.864 | 0.000977 | -1 | -61.950 |
| 10 | -69.205 | -141.864 | 0.000312 | 1 | -65.305 |
| 11 | -74.169 | -141.869 | 0.000611 | -1 | -78.069 |
| 12 | -85.316 | -271.348 | 0.000400 | 1 | -81.416 |
| 13 | -90.289 | -271.355 | 0.000398 | -1 | -94.189 |
| 14 | -101.285 | -271.367 | 0.000429 | 1 | -97.385 |
| 15 | -106.410 | -271.372 | 0.000392 | -1 | -110.310 |
| 16 | -117.331 | -271.381 | 0.000384 | 1 | -113.431 |
| 17 | -122.389 | -271.393 | 0.000384 | -1 | -126.289 |
| 18 | -133.512 | -271.401 | 0.000384 | 1 | -129.612 |
| 19 | -138.414 | -271.405 | 0.000394 | -1 | -142.314 |

## Evidence and checks

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. The local normalized features.jsonl SHA-256 was `7aa8b87a5f2ad0f1a826be9d2d1190907963b48e2d4c7718360b3c5c16251622`. Stable way and node IDs come from that extract. The [roof inventory](laiturikatos.md) records the Helsinki municipal orthophoto pair used for visual cross-checks. The western block uses municipal plan bounds and height. Facade rhythm, column spacing, braking hardware, 1.80 m boarding offset, 0.61 m sleeper pitch and paving finishes are interpretations. The track gauge is 1.524 m. The alignment follows the least-deflected continuation at switches. Four diverging ways run to the −500 m cut. Switch hardware and a northern transition beyond the cut remain simplified.

Run `python3 -m pytest tests/test_yard.py` with the local source cache. The test samples the full set of cross-sections every quarter metre and checks the straight Sm5 fit. Run `node --test tests/yard.test.mjs` for the standalone fixture or set YARD_JSON to a serialized prepare result for the full check. Both passed locally. The complete yard submits 154,636 triangles in five colour draws including 10,654 instanced sleepers. No full-city performance or route measurement was taken.

Scratch Chromium renders used Asema, Laiturikatos and open-door Sm5 units on 1, 3, 4, 7, 10 and 16, noon daylight, 1200 × 750 and vertical FOV 57°. Camera and target are local metres.

| View | Camera | Target |
|---|---|---|
| Hall | −46,6,−66 | −39,5,−113 |
| Deck | −32,5.75,−119 | −25,5.8,−168 |
| West | −121,13,−285 | −115,10,−196 |
| North | −70,144,−537 | −72,4,−352 |
| Side | −15,7,−242 | −7,5,−285 |

The initial west render exposed openings at paired track ends. Full-width caps close them in the repeat render. The undercroft still has plain service walls, repeated windows and no shops. The isolated northern edge ends abruptly, and no surrounding city, contact lines, furnishings or dynamic shadows were included. Inspect the apron thresholds, municipal ground and distant building suppression again in the combined city.
