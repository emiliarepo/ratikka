# Line 15 below other traffic

Local compiler and render fixture, 15 December 2026. The integration build and public edition are separate.

Run `compiler.jokeri_passages.prepare(city)` after finishing the two graded routes and preparing Vallila, before rasterizing Space. Pass the crossings root and paths to `addPassageLights` after `addVallila`. The host supplies the extended grid, OSM ways, street inventory and `land.jokeri` and `land.jokeri_inventory`. The module only consumes tunnel and underpass rows.

The two mapped Patterimäki bores run about 368 and 370 m. The two Huopalahti traces run about 355 m. Pair the opposite track by projected station, follow each outer rail and widen around fitted boarding edges. Both Huopalahti boarding edges use the platform compiler's estimates. The 3.45 m side allowance, 7.1 m ceiling and 0.65 m slab are design values. The contact is 5.5 m above rail. Local X54 high-detail geometry measured 2.70 m across and 5.50 m high with the collector raised.

The upper surface follows the 1 m EPSG:3879 municipal survey along the rail axis with an 8 m minimum above rail for the tunnel roof. This raises portions of Huopalahti, where the survey often leaves only 4.5–6.4 m. Road and railway spans use OSM members, mapped widths or the street compiler's estimates and a common landing level bounded by clearance. Preserve the upper lanes and the separate tram floor. The two layers use the existing crossing mesh index. A luminance gradient and unlit fixtures mark the portal zones.

## Checks and limitations

Run `python -m qa.jokeri_passages` with the private extent cache. The test pairs both directions at 12 locations, checks 30 decks, serializes the payload and tests a high terrain return at half-metre intervals across each running path and 16 m past the ends. The minimum sampled overhead was 6.557 m including the light allowance. Minimum wall or bearing offset was 3.424 m. A separate local fixture using municipal terrain windows exposed a 3.49 m ridge before the west mouth. Extending the floor through the approach removed it. These are sampled checks, not a continuous swept-volume proof.

Focused Three.js WebGL 2 views used a 65° vertical field, 2:1 frame and 2.25 m eye height. On 15-1 look forward at 8825 and 8909 m and backward at 11450 and 11655 m. The lining, contact, lights and exit were clear. The fixture used a plain floor, one rail pair and no surrounding city. Portal faces look uniform, and the light strips do not illuminate passengers. Check embankment seams, upper lane landings, station furniture, actual catenary supports and pedestrian transitions in the integrated city. The upper spans approximate the bridge ends and do not reconstruct individual girders or survey missing approach grades.
