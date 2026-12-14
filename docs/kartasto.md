# Map and finder migration

The map and live service finder compile from `src/kartta` and `src/finder`. Pages and Player use the existing browser module URLs.

## Interfaces

- MapOptions accepts core Routes, city bounds, untrusted network data and the three Pages callbacks. CityMap is the returned controller. MapSelection, StopSelection, MapShow, MapState and MapMark are exported by kartta/index. A tap carries local x and z, plus key and index for stops. The tram callback preserves the ActiveRun object for identity matching.
- FinderPages in finder/index describes the Pages members used by Finder. Its constructor reads the game and stage before Pages creates the map. FinderStage, FinderDirection, StopRow, VehicleRow, SearchRow, Pin and Selection are in finder/model. A stop has a code, a vehicle has an entry, and a named pin can hold a previous location. The live landing probe requires the actual core Ground attached to Session.
- A vehicle search accepts the stock name and fleet number, with or without a leading `#`. A two-digit Valmet number is checked before interpreting short numbers as line or stop queries. Boarding rechecks the duty, running offset and physical car against live traffic. A Valmet selection also carries its stock and number into the new session.
- catalogue validates the service directory without requiring shapes. networkFrom also checks shapes and rejects zero-length routes. Local coordinates in drawing paths are limited to 100 km per axis and route length to 200 km to bound projection and resampling work. checkRoutes narrows optional compiled stop and bridge fields at map creation. assertAtlas checks the drawing layers, labels, rings, platform samples and relief metadata before preparation. Failed atlas validation or decoding uses the existing map.webp fallback.

## Acceptance checks

Run from the project root with the local compiled city present for full coverage.

```sh
npm run typecheck
npm run build
node --test --test-concurrency=1 tests/{kartasto,finder,linjat}.test.mjs
.venv/bin/python qa/kartasto.py
```

The local 1,461-tile city passed 442 of 442 covered landing cases and exact service checks in all ten directions at 15 and 60 Hz. The two-digit number test uses a live Valmet from the southern circuit. The malformed input tests run without a city build.

The isolated headless Chromium test loads real Pages, map, finder, line controls, ground, duty routes and session at 17.32. It verifies water pixels without fallback, whole-network selection, line 12 reversal, H0303 walking availability, switching to line 3 at the shared stop, and picking an exact car on each line 12 direction. It repeats at 1280 × 844 and 390 × 844 with touch and sheet folding. The final camera centres on the first eligible inbound car at 260 m before selection. Captures stay under .local/captures. On the folded phone view the tram marker covers much of the selection ring, but the selected car and boarding action remain legible. No styling changes were made. Full 3D launch, physical devices, WebKit and GPU timings were outside this isolated check.
