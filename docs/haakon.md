# Haakoninlahdenpuisto on line 11

14 December 2026 · Line 11 from Koirasaaret to Hopealaakso.

## Scope and integration

This pass covers the approach from Koirasaaret, H0879 and H0878, Haakoninlahdenkatu and the uphill works. It starts at 11-0 station 330 m (z = 553 m). The grade tapers over 12 m at the boundary. The last approach to station 850 m remains on the shared Hopealaakso grade from z = 155 m. The grade also protects the line 12 rail margin. The pass reads the final rail heights and platform geometry. It never writes route samples, stop sides or street axes.

Call `haakon.prepare(city)` once immediately after `koirasaaret.grade(city)`, before rail protection, supports, vegetation and street compilation. Call `haakon.attach(raw,space.city)` after constructing each tile's raw dictionary. Its optional rows store kind, stable ID, two local x/y/z endpoints and a kind-specific dimension or variant. Structural obstacles use the existing `walls` polygons with a one-metre halo. Entrance details stay on the existing LoD2 building walls. No second collision system or new path format is needed.

Register `createHaakon()` with the decoration kits and build [the TypeScript module](../src/haakon/index.ts) with the shared typed mesh builder. It uses a single opaque batch per populated cell at each of the two closest levels. It omits detail at longer range. The existing residential renderer supplies the upper balconies on Turumankatu.

## Evidence and judgement

[North acquisition](north.md) supplies the [hashed inputs](../sources/haakon/manifest.tsv). The compiler uses EPSG:3879 and N2000, with local x east from 25,497,000 and z south from 6,673,000. Recheck the municipal geometry and OSM IDs if those hashes change.

- © Helsingin kaupunki, kaupunkimittauspalvelut. The street plan 30094/1, cross-sections, Kantakartta and April 2026 orthophoto are in the [Koirasaaret inventory](../sources/koirasaaret/manifest.tsv). The reference images remain local. The [corridor survey](koirasaaret.md) sets the divided section, 1.5 m cycle lanes and nominal 3 m pavements. The cycle strip shifts into the margin at tight thresholds. The 2021 terrain predates excavation. The side-street levels, uphill cut and stone coping approximate the visible landform and tie into existing road and rail levels.
- The city YLRE inventory supplies built paths, including s656699, shrubs including s656828 and the southern playground surfaces. The building register and LoD2 planes anchor the frontage spans for b877000, b877256, b874933, b874073, b874075 and b881926. The windows, canopies and balcony layouts are interpretations. The colours and gates on the fenced sites are illustrative.
- © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. The north extract supplies road and park axes, including w1223773005, w1444339068 and w1069537188. The platform guards follow w1455132666 and w1455132667, checked against the island backs. The works use w1444339048, w1444339054 and w1445357736. The four central shrub beds follow w1446891975/6/8/9.
- Helsinki describes [phased park construction, meadows and shade structures](https://www.hel.fi/fi/uutiset/haakoninlahdenpuiston-rakentaminen-kruunuvuorenrannassa-alkaa) and [the Helmi building work](https://www.hel.fi/fi/uutiset/kruunuvuorenrannan-monitoimitalo-helmi-nousi-harjakorkeuteen-nain-rakentaminen-etenee). The scene combines established paths, planting and active work areas. Furniture, additional trees, planting density, service gates and short gravel links are inferred. The temporary layout has no surveyed date.

## Repeat the checks

Use a built six-route north city. The live Node check skips when line 11 is absent.

```sh
npm run build
npm run typecheck
.venv/bin/python -m pytest -q tests/test_haakon.py tests/test_koirasaaret.py
node --test tests/haakon.test.mjs
.venv/bin/python qa/haakon.py
.venv/bin/python qa/haakon.py --low approach return park ledge
```

The scratch bake rebuilt 19_1, 19_2 and columns 20 through 22 in rows 0 through 2. Compared with the six-route input, the combined gzip delta was +55,142 bytes. Height and material samples outside the window were unchanged. The shared per-cell random vegetation generator can redistribute incidental ground cover across the cell boundary of the work area. No hand-placed features extend into the neighbouring section. No horizon, service, path network or global map was regenerated.

The rail safety report found zero gaps or sea-at-grade samples on either line 11 direction. Maximum dry separation was 0.073 m outbound and 0.075 m inbound. The game probe follows both exits of H0878 and four full walks from H0879 through the park, playground and both uphill pavements in steps of at most 10 cm. It checks every obstacle midpoint, rejects blocked steps and checks that the walks avoid unclassified ground and planting.

The four populated cells contained 215 detail spans, 187 with separate collision. Combined mesh counts were 32,824 near triangles, 15,624 simplified and zero distant. The 960 × 600 Metal WebGL 2 review used an Apple M1 Max with simulated 1/15 s frame steps. The return cab at 11-1 station 8930 reported 364 calls and 1,686,944 triangles at quality 2, and 200 calls and 906,360 triangles at quality 0. Those are single-frame, whole-scene renderer counters and depend on streaming order. Whole-line timing remains with integration.

The near views show both ramps, the apartment thresholds, work fences and the stone edge below the wooded slope. Repeated glazing is still apparent on foot. The cut behind the fence is sparsely furnished, and small flower and shrub clusters depend on streaming and detail level. Recheck the shared junction, passing traffic and the far skyline after a full bake.
