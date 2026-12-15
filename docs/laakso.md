# Vallilanlaakso from Nylanderinpuisto to Velodromi

Local line 13 work, 14 December 2026. The review requested continuous cycle paths, service courts, a grounded tunnel, a softer channel and inhabited plots in both directions. The scope ends before East Pasila. The integration lead owns release status.

## Geometry and sources

Use the north cache and licence inventory in [Vallila](vallila.md). No new download is needed. Coordinates below are local metres, east and south from EPSG:3879 E 25497000, N 6673000. Heights use N2000.

- Helsinki YLRE s61256–59 and s61517–20 supply the Hämeentie asphalt path and pavement partitions. Ordinary asphalt continues on w30262108. The separate coloured cycle surface on the Kumpulanpuro bridge is intentional (s644858).
- YLRE s645440, s645441, s645445 and s645672 resolve the upper walking and cycling space. The approach uses an estimated longitudinal profile along the walking and cycling paths, the existing roof estimate and ties to the earlier terrain. The 6.8 m half-width leaves room for a full terrain triangle diagonal on both sides of the hidden cut. Four tapered retaining walls follow the cut outside the portals. Their lengths and batter are estimates. The nearest inner face is 2.11 m from the running centreline. The lower rails retain their running levels.
- The brook follows w31114161 and w31114163. Water elevation and width are estimates. Helsinki fieldstone polygons s645921–23 guide the outlet. The bank contains a shallow shelf, rocks and rushes.
- City of Helsinki registry cottage and shed footprints inside w5094823 supply axes and positions. The northern allotment strip uses mapped hedges and the municipal Siirtolapuutarha parcels. Siding, trim, planting rows, openings, roof pitch and eaves heights are interpretations for buildings without a LoD2 shell.
- OpenStreetMap ways w1180709175, w1228631677 and w35150379 locate the retaining wall, path fence and dog enclosure. Frontage paint follows parking areas w61230295 and w47234378 and their access aisles. Stall pitch, wall finish and fence detail are estimates. Paths and driveways keep their mapped interruptions.

City of Helsinki buildings, terrain and YLRE © City of Helsinki, CC BY 4.0. Way geometry © OpenStreetMap contributors, ODbL. Matched route sources include HSL GTFS, CC BY 4.0. No imagery, drawings or cached city data ship in the patch.

## Repeatable checks

Run `python3 -m pytest -q tests/test_vallila.py tests/test_valley_paths.py` after baking the northern tiles. The second test uses the browser Ground implementation, centimetre terrain triangles and slab faces. It probes twelve mapped ways in both directions at their centres and ±0.7 m offsets. Maximum spacing is 0.05 and 0.20 m, equivalent to 3 m/s at 60 and 15 Hz.

Use a 960 × 570 viewport, 48,500 seconds, summer daylight. Cab checks include 13-0 at 2810, 3500, 3957 and 3986 m and 13-1 at 1900, 1948, 2445 and 2790 m. The fixed views below use a 55° vertical field and coordinates in x, y, z order. Eye height is the top walking surface plus 1.65 m where marked.

| View | Eye | Target |
| --- | --- | --- |
| Hämeentie | 882, eye, −3363 | 875, 9.5, −3310 |
| East ramp | 210, eye, −3421 | 175, 15, −3423 |
| West ramp | 134, eye, −3423 | 167, 15, −3426 |
| Kumpulanpuro | 342, 7.3, −3396 | 330, 5.3, −3414 |
| Allotments | 622, 10, −3485 | 621, 5, −3460 |
| Service road | 1244, 13, −3216 | 1221, 3, −3230 |
| Dog enclosure | −125, eye, −3438 | −138, 15, −3455 |

The stream remains a short reach with still water. Banks under the deck and some hedge turns remain angular. Repeated hut fronts and sparse private yards are visible at close range. Fences and hedges contribute to the compiler obstruction stencil, though the exact building-wall walker does not treat every small boundary as solid. Test actual device performance separately.

## Isolated build results

The local bake rebuilt 49 tiles (7.01 MB compressed) and reused the surrounding city for the line 12 contact audit and browser startup. All 82 shared height edges matched. The route and contact records matched the starting bundle exactly. The line 13 support audit found no gaps in either direction and maximum dry differences of 0.061 and 0.071 m. No public build was made.

The two reported terrain diagonals now read 15.14 to 15.08 m and 15.85 to 15.80 m. The 36 centre and offset traces had no blocked sample and a maximum step of 0.040 m rounded to the nearest millimetre. The three new distance-limited detail meshes contain 40,412 triangles and 2,534,304 bytes of typed vertex and index arrays combined. The compressed paths bundle grew by 41,436 bytes. These figures exclude existing structural batches, generic plants, driver overhead and transient construction memory. The Metal-backed Chromium run on M1 Max is a visual check only.

## Vallilanraitio curve • local 15 December 2026

The owner saw a tighter rail curve than the apparent road in 1.2.0. Reproduced on the local 1.3.0 city. Vallilan siirtolapuutarha w5094823 lies 7 m from 13-0 near 3498 m. The closest other allotment polygons on that route are at least 279 m away, including Kumpulan siirtolapuutarha at 613 m.

YLRE s644610 is a public transport reservation with unknown finish. The general Ajorata fallback painted its whole width asphalt. There is no intersecting mapped highway or packed motor lane. The southerly mapped tram way w1210517070 runs over 1 m outside that polygon for 246.71 continuous metres. Its partner w1210517069 has no such run. The separate cycleway, footpath and planted plots follow independent boundaries. This disagreement does not establish an as-built correction to the rail positions.

At 1 m spacing from 3290 to 3750 m on 13-0, 2229.39–2686.83 m on 13-1 and corresponding sections of 11, packed rail centres differ from their matched source by under 5 mm. Peak excursion outside the reservation is 0.18 m westbound and 3.16 m eastbound. At x 650, z −3504 the false asphalt lies on the cycleway side. Replaying the standard 1.47 m half-width trackbeds with meadow as the inferred verge removes asphalt at 430 of 460 westbound and 174 of 458 eastbound samples on each line. One eastbound sample at the approach retains setts. Track geometry and source boundaries stay intact.

The generic importer checks unknown-finish public transport strips with estimated width 5–8 m and perimeter over 200 m. It requires two distinct same-name tram ways covering most of the strip, no crossing highway or nearby platform and an interior excursion of at least 30 m beyond a 1 m tolerance. Only s644610 qualified across the central inventory even before platform exclusions. The check is independent of operating routes. The verge finish remains an estimate.

Run `python -m qa.tram_strip` with central sources and the original packed city, then `python qa/tram_strip_views.py`. The reduced replay compares six tiles and replaces only matching ground samples in four. Optional edge runs depend on that raster and are omitted in both renders. At 15 and 60 Hz the cab, passenger, street and overhead views show the false strip gone and the cycleway unchanged. The reverse passenger window faces cottages. The two Kumpulanpuro approach views retain the separate paved bridge transition. Fine stair steps remain visible at verge edges without smoothing. Check regenerated edge runs, placement and the bridge transition again after a full bake. No new source or licence is required.

## Where grass meets the track

At Korkeasaari the fallback grey track bed intruded into a surveyed meadow beside the grass pavers. The full game still showed both rails. A terrain-only view omits those rails and can make the strip look buried.

The common importer now clips ballast to the verge where both grass surveys name the same street. It requires a continuous shared edge at least four track-bed radii long, allows one ground texel for a kerb, and stops at the ends of that edge. The two-radius limit preserves ballast where a line leaves the surveyed bed. The tests cover both ground resolutions, tile seams, paving, unrelated parks, larger offsets and reversed input order.

Run `python -m qa.rail_verges` on the central city cache, then `python qa/rail_verge_views.py`. The 1.3.0 replay found 11 affected ways and changed 2,729 interior texels in 15 cells, about 303 m². It keeps existing kerbs, rails and heights. The eastern camera looks down at Mieritzinranta near local (2442, −713). The two line 12 approaches, cab views and aerial views use matched cameras at 15 and 60 Hz. Both sides of the comparison omit the optional edge smoothing. A narrow kerb remains visible. This is a material correction. It does not repair hillside glazing or alter the nearby bridge decks.
