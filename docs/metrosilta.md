# Kalasatama metro viaducts

Local scenery study, 14 December 2026. A northern city uses the two dedicated approaches. A line 12 build keeps the original crossing model. The new structures add no playable route, walking deck, traffic or timetable.

## Evidence and estimates

Using the [northern extract](north.md), the compiler works in local x east, z south metres from EPSG:3879 (25497000, 6673000). Heights are N2000. All positions are fitted before the client creates float32 geometry.

- [BBBike Helsinki](ground.md), © OpenStreetMap contributors, ODbL 1.0. The PBF cached 13 December has SHA-256 `46686832838e0abf876d372330a4d1f7749d6ccb5930363a22b33e2009f67b09`. Northern osm/features.jsonl has SHA-256 `4c73bfb8dee37650ed2b30a6abda07d8c868b70f7970e26864666b60c85b7639`.
- [City of Helsinki, Urban Environment Division, City Survey Services and registers via Helsinki Region Infoshare](helsinki-sources.md), CC BY 4.0, northern cache assembled 14 December. YLRE normalized/streets.geojson has SHA-256 `4026571b8ddf6caef40017bc1582edc804f44b084ba8873552a608122b3347b1`. The 1 m raw/terrain.tif has SHA-256 `435f803bf361a3e695fa83e7e7de3982ee1618fc194f1d1083b541ac44bfacca`. The [existing terrain stack](ground.md) also uses National Land Survey of Finland elevations under CC BY 4.0. Keep attribution and database licence obligations with derived data.

| Side | Outline | Bridge tracks | Open approach tracks | Tunnel ties |
| --- | --- | --- | --- | --- |
| Sörnäinen | w1069674561 | w18382714, w18382716 | w18380572, w15454691 | w122595259, w35744552 |
| Kulosaari | w731943690 | w18382894, w35467086 | w17549805, w35467087 | w17438067, w35467088 |

The paired curves use the mapped axes and their common abutment stations. A clamped tangent at each [REDI seam](redi.md) makes the 19.5 m slabs coincide. Track centres sit at local v −15.95 and −12.10. The running rails are 1.52 m apart, at +12.20 m on both station joints, with ballast at +12.06 and slab top at +11.91. REDI keeps its rails and slab. Thin sleeper faces complete the bare apron east of u=21. Both [Bryga roof spans](secondary.md) stay separate.

Western columns follow the projected centres of s64665, s64666, s615257, s615259, s615261, s615269 and s615267. Four further stations use the gravel dividers s344372, s344320, s344319 and s344318. The s344319 column sits south of cycle path s344300. Nine eastern supports are estimates, leaving the two sidewalks, carriageway, detached ramp and central water span open. Concrete profiles, fittings, portal finishes and vertical curves are visual estimates. The split western tracks rise from +3.03 and +7.28 to +9.52 at the common bearing. The east side crests at +13.07 and descends to +3.97. Dark recessed returns close the model at the mapped tunnel entrances.

Dry ground is lowered below the west bridge only west of u=−53 and north of v=−5. The lower street meets Junatie at +4 m. The metro edge stays north of v=−7.3 from u=292. The compiler reserves the closed cuts and column footprints, leaves the underpasses open and excludes trees from the rail envelope. The eastern bank loses the generic crossing ridge, retaining the existing water mask.

## Checks and limitations

Run `npm run build`, `npm run typecheck`, `node --test tests/metrosilta.test.mjs tests/redi.test.mjs` and `.venv/bin/python -m pytest -q tests/test_metrosilta.py tests/test_secondary.py`. The geometry checks use a local northern city and matching source cache. The partial build measured a maximum 0.751 m plan deviation from the mapped axes at 0.5 m sampling, under 4% longitudinal grade, and over 0.40 m of railhead clearance above the terrain sampled across each ballast strip. The street tests sample both packed ground and rendered surfaces. They provide scene checks only.

Review on a cloudy summer afternoon at 13.5 h, 1024 × 640, quality 2. Use world x, y, z and vertical field of view in degrees.

| View | Eye | Aim | FOV |
| --- | --- | --- | --- |
| West seam | 1650, 15, −1980 | 1670, 12, −1975 | 57 |
| East seam | 1990, 18, −1908 | 1947, 12, −1912 | 57 |
| Sörnäisten rantatie | 1363, 5.3, −2111 | 1375, 8, −2075 | 62 |
| Capellan puistotie approach | 1994, 5.6, −1926 | 1981, 10, −1903 | 59 |
| West portal | 1172, 9, −2143 | 1147, 8, −2144 | 50 |
| Water span | 2145, 5, −1921 | 2118, 11, −1869 | 56 |
| East portal | 2634, 6, −1807 | 2663, 6, −1811 | 48 |

Cab checks use 13-0 at 1275 and 1290 m, 13-1 at 4620 and 4695 m. Passenger windows use 1320 and 4570 m respectively. The 15 and 60 Hz frame steps check static views, without measuring sustained frame rates. Only 17 tiles were rebuilt. From above the western cut the verge is still faceted, and paving stretches along the abutment shoulders. The portal backs and the distant eastern bank remain simplified.
