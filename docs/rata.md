# Helsinki Central to Pasila by heavy rail

Local prototype, 14 December 2026. The requested scenery joins the 19 terminal roads and their branches to both rail cuts of Pasilansilta, keeps 11 and 13 clear, and extends the twelve tracks north to z −3480. Integration into a playable build and release are separate.

## Host contract

Call `compiler.rata.prepare(city)` after `pasilansilta.prepare` and `yard.prepare`, before Space and before sampling secondary road or tram geometry. Export `city.rata` as `paths.rata`. A missing Pasila returns null and leaves no blockers. Add `city.rata_blocks` to ground occupancy. Use `city.rata_outline` for scenery suppression on rail beds. The outline leaves holes for roads below tracks. Preserve the upper railway through those holes and avoid duplicate generic structures on w205152112, w205152114, w581960522, w220224297 and w16109649.

Import `createRata` from [the renderer](../src/rata/index.ts). Attach the returned group if present and call `update(ctx,eye)` with a world-space camera position. Ask `surface(x,z,y)` before generic occupancy for the Linnunlaulu footbridge and north platform extensions. It returns null elsewhere. Retain the host's lower road surfaces, tile keys and Pasilansilta queries. Detach and dispose at unload.

## Sources and interpretation

© OpenStreetMap contributors, ODbL. The [north inventory](north.md) covers the extract and City of Helsinki 1 m terrain, CC BY 4.0. The local north features file SHA-256 is `4c73bfb8dee37650ed2b30a6abda07d8c868b70f7970e26864666b60c85b7639` per its manifest. The test also reads the matched HSL routes. No additional downloads.

The 385 OSM ways total about 41.68 km including crossovers and depot sidings. The compiler clips projected metres against the terminal's local −500 m cut and Pasila v = 60 and −98 m. It fits a longitudinal railhead profile from median raster samples, crossing the bridge and roof returns by interpolation. The old depot branch levels off separately. The interfaces are +3.55 m at the terminal and 232 mm over Pasila's nominal track plane. All heights are estimated N2000 metres. Slab thickness, pier layouts, point blades, overhead portals and materials are interpretations. The 67 three-way junctions have static point details. No switch animation or train movement is implied.

Helsinginkatu and Nordenskiöldinkatu have separate railway decks and a lowered street plane at +3.04 and +9.14 m respectively. The three deck rims give at least 5.4 m modeled soffit clearance above those planes. Tivolitie uses its mapped road and two cycle tunnels at +7.57 m. Teollisuuskatu and the passage south of Pasila are excluded from blocking but still need their own lower street and portal geometry. The narrow Töölönlahti water crossing w979562520 has no new underside. The rail bed there follows the existing causeway. The roundhouse spokes still lack a turntable. The northern cutoff precedes the next underpass.

## Verification

Run `python3 -m pytest -q tests/test_rata.py` and `node --test tests/rata.test.mjs`. With the north and matched route caches the checks cover both station seams within 3 mm, OSM alignment, gradients, ground openings, mesh bounds, detail switching, disposal and over 40 m horizontal separation from both directions of 11 and 13 outside the station module. The Node fixture steps the camera in both directions at 15 and 60 Hz. No full tram journey or timing benchmark was run.

The scratch WebGL 2 scene used Chromium on Apple M1 Max Metal, a 1080 × 600 frame, 57° vertical field, 0.12–850 m clip, daylight, municipal terrain, Yard and Pasilansilta. Eight views rendered without GL errors. Coordinates are world x, y, z.

| View | Eye | Target |
| --- | --- | --- |
| Fan | −313, 32, −596 | −328, 4, −721 |
| Points | −343, 5.6, −818 | −359, 3.8, −901 |
| Linnunlaulu | −419, 10, −1270 | −422, 11, −1320 |
| Helsinginkatu | −565, 5, −1715 | −513, 7, −1729 |
| Tivolitie | −615, 9.3, −1941 | −575, 9, −1975 |
| Nordenskiöldinkatu | −758, 11.3, −2561 | −683, 13, −2582 |
| Pasila | −683, 34, −3112 | −673, 20, −2996 |
| North | −735, 33, −3295 | −693, 22, −3199 |

The first pass exposed terrain through north platforms and unsupported road spans. Regrading the island footprints and adding piers resolved those views. The final isolated views still show plain banks, abrupt tunnel wing walls, sleeper overlap at points and sparse overhead equipment. The scene omitted surrounding buildings, road materials, vehicles and production shadows. Check the road approaches and ledges again in the complete bake.

The fixture measured 106,114 bytes of compact JSON in Node and 15,146,398 bytes of shared geometry and instance arrays. The 144 m sections use instanced sleepers inside 116 m, detailed meshes inside 185 m and simplified rails out to 740 m, measured from bounding spheres. The camera near x −350, z −800 enabled 18 objects and 216,972 triangles before frustum culling. At x −680, z −3133 it enabled 24 objects and 104,603 triangles.
