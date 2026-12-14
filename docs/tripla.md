# Pasila · Böle

Local line 13 and 11 landmark study, 14 December 2026. The bridge entrances, folded glass screen, tram-facing skyline, office wings, lit shopfronts and white forecourt canopies are original batched geometry. No textures, logos, external fonts or runtime data dependencies. The north gallery, arch behind the southern transoms, roof lanterns and retail interiors are interpretations. The [Finnish architectural review](https://www.ark.fi/fi/2020/05/tripla/), [2024 forecourt photograph](https://commons.wikimedia.org/wiki/File:Pasila_railway_station_(Pasila,_Helsinki,_Finland)_Aug_21,_2024.jpg) and [Yle terminal report](https://yle.fi/a/3-11022591) informed the proportions, glass, lighting and canopy forms. Photos remain outside the game.

## Integration

Use `createTripla()` and `replacedIds` from [index.js](../web/landmarks/tripla/index.js). Attach group once, drive update with night in [0,1], remove the group and dispose on unload. Call blocks(x,z,y) with the actual surface height. Keep the compiler's ground and deck queries. Filter the replaced IDs from both the ordinary building pass and generic occupancy, including any distant mesh pass. No deck or platform geometry is included.

- b873086 duplicates the wings of b873087. The latter's +23 m solid base would seal the rail corridor. Replace both. The measured hall roof is +54.8. The model uses a +30.05 underside and +31.94 entrance sills. The two office roofs at +78 are estimated from storeys because the west and east ranges end at +44 in the available mesh.
- Replace b873090 and both b873089 and b873091. Their overlapping podium and tower ranges include walls down into Veturitie. Use the +43.4 terrace roof, +93 and +93.15 tower tops. The western skirt steps down away from the vehicle passage. The arcade sill is +32.3 even where the tracks fall below +30. The terrace needs a separate surface in the compiler.
- Replace b794482, b872768, b794760, b794761 and b874932. The western group fills the omitted podium between the narrow apartment wings and includes the smaller museum volume. Its lower court uses +27.23. Verify the western returns and roof garden after baking.
- Retain b739658 at Opastinsilta. Its connector starts at local u≈78.8 beyond the east wing at 77.3. Retain the separate b881427 high-rise south of the tracks (v≥13.1), b740142 and b877323 west of u=−290, b881780, b876542 and b877281 north of v=−179. The small b875929, b875930, b877937 and b879310 forecourt structures are outside the new façades. Review their heights with furniture after the bake.

## Placement

In RC metres local coordinates (u,v) map to (x,z) = (−700 + c·u + s·v, −3133 − s·u + c·v), where c = cos(0.233), s = sin(0.233). Vertical coordinates are N2000 metres. RC x = E − 25497000 and z = 6673000 − N in EPSG:3879. The wall segments below run west to east. Local dimensions define the exact planes, world endpoints are rounded to millimetres.

| Plane | u range, v | RC start (x,z) | RC end (x,z) |
| --- | --- | --- | --- |
| Hall south | −11.5…59.9, −62 | −725.505, −3190.669 | −656.034, −3207.155 |
| Hall north | −11.5…59.9, −117 | −738.204, −3244.183 | −668.734, −3260.669 |
| West office | −29.1…−11.5, −41 | −737.780, −3166.173 | −720.656, −3170.237 |
| East office | 59.9…77.3, −41 | −651.185, −3186.723 | −634.256, −3190.740 |
| Mall arcade | −143.6…−43, −45.6 | −850.249, −3144.211 | −752.367, −3167.439 |
| Hotel face | −143.6…−43, −41 | −849.186, −3139.735 | −751.305, −3162.964 |
| Lower court | −246…−175, −71 | −955.746, −3145.281 | −886.665, −3161.674 |
| Museum | −208…−188.8, −47 | −913.232, −3130.703 | −894.550, −3135.137 |

The southern mall and station door centres are (−713.016, −3193.047) and (−670.205, −3203.207), each 14 m wide at v=−61.43. Door awnings end at v=−59.62. Fold crests sit at v=−60.62 above +38. The nearest canopy column is at v=−31 with a 4.88 m crown. The crossing and tram platforms remain free for the bridge model.

## Checks and limitations

Run `node --test tests/tripla.test.mjs`. These checks cover resource disposal, finite batches, lighting changes, rail underpass and occupancy at one-metre intervals along the grade control chords on all four walks, including ±2 m offsets. The [survey](pasila.md) lists map and route sources. Helsinki normalized buildings and LoD2 SHA-256 values were `655f216bd79b86f0758ae43b301e1976493d23fbd99bb4a577616fb9c348a533` and `47fc5fa66f2a7cb87ba3eed1ef5987319461730eb41b0333fa434ac5db406772`. The filtered OSM features (© OpenStreetMap contributors, ODbL) were `4c73bfb8dee37650ed2b30a6abda07d8c868b70f7970e26864666b60c85b7639`.

Local Chromium WebGL 2 on ANGLE Metal, Apple M1 Max, drew five landmark calls and 44,266 triangles. Nine isolated fixture views with an approximate sloping ground plane completed without GL errors. Use a 1160 × 660 perspective camera with 64° vertical field, near 0.1 and far 1200. Transform both eye and target through group.localToWorld. For the approach frames advance 10 m/s along u toward the target for five samples ending at the listed eye. The sample steps exercise update cadence, without measuring sustained frame rate.

| View | Local eye (u,y,v) | Target (u,y,v) | Step |
| --- | --- | --- | --- |
| H0664 day | 20.4,33.15,−2.1 | 24,44,−62 | 1/60 s |
| H0665 night | 33.4,33.1,5.4 | 17,45,−62 | 1/20 s |
| 13-0 at 4950 day and night | 62.835,32.95,0.749 | −13,41,−36 | 1/20 s |
| 13-1 at 765 day | −75.605,32.06,2.562 | 24,42,−30 | 1/60 s |
| 13-1 at 828 night | −12.602,33.6,2.95 | 36,39,−32 | 1/20 s |
| Door day | 27,33.65,−40 | 42,39,−62 | 1/60 s |
| Hotel day | −96,31.45,3.8 | −106,45,−41 | 1/20 s |
| North day | 10,35,−189 | 17,45,−115 | 1/60 s |

The office wing and canopies obscure the hall on the early eastbound approach. The roof names read best from the platforms, while the ticket hall legend needs a closer view. The window rhythm and shop silhouettes still repeat. The forecourt and raised hotel terrace need the integrated surface pass to meet the sills. The fixture lacks actual bridge furniture, track wires, tram body, rail platforms and surrounding generic buildings. Verify signed entrances, undercroft clearance, pavement joins and low-angle depth stability again in the northern bake. This is local work only.
