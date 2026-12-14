# Lines 2 and 3 through Olympiaterminaali

Local horizontal compiler, 14 December 2026. No city bake, public service change or approved vertical alignment. Run `python -m pytest -q tests/test_kierros.py` with the local rails, HSL and etelä caches.

## Matched service

The HSL week beginning 2026-12-14 has four full patterns. Line 2 runs around Messukeskus in the matched shapes. At the southern end the tracks continue directly into the other line on each side of the street. All four turns keep the same driving end. The feed has no block IDs, so the geometry establishes possible through moves. Pairing individual cars is a simulation choice.

| Key | Shape | Published calls | Trips | First marker, m | Final physical marker, m | Next |
|---|---|---:|---:|---|---|---|
| 2-0 | 1002_20260831_1 | 18 | 709 | H0435 58.105 | H0614 6714.965 | 2-1 |
| 2-1 | 1002_20260831_2 | 17 | 704 | H0614 59.906 | H0434 6322.259 | 3-0 |
| 3-0 | 1003_20260828_1 | 26 | 710 | H0434 60.104 | H0132 8722.689 | 3-1 |
| 3-1 | 1003_20260828_2 | 25 | 701 | H0132 57.623 | H0435 8572.332 | 2-0 |

The 83 short workings in HSL schedule variants start partway along these lines. They comprise eight 2-0~1 from H0107, 34 2-1~1 from H0108 and 41 3-1~1 from H0702. Exclude them from the full charts.

**Kuusitie** ends passenger service on 3-0 at H0137, station 8570.462. An additional 152.227 m of driving reaches H0132. Between the clipped shape ends the compiler fits 151.25 m of one-way OSM rail, following ways 544583190, 544583189, 18383480, 327000231, 327000304, 327000283 and 327000240. Shared nodes in order are 3337095163, 313911690, 1018212632, 257123567, 3337095161 and 3337095160. The loop stays within a 0.45 m Hausdorff guard. Only 3-0 gets a 27th marker and `connector: true`.

## Stationing and handoff

The compiler borrows 65 m of the preceding leg and 45 m of the next. Both copies project the HSL coordinate onto the extended rail. Use **first** for the departure position. **lead** marks the matched shape origin, 4.896–7.377 m farther along. All markers have at least 57.623 m of rail behind and 49.896 m ahead, enough for a centred 34 m car. H0639 and H0640 also coincide on the two services within 1 mm.

The raw cuts must meet within 1 mm and agree within 3° over one metre. Comparing the resampled routes every 0.25 m across ±30 m, the worst horizontal disagreement was under 0.5 mm and the worst four-metre chord bearing difference under 0.005°. Regression limits are 20 mm and 0.5°. These measure agreement between copies of the track, not survey accuracy.

The etelä OSM platform outlines give the following projected extents relative to the HSL marker. Each marker is beside the mapped platform. Positions are provisional for door placement.

| Code | Platform way | Behind, m | Ahead, m |
|---|---:|---:|---:|
| H0435 | 28588838 | 22.75 | 7.18 |
| H0434 | 28588839 | 18.13 | 12.17 |
| H0614 | 37700354 | 26.62 | 12.73 |
| H0137 | 28549556 | 21.45 | 12.71 |
| H0132 | 710877423 | 29.93 | 11.35 |

Check the Valmet door coordinates against usable edges before assigning boarding corrections. Both southern platforms are shorter than 34 m. Apply any correction identically to arrival and departure.

## Northbound integration boundary

Call `routes = kierros.routes(service)` with the routes mapping from the matched rails cache. The result holds ungraded `Alignment` objects in circuit order. Keep the existing 12/13/11 grading pass separate. The northbound pair builder assumes Pasila and same-line turns. After supplying reviewed profiles, run the equivalent of `north.flat_join` for each directed pair in `kierros.turns({})`, preserve reviewed speed limits across `finish()`, and export each alignment by key. Extend the existing ops table with `kierros.turns(table)`. The northbound `routesFrom`, `dutyRoutes` and `DutyTable` then use the connector flag to keep 26 published times and drive through to the next berth. A flat local fixture accepted all 2,824 full trips and matched positions and tangents across ±17 m after the controller handoff. This checked the interface only.

## Grade evidence still required

The southern audit covers every original sample on mapped street surfaces. Its ground minima reach zero on both line 3 paths. Ground samples alone cannot place a deck. Reuse line 12 on Pitkäsilta (28590356 outbound and 23952341 inbound). Tie Pasilansilta to 13-1 for 2-0 (16070100, 742895885) and 13-0 for 2-1 (1208830165, 729312014). Check the extra 729373321 approach independently. Register deck ranges on the new paths. Obtain N2000 street controls on the detached approaches, waterfront, Messukeskus, Kuusitie loop and grade-separated crossings. Recheck shared heights, derivatives, limits, platform sides and clearances before driving. Extend the northbound city bounds west and south before baking.

Inputs under `.local/sources` are HSL lines and schedule, matched rails routes, diagnostics, network and tracks, and etelä audit and OSM features. The audit pins the matched routes SHA-256 to `8f9ed4f6c2ff77c900baa1cb97093737a78149b469592a23dafaaa72c625cbbe`. The rail diagnostics identify the original OSM and HSL hashes. The southern city extract is a separate OSM snapshot.

## Through service in the expanded city · 14 December

At Olympiaterminaali a single physical tram changes its line number. Where the incoming end and its paired outgoing start are the only two route positions sharing a stop code, they reserve one visit. Keep the final approach on its running chart and use the excess time at the platform. Preserve clearance from the previous vehicle and the minimum dwell. A third route using the berth still requires the shared approach queue.

For the Monday 17:32 passenger selection, the calculated Eteläranta to Olympia run falls from 252 to 77 seconds, followed by about 215 seconds at H0434 before departure as line 3 at 18:04. From Kaivopuisto the last leg of line 3 falls from 327 to 60 seconds, followed by about 307 seconds at H0435 before the 18:18 departure as line 2. Times are simulation estimates rounded to seconds.

Run `node qa/road-ride.mjs web/city 2-1` for the default journey from Messukeskus past Havis Amanda to Eteläranta, or append `--full` for the terminal. The old crossing index sampled too sparsely to protect the nose and tail through the bend. The same waiting car blocked the tram around 5,596 m and 5,621 m. The revised index keeps each point on tight bends and increases the crossing reservation there. The 30-second fallback is unchanged.
