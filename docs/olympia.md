# Olympiaterminaali at the 2/3 handoff

14 December 2026. Local landmark and WebGL fixture only. The owner wants the new lines to open onto recognisable Helsinki buildings. For this handoff check the low golden terminal, curved covered approach, bilingual lettering and sloping roofs from H0434 and H0435, on approach in both directions and from the doors, by day and night. Preserve street access and headroom. The fixture passes the numerical checks below. Southern city integration and an in-game ride are still pending.

## Integration

- Build [the TypeScript entry point](../src/landmarks/olympia/index.ts) with the normal client. Import `createOlympia` and `replacedIds` from `../landmarks/olympia/index.js` in the built client. Spread `replacedIds` into the shared landmark replacements set for the tile and horizon passes. Register **only b740267**. Keep the compiler's wall rings. Leave Satamatalo b740364 and the separate boarding corridors b831814 and b830995 alone. No bridge or road suppression.
- Construct once in CityView with `this.olympia = this.ground.olympia = createOlympia(quality, this.ground)`. Attach `this.olympia.group` to the landmarks layer. Call `this.olympia.update(ctx, camera, this.quality)` each frame. It handles its own range, packed mobile attributes, night mix and apron. Call `this.olympia.dispose()` at teardown. Use the same feature gate for rendering and replacement if supporting previous narrow city builds.
- In Ground, declare `olympia?: Barrier` and include `this.olympia?.blocks(x,z,deck.y)` and `this.olympia?.blocks(x,z,p.y)` alongside REDI on the two surface paths. Column and planter tests include the walker radius. Nothing closes the lower service passage beneath the upper forecourt. The measured vestibule is closed, including the last part of OSM way 327321397.
- The apron samples Ground once when loaded within 36 m. Its triangle diagonal matches the 1 m terrain. It paints joints, pink granite inlay, entrance mat, drain and light on the existing surface without a new walking level. Omit the Ground argument for geometry-only tests. Keep the terrain at full resolution near the doors. The shader and signage need the game's normal Three.js WebGL 2 and a canvas for the single typeset atlas. No image downloads or point lights.

## Measurements and evidence

Coordinates are EPSG:3879 and heights are N2000 metres. Subtract E 25497000 and subtract northing from N 6673000. [Site axes](../src/landmarks/olympia/site.ts) start at E 25497675.664, N 6672009.572 on [OSM station 327321393](https://www.openstreetmap.org/way/327321393). The long axis follows the southeast façade direction, perpendicular to the way's first 25.411 east, 18.735 north segment. The way marks the station on layer 1. Its outer rectangle would close a real recess. The building outline instead follows Helsinki registry ratu 1794, source 740267, permanent ID 1031327297, Olympiaranta 1. The 44 LoD2 triangles from offset 80506 in the [southern cache](etela.md) put the base at 2.589, high lip at 17.244, quay edge at 14.67, forward wing at 14.40…13.17 and small projecting entrance at 11.71. The main roof runs about 81.6 m. The skirt extends under grade to hide terrain seams.

Visual checks used the following sources. Keep images and PDFs outside the build and Git.

- [Ark-byroo, Olympialaituri survey, 30 September 2021](https://www.hel.fi/static/ksv/2023_kaava/4428_4_RHS_Olympialaituri.pdf#page=92), printed pages 90–93, photos 1–8. These establish the tiled façade, asymmetric end windows, chamfered restaurant, louvers, ramp, doors, roof falls, canopy and public paving. SHA-256 `49cc223d109197632cac5dce49503076e1fdcf4ecbb3af2c378b036df3c93821`.
- [Port of Helsinki entrance photo](https://www.portofhelsinki.fi/wp-content/uploads/2023/11/The-Olympia-1920x600.jpg) for the lit OLYMPIA and stacked Finnish and Swedish words, round underside lamps, posts and parking plaques. SHA-256 `dd2b33a4235bb8f765571c8eb1adc65c1d5c6586079a146761fb7899ac65b8b5`. The [passenger terminal](https://www.portofhelsinki.fi/en/passengers/passenger-terminals/olympia-terminal/) and [Bistro O](https://www.portofhelsinki.fi/en/passengers/passenger-terminals/olympia-terminal/food-and-drinks-olympia-terminal/) pages identify the services.
- [Helsinki permit LP-091-2024-06126, §2093](https://paatokset.hel.fi/sites/default/files/pdf-minutes/41-lluptk_25.11_29.11-.pdf) replaces the illuminated Port of Helsinki signs on the **two ends of M1**. The three-sign permit §2091 concerns M3 next door. SHA-256 `b693647cbdbf2587bd335cfdc99e9e6f33d1638a8d8cf70f9b14b0a3ce4e965d`. The exact installed colour, lettering and commercial plaques are approximated with plain text.
- [City 2026 orthophoto, 240 m inspection window](https://kartta.hel.fi/ws/geoserver/avoindata/wms?service=WMS&request=GetMap&version=1.1.1&styles=&layers=avoindata%3AOrtoilmakuva_2026_5cm&srs=EPSG%3A3879&bbox=25497540%2C6671890%2C25497780%2C6672130&width=1920&height=1920&format=image%2Fjpeg) for the solar panels, terrace, covered route to the neighbouring building and curved tip at the crossing. SHA-256 `f9dffe943f68812ad446893928430b52df0cf935fdda2ec69bdfd10f29499e37`. Widths, lamp locations, paving pattern and support spacing are artistic estimates. Supports follow the roof while clearing the mapped walking lines.

Use Helsinki open data and © OpenStreetMap contributors with the source credits in the southern inventory. The etelä Helsinki and OSM manifest SHA-256 values were `b974530564078c1c37663a6507cf3fb62bc4da6d8d15c0cda9e0c607265fc3fe` and `0d792124ce10fb39310bf9cabc50020f40197356e04c95e5ae17eac3169afad7`. Matched rails routes.json was `8f9ed4f6c2ff77c900baa1cb97093737a78149b469592a23dafaaa72c625cbbe`.

## Repeat the local checks

Use the usual prepared web client, Python environment, etelä and rail caches, and the 2/3 horizontal, platform and grade modules alongside 12, 13 and 11. No city bake is needed.

```sh
npm run build
npm run typecheck
.venv/bin/python -B tests/olympia_fixture.py
node --test tests/olympia.test.mjs tests/mesh.test.mjs tests/redi.test.mjs
```

[Fixture](../tests/olympia_fixture.py) writes only under ignored `.local/captures/olympia`. Use `--sample` to skip Chromium or `--reuse` to rerender the last sample. The cache-dependent Node test skips without sample.json. The 240 m square uses the municipal 1 m raster, OSM road and path masks, adjacent office LoD2, game sky, actual stop fixtures and corrected platform dimensions. [Camera list](../tests/olympia_render.mjs) uses clear autumn at 15 and 23 hours on quality 2 at 1440 × 900 with shadows and quality 0 at 844 × 390 without shadows. Walk eye is 1.66 m above ground and tram eye 1.95 m above the graded rail. Capture names combine quality, camera and hour, e.g. `2-curve-15.png`, `2-walk-23.png`, `0-shelter-15.png`, `0-north-23.png`. The 13 cameras include the door, both approaches, platform sightline, roof, distant silhouette and quay. The cab and window views aim toward the landmark from the route. Vehicle shells, traffic, full street decoration, other port structures and ships are outside the fixture.

[Tests](../tests/olympia.test.mjs) passed 9,156 rail probes across 2-0, 2-1, 3-0 and 3-1 at 0.4 m spacing and offsets 0 and ±1.86 m. They check collision and 6.5 m vertical clearance. The nearest tested rail envelope to the lobby reference (697,1025) is 129.77 m away. The landmark genuinely sits across the parking area. All 2,074 outdoor samples at intervals up to 0.1 m passed on ways 28588837, 86573683, 327321397 and 1408527173 with at least 2.88 m headroom. The curved supports needed adjustment after the initial path check. Ground probes at the column centres are above 8 m. The door spur stops at the actual vestibule.

Renderer counters below are the difference with the landmark hidden in the same frame. High includes the main shadow submission. Measurements use Chromium 160 with ANGLE Metal on M1 Max. These are geometry costs, not GPU timings or physical phone results.

| View | High calls / triangles | Phone calls / triangles |
| --- | --- | --- |
| Walk, apron loaded | 5 / 9,014 | 4 / 6,615 |
| Southbound window | 4 / 7,862 | 2 / 2,429 |
| Beyond 345 m | 1 / 471 | 1 / 471 |

The isolated model has 2,399 main triangles, 3,034 trim triangles, 30 lettering triangles, 1,152 optional apron triangles and an alternative 471-triangle skyline. Trim drops at 78 m on phone and 184 m otherwise. The 1024 × 256 RGBA canvas uses about 1.33 MiB with mipmaps. Vertex and index arrays including both distances, signs and paving total 504,255 bytes high and 373,779 bytes packed. No runtime photographic textures.

## Remaining checks

The H0435 shelter partially masks the distant building at the stopping mark. A view 10 m behind it reveals the gable clearly. The bare municipal surface slopes up across the lower quay doors and forms a sharp lip beside the western access road. The renderer leaves those grades intact. The southern compiler should check the quay retaining edge, apron and road cut in its final terrain. Check adjacent generic corridors against the sea façade there too. Glass suggests reflections, boards and counters without an interior. Door thresholds vary slightly across the source raster. The unconditioned local fixture does not establish full pedestrian routing, in-motion detail transitions, or thermal performance.
