# Kulosaari to Herttoniemi clearance audit

Keep the [eight-stop pack](metro-kulosaari.md). Both mapped tracks cross solid floors in the packed city. The available sections do not establish rail heights or the shape of the openings. No ninth pack or runtime change was made.

Run these commands with the northern city and [pinned Helsinki extract](../sources/metro/central.json). The [audit](../qa/metro_herttoniemi.py) checks M1 and M2 in both directions. Way and node IDs come from © OpenStreetMap contributors, ODbL. See [city sources](sources.md) for the terrain and building data.

```sh
.venv/bin/python -m qa.metro_herttoniemi
.venv/bin/python -m pytest -q tests/test_metro_herttoniemi.py
```

The report gives local x, z and packed N2000 terrain height in metres. All distances increase eastward, including on the westbound track. Each bridge and tunnel starts at zero on its own way. E and W below refer to train direction.

## Station and portals

Tunnels w5231883 and w35696438 measure 326.73 and 320.84 m. Their western mouths have ground at +8.72 and +8.23 m. The earlier estimate near +7 m fits the approach better. Ten metres west the values are +6.55 and +6.61 m. At the eastern mouths ground is +8.20 and +7.33 m, falling to +6.76 and +6.66 m ten metres beyond. Suunnittelijankatu's cycleway w766698505 crosses about 5.6 m inside both eastern mouths near +12 m. Preserve the pavement overhead.

The audit intersects each centreline with the union of horizontal triangles at each building's packed base. These are continuous slabs in the model. The last column subtracts only the M300's 3.70 m body height. It leaves zero room for a roof or construction tolerance.

| Building | E interval (m) | W interval (m) | Base (m) | Highest rail below slab (m) |
| --- | ---: | ---: | ---: | ---: |
| b740114, Hertta | 0.35 to 52.61 | 0.41 to 52.63 | +6.22 | +2.52 |
| b743328, ticket hall | 145.05 to 188.74 | 144.04 to 187.86 | +5.06 | +1.36 |
| b743764, east end | 272.27 to 297.06 | 270.16 to 292.01 | +5.45 | +1.75 |

Even starting exactly at ground 10 m west would require a descent of about 39% to clear Hertta intact. Do not infer a deep station from these model bases. Obtain the rail profile, portal sections and lower hall slab elevations in N2000. If the surveyed route passes through these solids, reconstruct the actual openings and approach cuts in the compiler. If it runs below them, verify the lining and full swept body against the slabs. Centreline checks cannot clear a train.

The [HKL station guide](https://www.hel.fi/static/hkl/metroasema_opaskartat/herttoniemi.pdf) places ticket halls at level 0 and the platform at −1. The [operator's lift notice](https://kaupunkiliikenne.fi/uutisartikkelit/herttoniemen-metroaseman-lippuhallin-hissi-kayttoon/) confirms the shared A and B hall. Door nodes n418089230 and n418089231 join w35744449. Both C doors, n11665735058 and n11665735059, join w45968761. All four have a clear walking cell within 3 m. Eight mapped paths including lifts n3215374585 and n3215374584 reach the combined H0031 and H0030 island in plan. Keep the two short C connectors w1254942152 and w45968759. The grid alone cannot establish a walkable lower hall or door clearance.

## Bridges

- **Naurissalmi.** Rail ways w17435059 and w35707585 cover 68.57 and 68.36 m within w899621511. [Helsinki's renewal decision](https://paatokset.hel.fi/fi/asia/hel-2026-004958) describes the existing three-span bridge as 57.2 m long. The mapped endpoints cannot locate the bearings to metre precision. Use the existing bridge drawing for abutments and piers before modelling the 2026 service.
- **Kipparlahti.** The deck polygon w1420728415 covers only 2.74 to 58.70 m of w17434669 and 1.52 to 58.33 m of w35707582. The road w30528579 crosses at 20.43 and 17.55 m. The shared walking and cycling path w351524040 crosses at 30.05 and 26.53 m. Driveway w1444113089 also crosses W at 26.69 m. Ground there ranges from +5.56 to +5.80 m. The [operator's reconstruction notice](https://www.sttinfo.fi/tiedote/69911396/kipparlahden-silmukka-suljetaan-liikenteelta-177---237-metrosillan-tyomaan-vuoksi?publisherId=17506758) confirms use by all three modes. Check the rebuilt deck underside and abutment faces against the full road and path widths before placing supports.

Retain the earlier Kalasatama and Kulosaari sections when extending the route. Recheck both directions with the new rail profile, platform edges, jambs and walking paths before enabling service.
