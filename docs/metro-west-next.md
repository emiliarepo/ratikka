# West Metro expansion prep

The existing deployment and the default ten-station `--metro` build are unchanged. The options below are rail-only preview packs, not release settings or station-model approvals. Do not copy them into the deployed city before the street-to-platform and visual gates pass. Tapiola remains the next target after the two additional western stations.

## Run locally

Use the expanded city and the pinned inputs in [metro-sources.md](metro-sources.md). The optional builder and the audit do not overwrite the installed pack:

```sh
.venv/bin/python -m compiler.metro --west koivusaari
.venv/bin/python -m compiler.metro --west keilaniemi
.venv/bin/python -m compiler.metro --west aalto
.venv/bin/python -m qa.metro_tapiola
.venv/bin/python -m pytest -q tests/test_metro_further_west.py
npm run build
node --test tests/metro-further-west.test.mjs
```

All ten prior station IDs, trip IDs and original timetable timestamps remain unchanged when adding western calls. The old ten-stop pack remains byte-identical to its archived SHA-256 `b65439346ef02b6a25dea874063e8db73be4dc296565225b9de0f9e4d9a9b7e1`. Existing stops' track distances should change by one shared offset eastbound and not at all westbound; preserve the saved timetable hold, parked position and next stop across Continue. Scheduled post-fit minimum same-direction headway in both private prototypes is 120 s. A rail-only full-week replay (station obstacles required at the existing stops but not the unbuilt western stops) covered 480 Ride and 512 Drive cases in 11 stations; 528 Ride and 560 Drive cases in 12 stations. It checked 3,838 scheduled trips per pack and at least 91.38 m spacing for the delayed stress case (88.22 m train). Terrain tiles exist along both tracks except the already known submerged cell `-15_3`. All six new raw entrance anchors are open in the archived tile ground mask. The regular scene and street-approach validation still fails until the models and routes are built.

| Station (west to east) | HSL parent | Eastbound / westbound | OSM platforms | Platform level approximation |
| --- | --- | --- | --- | --- |
| Tapiola / Hagalund | 2000103 | 2211601/E0005 · 2211602/E0006 | 559493968 · 474426739 | −30 m |
| Aalto-yliopisto / Aalto-universitetet | 2000102 | 2222603/E0003 · 2222604/E0004 | 559493967 · 489547965 | −20 m |
| Keilaniemi / Kägeludden | 2000101 | 2222601/E0001 · 2222602/E0002 | 559493966 · 489569091 | −20 m |

The station owner [publishes approximate depth below sea level](https://www.lansimetro.fi/uutiset/kuinka-syvalla-ollaan/). These numbers are references, not surveyed N2000 rail heights. Use the existing M300 floor rise of 1.1 m from railhead. [Helsinki's 2010 geotechnical section, Figure 2.4](https://www.hel.fi/static/kv/Geo/Julkaisut/julkaisu94.pdf#page=19), cross-checked against the better-resolved [2011 reprint, pages 8–9](https://vuorimiesyhdistys.fi/wp-content/uploads/2019/09/Materia_2011-3.pdf#page=10), supports an approximate low point of −39 m between Keilaniemi and Koivusaari and −25 m between Aalto and Keilaniemi; do not make Aalto–Keilaniemi flat merely because the platform elevations match. Both directions use the same leg-relative height profile. Railhead samples are verified for grade and train/platform alignment, not verified against a construction survey. [Espoo's public 3D service](https://www.espoo.fi/fi/rajapintapalvelut) explicitly excludes underground infrastructure.

Source geometry is © OpenStreetMap contributors (ODbL); trip data is © HSL (CC BY 4.0). The simulator uses OSM axes for placement, HSL GTFS for stops and times and operator material as a reference. Reference imagery/maps do not ship.

## Station walk and visual review

- [Keilaniemi](https://www.lansimetro.fi/asemat/keilaniemi/) has A/B as the south/north buildings and F/G as underpass entries to the respective sides. A/F must share the southern lower approach and B/G the northern one, not four arbitrary stairs. Reconcile upper/lower flights on the linked HSL map and visually compare the metallic platform and tubular ceiling installation.
- [Aalto](https://www.lansimetro.fi/asemat/aalto-yliopisto/) has A at A Bloc and the campus and B at Tietotie 4; don't turn surrounding unlabelled doors into new exits. Compare the long rust-red folded surfaces, tilted glazing at A and the two separated upper landing compositions. Match the HSL map and the operator's street/platform references before recording the shots.
- [Tapiola's HSL map](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/tapiola_865x1180_12082024.pdf) has levels 2 / 1 / 0 / −1 / L / M. L is a long gallery above the island connecting the ticket-hall ends. West routes reach AINOA/Heikintori and bus bays 1–7; east routes reach G/H, Itätuulenkuja/Omnia and bays 10–11. B is level 2 from Sammonsilta, not an ordinary ground-level exit. C/D share the northern AINOA approach; the street plan also names F above the southwest platform route. Keep A–I and distinguish operator exit names from mapped entrances; never supply an unmodelled portal as a gameplay shortcut. Compare with [operator images](https://www.lansimetro.fi/asemat/tapiola/), the integrated lighting and acoustic domes and the artwork position.
- Development platforms and discrete staging landings prove only rail/geometry compatibility. They don't replace walkable halls, the actual escalator/lift route, mall/bus-terminal levels, or calibrated surface thresholds. Confirm with desktop, touch and dark runs, including outbound and inbound quick entry, traversal, transfer and re-entry.

## What is holding Tapiola

[Länsimetro’s first-phase as-built summary](https://www.lansimetro.fi/tietoa-meista/historia/nain-ykkosvaihe-rakentui/) gives a nominal 90 m island length and 12–16 m widths, with the Tapiola station view by APRT. The HKL/HSL cutaways independently confirm an island. The two mapped split platform polygons are only around 80 m long and their ends do not fit the M300 berth. The reproducible audit fits straight tracks within 0.17 m through plausible 90 m berths based on the joined polygon’s longitudinal location, but nominal door edges lie 8.09–8.17 m and 5.06–5.08 m beyond the mapped east and west polygons. A 90 m rail-constrained island measures 16.21–16.54 m wide, close to but not within the nominal operator dimensions. This is a useful candidate, not an as-built correction. The bedrock/ground QA samples only terrain height: the candidate has roof cover of at least 32.29 m at the berth under the approximate floor level. No surveyed clearance, cavern volume, basement cut or landing is inferred.

Confirm placement and spans from as-built sections or independent geometric references, then test the full car width, curvature, roof and all 24 direction-side M300 doors against actual edges plus the lifts/flights. A 90 m usable span gives about ±5 m to open the full bank of doors, not the generic ±12 m stop tolerance. The private runtime constrains the 90 m berth to keep every jamb on the platform; do not widen the platform to hide an error.

Per-trip HSL access, exact pinned service week:

| Service | Calls at Tapiola |
| --- | --- |
| M1 east | 976 through |
| M1 west | 1043 through |
| M2 east | 876 first-stop pick-up only; 67 through from farther west |
| M2 west | 876 last-stop drop-off only |

Show HSL destination separately from the simulator's playable endpoint. An M1 westbound train continues towards Kivenlahti in the feed, even when the game ends the ride at Tapiola. Source M2 first/last calls are not through calls; keep the real eastbound exceptions. The feed has no block ID, so do not equate any outbound departure with a specific inbound physical vehicle.

Neither M2 route relation has the west beyond-platform main-line ways; M1 tails use ways 207528201 and 559401421. The reversal pocket is separate from the through alignment: westbound junction n3932104725 → spur w390061012 → n3932104734 → continue farther west on w390061013 towards dead end n3932104736 before reversing; the eastbound return goes via n3932104717 onto w207528201. Furthest mapped extent is around local x=−8557 m, outside the rendered city. The compiled HRI terrain raster covers the 350 m ordinary through leads; NLS elevation raster L4131H also covers the longer mapped siding. Reacquire timing and verify rail height separately. Main-line switch centres are roughly 377 m and 380 m from the berth centres; at least another 44.11 m is needed to clear either one with the whole M300, before any safety margin. The current generic 350 m tails and independent directional timetables are not a physical turnback. A later model must reserve the spur and both merges, keep closed doors during the non-passenger move, allow the M1 through trains and simulate held/stalled approaches without overlap, teleporting passengers or deadlock. No real-world signals are asserted.

## Deferred eastern path

[Herttoniemi clearance audit](metro-herttoniemi.md) remains open. City of Helsinki's [2009 proposal sections](https://www.hel.fi/hel2/ksv/liitteet/2009_kaavakuvat/herttoniemi_keskus_viitesuunnitelma.pdf#page=19) help analyse why the solid building models conflict, but they describe a proposal and are not an as-built N2000 rail reference. Preserve traffic and landings at Naurissalmi/Kipparlahti and derive the correct building openings or underpasses rather than raising stations or farming out a cosmetic overlap.

