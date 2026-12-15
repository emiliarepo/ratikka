# Line 15 below other traffic

Local compiler and render fixture, 15 December 2026. The integration build and public edition are separate.

Run `compiler.jokeri_passages.prepare(city)` after finishing the two graded routes and preparing Vallila, before rasterizing Space. Pass the crossings root and paths to `addPassageLights` after `addVallila`. The host supplies the extended grid, OSM ways, street inventory and `land.jokeri` and `land.jokeri_inventory`. The module only consumes tunnel and underpass rows.

The two mapped Patterimäki bores run about 368 and 370 m. The two Huopalahti traces run about 355 m. Pair the opposite track by projected station, follow each outer rail and widen around fitted boarding edges. Both Huopalahti boarding edges use the platform compiler's estimates. The 3.45 m side allowance, 7.1 m ceiling and 0.65 m slab are design values. The contact is 5.5 m above rail. Local X54 high-detail geometry measured 2.70 m across and 5.50 m high with the collector raised.

The upper surface follows the 1 m EPSG:3879 municipal survey along the rail axis with an 8 m minimum above rail for the tunnel roof. This raises portions of Huopalahti, where the survey often leaves only 4.5–6.4 m. Road and railway spans use OSM members, mapped widths or the street compiler's estimates and a common landing level bounded by clearance. Preserve the upper lanes and the separate tram floor. The two layers use the existing crossing mesh index. A luminance gradient and unlit fixtures mark the portal zones.

## Checks and limitations

Run `python -m qa.jokeri_passages` with the private extent cache. The test pairs both directions at 12 locations, checks 30 decks, serializes the payload and tests a high terrain return at half-metre intervals across each running path and 16 m past the ends. The minimum sampled overhead was 6.557 m including the light allowance. Minimum wall or bearing offset was 3.424 m. A separate local fixture using municipal terrain windows exposed a 3.49 m ridge before the west mouth. Extending the floor through the approach removed it. These are sampled checks, not a continuous swept-volume proof.

Focused Three.js WebGL 2 views used a 65° vertical field, 2:1 frame and 2.25 m eye height. On 15-1 look forward at 8825 and 8909 m and backward at 11450 and 11655 m. The lining, contact, lights and exit were clear. The fixture used a plain floor, one rail pair and no surrounding city. Portal faces look uniform, and the light strips do not illuminate passengers. Check embankment seams, upper lane landings, station furniture, actual catenary supports and pedestrian transitions in the integrated city. The upper spans approximate the bridge ends and do not reconstruct individual girders or survey missing approach grades.

## Upper road landings, local replay on 15 December 2026

The installed city had a vertical step at the ends of several upper roads. The
importer computed the slab level for tram clearance and left the approach on
the lower survey. The existing `prepare(city)` hook now finishes the slab set
for each underpass before fitting the dry approach terrain. It leaves the
rail profile, slab and clearances alone.

Follow a single same-class highway continuation for 40 m. Hold the slab level
for the first 2 m so the metre grid reaches the edge, then ease the correction
to zero over 38 m. The 2 m maximum centreline discrepancy bounds the grade
contributed by the blend weight to about 8% (1.5 × 2 / 38). The original
terrain grade still contributes. Skip branches, short ways, other structures
and approaches whose shoulder would reach the tram corridor. These are
design limits. They do not establish the survey height of an unmapped ramp.

Run `python -m pytest tests/test_jokeri_landings.py tests/test_jokeri_bridges.py`
and `python -m qa.jokeri_passages`. For the installed city, check the following
OSM way ends in source order. Walk 3 m on either side of each endpoint along
the end-to-end bearing with Ground.move at 3.8 m/s, both directions, 15 and
60 Hz. At the end, require plan error below 0.1 m and height within 0.5 m of
the upper slab. All eight failed before and passed after replaying the
terrain patch on a private copy of the packed metre grid.

| Way | End | Original step (m) |
| --- | --- | ---: |
| w4258800 | first / last | 1.467 / 1.105 |
| w156515001 | first / last | 1.061 / 1.237 |
| w39222649 | last | 1.340 |
| w17309096 | last | 1.534 |
| w17309094 | first | 1.811 |
| w31478345 | first | 0.560 |

The remaining endpoint error at these eight joins was at most 5 mm after
centimetre packing. For matching summer views, use the corridor harness at
15-1 stations 6501, 12815 and 18870 m. Place the free camera 9 m beyond
the last end of w4258800, first end of w17309094 and last end of w15258509
respectively, looking along the chord toward the deck from 2 m above its
surface, pitch −0.27 radians and 66° field. The first two road faces
disappeared under the approach. Adjacent narrow paths can still end in air.

The 68 installed camera sites covered both directions, including each tunnel
at entry, midpoint, exit and 20 m beyond each end. No terrain barrier appeared
in the cab. Some side cameras face the back of a wall or vegetation, and
portal banks look steep. No clear misplaced moving vehicle was identified
in these stills. The replay did not regenerate traffic, props or collision
masks. Check those after integration. The short approach at Harjannetie
and multiple Päärata ends still need separate level evidence. A height
difference alone may indicate another deck below or beside the selected one.
Line 12 passed and the line 15 report retained only the two terminal terrain
findings. Both reports were unchanged by replay.
