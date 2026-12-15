# Kalasatama to Kulosaari

This optional eight-stop pack continues across the existing water span. The [track and cutting](kulosaari-rail.md) meet the [covered island](kulosaari-station.md) at the same coordinates used by the M300 and its passengers. The real railway continues east. The playable section ends here.

## Reproduce the pack

Use the northern city and the pinned extracts in [central.json](../sources/metro/central.json). The [way and node IDs](../sources/metro/kulosaari.json) come from the same Helsinki extract, © OpenStreetMap contributors, ODbL. Elevations use the [viaduct and terrain sources](metrosilta.md). The rail profile beyond the east portal is an estimate in N2000 metres. No surveyed rail levels were available.

Build the four earlier packs as in [the daylight instructions](metro-daylight.md#reproduce). Then run these commands from the repository root.

```sh
.venv/bin/python -m compiler.metro --kulosaari
.venv/bin/python -m pytest -q tests/test_metro{,_extension,_east,_daylight,_kulosaari}.py tests/test_metrosilta.py
```

With paths.rc SHA-256 `baa222724f6d58a02ee1d2a4e0e3bda9d93386326e0b9c02fc81d395195f01c2`, the local gzip at `.local/metro-kulosaari/metro.rc` measured 233,037 bytes. Its SHA-256 was `3766b8a113af66479459b350cbf6e7176a3cce17cfbd9474df528fbc69ee97ee`. Keep the pack and source caches local.

## Direction fields

Chainages are inclusive metres in travel order. Existing scenery owns `surface` between the two mouths. The original `bore` ends at Sörnäinen. Draw continuous new track from the east mouth to the Kulosaari tail, including `underpass` and `bridge`. Both intervals have ascending endpoints even westbound.

| Direction | bore | surface | underpass | Kulosaari stop | bridge | End |
| --- | --- | --- | --- | ---: | --- | ---: |
| E | 0…4980.39074 | 4980.39074…6544.71480 | 6544.71480…6588.67611 | 7399.142 | 7664.186…7689.286 | 7752.09628 |
| W | 2772.52148…7724.79494 | 1208.64517…2772.52148 | 1156.56222…1208.64517 | 352.955 | 63.515…88.321 | 7724.79494 |

The Kalasatama legs measure 1,803.145 m E and 1,803.164 m W. All new ways carry 80 km/h. The 1,919 dated HSL trips each way retain the seven earlier stamps. The new leg takes 120 s on every eastbound trip. Westbound, 1,716 take 120 s and 203 take 180 s. With 1.2 m/s² and 12 s dwell the minimum interval is 112 s. A separate fit outward from index 3 retained at least 120 s between departures. Accept the three-minute stamps at H0028.

## East portal and support

Measure outward along each axis with `(s - underpass[id]) * (1 - 2*id)`. The shared mouth centre is (2662.9375, −1810.521) in x,z. Its east tangent is (0.995883, −0.090643). Railheads start at +3.97 m with offsets ±2.19778 m. Use the existing 1.52 m rail spacing. The packed tracks match the last 610 m of the approach within 23 mm in plan and 1 mm vertically at equal distance from the mouth.

Remove the east black plane and the short capped rail stubs. Keep a single opening across both tracks. The 3.91 m inner half-width leaves only 40 mm E and 81 mm W against the sampled moving bodies over the existing reveal. Widen the return or follow the bend immediately. Extending the same straight wall risks contact. Keep at least the existing clear soffit at rail +4.26 m. The two mapped tunnel ways w35467088 and w17438067 end at different distances. Fit a skewed exit to those endpoints. Keep the road and crossing above the underpass.

Use a local lined cut for the first 175 m on tiles `13_-10` and `14_-10`. Keep their 1 m terrain. Clip ground inside the walls below the soffit and preserve the road overhead. Open the trench beyond the roof. Nine probes across ±1.85 m every 0.5 m found ground at or above the railhead between the first and last hits at 3…66 m E and 3…157.5 m W. The largest rises above rail were 4.782 m and 4.796 m. These bounds include the road. They do not describe a continuous solid obstruction. The packed walking mask stays unchanged.

Continue with supported ballast and embankment skirts down to the actual ground. The estimated profile reaches +13.35 m at the island. Peak grade on the new section is 2.848% or less. Beyond 175 m the minimum sampled rail margins were 0.395 m E and 0.452 m W rounded to millimetres. Span w17435147 and w35707587 across the road in the tail. Rail levels decrease eastward from about +11.10 to +10.52 m. Leave the centre clear of piers and fill. The middle of each span, excluding 8 m at each end, has over 5 m between ground and rail.

## Station and clearance

Kulosaari / Brändö is HSL parent 1000108. The two left-hand calls use H0029 / 1420601 E and H0028 / 1420602 W. The OSM stops n5401710540 and n5401710541 lie near opposite ends. Centre the train on the usable 92 × 6.64 m island west of emergency stair enclosure b786151. The deck at +14.45 m has 80 mm gaps at all 48 jambs. Keep the walking surface and the 5 m approach to the landing clear of furniture.

Transfer between A at (3375, 10.52, −2098) and (3411.705, 14.45, −2104.754). The public n733672112 door and the level 1 end of w1316368608 locate the two ends. This is a discrete transfer. The packed ground does not reconstruct the lower passage or escalators.

A 0.5 m sweep of 22.11 × 3.2 m car rectangles on ±7.85 m bogie chords measured over 0.38 m between opposing bodies, 0.075 m to the island and 0.55 m to packed building footprints. These plan checks exclude rendered finishes, vehicles, moving doors and camera motion. Verify both directions at 15 and 60 Hz through the portal, cut, station transfer and tail bridge before enabling the ride.

## Herttoniemi feasibility

The terrain tiles cover both axes through the next station and 350 m beyond. Two more bridge pairs cross water and a road before tunnel ways w5231883 and w35696438. The mapped west mouths at (4598.1, −2674.4) and (4592.3, −2681.4) sit at ground near +7 m. The axes enter b740114 only 0.35 m E and 0.41 m W inside the mouths. Its packed base is +6.22 m. An intact solid would require rail at or below +2.52 m for a 3.7 m car. The tracks also pass beneath b743328 at +5.06 m and b743764 at +5.45 m. A surface-following extension would hit these buildings. Resolve the rail datum, approach cut, building openings and lower station hall before adding Herttoniemi. No building or terrain was moved.
