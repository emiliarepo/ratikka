# Etelä lines 5 and 7

Local CPU prototype, December 14, 2026. Open 5 first, then optionally 7.
The integration lead owns grading, speeds, service control, scenery and release.
No full bake, street render, moving vehicle or lower-frame-rate check here.

## Compiler contract

Append `vitoset.routes(service, include7=False)` after 2/3. Pass the same
option to `vitoset.turns(table, include7=False)`, which updates its argument
and returns it. Each ungraded alignment has 65 m of incoming rail and 45 m
of outgoing rail. Apply `vitolaiturit.correct(key, code, side, station, lead)`
once in Alignment after clipped projection, before rounding. Use
`vitolaiturit.PLATFORMS` ahead of generic layout fitting for these keys.
All movements are forward, with the old car's doors on the right.

Keep prior routes first. At H0602 the 2/3 rendering of the common edge
passes the 1.255 m clearance rule. Generating it first from 7's slightly
different resampling can fail against w369526074. The requested order
passes both with 5 alone and with 5 and 7. The ten-route fixture checks
widths and rail positions within 25 mm for 18 shared boarding points.
The 2/3 and 11/13 tables own their dimensions and corrections. Line 12
has no common stop codes with 5 or 7. H0308 is the opposite edge of the
Hakaniemi island also used by H0251, not the same boarding point.

## HSL calls and forward turns

| Key | From | To | Passenger calls | Matched trips Dec 14–20 |
|---|---|---|---:|---:|
| 5-0 | H0345 Tahitinkatu | H0420 Katajanokan term. | 17 | 490 |
| 5-1 | H0420 Katajanokan term. | H0345 Tahitinkatu | 18 | 490 |
| 7-0 | H0239 Länsiterminaali 2 | H0131 Meilahden sairaala | 30 | 690 |
| 7-1 | H0131 Meilahden sairaala | H0238 Länsiterminaali 2 | 29 | 690 |

Both directions of 5 use Ruoholahti. Matched trips run Monday to Friday on
5 and every day on 7. Use the actual service date. Each 7-1 trip retains
29 arrivals and departures. In standalone operation the controller needs
an empty movement to the geometric 30th marker, H0239. No HSL trip or
passenger stop has been added. Time that movement from its own speed
limits. It spans 1,252.584 m between stations 11,232.268 and 12,484.852
including lead. The 15 one-way OSM ways in `vitoset.LOOP` run around
Tahitinkatu. Their shared vertices determine the cuts. The connector
uses the matched rail cubic smoothing rule with a 22 cm displacement cap.
Bind both passes through the at-grade diamond at local x −1973.274,
z 1919.686, stations 11,641.219 and 12,039.901 on 7-1. Also reconcile
the common stretches with 5. A nearest-point lookup on the whole route
can choose the wrong visit at the diamond.

For a future 9 duty set `include7=True, through9=True` on both functions
and supply matched 9-0 and 9-1. This replaces the connector with 7-1 to
9-0 at H0238 and 9-1 to 7-0 at H0239. The 7 approaches borrow the adjacent
9 geometry. Line 9's own alignments, its opposite turn and scheduling are
still required. The source trips file lacks block_id. These are geometric
possibilities, not evidence that a specific car works a particular duty.

## Platform evidence and open checks

The 59 additions in `vitolaiturit._EDGES` give OSM way, Helsinki YLRE part,
rear and front limits from the projected HSL coordinate, and model width
in metres. Positive is forward. Measure local EPSG:3879 vertices along
the directed rail. For open ways use the municipal pedestrian band,
excluding kerb strips where separate. On broad pavements retain only the
boarding strip. Shorten near crossings, curves and turnouts. H0312 uses
66 m of the longer Sörnäinen strip to clear adjacent rail. The existing
layout trim still applies. H0231 is 1.45 m wide. Use narrow furniture
rules. The 18 shared stops reuse the existing tables.

Zero OSM way means the tram stop node establishes the side. H0824,
H0409, H0411 and H0452 use municipal pavement. H0345 has only OSM node
n11542351174 and no matching YLRE pedestrian strip. Its 32 × 2.3 m band
is provisional. H0131 has an 11.3 m mapped outline w1098209152 (−8.6 to
+2.7 m). The model extends it to 28 m for all five doors, beyond surveyed
evidence. H0820 uses YLRE kerb 501199 beyond the short OSM island.
Check all three sites on the ground before treating full-door boarding
as verified. The estimates describe the simulator geometry only.

Run `python -m pytest -q tests/test_vitoset.py` with the Etelä extracts and
the ten-route paths.rc. All 13 tests passed locally. The tests check
source side, crossing centres, stationary Valmet walls and ten jambs
at each visit, sampled handoffs within 2 cm and 0.5 degrees over ±30 m,
and every matched trip array. They do not measure moving sweeps or
establish real-world accessibility. Run both directions at street level,
including bridge ends, junctions and pedestrian approaches, before release.

See [source inventory](sources.md) and [the 2/3 evidence](kolmonen.md)
for attribution and the matching SHA-256 digests of rails/routes.json,
rails/tracks.geojson, hsl/lines.json, etela/osm/features.jsonl and
etela/helsinki/normalized/streets.geojson. The HSL schedule.json digest is
`c2f3aba423341eb1086383c79cf1133fdac77d74209d30f203f61ad86d02c2b7`.
