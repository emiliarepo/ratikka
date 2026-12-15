# Ruoholahti to Hakaniemi

Run from the root with the [central import's pinned archives, licences and line 15 tiles](metro-sources.md). The default command still builds Kamppi to Helsingin yliopisto. The second command includes both control stations. Neither changes the city.

```sh
.venv/bin/python -m compiler.metro
.venv/bin/python -m compiler.metro --extended
.venv/bin/python -m pytest -q tests/test_metro.py tests/test_metro_extension.py
```

| Private artifact | SHA-256 on the verified build |
| --- | --- |
| `.local/metro/metro.rc` | `a88a8c96a5b7c830f58cd53aeb941936c79e9103fff8675438a8f39f9e520f14` |
| `.local/metro-five/metro.rc` | `8ec6f2047d46a87a87108c605c9403f5e4c989bf1b8c937c03b9c58cdbc34268` |

## Through service

The version 1 contract, HSL stop IDs, direction numbering and M300 dimensions remain as [documented for the centre](metro-sources.md). The [compiler selection](../compiler/metro.py) extends the [central source list](../sources/metro/central.json). Direction 0 starts the modeled portion at Ruoholahti / Gräsviken (1000101, 1201601 H0015) and leaves Hakaniemi / Hagnäs (1000105, 1111601 H0023) eastbound. Direction 1 calls at 1111602 H0022 then, after the three central stops, 1201602 H0014.

All 3,838 active M1 and M2 trips for 14–20 December 2026 serve the five consecutive stops, 1,919 each way. The compiler checks for calls beyond both ends, regular pickup and drop-off and consecutive control IDs. No trips skipped or truncated within the section. The tests compare each trip, destination and central timestamp with the three-stop build. The minimum same-direction headway is two minutes.

The packed timetable preserves the original one-minute and two-minute intervals. Short intervals leave 48 seconds for movement after a 12-second stop. That is insufficient for some outer legs. The simulator fits a speed-limited run with 1.2 m/s² acceleration and braking, rounding the minimum running time up to a whole second. It works outwards from the middle station, preserving all three central times. Departure boards, the journey planner and actual train use the same fitted times.

| Simulated departure | Trips | Change from HSL |
| --- | ---: | ---: |
| Hakaniemi eastbound | 661 | 16 s later |
| Hakaniemi westbound | 1,213 | 15 s earlier |
| Ruoholahti westbound | 503 | 36 s later |

These are game timings. They leave every same-direction headway at least two minutes apart. The three-station edition needs no changes. The [service checks](../tooling/tests/metro-service.test.mts) compare all departures with the packed feed. Set `METRO_FILE=.local/metro-five/metro.rc` or `METRO_FILE=.local/metro/metro.rc` when running the tests to select the edition.

## Track checks

The same four M1/M2 relations include eastbound tunnel way 384381070 before Ruoholahti and westbound 373890219 after it. Both carry 80 km/h. The original 70 km/h ways continue beyond Hakaniemi. Every selected way is tagged subway and tunnel, and the compiler checks node continuity, platform order and source length beyond the smoothing window. Map limits remain estimates.

| Measure | East | West |
| --- | --- | --- |
| Travel intervals in metres | 1183.833, 472.771, 608.201, 918.545 | 903.446, 569.618, 493.187, 1158.750 |
| Metres before first / after last train centre | 353.28 / 352.05 | 351.68 / 352.40 |
| Minimum sampled radius | 205.73 m | 235.66 m |
| Maximum absolute grade | 2.994% | 2.829% |
| Limit in km/h at distance in metres | 80 at 0, 60 at 249.809 and 430.193, 70 at 1469.702 | 70 at 0, 60 at 2385.167, 80 at 3556.991 |

Opposing tracks stay at least 13.34 m apart. At all 3,864 samples the nearest city height vertex lies over 20 m above rail top. This measures scene terrain, including water areas. Geological cover and tunnel cross-sections remain unknown. Between the original end stops plus 60 m each side, matching by distance from the first shared call gives under 1 mm of 3D rail displacement. Central deck coordinates differ by at most 0.8 mm. Extending the smoothing window and joining the old level tails to grades changed those tails by up to 0.271 m horizontally and 1.335 m vertically.

The estimated Ruoholahti deck at −22 m uses the [reported 26 m depth](https://en.wikipedia.org/wiki/Ruoholahti_metro_station) and street heights near 4 m. The [Finnish Tramway Society](https://www.raitio.org/metro/helsinki/perustietoja/) gives about −21 m for Hakaniemi. These estimates lack surveyed N2000 references. Cubic grades connect the level berths. The simplified profile omits the [operator's reported 28 m low point under Pitkäsilta](https://kaupunkiliikenne.fi/en/transport/by-metro/metro-tracks-and-depot/).

Ruoholahti's mapped platform ways are closed outlines. The 124 m usable deck follows the mapped rails, leaving 4.47–5.48 m between the modeled corners and those outlines. This discrepancy remains unresolved. Only this station allows up to 5.5 m. Hakaniemi uses 135 m of the mapped 148 m lines, with corners within 0.14 m and minimum width 9.985 m. The full check covers 240 jambs across ten berths, requiring level boarding within 1 mm and a 70–90 mm horizontal gap to the left island.

## Street transfers

Each selected entrance uses a mapped subway entrance, a city metre vertex within 3 m with four clear neighbours, and an estimated landing inside the island. Ruoholahti shares a bank without a mapped level. Hakaniemi uses the two mapped platform flights. D's landing moves inward to maintain the four-metre margin. Other exits, intermediate corridors and accessibility remain unverified.

| Exit | OSM node / conveying way | City x, y, z in metres | Tile |
| --- | --- | --- | --- |
| Ruoholahti A | 2399857026 / 35744435 | −1769, 3.73, 746 | −10_3 |
| Ruoholahti B | 4734044267 / 35744435 | −1765, 3.85, 753 | −10_3 |
| Hakaniemi A | 189412266 / 18377770 | 194, 5.62, −1272 | 1_−7 |
| Hakaniemi D | 189415882 / 18377407 | 238, 2.82, −1059 | 1_−6 |

Additional city tile SHA-256 values at verification

```text
a9b0978c55dea51bf764a03011fe9c7ffe26fb1621f8b86890603499ae452365  -10_3.rc
98e4246646d16d7232897b5e47c916b86ab1e01a0b9aad6fde549f5a0d6c5aac  1_-7.rc
1deb271d41d689ab3e229bb2bc6742539b73a841b8295d720fe66dcc5d65c0f2  1_-6.rc
```
