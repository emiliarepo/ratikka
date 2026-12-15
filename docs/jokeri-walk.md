# Line 15 pedestrian exits

Local work in progress, 15 December 2026. The requested check runs from the outer door landing down each ramp to mapped footways and shared paths. A movement success alone cannot establish pedestrian access. Keep the two Huopalahti approaches open for review until a continuous path avoids the lining and reaches the correct level.

## Replay

Run from the root with the offline client built and the expanded city in web/city. Recreate the geometry report for each pack. The corridor command writes JSON even when separate clearance checks fail. Inspect its findings before continuing.

```sh
npm ci --offline
.venv/bin/python -m unittest tests.test_jokeri_walk
node qa/corridor_review.mjs web/city 15-0 15-1 >.local/corridor.json
.venv/bin/python qa/jokeri_walk.py .local/corridor.json >.local/links.json
.venv/bin/python qa/jokeri_exit_views.py .local/links.json .local/views >.local/views.jsonl
```

The audit samples the nearest four ways per use within 65 m of each ramp exit. It also follows up to two separated approaches to a shared vertex and continues three metres along the shared path. Exact coordinate matches in the extract approximate OSM node identity. Different levels, private access, steps, bridges and tunnels are excluded as targets. Missing segregation stays unknown. The source combines older and newer extracts with different tag coverage.

Each trial uses stepWalker at 15 and 60 Hz. The trace is checked against packed tunnel walls with a 0.32 m radius and 1.8 m height. A candidate still needs visual inspection for unmapped obstacles, crossing safety, lane side and continuity. Straight segments can cut corners or miss an indirect route. A shared endpoint alone cannot establish the use of every intermediate asphalt segment.

The WebGL replay starts on a verified door landing with its level supplied, then advances the actual walking session. It compares fixed eye, aim and field of view at the landing and target in summer at noon. Check the logged actual endpoint and blocked flag separately from the fixed target image. This does not test spawning from the map, opening the doors or using stairs.

## Local evidence

The initial 32-direction pack matches the paths hash in [the station review](jokeri-stops.md). The expanded OSM features SHA-256 is `58ff6637c5f8ea2c9719399c2360f754ed3114940aa7b73ae2d7d15a20c5d885`. The BBBike Helsinki PBF SHA-256 is `46686832838e0abf876d372330a4d1f7749d6ccb5930363a22b33e2009f67b09`. The seven live walks reached their targets at both rates with matching views.

- H0745 to w345608047 and H0744 to w1006092772 end on pavement and granite. Both pass through the wall of w1302561872. The striped wall extends beside the platform and a grey structure fills most of the H0745 return view. The H0744 target faces the platform beside a tall panel. The ground-level footways do not establish a doorway. The source also has tunnel footways and steps on other levels. Cutting an opening or raising the floor here would assume a connection that has yet to be verified.
- E0765 follows w708499768 or w708499767 to w98280230. Both approaches have designated pedestrian access and separated lanes. The shared path begins at the junction. The two walks measure 39.1–39.8 m including the ramp and roadway asphalt. The first approach was replayed in WebGL and the return view shows a zebra crossing. The pedestrian side of the separation remains unresolved.
- E0770 and E0771 reach w693001079 at opposite ramp ends. E0774 and E0775 reach w718856423 and w718856418. These ways explicitly designate foot access with segregation set to no. The selected walks used platform and asphalt cycleway throughout. Grass alongside the platform lies outside those walks. No widening or additional pavement is supported by this evidence.

Across 68 calls and 136 ramp ends, the initial audit tested 1,160 routes at both rates. Of those, 36 failed to reach the target at one or both rates, 27 crossed walls, 403 need lane checks and 601 need surface checks. The remaining 93 candidates cover 49 ramp ends. These counts describe the bounded search. The other 87 ends have no confirmed result from this test.

## Local wall collision replay, 15 December 2026

The renderer draws each packed crossing wall as a vertical panel. Ground used to check tile footprints and deck rims only. The new walking index reads the same panels on crossings with a lining. It leaves omitted spans open and checks the selected walking height against the panel base and sloping top. No tram geometry, stair elevations or city files changed.

After generating links.json above, run these checks on the initial pack.

```sh
node --test tests/tunnel-walk.test.mjs tests/walls.test.mjs
.venv/bin/python qa/jokeri_tunnels.py .local/links.json
```

All 496 Patterimäki and 480 Huopalahti panel midpoints blocked. At 15 and 60 Hz the four mouth probes passed, both sides of each bore stopped a lower crossing and the corresponding upper walks remained on the deck. A separate synthetic two-metre stair gap admits a running player in either direction. The central controls include Aleksanterinkatu 36b and Ympyrätalo.

Of 1,160 exit trials, 63 now stop and no successful trace crosses a panel. The same 93 candidates remain. The seven matched WebGL replays above now stop at H0745 and H0744 only. Both fixed landing views show continuous striped panels. The H0745 target camera is still obscured by a grey structure. It is a fixed comparison view beyond the wall, not where the player ended.

All four Huopalahti ramp ends reached a mouth by following the inside of the lining. H0744 reached w732517215 and H0745 reached w873441252 and w941763251 around the ends. Reverse runs returned to the platforms. Both platforms reached the interior vertices of the mapped w140593846 crossing. These are geometric probes. They include setts and tracks and do not establish a continuous designated walkway or safe track crossing.

The pack has no side opening at the mapped stairs. The centreline of w1006092771 intersects the inner face near local (−2983.47, −5387.03). The w25423951 and w1069833801 approaches cross the inner face before steps w84722929 and w84722930, which also intersect the outer panels. A mapped stair line alone does not supply the missing concourse, clear width, landing heights or roof opening. Direct stair access remains unresolved. Recheck these approaches after fitting the station structure and lower footways together.

## Two rail stairways on the local station replay

The previous results describe the initial pack. On a private copy of that pack, apply the following update **before** the corridor and walk commands above. It rewrites only the crossing inventory in paths.rc and tile -16_-29. Keep both files together. The normal bake needs a call to `compiler.jokeri_station.fit_tile(paths, tile_file)` before writing paths.rc if the line 15 tile was built. This private change leaves the host untouched.

```sh
.venv/bin/python -m compiler.jokeri_station web/city
```

After regenerating the walk report, run the focused CPU and headless WebGL checks.

```sh
.venv/bin/python -m unittest tests.test_jokeri_walk tests.test_jokeri_station
node --test tests/tunnel-walk.test.mjs
.venv/bin/python qa/jokeri_tunnels.py .local/links.json
.venv/bin/python qa/jokeri_station.py .local/links.json >.local/station.json
.venv/bin/python qa/jokeri_exit_views.py --all .local/station.json .local/station-views
```

[VR](https://www.vr.fi/rautatieasemat-ja-reitit/huopalahti) identifies the Eliel Saarisen tie entrance. [HSL’s 2020 diagram](https://www.hsl.fi/sites/default/files/uploads/huopalahti_700x1000_022020.pdf) predates the tram. The local geometry uses the saved OSM extract above and [Helsinki street and terrain data](helsinki-sources.md).

| Tram landing | Lower approach | Uphill OSM steps | YLRE footprint | Upper footway | Fitted floor to landing, N2000 m |
| --- | --- | --- | --- | --- | --- |
| H0744 end 1 | w25423951 | w84722929 | s86664 | w852607650 | 16.96 to 22.54 |
| H0745 end 0 | w264787015 and w1069833801 | w84722930 | s86663 | w852607649 | 17.02 to 22.48 |

The municipal rectangles cover only the lower portions. Their short edges give a width of about 2.90 m. The 1 m terrain raster samples the upper surface even near the bottom of the flights. The model uses the packed passage floor below and the survey at the uphill endpoint. Each flight has 34 estimated equal steps. The retaining walls, handrails and overhead mounting of lamp n13704007180 are design estimates. A freestanding pole at that node pierced the second flight in the first render.

Both lower approaches crossed solid panels before the update. Each opening now passes through both faces and has closed sides. The runs emerge beyond the slab edge. The roof mesh, rail geometry and contact inventory stay unchanged. Of the 255 changed metre-grid vertices, the nearest to the mapped lower road and light rail was 5.61 m away. The nearest to a mapped mainline centreline was 3.33 m away. These distances describe the modified vertices, not a survey of train envelopes. The two shorter flights w1006092771 and w890933910 remain under the fitted cap. Their mapped tops do not meet the compiled street heights. Keep the lining there until the cap boundary, adjoining outdoor levels and wall returns can be fitted together. The existing mouth routes remain available.

Both stair walks reached setts around 22.51 m at 15 and 60 Hz. Both reverse CPU runs returned to platforms. The walks include track material. On H0745 the trial turns inside the last part of the crossing because the mapped end is beyond the fitted lining. The H0745 starting camera can also see inside a tram. These probes establish movement from selected door landings to daylight. They do not establish safe lane selection, a full train transfer, lift access or a walk along the upper railway. The two unrelated straight wall probes still stop. All 490 Huopalahti and 496 Patterimäki panel midpoints blocked. The full exit report retained 63 blocked and 93 candidate rows out of 1,160. Both line 12 corridor checks passed. The line 15 report was byte-identical to the initial report, including the Keilaniemi and Itäkeskus terminal terrain findings. Offscreen cab samples covered both directions of both lines at both rates.

At Linnoitustie the ends of w1198251664 and w1198251666 share coordinates with both crossings. They follow the E0764 and E0765 platform polygons and have layer −1. They do not establish a separate pavement beyond the stops. The four walks via w708499767 or w708499768 reached w98280230 in WebGL at both rates and returned in the CPU check. The south crossing has a marked crossing node n25220152. The separated routes give no pedestrian side, and the rendered asphalt lacks a clear dividing mark. Keep the lane check open. No new paving was added.
