# Olympiaranta, the two levels at M1

The main city uses a two-level forecourt with a lower service road. The cycle strip follows w86573676, w86573674, w86573687 and w26692568 across both deck and terrain. A single buffered line prevents the red strip ending at the material or tile boundary. Crossing bars retain precedence. The inspection camera in game coordinates looks from (591.94, 24.30, 903.17) towards (596, 8.3, 939).

## Integration

Bring over [the compiler](../compiler/olympiaranta.py) and [the focused test](../tests/test_olympiaranta.py). In the southern build's existing five-line branch in compiler/bake.py, immediately after `ylitys.prepare(city)` and before `profiles(city.land)`, add

```python
        from . import olympiaranta
        olympiaranta.prepare(city)
```

Call once. Kansi has already created its block list. The existing surface painter, crossing export, furniture exclusions, wall index and WebGL client consume the result. No new tile fields or renderer are needed. Integrate the separate [Olympia landmark](olympia.md) as documented, including both Ground.surface barrier checks. The upper plane continues under the vestibule and needs that collision on the deck path. Replace only b740267 in the renderer. Preserve the compiler rings, Satamatalo b740364 and boarding links b830995 and b831814. Do not copy the temporary built JS, local fixture, images or bundles into source control.

## Evidence and interpretation

Use the [southern inventory](etela.md), Helsinki open data and © OpenStreetMap contributors. The SHA-256 digests of the etela Helsinki and OSM manifests are `b974530564078c1c37663a6507cf3fb62bc4da6d8d15c0cda9e0c607265fc3fe` and `0d792124ce10fb39310bf9cabc50020f40197356e04c95e5ae17eac3169afad7`. The City of Helsinki 2026 orthophoto in the Olympia references, SHA-256 `f9dffe943f68812ad446893928430b52df0cf935fdda2ec69bdfd10f29499e37`, was used for visual comparison only. No raster is shipped.

The local frame shares the station origin in EPSG:3879, E 25497675.664, N 6672009.572. Subtract 25497000 from easting and subtract northing from 6673000. The southeast unit vector is (18.735, 25.411) normalised in game x,z. Its inland counterpart in game coordinates is (-25.411, 18.735) normalised. The camera tuples below use (southeast u, N2000 y, inland v), all in metres.

- The 1 m DEM combines the level of the passenger road with the grade at the service entrances. A dry, tapered edit restores the slightly falling quay and keeps the bank behind the retaining wall. It excludes water and the first 6 m around every route sample. The separate layer-1 court w327321393 follows w39465623 at its western edge. Ground samples the actual triangles.
- The pickup and return lanes follow w327321390, w327321385, w1585895307 and w31243936, with stalls inside w31243938. Two crossings on w86573683 use the source nodes n3340614834 and n1006156557. The station walk follows w28588837 and w1408527173. The landing by w128397983 descends from roughly 8.66 to 6.28, with 15 visible treads over a continuous walking surface. The cycle route w26692568 passes the flight on the w128397984 terrace.
- The recessed southern wall leaves the lane open under the cantilever. The lower road uses w314694002, w314694003 and w155133647 plus the open ends w155133654 and w128604557. Widths, crossfalls, intermediate heights, linework, stair count, the 0.46 m slab, posts and concealed wall returns are design estimates informed by the DEM, mapped layers, photographs and Olympia planes. They are unsuitable for engineering clearance decisions.

## Checks and limitations

Run from the southern source root with the usual caches available.

```sh
RATIKKA_LINES=12,13,11,2,3 .venv/bin/python -B -m pytest -q tests/test_olympiaranta.py
```

Two tests passed. The small raw municipal window checks source assumptions, water, protected rail samples, exact grade arrays, deck faces and areas, indexed walls, heights along the service lane, doors, stair endpoints and path coverage. Existing raw retaining steps outside the core remain in the taper. No new dry grid steps above 1 m were introduced there.

The following measurements are from a separate local game fixture. The input paths.rc SHA-256 was `d15d3b673a3c11e2a896827374101722d920b8e56e9e5fe1a283e57a9a39d870`. It had the ten paths for lines 12, 13, 11, 2 and 3. Comparing decoded records after removing the three appended crossings gave exact equality, including every route point, stop, platform, support, contact network, contact and turn.

| Check | Observed |
| --- | --- |
| Changed dry lattice | 21,038 vertices across 3_4, 3_5 and 4_5. Adjacent jumps over 1 m fell from 728 to zero. Largest difference fell from 3.16 m to 0.94 m. |
| H0435 and H0434 arms | 14.045 / 14.045 m and 14.349 / 14.351 m. Widths 3.10 and 2.32 m. |
| Nearest approach | 7.700 m from rail centre to deck, 14.258 m to new wall collision. |
| Walking | 90,734 Ground.move samples at 1.65 m/s, both directions, 15 and 60 Hz over 20 mapped ways clipped to the local window. All passed, including the flight and both service entrances. Seven negative probes stopped at the doorway, support, railing or wall. |
| Road | Transverse slopes over 3 m peaked at 0.9% and 1.2% on pickup and return. Ehrenströmintie reached 5.8%. Over 1.2 m the west and east cycle approaches peaked at 2.8% and 3.3%. The stair measured 0.3% across, with 8.1% at the landing where a sample straddles the flight. |
| Joints | Up to 0.021 m over a 0.1 m sample on the main pedestrian crossing, 0.035 m on the cycle entry and 0.045 m on the stair. A 0.17 m ground scan found no terrain protruding through the three meshes. |
| Underpass | Centreline to nearest new blocker at least 3.023 m. Minimum sampled clearance to the slab underside 3.357 m at the southern end. No claim of tall vehicle access. |

The separate quay service way w1109235195 intersects the retained boarding corridor around u 74.4–74.9, v −38. Six blocked samples at 0.1 m spacing were identical before and after. The last part of w327321397 deliberately ends inside the closed entrance. The east terrace and upper court have different heights beside their dividing guard. Selecting the highest surface at that common edge is unsuitable for measuring a joint on the lower level.

## Repeat the game comparison

The scratch harness reads an APFS copy of the southern initial city plus the adjacent 4_5 tile, 181 indexed cells total. It applies the compiler to an assembled window of packed heights. It appends walls, repaints only local masks, reconstructs changed material links, retains the original contact and bevel channels and excludes covered props and zebras. A production run must regenerate those channels, furniture, shadows, traffic and distant terrain normally. Do not use this fixture as a published city. Within this scratch directory only, with the local Olympia-enabled client in place, run

```sh
export RATIKKA_LINES=12,13,11,2,3
cp -c .local/base/paths.rc web/city/
cp -c .local/base/tiles/{2_4,2_5,3_4,3_5,4_5}.rc web/city/tiles/
PYTHONPATH=qa:. .venv/bin/python -B .local/render.py before
PYTHONPATH=. .venv/bin/python -B .local/checks.py save
node .local/move.mjs
node .local/audit.mjs
node .local/contact.mjs
PYTHONPATH=qa:. .venv/bin/python -B .local/render.py after
```

The two sets of 23 frames use the real WebGL client on Chromium 160 with ANGLE Metal on M1 Max, 1152 × 720, quality 2, clear autumn at 15:00. The same Olympia model is active in both sets. The X54 cab and passenger cameras used four frames at 15 Hz. On 2-0 set s to 9, cab yaw −0.93, seat 11 yaw −1.31251. On 3-0 set s to 67, cab yaw 1.13010, seat 5 yaw −1.70945. Yaws in radians. The northbound cab mainly sees Satamatalo. The rail passenger, western pavement and southern exit shots are more revealing.

| Camera | Eye | Aim | FOV |
| --- | --- | --- | --- |
| west | −93, 9.70, 31.7 | −56, 9.10, 16 | 57° |
| walk | 32, 10.22, 23 | 40, 11.44, 2 | 48° |
| quay | 40, 4.04, −43 | 40, 5.60, −30 | 62° |
| stairs | 103, 7.89, −7.3 | 94, 8, −5.7 | 64° |
| exit | 112, 3.93, −26 | 91, 4, −6 | 60° |
| bike | 73, 9.80, 20.8 | 104, 6.10, −4 | 57° |
| tunnel | 32, 3.98, 8.6 | 70, 3.96, 8.2 | 56° |

The western cliff now reads as a railed deck and the lower windows and doors are visible. The south exit has a clear opening and the red cycle lane stays on its own level. The concrete returns are still plain, the crossing bars read as pale pavers, and the empty parking area looks sparse. The steep hillside across Ehrenströmintie lies outside the intervention. Check the transition to the adjacent quay and regenerated material edges again after integrating the full bake.
