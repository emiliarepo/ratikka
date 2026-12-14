# REDI and Kalasatama

The landmark covers the five towers, shopping centre, station, freeway, tram clearance and twilight lighting.

## Integration

- Import `createRedi, replacedIds, replacedWays` from [index.js](../web/landmarks/redi/index.js). Attach the returned group directly to the world landmark layer. Supply `update(ctx, camera)` with the city night blend and optional world camera. Cull the whole group only at skyline distance. Dispose on teardown.
- Suppress all ten `replacedIds` in generic building drawing **and** occupancy. Combine `blocks(x,z,y)` with remaining ground occupancy in world metres. This tests the ground floor, station entrance and piers. The upper decks and roof are scenery. Keep the group alive for collision irrespective of visibility.
- Exclude `replacedWays` from generic deck geometry and ground obstruction, including Junatie road ribbons and metro crossover ways. Preserve traffic paths on their proper levels. Keep the adjacent Kulosaarensilta and western approaches. Clip generic raised walkways where covered by the station or retail roof. Keep Hermannin rantatie, the tram roadbed, track, wire and pedestrian surfaces at grade. No terrain changes are made by this module.
- Local plan origin is world (1742, −1942). Unit east axis follows (0.975, 0.222) normalized, south is perpendicular. Tram centres run at local east +0.4 and −2.8 west of the mall. The Junatie slab covers east −38…222, south −2…35, top +12.8 N2000. Interpolate the ground through the DEM spike per [13.json](../compiler/overrides/13.json), +3.8 to +3.5 between 1210 and 1255 m outbound. Preserve this ground across both carriageways. Lowest visible girders are +10.44, station lights +10.38. The metro runs east −78…207 at south −15.95 and −12.10. Rail head +12.2, platform +13.25 and ceiling +17.8 are artistic estimates. Allow for future trains and verify the adjoining deck seams in the full bake.

## Evidence and rights

[North snapshot and hashes](north.md), downloaded 14 December 2026. City of Helsinki, Urban Environment Division, City Survey Services and registers, Helsinki 3D via Helsinki Region Infoshare, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Source inventory](helsinki-sources.md). Selected registry footprints and LoD2 roof vertices from buildings.geojson and buildings_lod2.npz, transformed from EPSG:3879 to local metres, rounded and simplified. Tower tops in the selected meshes are +97.6, +111.0, +120.5, +131.7 and +124.5 m. The +119.5 shoulder belongs to Majakka. Cladding, balcony spacing, shop entrances, park and lighting are original approximations.

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. [Extract notes](ground.md). Used northern features.jsonl bridge outlines, station platforms and rail axes, checked against [Pasila survey](pasila.md) and Helsinki map panel 13-0-1240. [SRV’s REDI project](https://www.srv.fi/rakennuttajalle/referenssit/redi-ja-kalasataman-tornit/) describes Bryga over the freeway and metro. [SRV’s Loisto reference](https://www.srv.fi/rakennuttajalle/referenssit/loisto/) identifies the completed tower group. No photographs, maps or third-party textures are shipped.

## Local checks and remaining gaps

Run `node --test tests/redi.test.mjs`. With both Pasila CSVs present the tests sample 13-0 at 1050–1450 m and 13-1 at 4450–4800 m, 6 m/s at 15 Hz and offsets 0 and ±1.6 m. All three tests passed including four upward ray checks. This is a geometric sweep, not a timetable, articulated vehicle or frame timing test.

Scratch WebGL 2 renders used Apple M1 Max Metal, Three.js, 960 × 540 and vertical FOV 67°. For cab checks use the matched CSV x,z at 13-0 stations 1153, 1192 and 1232 or 13-1 stations 4510 and 4560, eye +5.75 targeting 7 m ahead at +6.53. Repeat 1192 and 4560 with night 1. Roof camera (1690,153,−1790) looks at (1830,45,−1935), street camera (1732,5.1,−1867) at (1746,12,−1877). Local captures and harness stay in ignored .local/redi/.

The approaches show a clear opening and distinct glass station and road soffits. The tower group reads best from the north and above. Close shop glass still looks flat, the park is schematic and the station interior is opaque. The fixture uses a flat +3.47 plane and rail guides. Recheck terrain transitions, pavement, contact wire, support placement against live lanes, and deck ends with the northern bake. Four batches total 8,780 triangles close up, falling to 4,532 beyond 550 m with the camera argument. No GPU timing claim.
