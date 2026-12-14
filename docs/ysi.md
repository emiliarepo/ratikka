# Ilmalantori and the line 7 handoff

Local CPU prototype for 14–20 December 2026. Preserve continuous forward
operation, the real passenger calls and common boarding edges. No city build,
grade, traffic integration, street render, moving sweep or publication here.

## Integration

For the combined set append `ysi.routes(service)` after 2/3 and apply
`ysi.turns(table)`. Both call [vitoset](vitoset.md) with include7 and through9
enabled. Keep vitolaiturit.correct in Alignment for 5/7. Line 9 applies its
own corrections once after Alignment. Use ysi.PLATFORMS for 9 before generic
fitting. Preserve earlier routes first. For 5 alone or 5 with standalone 7
continue using vitoset without through9. The 7-1 Tahitinkatu movement is
absent when 9 runs.

| Leg | First and last HSL codes | Calls | Matched metres | Full trips |
|---|---|---:|---:|---:|
| 9-0 | H0238 to H0623 | 27 | 9717.953 | 724 |
| 9-1 | H0622 to H0239 | 27 | 9901.228 | 701 |

Daily counts Monday to Sunday are 107, 107, 107, 107, 107, 98, 91 outbound
from the harbour and 104, 104, 104, 104, 102, 94, 89 back. Keep the two
27-element arrays per trip. At Ilmalantori run empty from H0623 at
9770.579 m to the extra H0622 marker at 9890.352 m. Time these 119.773 m
separately. The 119.678 m rail between raw cuts uses the directed outer
ways 830220091, 1313746908 and 830220092. The cut differs from the boarding
axis. H0622 starts 9-1 at 52.722 m. The 65 m lead and 45 m tail come from
the preceding and following directed legs. Bind grades throughout overlaps.

At H0238 (1203416), 7-1 ends at 11232.268 m and 9-0 starts at 63.793 m.
At H0239 (1203418), 9-1 ends at 9965.316 m and 7-0 starts at 64.089 m.
All turns run forward. Both 7 legs retain 690 trips each and 30/29 calls.

## Weekend occupancy

Reserve each physical berth across families. Comparing full patterns on
absolute service seconds, retaining times past midnight, gives these tied
events on 19–20 December. No arrival/arrival or departure/departure ties
occur between these families. These are potential spawn conflicts. GTFS
does not establish which car continues or how long it occupies the berth.

| Stop | Arrival | Departure | Equal timestamps |
|---|---|---|---:|
| H0238 | 7-1 | 5T-0 | 22 |
| H0238 | 1T-1 | 9-0 | 43 |
| H0239 | 9-1 | 1T-0 | 31 |
| H0239 | 5T-1 | 7-0 | 47 |

Short workings and depot trips are outside this comparison.

## North boundary

Etelä spans E25494120–25504104 and N6670504–6677032 in EPSG:3879.
The matched rail outside it measures 76.599 and 229.849 m, or 241.277 and
294.849 m including the connector and overlap. The missing corridor lies
within E25495521–25495599. The northernmost matched rail is N6677197.220,
with raw stock at N6677197.287. OSM H0622 reaches N6677200.330.

One more 192 m row (Z0 = −22T) takes the grid to N6677224 and leaves
about 24 m beyond the platform. Keep the other three bounds. Etelä's 1 m
terrain.tif spans E25494000–25504200, N6670400–6677200. All pixels in
E25495350–25495700, N6677032–6677200 are valid. The raster covers rail but
leaves 24 m of that new row missing. Extend municipal coverage by at least
24 m across the grid, plus sampling halo. For a full tile of scenery beyond
the loop, −23T reaches N6677416 and needs 216 m more municipal coverage.
The OSM manifest ends at N6677400, adequate for −22T and 16 m short at −23T.
No new data fetched.

## Boarding evidence

The 54 codes use 29 prior edges and 25 additions in ysi._EDGES. Columns
give OSM way, YLRE part, usable rear and front limits relative to the HSL
projection, and model width in metres. Limits use local rail tangents and
the narrower usable parts of the mapped outlines and pedestrian strips.
Widths generally use the pedestrian band across the HSL normal, excluding
separate kerb strips. Layout may trim the ends for rail clearance. These
are fitted boarding strips, not exact cadastral polygons.

H0622 uses the 2.12 m mapped island. H0623 has only OSM node n9961261338
and municipal pavement 44590. Limit that long pavement to 40 m behind
the marker. H0653's open way runs in front of the mapped sidewalk, so the
2.05 m strip to the mapped line is provisional. H0658 includes the 0.58 m
kerb strip 440768 alongside the 1.12 m walking band. H0662 and H0660
use longer municipal strips where the OSM outlines alone cannot serve
all five doors. Check these edges, narrow furniture and walking access
in the field and the integrated city.

Run `RATIKKA_LINES=12,13,11,2,3 python -m pytest -q tests/test_ysi.py`
against the southern fixture. Seven checks passed. These include the
refreshed ten-route bake (H0304 width 2.45 m), sampled seams over ±30 m
within 2 cm and 0.5 degrees, crossing centres, right-side evidence and
stationary Valmet walls and all ten jambs for 55 visits including the
empty marker. The jamb fixture uses the three truck chords and tapered
ends from test_kolmonen. No physical accessibility claim follows.

See [source inventory](sources.md), [platform sources](kolmonen.md) and
[service hash](vitoset.md). The Etelä terrain.tif SHA-256 was
`bd38becfac00f7e9c9ddb2318e0cf4f594d057bd9bd4d156a34729506ba4a0ac`.
