# Boarding on the 2/3 circuit

Local horizontal fit, 14 December 2026. The [compiler table](../compiler/kolmonen.py)
covers 87 physical visits, including the Kuusitie connector, at 81 distinct
boarding points. All use the right side (+1) of a forward-moving, single-ended
tram. This measurement report covers the horizontal fit. See [integration results](progress.md) for the graded build.

## Shared positions

Stations in metres include the 65 m lead on each [circuit leg](kierros.md).
Apply `kolmonen.correct` **once** to the clipped HSL projection on the extended
rail. Preserve the source lateral offset. Use `PLATFORMS` before generic ring
fitting or a default length. Recompute the 3-0 loop mask after corrections if
applying them after Alignment construction. The corrected connector runs from
8564.862 at H0137 to 8714.189 at H0132. It adds no passenger call.

| Code | Circuit station | Second visit or other routes | Shift from HSL, m |
|---|---|---|---:|
| H0435 | 3-1 8565.382 | 2-0 51.155 | −6.95 |
| H0614 | 2-0 6707.915 | 2-1 52.856 | −7.05 |
| H0434 | 2-1 6318.509 | 3-0 56.354 | −3.75 |
| H0132 | 3-0 8714.189 | 3-1 49.123 | −8.50 |
| H0640 | 2-0 4807.274 | 3-1 1594.593 | 0 |
| H0639 | 2-1 1811.602 | 3-0 7114.679 | 0 |
| H0629 | 2-0 5583.714 | 11-1, 13-1 | 0 |
| H0665 | 2-0 5918.091 | 11-1, 13-1 | 0 |
| H0619 | 2-0 6365.491 | 11-1, 13-1 | −4.87 |
| H0664 | 2-1 607.668 | 11-0, 13-0 | 0 |
| H0303 | 3-0 3332.677 | 12-0 | −2.00 |
| H0305 | 3-0 3551.338 | 12-0 | −1.50 |
| H0306 | 3-1 5076.266 | 12-1 | −12.40 |

Pasila reuses [laiturit](laiturit.md) directly. For a combined build, opt in to
`kolmonen.shared_12` on line 12 and select these same three measured edges
even if 12 is processed first. The default 12-only overrides remain unchanged.
In particular, H0306's old marker has a crossing only 10.23 m ahead. The
combined projection agrees within 12 mm between routes. H0301/H0302 and
H0251/H0252 are distinct from line 12's boarding points.

## How to read the table

Project EPSG:3879 vertices locally onto the running path around the HSL
coordinate. Each row gives the OSM way, a Helsinki YLRE source_id, usable
rear and front limits relative to that projection and model width in metres.
Zero denotes missing evidence in that column. Closed outlines give span and
area/span width. For open ways use the municipal pedestrian strip between
road edges, checking normal sections every 2 m. Keep a narrower boarding
band on broad pavements. The compiler regenerates the edge 1.35 m right of
rail centre. Neither source has survey precision relative to that alignment.

- At Aleksanterinkatu and adjacent stops H0401–H0406 use the lengths of
  the distinct 0.8 m kerb strips plus pavement behind them for a 2.5 m band.
  H0259 uses the 34.3 m municipal island. H0254, H0814 and H0816 use a
  provisional 30 m of continuous pavement around the stop, constrained by
  crossings. H0816's HSL coordinate lies 0.5 m left of centre. OSM node
  n313999952 lies 3.2 m right and 8.1 m back. Stop 15 m back to clear the
  crossing 2.08 m ahead of HSL.
- H0436/H0437 use short Kaivopuisto edges and adjoining pavement parts
  460644/41186. H0438 and H0441 include less than a metre at each end
  from continuous pavement 460641/460636. H0813 uses YLRE 468402 and
  H0636 uses 45504 where the OSM ways are shorter than the door span.
  H0110, H0132 and H0278 lack a matching pedestrian strip at the marker.
  Their widths are estimates from the open way's offset. H0109 also has
  a substantial lateral disagreement. Recheck all four against newer plans.
- Trim conflicting ends at H0630, H0278, H0430 and H0443. Keep the existing
  compiler trim at H0619 (0.50 m in the fixture). Prefer 20 m of platform
  either way on long islands. Centre shorter stops and balance the outer
  door margins below 27 m. The fitted MLNRV II uses 6.4 m truck chords,
  1.83 m end offsets and five right doors. Outer opening edges are −12.56
  and +12.41 m from car centre in the straight model. Vehicle dimensions
  follow the local Valmet prototype and its [operator reference](https://kaupunkiliikenne.fi/kalusto/).
  Door dimensions and stopping marks remain estimates.

## Checks and gaps

Run `python -m pytest -q tests/test_kolmonen.py tests/test_kierros.py` with
the northbound compiler and local caches. Ten tests passed in the scratch
copy. The flat fixture checks all rails in an enlarged window, the 1.255 m
platform clearance rule, the tapered stationary car sides and all door
jambs. The smallest longitudinal door margin was 0.21 m at H0813. At H0430
the modelled jamb gaps range from 0.011 to 0.395 m. Review that curve and
H0602 for lateral alignment and access before using them for boarding.

55 edges hold a centred 34 m body. The other 26 require a shorter vehicle
or a separate door check. H0436, H0437, H0438, H0441, H0802 and H0813
are shorter than the 26.52 m body but serve all five doors. All stops have
rail for ±17 m. The test screens crossing ways and highway or railway
crossing nodes within 2 m of the running line. It requires the projected
crossing centre to lie over 1.5 m beyond the nominal Valmet ends. Closest
was about 14.82 m from car centre at H0436. Crossing widths, markings,
signals, full moving sweeps and 34 m door geometry still need review.
This is a stationary plan check only.

## Cached inputs

See the [source inventory](sources.md) for attribution. SHA-256 under
`.local/sources` for the December 14 HSL service week (CC BY 4.0), matched
rails, © OpenStreetMap contributors (ODbL) and City of Helsinki YLRE
(CC BY 4.0) follow.

| File | SHA-256 |
|---|---|
| hsl/lines.json | `76cf9494f450607999d58ab7179ab77e4e6e96307dbbc54eb47dd1c1296c3fb2` |
| rails/routes.json | `8f9ed4f6c2ff77c900baa1cb97093737a78149b469592a23dafaaa72c625cbbe` |
| rails/tracks.geojson | `dbf8a30525a22290e990a78c383da09da74a1b939308f62e5ac14c27cacfd48a` |
| etela/osm/features.jsonl | `7e659b9690171e95bff70142613b0d07c346f070084952ae5b715d82393ec888` |
| etela/helsinki/normalized/streets.geojson | `a8321f913ec6cdc9ddedf11d21ae9e706984f1ffa208a3370b3e49b71e56c1a4` |
