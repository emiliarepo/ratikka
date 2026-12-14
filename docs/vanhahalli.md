# Vanha kauppahalli · Gamla saluhallen

**14 December 2026, local fixture.** The owner asked for new lines and distinctive buildings. This part covers the Old Market Hall at Eteläranta 9, its street frontage and the adjacent quay steps. It excludes Olympiaterminaali. The full southern city, main branch and public edition have not changed through this work.

Acceptance checks cover recognition from both line 2 cabs, the passenger window and a walk around the hall, matching roof and ground levels, unobstructed tracks, a usable footway, dry stair treads, collision at the four closed entrances, two render presets and night lighting. Run the same cameras after southern integration.

## Survey and decisions

City of Helsinki, Urban Environment Division, City Survey Services and registers, Helsinki 3D via Helsinki Region Infoshare, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See [municipal sources](helsinki-sources.md) and [southern acquisition](etela.md). The 14 December local snapshot was normalized, clipped, converted to metres relative to E 25497000, N 6673000 in EPSG:3879 and simplified for this model. Local x increases east, z south and y is N2000. All model coordinates are local before float packing.

* Replace **b741324**, RATU 410, VTJ 103055951H, WFS `Rakennukset_alue_rekisteritiedot.78361`, GML `BID_f8a12f9d-1e52-44ac-8af4-1228fd42758b`. The 82 LoD2 triangles begin at 342913 in this snapshot. The fitted centre is (378.15, 413.90), yaw +0.0535 rad. Main walls span 85.12 × 15.86 m. The cross hall is 18.24 m wide and 10.90 m along the street. End vestibules project about 0.4 m. The register gives 1890 and the pediment visibly reads 1889. The latter is drawn with strokes and arcs.
* The LoD2 base is 1.929 m. The plinth extends below the sloping aprons. Eaves are at 7.04 m, the two tiers of roof reach 8.92 and 11.38 m, and the cross hall rises from 12.44 to 14.51 m. Finials and the small towers above the ridge are photo estimates, with tips at 17.22 m. The four portal fronts, arched glazing, diamond leadwork, timber doors, striped piers, coat of arms, roof seams, downpipes and ventilation lights are original geometry. The two brick maps are generated from courses of red and buff bricks. Evening window and wall light is local to the materials. It adds no scene lights.
* Replace **b831827**, the adjacent 2.38 × 2.92 m quay enclosure, retaining its registered collision. Its previous unsurveyed 3.8 m extrusion obscured the portal. The dark vertical slats and low metal cap at 3.64 m N2000 follow the quay photographs. Height and function are uncertain.
* Use the WFS ground polygon for collision across all four tile copies. LoD2 joins the transept corners diagonally. OSM w123814071 agrees in general plan but differs by up to 2.11 m around the quay entrance. The doors stay closed. The register and feature IDs remain available for picking.
* Municipal areas s45857 and s45859 locate the west pavement. The two stone stair strips s481180 and s481152 run along w0 from (405.98, 416.63) to (400.63, 459.92), 43.62 m. Geometry is checked against all three features. The upper course falls from 1.932 to 1.870 m, estimated from nearby dry terrain. Four 158 mm drops with 345 mm treads fit the inner 1.38 m. The top course continues to 2.08 m inland to cover interpolated shore cells. Individual risers are a reconstruction. The same 42 triangles supply the finish and the walking surface. Vertical faces close the ends and the inland lip. The metre grid is lowered only beneath the stonework.
* © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0, [BBBike Helsinki extract](https://download.bbbike.org/osm/bbbike/Helsinki/), 13 December UTC. See [ground inventory](ground.md) for attribution and database handling. The steel cantilever follows w255909295 from n2616222269. The boards face approaching northbound traffic. Arrows and colour groups are simplified and route numbers are omitted. Signs at n2104693350 and n2271420868 mark the pedestrian crossing and cycleway. Two larger north flower tubs and two south pots are estimated from photographs. Their stable IDs are b741324/pot/{end}/{side}. All seven fixture bases get collision at the compiled surface. No market crowd or unverified stalls are added.
* Line 2 uses [matched HSL and OSM routes](rails.md), © HSL 2026-12-12, CC BY 4.0, and the [directed circuit](kierros.md) with [southern profiles](korkeus.md). The copied RC surroundings also include the National Land Survey of Finland terrain blend credited in the ground inventory.

### Photo references

Used for visual study only. No photo data, downloaded imagery or photo textures are included in the game. Wikimedia Commons views show the [north front and date](https://commons.wikimedia.org/wiki/File:Vanha_kauppahalli_Helsinki_2022-09-18_01.jpg), [quay entrance](https://commons.wikimedia.org/wiki/File:Vanha_kauppahalli_Helsinki_2022-09-18_02.jpg), [south front](https://commons.wikimedia.org/wiki/File:Vanha_kauppahalli_Helsinki_2022-09-18_03.jpg), [west portal, brick pattern and gantry](https://commons.wikimedia.org/wiki/File:Vanha_kauppahalli_Helsinki_2022-09-18_04.jpg), [roof from across the basin](https://commons.wikimedia.org/wiki/File:Vanha_Kauppahalli_Helsinki_2022-09-16_02.jpg), [night lighting](https://commons.wikimedia.org/wiki/File:Vanha_kauppahalli_Helsinki_at_night_2022-09-18_02.jpg) and [tram approach](https://commons.wikimedia.org/wiki/File:Helsinky-_Espoo%2C_%C5%A0koda_ForCity_Smart_Artic_MLNRV3.jpg). Image search returned HTTP 429 and several original-size downloads failed. The Commons gallery and 960 or 1920 px versions supplied the detail used here.

### Local input hashes

SHA-256 paths are relative to `.local/sources/`. Keep the data and captures outside Git.

| Input | SHA-256 |
| --- | --- |
| etela/helsinki/normalized/buildings.geojson | `1326c4c50564577173641e10afaad533c379391e284960cb20a5276d98d495ae` |
| etela/helsinki/normalized/buildings_lod2.npz | `ebb5a7c058da8e7e87e312a2627dccdee18aeea88206b59515dbf529c7025ce5` |
| etela/helsinki/normalized/streets.geojson | `a8321f913ec6cdc9ddedf11d21ae9e706984f1ffa208a3370b3e49b71e56c1a4` |
| etela/helsinki/normalized/water.geojson | `add7cbbbd18ab956da679e1a131b1083558d9cfd41f76004388554b86ecb8170` |
| etela/helsinki/raw/terrain.tif | `bd38becfac00f7e9c9ddb2318e0cf4f594d057bd9bd4d156a34729506ba4a0ac` |
| etela/osm/Helsinki.osm.pbf | `46686832838e0abf876d372330a4d1f7749d6ccb5930363a22b33e2009f67b09` |
| etela/osm/features.jsonl | `7e659b9690171e95bff70142613b0d07c346f070084952ae5b715d82393ec888` |
| rails/routes.json | `8f9ed4f6c2ff77c900baa1cb97093737a78149b469592a23dafaaa72c625cbbe` |

## Integration

Bring over `src/landmarks/vanhahalli/*.ts`, `compiler/vanhahalli.py`, the three vanhahalli test files and this document. Browser JS is generated by TypeScript. The fixture injects the site at runtime and leaves shared entry points untouched.

In `compiler/bake.py`, prepare the shore after final grade cuts and before tile encoding. Append the stair deck to the exported RC list after the regular crossings have been compiled. Keep it out of the structural bridge and grade-cut passes. Insert the collision step after the normal building walls have been created.

```python
from . import vanhahalli
steps = vanhahalli.prepare(city)  # after protect_railheads

# After constructing paths
paths['crossings'].append(steps)
paths['vanhahalli'] = vanhahalli.street(city.land.at)

# After building_walls
vanhahalli.index_walls(blocks.walls, city.buildings, paths['vanhahalli'])
```

The existing deck renderer and Ground reader already share RC `meshLevels` triangles. Material 12 skips the generated soffit, `supports=[]` disables piers and the surface reports `kind: 'bridge'` with source s481180. No change to core walking code is required. Each street row is `[kind, x, y, z, sourceId]`. Pass the same rows to the overhead contact clearance inventory as extra obstacles if the southern compiler places new support poles here.

In `web/landmarks/replacements.js`, import `replacedIds as vanhahalli` from `./vanhahalli/index.js` and spread it into `replacements` before constructing CityView. In `web/view/city.js` import `createVanhaHalli` from `../landmarks/vanhahalli/index.js`. Construct it after the layers exist. Include its group in the existing mobile packSurface pass. Call update each frame and dispose on teardown.

```js
this.vanhahalli=createVanhaHalli({mobile,street:paths.vanhahalli})
this.layers.landmarks.add(this.vanhahalli.group)
// In update(camera,forward,ctx)
this.vanhahalli.update(ctx,camera)
// On teardown
this.vanhahalli.dispose()
```

Missing street data gives a stand-alone building and enclosure. Ship matching RC files for the street, stair levels and accurate collision. Once wired into CityView, use that instance in the fixture and remove the explicit fixture-only model addition to avoid drawing twice.

## Checks and captures

The fixture requires the eleven city cells, the southern compiler modules and their 23.json overrides, the southern source cache, existing rail inputs and the project's QA browser environment. It copies four 192 m cells under `.local/captures/vanhahalli/`, intercepts those requests and stages real CityView, track, sky, decorations, X54 cab and passenger cameras. A local 35 mm rail recess tapers out between 3 and 8 m from the matched rails. No full city rebake occurs.

```sh
npm run build
npm run typecheck
.venv/bin/python -B -m pytest -q tests/test_vanhahalli.py
.venv/bin/python -B tests/vanhahalli_fixture.py build
node --test tests/vanhahalli.test.mjs
.venv/bin/python -B tests/vanhahalli_fixture.py high
.venv/bin/python -B tests/vanhahalli_fixture.py phone
```

Three compiler and seven client tests passed, including finite indexed triangles, resource disposal, malformed inputs, collision, a complete walking loop at 2.5 m/s, both tram paths at 6 m/s sampled at 15 and 60 Hz with ±1.6 m lateral probes over 120 m, and 436 two-way stair traversals with a blocked water exit. Four client tests skip without the local fixture. The minimum cycleway centreline clearance to an added base is 1.16 m on w825116607. The minimum footway clearance is 1.60 m on w1267665922. The other checked footways are w28634238, w1267665920, w1267665921 and w1267665923.

| Direction | Nearest station to (378,414) | Wall clearance | Gantry clearance | Cab station | Seat station | Rail station |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 2-0 northbound | 627.76 | 9.40 | 2.49 | 541.55 | 621.85 | 572.38 |
| 2-1 southbound | 5742.50 | 12.39 | 5.49 | 5653.57 | 5734.46 | 5684.53 |

Distances are horizontal metres from the track axis or along the extended line. The logged station locates the car centre. View labels are `2-0-cab`, `2-1-seat` and so on. Additional fixed views are `north`, `south`, `west`, `harbour`, `pavement`, `quay` and `bird`. Append `-night` for 22:00. Daytime is 15:24. All poses and fields of view are in the fixture's VIEWS. Supply any subset after the preset for repeat shots. All 52 PNGs rendered in Chromium 160 with ANGLE Metal on an Apple M1 Max. High uses 1440 × 900 with shadows. Phone uses 844 × 390, touch emulation, packed geometry and no shadows. This is a desktop simulation of the phone settings.

| Preset | Near triangles | Distant triangles | Indexed geometry bytes | Whole 2-0 cab scene at 15:24 |
| --- | ---: | ---: | ---: | ---: |
| High | 20,977 | 16,709 | 1,671,626 | 639 draws, 2,051,672 triangles |
| Phone | 19,633 | 16,613 | 1,084,382 | 293 draws, 1,442,583 triangles |

The building, enclosure and all street fittings share five draws in the colour pass. Three meshes can cast shadows. Trim drops at 186 m on high and 105 m on phone, leaving four draws to 1,450 m. Two RGBA 256² maps use 524,288 bytes before mipmaps. The 42-triangle quay adds one deck draw. Whole-scene counters vary with streaming and visibility. No GPU timings or physical phone frame rates were measured.

## Remaining review

The hall reads in both windscreens. The close 2-0 window crops the top of the portal, and the cab pillar can obscure the far corner. The end gable has no visible sky gap. Patterned brickwork, the date and leaded glass read at walking distance. Glass is opaque with stylized reflections. Warm light ends at the plinth and does not illuminate the pavement. Door details, finials and stucco scrolls are simplified. Adjacent generic sheds, coarse paving boundaries and the lumpy shoreline beyond the north end of the steps remain visible from the quay. Check those edges, the terrain seam, contact poles, road traffic, stop furniture and the clip of the camera in the integrated game. The fixture does not exercise southern timetable operation or final contact placement.
