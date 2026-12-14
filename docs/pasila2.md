# Pasila on the southern circuit

Scratch candidate, 14 December 2026. Repair both line 2 support gaps, the station deck collision and the adjacent lower streets. Keep all service grades, rail contacts, existing passages and platforms. Require unchanged network tolerances and travel in both directions above and below each repair. No release or full city build.

## Geometry

* At Kellosilta the upper raster landings reached into the carriageways below. Rail clearance over those steep shoulders left two depressions on 2-0. The renewed s43477 deck continues along the paired walks 6.5 m west and 8 m east, keeping the light well. Its footings stand outside the two roads w79613412 and w80861355. The lower street and pedestrian crossing follow the fitted tram grade. In metre cells centred at (−365.5, −3469.5) and (−362.5, −3455.5) the magnitude of the mean of opposite edge gradients fell from 3.495 and 3.081 to 0.041 m/m each.
* At western Opastinsilta the plan of Opastinsilta 12 (b739658, RATU 3983) includes the elevated connector. After track trimming the remaining generic extrusion sealed the street and both decks. Remove just this overlap before generating walls and meshes. The source-derived clipped footprint changes from 8,896.03 to 8,525.11 m² and remains valid. Preserve the office ID. Extend s640147 to the closed façades, 1.48 m west and 0.35 m east. The lower road stays on the 2-1 grade. The same gradient measure at (−639.5, −3237.5) fell from 3.525 to 0.041 m/m. These are modelled ties. The office interior and onward passage through the building remain unverified.
* The northern side of w155457229 previously used the through tracks' crossfall over the steeper entering w729373321. Between station-frame u = 61 and 73 m, blend the northern paving down toward the entering tangent plane less 45 mm. Carry the eastern joint to u = 82 m and match the pavement shoulders. The compiler samples the same triangle diagonal as the client. Keep the yard bed under the full cycle path w1108024535. Steep terrain at the side of this cut separates two levels. Flattening the whole area would close the tunnel.

No new sources. See [the crossing inventory](ylitys.md), [station frame](pasilansilta.md) and [fitted grades](korkeus.md) for Helsinki CC BY 4.0, © OpenStreetMap contributors ODbL and HSL inputs. The southern normalized buildings.geojson SHA-256 is `1326c4c50564577173641e10afaad533c379391e284960cb20a5276d98d495ae` and buildings_lod2.npz is `ebb5a7c058da8e7e87e312a2627dccdee18aeea88206b59515dbf529c7025ce5`.

## Packed checks

The starting 1,461-cell paths.rc SHA-256 was `da1e70ff5f9021e43b92c29394ef48356ba18f38c595878632941fcba3a7fe8d`. On 2-0, gaps reached 166.993 mm at 6514.094 m and 168.912 mm at 6522.259 m. On 2-1 the top of the slab rose as much as 192.828 mm **above** the rail from 555.760 to 566.425 m at the +559 mm offset.

A targeted replay used the packed route points and centimetre terrain, the changed station terrain relative to the old pass, source walk polygons, local rail clearance, replacement abutment walls and a cut of the packed office. Five terrain grids and the office owner tile changed. The only changed path groups were pasila and crossings. All service polylines, platforms and supports compared equal. A separate run checked the office cut on the normalized source with City.collect_buildings. The replay retained existing secondary rails, materials, occupancy masks and partial extras. Repeat on the host's clean bake to include full precision, regenerated streets, building detail, traffic and storefronts.

The new packed test samples every 50 mm at nine offsets across the track. Positive values mean the rail is above the higher of the terrain and deck triangles. Its local 13–80 mm acceptance interval is stricter than the network's upper bound of 150 mm.

| Track | Station interval (m) | Support gap (mm) |
| --- | --- | --- |
| 2-0 | 6495–6540 | 30.0–41.5 |
| 2-1 | 466–500 | 30.2–39.8 |
| 2-1 | 545–580 | 28.9–55.9 |
| 2-0 | 5947–5975 | 30.5–55.4 |
| 13-0 | 4982–5015 | 22.3–62.1 |
| 13-1 | 961–997 | 30.4–55.6 |
| 11-0 | 8494–8527 | 22.1–60.6 |
| 11-1 | 961–997 | 30.4–55.6 |

Run in a checkout with the ten directed routes and a built client.

```sh
export RATIKKA_LINES=12,13,11,2,3 PYTHONPATH=.
.venv/bin/python -m pytest -q tests/test_pasilansilta.py tests/test_kansi.py
node --test tests/{pasila2,torni,esteri,tripla,vaihto,network}.test.mjs
node qa/network.mjs web/city
```

Five Python and 23 Node tests passed. Ground.move crossed both elevated walks and their lower roads, twelve positions on the east joint, and the lower cycle path at its centre and ±1.4 m, both ways at 3 m/s at 15 and 60 Hz. A separate check traversed the earlier upper approaches and lower sidewalks both ways on w1082290886, w26345620, w24424772 and w24552448. All six Pasilan asema calls reached five door positions each. Only 3-1 at Karjalankatu failed the network gate (turn 0.115988 rad at 2106.994 m). The existing test_ylitys.py fixture expects the six reference tracks as documented in [ylitys](ylitys.md). With all ten selected its line 92 disjointness assertion fails on both the original and modified compiler because the reference set already includes 2 and 3.

## Camera checks

Twenty 1440 × 900 WebGL 2 stills used Chromium on Metal, summer clear at 13:30, 62° field of view. Use the stage scene with the timetable and createTrack rail, stop and wire layers. Vehicle bodies and moving traffic were absent. All 20 returned GL error zero. These were stills. The frequency checks above measure movement.

* Use the packed route point indices below, with the eye 2.4 m above the first and target 1.15 m above the second. For 2-0 use 6495 → 6519, 6544 → 6519 and 5947 → 5970. For 2-1 use 457 → 485, 506 → 483, 537 → 559 and 550 → 566. For 13-0 use 4982 → 5006.
* In each renewed walk's axis frame use (along, left normal, height relative to the first tie) in metres. Add 6.5 to all along values at Kellosilta and 1.48 at western Opastinsilta. Use (5, −4.5, 1.6) → (38, −4.5, 0.2), (33, 4.5, 1.6) → (0, 4.5, 0.2), (3, −10, −4.2) → (32, 0, −3.5) and (36, 9, −4.2) → (12, −5, −3.8).
* In station (u, N2000 height, v) use (76, 24.5, −15) → (68, 24.1, 18), (66, 24.3, 25) → (75, 24.4, −9), (69, 32.2, −1.2) → (80, 30.5, −9) and (87, 31.7, −8) → (68, 31, 0).

The turn and the two underpasses were visibly clear. Material patches remain conspicuous at the station joint. There are steep exposed banks outside the cycle lane and behind the Kellosilta footings. The west side of Opastinsilta still has a bare, apparently suspended building edge over the yard. The upper doors are plain closed façades.
