# Helsingin tuomiokirkko • local integration study, 14 December 2026

The line 2 study covers the cathedral, both Hallituskatu pavilions, side walls, main flight and upper porticoes. No photograph, external model, image texture or runtime request is used. It has been exercised in a scratch copy of the complete six-direction city. The new ten-direction build, normal service, physical phones and the public edition remain unverified.

## Integration

1. Build the six modules in `src/landmarks/tuomiokirkko/` with the shared `src/view/mesh.ts` and `src/view/packed.ts`. Import `createTuomiokirkko` and `replacedIds` from the generated `./tuomiokirkko/index.js`. Remove the old `cathedral` from the skyline builder list. Keep Uspenski and Kallio. Add the three IDs to the common landmark replacement set so the far roofs and generic façades disappear too. Retain the compiler wall rings. Remove the old unused cathedral builder and footprint when retiring that implementation.
2. Instantiate `const church=createTuomiokirkko(quality)` once. Add `church.group` to the landmark layer at the scene origin. Call `church.update(ctx.night)` with a number in [0,1] and `church.dispose()` at teardown. The model has its own local transform. Quality 0 packs normals and colour and simplifies curved surfaces, friezes, windows and stonework. If quality changes at runtime, recreate the model to change geometric detail. Full detail casts shadows when the renderer enables them. Both tiers receive shadows.
3. In `src/core/spatial.ts`, import `tuomiokirkkoSurface` directly from `../landmarks/tuomiokirkko/ground.js` to keep Three.js out of the walking module. Wrap the final dry ground query in `tuomiokirkkoSurface(teatteriSurface(yliopistoSurface(...)))`. The point transformer preserves unrelated fields and existing obstruction checks. The model also exposes this function as `surface(point)` and the separate `blocks(x,z)` predicate. No further registration is required. The side walls, closed lower court and east basement block passage. The square, road and stops stay outside the new barriers.
4. For the next bake, call `tuomiokirkko.grade(city.land)` beside `yliopisto.grade(city.land)` in `compiler/bake.py`. This small optional cut lowers the interpolated terrain under the pavilion plinths and connecting walls. The municipal pavement survey starts around v=53.34 west and 53.91 east. The local adjustment stops at v=60.35 before the carriageway (v=60.95). The current uncorrected 1 m terrain forms a pointed hump at X=408, Z=−2 with Y=10.07 m. The fitted pavement there is about 8.74 m. The scratch preview applied the hook to existing height samples and served the four modified tiles in memory. It changed 326 samples before centimetre rounding. No city rebuild was run.

## Evidence and dimensions

Credit City of Helsinki, Urban Environment Division, City Survey Services and registers, Helsinki 3D via Helsinki Region Infoshare, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See [acquisition and conversion](helsinki-sources.md) and [city data terms](https://www.hel.fi/fi/paatoksenteko-ja-hallinto/tietoa-helsingista/kartat-ja-paikkatieto/paikkatiedot-tehokayttoon/avoimet-paikkatiedot). The model adapts measured dimensions and does not embed municipal geometry.

The local etela Helsinki manifest SHA-256 was `b974530564078c1c37663a6507cf3fb62bc4da6d8d15c0cda9e0c607265fc3fe`. Inputs under `helsinki/normalized` were as follows.

| Input | SHA-256 |
| --- | --- |
| buildings.geojson | `1326c4c50564577173641e10afaad533c379391e284960cb20a5276d98d495ae` |
| buildings_lod2.npz | `ebb5a7c058da8e7e87e312a2627dccdee18aeea88206b59515dbf529c7025ce5` |
| streets.geojson | `a8321f913ec6cdc9ddedf11d21ae9e706984f1ffa208a3370b3e49b71e56c1a4` |

For each registry record, slice triangles from mesh_start for mesh_count rows, add the NPZ origin in float64 and subtract the scene origin before packing. EPSG:3879 X=E−25497000, Z=6673000−N. Y uses N2000 metres. The fitted centre is X=345.16, Z=−56.18. A positive Three.js Y rotation of 0.054 radians places local +v toward Senate Square, slightly east of south. For dx,dz from the centre, u=cos(a)dx−sin(a)dz and v=sin(a)dx+cos(a)dz. The west end faces Unioninkatu.

| Structure | City ID and RATU | Local fitted plan in metres | Municipal LoD2 elevations, N2000 m |
| --- | --- | --- | --- |
| Church | b740432 / 211 | Greek cross, about 57.8 × 57.8, arms 23 wide, corners at ±16.5 | minimum 9.932, eaves 34.9–35.0, shoulder 37.5, gable 38.8–39.0, upper mass 42.8–46.4, corner roof cluster 50.3–51.8, dome spring 63.8, top 72.040 |
| West bell pavilion | b765817 / 212 | centre −60.78,45.71, width 9.62, depth 15.36 | base 10.055, eaves 30.2–30.5, ridge 32.511 |
| East chapel | b766658 / 213 | centre 60.39,46.34, width 9.22, depth 15.47 | base 8.602, eaves 30.4–30.7, ridge 32.491 |

The [cathedral parish history](https://www.helsingintuomiokirkko.fi/en/index/historyofthecathedral/thechurchtowers.html) identifies the Greek cross, Corinthian groups of six, twelve zinc apostles, Lohrmann corner towers and paired pavilions. It gives a roughly 60 m main staircase and a silhouette over 80 m above sea level. The [Helsinki parishes guide](https://helsinginseurakunnat.fi/en/uutiset/thefivemostuniquechurchesinhelsinkistrengthcutfromrockcalmnessradiatingfromwoodandlightfromabeacon) counts 46 treads plus the landing. The separate lantern and gilt cross above the sampled copper shell bring the model to 80.61 m. That tip height, the 8.09 m dome radius, cornice profiles, star shapes, reliefs, glazing, figure poses, static clock hands and colours are interpretations.

[Parish elevation](https://helsingintuomiokirkko.fi/material/images/9JbEHa651/mpi_1888.jpg), [front detail](https://commons.wikimedia.org/wiki/File:Plaza_del_Senado_y_Catedral_(Helsinki)_01.jpg), [oblique view of the pavilions and retaining walls](https://commons.wikimedia.org/wiki/File:Senate_Square_-_panoramio_(1).jpg) and [upper landing](https://commons.wikimedia.org/wiki/File:View_from_Helsinki_Cathedral_over_the_Senate_Square.jpg) were visual checks only. An image search was rate-limited. Alternative Commons downloads for the Overview, RalfR and tram views returned HTML errors. None is needed by the model.

Street polygon 460008 records the lower portion of the stairs, u=−32.91…31.94 and v=53.53…56.56. Adjacent polygons 460007 and 58124 constrain the footway and carriageway. The compiled slope flattens near v=39 and v=57. The fitted stair has a 58.4 m clear span, v=39.95…58.00, 0.3924 m going and 0.1653 m rise. The 17.26 m terrace and 9.49 m approach fall 4.7 mm per metre eastwards. Eight more treads lead up to the portico. The east side sits above a lower service court.

## Local verification

From the scratch root after the integration edits, run the following.

```sh
npm run build
npm run typecheck
node qa/tuomiokirkko.mjs
PYTHONPATH=. .venv/bin/python qa/tuomiokirkko_grade.py
.venv/bin/python qa/senaatti.py --grade square corner tram approach turn steps terrace night skyline
.venv/bin/python qa/senaatti.py --grade --phone square seat0 seat1 night pav
```

The Node check verifies finite geometry, valid indices, three registry IDs, teardown, side barriers and unchanged stop points. It checks every tread at u=−28.85, −23, −9, 0, 9, 23 and 28.85 m and calls the game's swept movement function uphill and downhill at 2.9 m/s with 15 and 60 steps per second. Passed. The grade check repeated the hook on the same input without further change.

| Detail | Indexed triangles | Geometry buffer bytes | Batches |
| --- | ---: | ---: | ---: |
| Full | 51,558 | 4,368,024 | 2 |
| Low | 21,410 | 1,171,692 | 2 |

The scratch camera harness loads the full production scene and places a single X54 on the new 2-0 or 2-1 route. Only the poses come from the separate ten-direction paths fixture, SHA-256 `d15d3b673a3c11e2a896827374101722d920b8e56e9e5fe1a283e57a9a39d870`. The old city lacks the new route furniture. This is a stationary sightline review. Desktop Chromium used WebGL 2 on Apple M1 Max Metal, clear summer sky, 1280 × 800, quality 2 with shadows. Reduced detail used 844 × 390 touch emulation with shadows disabled. No throughput timings were taken.

| View | Eye X,Y,Z | Aim X,Y,Z | Vertical FOV | Local hour |
| --- | --- | --- | ---: | ---: |
| square | 340,7.17,83 | 345,40,−56 | 37° | 14 |
| corner | 289,7.57,80 | 345,39,−56 | 38° | 16 |
| tram | 284,7.56,104.1 | 347,37,−56 | 34° | 16 |
| stop0 H0406 | 219.25,6.32,91.97 | 345,39,−56 | 36° | 14 |
| stop1 H0405 | 247.72,7.19,100.79 | 345,39,−56 | 36° | 14 |
| cab0 | 211.01,6.24,95.72 | 345,30,−56 | 60° | 14 |
| cab1 | 253.23,7.50,96.57 | 345,30,−56 | 60° | 14 |
| approach 2-0 cab | 355.21,7.25,88.76 | 345,32,−56 | 54° | 15 |
| seat0 | 323.07,7.34,89.45 | 345,25,−56 | 55° | 16 |
| seat1 | 267.90,7.45,96.93 | 345,25,−56 | 55° | 16 |
| turn 2-1 passenger | 279.98,7.29,109.72 | 345,33,−56 | 54° | 16 |
| steps | 353,11.02,6 | 345,27,−56 | 58° | 13 |
| terrace | 335,18.98,−18 | 346,25,−36 | 63° | 14 |
| west | 277,11.75,11 | 345,35,−56 | 54° | 15.2 |
| east | 420,8.48,50 | 345,37,−56 | 44° | 10 |
| pav | 413,10.48,10 | 406,14,−10 | 62° | 14 |
| night | 352,7.73,69 | 345,38,−56 | 39° | 1 |
| bird | 375,99,36 | 345,30,−42 | 67° | 14 |
| skyline | 634,16,480 | 345,47,−56 | 28° | 16 |

At both exact stop pins the university frontage or stopped tram obscures the church. The 2-0 crossing and 2-1 bend reveal the façade. The roof remains visible above the harbour blocks. The first render showed terrain poking through the granite walls, repetitive stair colours and a gap below the east portico. The revised model closes the basement, varies the stone courses and the compiler preview removes the pointed pavement hump. The west side still has a steep bank where the survey climbs Unioninkatu. Close views show stylised reliefs and simplified hands and faces. The square's existing flower mound lacks the Alexander II monument, and some generic roofs show above the eastern wall. These neighbouring features were left alone. Check the new city again with its final catenary, platforms, terrain and actors.
