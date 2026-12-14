# Tram speed evidence • 14 December 2026

Local study for 12, with directed audits of 13 and 11. The simulation uses the evidenced limits, with no added roadside signs. Acceptance requires a traceable source, correct track and travel direction, preserved lower restrictions, and a check of every trip in the cached week.

## Evidence and decisions

* **Posted or measured** — No independently verified line-specific R board position or measured train speed series was recovered. The local PBF scan for R1–R4 traffic signs and railway speed signals returned only nodes [253917436](https://www.openstreetmap.org/node/253917436), [4053300195](https://www.openstreetmap.org/node/4053300195) and [4053300196](https://www.openstreetmap.org/node/4053300196). These use T codes and share no nodes with any of the six walks. The search misses untagged and separately mapped objects with other keys. It cannot establish the absence of signs in the field.
* **Published operating peak** — [Helsinki's Kruunusillat FAQ](https://kruunusillat.hel.fi/hanketietoa/usein-kysytyt-kysymykset/) gives 60 km/h on Kruunuvuorensilta and a corridor average of 22. The two one-way bridge tracks [576084801](https://www.openstreetmap.org/way/576084801/history) and [1024835263](https://www.openstreetmap.org/way/1024835263/history) both acquired 60 in [the same July 2026 edit](https://www.openstreetmap.org/changeset/185924418). Use 60 only as an upper bound within those mapped spans. The endpoints approximate coverage and do not locate signs. This changes zero samples today. Never promote a lower existing limit to 60.
* **Possible or design** — [Kaupunkiliikenne's trial notice](https://kaupunkiliikenne.fi/uutisartikkelit/raitiotien-koeajot-alkavat-kruunuvuorensillalla/) describes 70 km/h for testing and mostly 30–50 in practice. Neither defines an operating restriction. [HSL's English service description](https://www.hsl.fi/en/hsl/kruunusillat) estimates about 20 minutes for Yliskylä–Hakaniemi, a shorter journey than the complete 12. Keep the actual [GTFS week](hsl.md) for running charts.
* **Street plans** — The [2016 Kruunuvuori traffic plan](https://www.hel.fi/static/public/hela/Kaupunkisuunnittelulautakunta/Suomi/Paatos/2016/Ksv_2016-04-19_Kslk_13_Pk/9514478F-1E93-4609-A9D2-A7FDB04D3C24/Kruunuvuoren_liikennesuunnitelma_.html) anticipates mostly 30 km/h in its motor traffic discussion. [Kaupunkiliikenne §2.5](https://kaupunkiliikenne.fi/2-5-raitiotien-nopeus-ja-nakematarkastelut/) ties the tram limit to the street in mixed traffic. No verified lane-by-lane correspondence and effective road restriction pair was established. No road limits enter this study.
* **Mapped only** — A 10 and 55 on [1354190253](https://www.openstreetmap.org/way/1354190253/history) and [1315670053](https://www.openstreetmap.org/way/1315670053/history) date to [January 2025](https://www.openstreetmap.org/changeset/161749362), before [Laajasalo testing](https://www.hsl.fi/hsl/uutiset/uutinen/2025/08/raitiovaunujen-koeajot-alkavat-laajasalossa). The [June 2024 edit](https://www.openstreetmap.org/changeset/152453111) including [1290636998](https://www.openstreetmap.org/way/1290636998/history) on 13 mentions several sources including observations, without identifying which individual limits were read from signs. Keep these values diagnostic. The pre-existing line 12 speed table, terminal override and running chart curvature model remain estimates.

## What a Finnish tram board looks like

[Traficom 59914/03.04.03.00/2026, attachment 17](https://www.finlex.fi/api/media/authority-regulation/1152713/media/Liite%2017%20Merkkiryhm%C3%A4%20R.pdf?typeDiscriminator=traficom-transport-rail) was inspected visually. PDF SHA-256 `487c689e812b99bdb45eb2362a834c93b84892836e1cbb275e1b85af780eac79`. These are drawing dimensions, not site measurements.

| PDF page | Function | Appearance and dimensions in mm |
| --- | --- | --- |
| 12, R1_40 | Advance warning of a reduction | Inverted yellow triangle, side 420, white 20 border, black 4 height 150 |
| 24–25, R2_35 and R2_40 | Reduction begins | Yellow 300 × 400 rectangle, white 15 border. At 35 the black 3 is 200 high with a raised 100 high 5. At 40 the single 4 is 300 high. |
| 31, R3 | Restriction ends | Reflective white 300 × 400 rectangle with black E height 300 |
| 38, R4_40 | Increase | Reflective white 300 × 400 rectangle, black 15 border and black 4 height 300 |

Do not place a board at every OSM way split. Future observations need dated imagery or an operator record identifying the face, approach, side, effective boundary and release. A warning does not start a speed restriction. No reference artwork is bundled.

## Offline audit

Use [the matched rail cache](rails.md) and the existing city files. © OpenStreetMap contributors, [ODbL](https://www.openstreetmap.org/copyright). HSL GTFS CC BY 4.0. Keep raw research and generated reports local.

```sh
.venv/bin/python -m compiler.speeds > .local/speed-report.json
.venv/bin/python sources/speeds/signs.py
.venv/bin/python -m pytest -q tests/test_speeds.py
node sources/speeds/timing.mjs < .local/speed-report.json
node --test tests/{core,headways,duties}.test.mjs
```

The [review](../sources/speeds/review.json) pins the PBF, HSL shapes, network, walks and routes. Re-review on source changes. The first three common inputs match the source identities for the line 13 and 11 alignment work (PBF, HSL lines and matched routes). Each incoming walk edge identifies its way. Project shared transition nodes onto the smoothed EPSG:3879 route after local conversion, rejecting offsets above 0.5 m and non-increasing transitions. This assumes the pinned walks have no ambiguous repeated transition visits. Intervals are half-open in travel metres before extensions. Use station minus lead even on the return where the shared grade chain runs backwards.

| Route | Matched metres | Simple mapped speed metres | Reviewed peak span in metres |
| --- | ---: | ---: | --- |
| 12-0 | 7593.1 | 6146.3 | 3519.1–4628.8 |
| 12-1 | 7556.1 | 6045.9 | 2930.7–4092.7 |
| 13-0 | 5871.5 | 4155.7 | none |
| 13-1 | 5891.7 | 4194.1 | none |
| 11-0 | 9377.8 | 7102.9 | 1447.9–2610.0 |
| 11-1 | 9526.8 | 7270.6 | 6800.1–7909.9 |

The separate patch was dry-run against surfaces and exercised in a temporary module using the real OSM tails and a flat height fixture. All 7,697 and 7,606 speed samples matched the city. The timetable comparison used the existing baked grades and curves, including RunningChart's lateral acceleration cap. For the week of 14 December, all 823 outbound and 868 inbound bound runs remained identical. Imposing every lower mapped value instead raised the chart minimum from 953.95 to 1101.12 seconds outbound and from 937.46 to 1033.80 seconds inbound. Terminal arrival shifted later on 823 and 454 runs respectively, by up to 56.27 and 48.11 seconds. These are simulation results. They cannot validate signage or measured service performance.
