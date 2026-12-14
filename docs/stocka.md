# Stockmann, Helsinki centre

Local implementation and WebGL review, 14 December 2026. The line 2 and 3 request covers the department store, its street displays and entrances, the meeting clock and the view from both sides of the tram. The later Christmas window and gathering are reserved for a separate change after the surrounding streets improve. This work has no main-branch or public release status.

## Integration

- Import `createStocka` and `replacedIds` from [the TypeScript entry point](../src/landmarks/stocka/index.ts) via `../landmarks/stocka/index.js` in the view. Include `...replacedIds` in the common landmark replacement set for close buildings, generic shop decoration and distant geometry. Ignore the emitted `/web/landmarks/stocka/` in Git.
- Add the returned `group` to the landmark layer at identity. Pass `update(ctx.night, ctx.clock)` each frame, in Helsinki simulation seconds. The four clock faces share one 32-vertex buffer for their hands. A time jump or reversal is supported. Remove the group and call `dispose()` on teardown.
- Keep the ordinary city walls and ground. No extra collision provider is required. The shop is closed to interior exploration. The covered pavement at the main doors remains open on both sides. A reasonable distance check for the parent layer is centred on x,z (−216,162), allowing for the skyline chimney.
- Run `npm run build`, `npm run typecheck` and `node --test tests/stocka.test.mjs`. All passed in the scratch copy. The two ground tests use four optional city cells and skip without them. The 25,113 triangles use three single-material meshes in the colour pass. The opaque shell also casts shadows. No textures, DOM, font downloads or new light sources are required.

## Site and field references

City of Helsinki, [3D city model](https://kartta.hel.fi/3d/) and [municipal acquisition notes](helsinki-sources.md), and HSL [service shapes](hsl.md), CC BY 4.0. The municipal building register identifies Mannerheimintie 1, RATU 312, VTJ 1030367460, BID_7f0175c2-6ea2-4ae0-95e8-98151cb612f3, 1930. Replace only **b739700**. The adjoining southern wing b881414, RATU 313, keeps its own shell.

[Survey offsets](../src/landmarks/stocka/site.ts) are metres east and north from EPSG:3879 (25496700, 6672800). The game uses x = E − 25497000, z = 6673000 − N and y = N2000. The frontage follows the polygon and compiled LoD2 wall at the west bevel. The stepped main portal is regularised to a recessed chord. Pavement heights follow the compiled terrain at the street edge, approximately 4.4–7.0 m. LoD2 triangles 34730–34975 give the 28.5 m cornice, 33.7 m attic, 42.7 m roof deck, 48.7 m lantern ridge and 60.501 m chimney. The model rounds the last height to 60.5 m.

- [Yle, meeting clock](https://yle.fi/a/74-20074736) and [the store's lit canopy](https://www.lindexgroup.com/en/2025/11/25/stockmann-joins-the-un-orange-days-campaign/) informed the suspended case, grille and bronze drums. The model puts its clock centre at (−232.346,8.310,127.144).
- [Yle, façade](https://yle.fi/a/3-12043017/64-3-63978), [Jürgen Reichmann, Mannerheimintie](https://www.juergen-reichmann.de/europa/finnland/helsinki/) and [MTV, entrance](https://www.mtvuutiset.fi/artikkeli/stockmannin-maankuulu-kello-havisi-katukuvasta-tassa-syy/8879388) informed the glazing, copper folds, vertical lights, canopy proportion and upper bays. All lettering is original geometric line work. No reference images or commercial graphic marks are bundled.

SHA-256 of local measurements, relative to `.local/sources/`

| Input | SHA-256 |
| --- | --- |
| etela/helsinki/normalized/buildings.geojson | `1326c4c50564577173641e10afaad533c379391e284960cb20a5276d98d495ae` |
| etela/helsinki/normalized/buildings_lod2.npz | `ebb5a7c058da8e7e87e312a2627dccdee18aeea88206b59515dbf529c7025ce5` |
| etela/helsinki/normalized/streets.geojson | `a8321f913ec6cdc9ddedf11d21ae9e706984f1ffa208a3370b3e49b71e56c1a4` |
| etela/helsinki/raw/terrain.tif | `bd38becfac00f7e9c9ddb2318e0cf4f594d057bd9bd4d156a34729506ba4a0ac` |
| rails/routes.json | `8f9ed4f6c2ff77c900baa1cb97093737a78149b469592a23dafaaa72c625cbbe` |

## Jouluikkuna

[Stockmann](https://www.stockmann.com/kategoria/joulu?tag=6tile) and the [Helsinki event listing](https://www.stadissa.fi/tapahtumat/102658/stockmannin-jouluikkuna-avautuu) place the window on Aleksanterinkatu at Keskuskatu. Use the first Aleksi bay west of that corner, separate from the clock. The exported `jouluikkuna` gives the following local mount, fitted to the model. The real display's precise span is an estimate.

- Glazing centre (−183.0674, 6.5326, 125.0738), outward normal (−0.04563, 0, −0.99896), viewer's right (−0.99896, 0, 0.04563), up (0,1,0). Clear width 4.242 m, height 3.435 m, sill at 4.815 m. E 25496816.933, N 6672874.926.
- The ordinary display is baked into the static batches in [shops.ts](../src/landmarks/stocka/shops.ts). For the future event, substitute the interior of bay 0 of wall 1 at creation, retaining the sill and frame. The back is 0.87 m behind the glazing. A shallow insert can cover the props 0.08–0.15 m behind the glazing. The centre mullion sits 0.016 m behind the plane.
- Spectators can stand at centre + 1.8 × normal, x,z (−183.150,123.276), height 4.339 m. The 15 samples at outward distances 1.2, 1.8 and 2.4 m, offset −2 through +2 m along the window in metre steps, all land on unblocked setts or granite. Query surface height for each person. Keep a passing lane and recheck moving walkers before adding a gathering.

## Checks and limitations

The projected union of all triangles, including canopy and clock, clears municipal carriageways 56661, 56662, 57100 and 470878 by 4.79, 5.33, 4.41 and 3.25 m respectively. Distances to supplied tram centrelines in order 2-0, 2-1, 3-0, 3-1 are 7.84, 4.82, 20.65 and 23.78 m. These are static horizontal gaps. The [Node checks](../tests/stocka.test.mjs) cover gear ratios, direction, time seeks, resource release, pedestrian-height vertices, the six frontages, approach to the closed doors and spectator points. Compiled collision holds pedestrians back from the recessed portal by up to about 1.3 m plus walker radius. The tests retain that boundary.

The scratch copy of the eleven city contains the actual Stockmann block and municipal walls. Its compiled routes cover 11, 12 and 13. The ignored `.local/stocka/qa/stocka.py` fixture uses local HSL 2/3 shapes within 205 m of (25496760,6672850), samples city ground + 0.04 m and places the game X54 sections and driver or side seat with `cameraInCar`. Look direction is aimed at the landmark. Timetable service, final track heights, Valmet sightlines and moving traffic still need integration checks. No city bake, physical phone test or performance run.

Chromium 160 WebGL 2, Apple M1 Max ANGLE Metal. Clear summer, quality 2 at 1280 × 780 with shadows and optics, reflections off. Also checked quality 0 at 860 × 490 and scale 0.82 without shadows or optics for 3-1 cab, 2-0 seat and the eastern shop window. Cameras are game x,y,z and vertical field of view.

| View | Eye | Aim | Degrees | Local hour |
| --- | --- | --- | --- | --- |
| Square | −238,6.51,112 | −232,14.4,129 | 62 | 15 |
| Clock | −235.9,6.36,124.4 | −231.7,8.2,129 | 65 | 15 |
| Night entrance | −226,6.13,119.7 | −232,10.1,129 | 58 | 0.75 |
| Window | −179.8,5.92,119 | −184,6.4,125 | 54 | 21.88 |
| West | −291,7.8,127 | −259,17.4,151 | 62 | 17 |
| Roof | −284,50,59 | −218,23,160 | 46 | 14 |
| 2-0 cab | −175.54,5.93,114.35 | −214,8,128 | 66 | 16 |
| 2-1 cab | −286.38,8.59,151.03 | −253,9,142 | 66 | 22.7 |
| 3-0 cab | −249.16,9.36,217.12 | −258,12,168 | 66 | 17 |
| 3-1 cab | −305.63,9.17,146.90 | −259,13,157 | 66 | 15 |
| 2-0 seat | −230.59,6.25,118.05 | −232,9.3,129 | 70 | 22.8 |
| 2-1 seat | −240.30,6.46,124.96 | −232,9.8,129 | 70 | 14 |
| 3-0 seat | −281.13,8.78,172.64 | −267,14,155 | 70 | 17.4 |
| 3-1 seat | −282.06,9.06,176.73 | −256,15,168 | 70 | 0.9 |

The visual review caught a vertical sign extending into a doorway, obscured side doors and display details crossing compiled wall clearance. Adjusted all three and reran the views. The line 3 tree row briefly conceals the store from some seats. The upper glass uses painted highlights and emission. Shop props and side door positions are stylised. Small canopy lines can alias at reduced resolution, and the lights do not illuminate the surrounding street.
