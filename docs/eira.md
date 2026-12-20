# Eiran sairaala • Laivurinkatu 29

The 14 December 2026 review covered distinctive architecture on lines 2 and 3. This site belongs to the line 3 bend. Check both directions from the cab and passenger window. Inspect the street entrances, the silhouette above nearby roofs, night lighting, paving and the alley passage.

## Integration

The [southern landmark layer](../src/landmarks/south.ts) loads [Eira](../src/landmarks/eira/index.ts) around (−248, 1347) and updates its lighting with the night fraction. It replaces only `b744793`. The extension `b750684` stays in the city. The garden walls, gate, entry stair and planters block walkers on the ground even when the mesh is unloaded. The check skips separate decks above the site. The seven steps are decorative, with collision at their outer edge. No interior is accessible.

[The wall compiler](../compiler/walls.py) applies the [hospital footprint correction](../compiler/eira.py) before compiling the wall rings.

Huvilakuja runs below a first-floor corridor. Both the registry and the 142-triangle LoD2 solid occupy the alley at (−219, 1330). The override clips the elevated span at the hospital abutment, from (−221.879, 1328.114) to (−220.31, 1335.18). Raw floor projection measured 704.22 m², registry 693.83 m² and corrected ground floor 658.06 m². Check the coarse placement mask and the playable walking surface separately after baking. The photograph shows a passage and the measured terrain continues beneath it. The aperture and arch profile are inferred.

## Survey and interpretation

EPSG:3879 local metres use x = E − 25497000, z = 6673000 − N, y in N2000. Registry RATU 1578, VTJ 103113184R, BID_1f24248f-9907-4b5e-8412-534be8450c5a, survey centre (−235.887, 1340.656). The approximate supplied position matches H0442 on 3-0 at (−246.435, 1247.743). The opposing stop H0443 on 3-1 at (−231.504, 1318.950) directly faces the Tehtaankatu gable.

The measured base is 8.659 m, main west ridge 24.67 m, garden ridge 23.98 m and courtyard spire 28.97 m. Stonework extends down to 8 m to meet the sloping terrain. The model rounds the eaves to 18.74 m and resamples the four curved projections at window divisions. The cross-gable, three pointed dormers, shed dormer, projecting loggias, granite portal, circular lights, conical caps, ochre plaster, door ironwork and tiled coping are original geometry. A deterministic seed varies granite, roof courses, curtains and illuminated rooms. The wing on the other side of the arch remains generic.

### Sources

- [City of Helsinki open geodata](https://kartta.hel.fi/ws/geoserver/avoindata/) and [Helsinki 3D](https://kartta.hel.fi/3d/), Helsingin kaupunki, Kaupunkimittauspalvelut, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Adapted from Rakennukset_alue_rekisteritiedot, YLRE_Katu_ja_viherosat_kaikki_alue, municipal 1 m terrain and LoD2. Preserve municipal credit. The [HSL open data](https://www.hsl.fi/en/hsl/open-data) route cache supplies the two QA paths.
- [Archinfo, Eira Hospital](https://www.finnisharchitecture.fi/projects/eira-hospital). Photographs 1–4 informed the elevations, roof breaks, courtyard stair tower, porch and column carving. [Eira Hospital history](https://www.eiransairaala.fi/en/about-eira/history-of-eira) confirms Lars Sonck and the 1905 corner building.
- [Eira Hospital arrival instructions](https://www.eiransairaala.fi/fi/asiointi/ajan-varaaminen-ja-asiointi). The Laivurinkatu 29 entrance photograph informed the arched door, steps, railings and inlaid lettering. Tehtaankatu 28 serves the ward in the adjoining building. No photograph, branding asset or texture is included.

Local input SHA-256 values for repeatability

| Input | SHA-256 |
| --- | --- |
| etela/helsinki/normalized/buildings.geojson | `1326c4c50564577173641e10afaad533c379391e284960cb20a5276d98d495ae` |
| buildings_lod2.npz | `ebb5a7c058da8e7e87e312a2627dccdee18aeea88206b59515dbf529c7025ce5` |
| streets.geojson | `a8321f913ec6cdc9ddedf11d21ae9e706984f1ffa208a3370b3e49b71e56c1a4` |
| etela/helsinki/raw/terrain.tif | `bd38becfac00f7e9c9ddb2318e0cf4f594d057bd9bd4d156a34729506ba4a0ac` |
| rails/routes.json | `8f9ed4f6c2ff77c900baa1cb97093737a78149b469592a23dafaaa72c625cbbe` |
| Archinfo 1, 1280 px | `68f816024c103e76a6f88ec08be5d2725da0698b0162db22bbf3e67dbff4e543` |
| Archinfo 2, 1280 px | `a0b8c03fc2ce77f5a00c58fb3fa704d8b0e081e9c2178dd1b9692ea2b868a57d` |
| Archinfo 3, 1280 px | `5e2d052f88074ce752432961b3dee5bba28e563bc63edc56a36b1e8b0cccca16` |
| Archinfo 4, 640 px | `c5a4ebc64fd7e712c24954a2bf0eb8c4d4ec35299dcbd401dd5b5fe03b68f50d` |
| Hospital entrance photograph | `36472bf3a9de8dcb11d5d7fa7f9aae085b054ce15197de4241c91c7d41c8f45a` |

## Local checks and controls

```sh
npm run build
npm run typecheck
node --test tests/eira.test.mjs
node --test tests/landmark-replacements.test.mjs
```

With a prepared city, walk both pavements and Huvilakuja and check the entrance and corner views below. The Node tests do not sample the packed terrain.

## Local review, 14 December 2026

The original WebGL fixture rendered 13 views. It sampled a 196 m square of real terrain, street classes and adjacent LoD2 buildings. The four moving views use the game's Route, articulated tram, makeCar and cameraInCar. Each advances seven poses at 0.5 m intervals, 7.5 m/s and 15 Hz. The stop label, clock and speeds are fixture inputs. The local track elevation uses a smoothed DEM estimate. The static views include east, west, gate, alley, yard and above. Corner eye (−267, 10.8, 1309) looks towards (−239, 16.3, 1335), vertical FOV 42°. Entrance eye (−253, 10.4, 1351) looks towards (−244, 12.37, 1348), FOV 57°.

Inspected on Chromium 160 with ANGLE Metal, Apple M1 Max, 1024 × 640. Four single-material draws in the ordinary colour pass, 16,332 triangles, one shadow caster. No timing or physical phone test. The [Node checks](../tooling/tests/eira.test.mts) cover bounds, vertical ray hits on roofs and under the arch, deterministic indexed geometry, material changes, disposal, barriers and walking sweeps in both directions at 15 and 60 Hz. All three passed.

Local access probes sampled 201 positions per path. The 0.32 m walking radius fits inside each of the two mapped pavements. Minimum centreline distances to the corrected hospital shell were 2.88 m on Tehtaankatu (s460633), 2.16 m on Laivurinkatu (s459093) and 2.71 m through the alley. Largest nearest-cell terrain changes measured 0.07, 0.11 and 0.07 m respectively. The north paving comes within 0.029 m of the bay and west paving within 0.638 m of the shell. Preserve the walking radius at the bay. No major grade defect appeared on the three tested lines. Raw terrain rose from about 8.89 to 9.75 m toward the west door and swallowed the first stair design. The revised 10.36 m threshold and seven treads fit the local inspection scene.

The first review also caught plaster poking through the conical cap, roof gaps at the curved bays, obscured door panels and a cab camera aimed outside the bend. These were corrected and recaptured. Remaining limitations include faceted masonry, abstract notice boards, simple rear elevations, opaque panes and emissive windows without light spill. The fixture has coarse paving edges, bare neighbouring buildings and no trees, platforms, shelter or other street furniture. The opposing passenger view sees the lower arches between seat backs. Recheck all sight lines, the wall and stair bases, the gate, alley entry and compiled walking heights in the southern bake.
