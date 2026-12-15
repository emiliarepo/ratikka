# Metro platform halls

`createStations(stations, quality)` in [the station module](../src/metro/stations/index.ts) consumes the three records in the local metro payload. Pass `'light'` or `'high'`. Add the returned `group` to the scene at identity and call `update(camera.position)` with world coordinates each frame. It hides halls farther than 245 m horizontally or 14 m vertically. Call `dispose()` when leaving the metro.

The floor follows the four surveyed island corners in payload order. Both track openings start at the platform edge. Leave 4.7 m from that edge to the outer wall and 4.18 m above the platform to the portal head. The host supplies the track bed, tunnel lining, vehicle, and live departures. Keep the platform polygon as the walking boundary. For each matching `stationId`, exclude the horizontal circle at `(x,z)` with the supplied `radius` plus the walker's radius. Overlapping circles cover seats, structural supports, and the static escalator banks. Street transfers use the original landing coordinates.

The materials bake room lighting into opaque vertex colours and procedural canvas textures. They need no ambient light. The stage can light riders and trains separately. The fixtures use neutral tone mapping at exposure 1. Signs show static destinations and exits.

The geometry interprets [Kamppi](https://en.wikipedia.org/wiki/Kamppi_metro_station), [Rautatientori](https://en.wikipedia.org/wiki/Rautatientori_metro_station), and [Helsingin yliopisto](https://en.wikipedia.org/wiki/University_of_Helsinki_metro_station) platform photographs. Vault profiles, column spacing, escalator lengths, and finishes are estimates. Wall graphics are original. No photographic textures or station artworks ship with the model.

## Reproduce the checks

After `npm ci`, run `node --test tests/metro-stations.test.mjs` to check the taper and shared landing. With the private gzip payload at `.local/metro/metro.rc` and Playwright installed, run `.venv/bin/python qa/metro_stations.py`. The fixture compiles its strict TypeScript entry point separately and uses the vendored renderer. It casts rays through both nominal train envelopes and boarding lanes, then checks the entrance landings. Inspect `.local/captures/metro-stations/` for both track views, both platform directions, and each exit at 15 and 60 camera updates per second. The camera travels for one simulated second before each capture. These views omit trains, rails, and passengers.
