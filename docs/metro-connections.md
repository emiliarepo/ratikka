# Metro entrance routes

The [connection registry](../sources/metro/connections.json) traces 18 entrances to eight stations and three more to Lauttasaari and Koivusaari. Both Kalasatama doors reach both platforms. This gives 20 routes in the Kulosaari pack and 23 in the western candidate.

## Reproduce the geometry

Use the [pinned BBBike Helsinki extract](metro-sources.md) from 12 December 2026, © OpenStreetMap contributors, ODbL 1.0. The helper checks its SHA-256 against [central.json](../sources/metro/central.json). The registry records selected OSM way and node IDs. The source inventory describes attribution and database distribution.

```sh
.venv/bin/python -m compiler.metro_connections web/city/metro.rc > .local/connections.json
.venv/bin/python -m compiler.metro_connections .local/metro-koivusaari/metro.rc > .local/connections-west.json
.venv/bin/python -m pytest -q tests/test_metro_connections.py
```

The second command requires the western candidate. Tests skip absent packs or source data. The helper reads the pack without changing it.

## Read the route

Index the registry by HSL station ID and then by `entranceId:deck`. Each pair gives a way ID and the node where the walk leaves it. Start at the entrance node. Follow only the indicated part of each way. This keeps intermediate turns and distinguishes paths with two common endpoints.

The [helper](../compiler/metro_connections.py) returns a JSON array in pack order.

| Field | Meaning |
| --- | --- |
| `stationId`, `entranceId`, `deck` | Use deck 0 for shared islands. At Kalasatama match the direction index in `platforms` and `landings`. |
| `street`, `landing` | Packed world coordinates in metres, ordered x, y, z. Use the [checked street offsets](metro-entrances.md) at the street end. |
| `segments` | Street to deck. Each `way` has world x, z `points` and raw OSM `tags`. The source direction of incline and conveying is opposite the walk when `reversed` is true. |
| `entranceTags`, `endNode`, `endTags` | Selected tags at the start of the route and the node ID and tags at the end of each segment. |
| `axis` | Last flight in reverse walk order, deck toward hall. Coordinates use [stationFrame](../src/metro/stations/frame.ts) x, z extended beyond the deck. Keep all four vertices on returning stairs. |
| `localLanding`, `edgeDistance` | Packed landing in the same frame and shortest horizontal distance in metres to the platform outline, including the ends. |

The projection uses EPSG:3879 with x east of 25497000 and z south of 6673000. OSM levels give floor order. Only the pack supplies endpoint heights. Estimate intermediate heights and flat turning spaces. Keep the packed landing when the mapped flight ends beyond the fitted deck. The remaining distance needs a walkable connector.

## Bank selection and gaps

Distances below use the ten-station pack. The gap measures the horizontal distance between the last mapped point and the compiled landing.

| Station | Platform flight ways | Fit and source limits |
| --- | --- | --- |
| Koivusaari | 489577771 | The run is 40.9 m. The street is 30.34 m above the deck. Allow for a 5.2 m deck gap. The way has no incline tag. |
| Lauttasaari | 489587024 and 489587018 | Separate ends. A turns after 489587032 on level −1. B begins in a level −1 corridor. Deck gaps are 19.9 and 16.8 m. |
| Ruoholahti | 35744435 | A and B meet on 35744451. The shared 59 m flight reaches the landing. Its level is missing. |
| Kamppi | 28931420 and 28931418 | Opposite ends. D has 33.4 m of run for 25.16 m of height. A 30° design would need about 43.6 m. Extend the approach or split the rise. |
| Rautatientori | 1113147176 and 1113147178 | Parallel lanes 1.09 m apart share a bank. Both map uphill. Downhill way 18378805 is adjacent. Kompassitaso is area 18379563. The helper bends each estimated path 3 m toward its centre and checks containment. I uses the pedestrian passage to 23648432. |
| Helsingin yliopisto | 35744433 | Both approaches join corridor 323451511. A uses half-level flight 18378384. The main flight lacks levels and ends 17 m before the landing. |
| Hakaniemi | 18377770 and 18377407 | A turns across level −2 after 1580250911. D uses stairs 18377027. The extract marks 18377285, 182700341 and 18377407 as construction. D needs a 10.8 m connector. |
| Sörnäinen | 35744430 | All five meet on 462782333. Allow 4 m at the deck. A and C have mapped street flights. B changes floors at elevator node 1110692340. D and E start at level −1 with outward stairs 27177187 and 139225470. Estimate the three walkable street transitions. |
| Kalasatama | 1362863891 and 1362863895 | Both doors share corridor 1362863883. Stairs 1362863888 and 1362863893 lead to level 1. Each upper stair returns to its own level 2 door. The pack leaves 2.475 and 2.46 m to the nearest deck edge. Preserve separate paths above the shared hall. |
| Kulosaari | 59161240 | The uphill flight has 11.1 m of horizontal run. Bridge the 11.7 m gap at deck height. The landing has 3.32 m to either side. |

The extract leaves exposure unspecified on Lauttasaari A way 489587033, Rautatientori I ways 1012132320 and 1012132318, and Kalasatama stairs 1362863888. Check street cuts there. Indoor or tunnel tags elsewhere do not establish headroom. Deck edge distances exclude rail vehicles, supports, fixtures and the walker's radius. The traces alone cannot prove collision clearance or continuous movement.
