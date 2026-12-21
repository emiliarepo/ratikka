# Kaitaa / Kaitans access plan

Start with the [HSL asemakartta dated 14 August 2023](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/kaitaa_865x1180_14.08.2023.pdf), linked by [Länsimetro](https://www.lansimetro.fi/asemat/kaitaa/). North points left and slightly up in the perspective. Use the lower street plan for orientation. Only **A, Kaitaantie 14** is public. Iivisniemenkallio at Hannuskallio 5 remains a reservation. Leave the southwest end closed. Recheck [HSL](https://reittiopas.hsl.fi/terminaalit/HSL%3A2000108?locale=fi) before fitting the street.

## Walk and step-free route

Coordinates below are rounded local metres (east, south) from the extent OSM extract and the compiled island. HSL supplies the floor names and connections. OSM layer −1 alone cannot identify a landing.

- **1**. Approach the northeast corner of building [989146920](https://www.openstreetmap.org/way/989146920) from Kaitaantie. Enter [A](https://www.openstreetmap.org/node/10130123192) at (−14138, 2165), pass the glazed vestibule and continue south to the split at (−14139, 2175). Keep the WC on the street floor. This is the ticket hall. No intermediate public concourse or separate fixed passenger stair appears on the map.
- **Lifts**. Follow the southwest branch to nodes 10130123188 and 10130123191 near (−14152, 2192). Each connects 1 directly to M. Keep distinct stops even at identical plan coordinates. From M follow 1107073740 or the feeder 1107073737 into that walk, southwest through the end partition to node 10130123172. Preserve a clear route independent of the bank.
- **Escalators**. The other branch leads to the heads near (−14138, 2183). Ways 1107073741 and 1107073742 descend southwest to (−14159, 2206) and (−14161, 2205) respectively. Short walks 1107073738 and 1107073739 join the crosswalk. Two mapped traces establish the bank axis. Lane count and running directions remain open.
- **M**. Crosswalk 1107073736 runs northwest to southeast inside the northeast end of the island. Its first node 10130123176 serves E0016 / 2441604 toward Soukka and Kivenlahti. Its last node 10130123175 serves E0015 / 2441603 toward Finnoo and Helsinki. Reverse either route to A.

In [the existing hall](../src/metro/stations/finnoo-kaitaa.ts), Kaitaa's screen sits at local longitudinal coordinate `length`. Its compiled end midpoint is (−14157.30, 2201.69). The lift stops lie beyond this plane while the bank feet lie just inside. Fit a lower lobby beyond the screen and reconcile the bank with the partition before opening either passage. Keep the [existing platform](metro-finnoo-kaitaa.md) and tracks fixed. The [−14.70 m design level](metro-kivenlahti-track.md) is provisional. No surveyed N2000 thresholds, landing heights, lift door faces, shaft centres, slopes, clear widths or screen openings were established.

## Photo checks

Dates below follow [operator album metadata](https://www.flickr.com/photos/lansimetro/albums/72177720307592137/). The [architects’ gallery](https://www.pesark.com/finnoo_and_kaitaa_metro_stations.html) covers two stations. Keep Finnoo's lift photos separate.

| Space | Views to reproduce |
| --- | --- |
| A outside | 10 Nov 2022 [approach](https://www.flickr.com/photos/lansimetro/52516395714/), [corner](https://www.flickr.com/photos/lansimetro/52516606920/), [cycle shelter](https://www.flickr.com/photos/lansimetro/52516675928/) and [along canopy](https://www.flickr.com/photos/lansimetro/52516606855/). Compare [elevated view](https://www.pesark.com/assets/images/art/Finnoo-and-Kaitaa-metro-stations_05.jpg) and 19 Dec 2023 [canopy underside](https://www.flickr.com/photos/lansimetro/53408004478/). |
| Hall | 10 Nov 2022 [looking out](https://www.flickr.com/photos/lansimetro/52515653402/), 19 Dec 2023 [glazing and rails](https://www.flickr.com/photos/lansimetro/53406901247/) and 11 Mar 2025 [clock and display recess](https://www.flickr.com/photos/lansimetro/54381128902/). |
| Bank | 5 Oct 2023 [upper landing](https://www.flickr.com/photos/lansimetro/53238255770/), [incline](https://www.flickr.com/photos/lansimetro/53238063603/), [platform reveal](https://www.flickr.com/photos/lansimetro/53236899487/), 19 Dec 2023 [reverse up the shaft](https://www.flickr.com/photos/lansimetro/53408004418/) and 8 Jun 2026 [lower approach beside train](https://www.flickr.com/photos/lansimetro/55321864060/). |
| Island | 10 Nov 2022 [A sign](https://www.flickr.com/photos/lansimetro/52515653132/), 19 Dec 2023 [train and benches](https://www.flickr.com/photos/lansimetro/53408155249/) and [wall and ceiling](https://www.flickr.com/photos/lansimetro/53408258490/), [PES longitudinal view](https://www.pesark.com/assets/images/art/Finnoo-and-Kaitaa-metro-stations_02.jpg). |

Still obtain close reverse views of both lift landings, the reserved end, both tunnel mouths and cab views. Before activation walk both routes to each side and back, check for collisions at the screen, and inspect ceiling joins from both driving directions. The following sections record the isolated client work.

## Offline check

Run from the repository root with the extent extract and supplement available. The test isolates each vertical link and checks that walking alone cannot cross floors.

```sh
python -m compiler.metro_kaitaa_access .local/sources/extent/osm/Helsinki.osm.pbf /tmp/kivenlahti21.json
METRO_LOCAL=.local python -m pytest -q tests/test_metro_kaitaa_access.py
```

## Isolated northeast room

The [access module](../src/metro/kaitaa/access.ts) takes the packed island without mutating its entrances. For an integrated scene, construct `kaitaaAccess(station, quality)`, supply its `opening` as the fourth argument to `pesHall` for Kaitaa, mount its group, and use its mapped walk and update/dispose callbacks. Without a mapped room the island retains the closed screen. The access contact overlaps the island up to 0.55 m at the northeast end. The integrated walker must still use the platform's own floor and obstacles beyond that seam. For the isolated street test use `room.portal(surfaceKey)` on this same instance. The portal and indoor walk share one contact and disposal owner.

Use the midpoint of packed vertices 1 and 2 as zero. Positive u runs perpendicular to that edge towards A and positive v points towards E0015. The local inventory placed A at (40.30, −12.02), the split at (31.94, −5.25), and the lift nodes at (11.10, −3.64) and (11.09, −2.19). Estimated car centres at v −4.55 and −2.25 allow two separate through cars. Upper doors face northeast. Lower doors face the island. Their spacing, door faces, 12 s travel and 4.19 m ceiling are modelling choices.

## Straight incline fit, 20 December 2026

The [PES drawings published in Finnish Architectural Review in 2023](https://www.ark.fi/en/2023/01/kaitaa-metro-station/) supersede the [2012 proposal, PDF pages 37 to 40](https://www.lansimetro.fi/wp/wp-content/uploads/2017/03/1_matinkyla-kivenlahti_metro-hankesuunnittelu_web.pdf#page=37) for the passenger route. Figure 31 in the proposal shows a split descent. The [longitudinal section](https://cdn.ark.fi/20230202110503/pes_kaitaa-station_leikkaus_2-scaled.jpg) shows one straight flight at about 30° by inspection of the diagonal, roughly 150 pixels up over 260 across. The HSL diagram and the upper and reverse shaft photos above agree on the direct connection. The [plan](https://cdn.ark.fi/20230202110509/pes_kaitaa-station_pohja-scaled.jpg) places the bank parallel to the tracks, descending southwest. The [entrance section](https://cdn.ark.fi/20230202110503/pes_kaitaa-station_leikkaus_kaitaantie_sisaankaynti-scaled.jpg) shows three lanes beside the lifts. The isolated model still runs two opposing lanes. Confirm current lane operation and widths before activation.

PES labels the floors +11.60 and −14.70 m. Its upper level exceeds the ground cell at A by 1.167 m. The 2012 architectural text gives +10.8 m for the lower of the two proposed entrances. No surveyed datum ties these drawings to the street. Keep the existing +10.433 m threshold and −14.70 m island for the walk. The 25.133 m rise over the old 26.5 m run produced a 45.91° central incline. With 0.55 m flat at each end and two 1.05 m transitions at half the central grade on average, a 45.7 m run leaves 43.55 m of equivalent full grade, or 29.99°.

**The lower landing is provisional.** PES places it beyond the island. The mapped feet at u −4.24 and −4.31 are already inside the packed island. Holding the head at u 26.50 keeps the street hall and readers fixed. The longer flight puts the foot at u −19.20. The optional hall opening clears the roof and nearest benches. Walk around the foot at u −20 to either boarding side. The crosswalk at u ≈ −5.33 stays open behind the bank. This overlap and the passage beneath the shaft are modelling compromises. Verify island chainage against an as-built survey before using this fit in the game.

The operator photos above informed the glazed corner and inner doors, dark frames, stone floor bands, ticket readers, clock, WC and display recess, concrete panel joints, steel skirts, recessed lights and A sign. The close lift views remain missing. Cab and tunnel checks remain outstanding.

After compilation run `node --test tests/metro-kaitaa-access.test.mjs tests/metro-finnoo-kaitaa.test.mjs`. The isolated CPU fixture follows the December 2026 supplement at 15 and 60 Hz. It checks each lift, both powered lanes, both crosswalk ends, return to A, the closed southwest partition and sampled head and body clearance. The other test retains the default closed screens and train envelopes. The isolated fixture requires no city bake.

## Isolated A street handoff, 20 December 2026

Rechecked the operator-linked 14 August 2023 HSL diagram first and reviewed the 16 linked Flickr views above. The exterior approach, along-canopy and corner views show the glazed opening under dark projecting ribs. The reverse hall view shows the separate inner door line. The isolated model uses a fixed clear opening 3 m wide under a 2.4 m canopy. Both dimensions are estimates.

The [asphalt walk](https://www.openstreetmap.org/way/1107073747) joins the shared path at (−14132.846, 2162.292) and ends at A (−14137.661, 2164.509). Both contacts match the extent extract within 1 cm on the supplied December island. Sample [NLS sheet L4131E](../sources/metro_ground.py) at EPSG:3879 (25482867.154, 6670837.708) and (25482862.339, 6670835.491) transformed to EPSG:3067. The respective 2 m raster cells give +10.233 and +10.433 m. The first apron interpolated those endpoints. The latter replaces the previous +2.30 m guess, **8.133 m below the ground sample**. Neither cell measures a finished floor or door sill. The packed fit below supersedes that apron.

The CPU walk now starts on the shared path, crosses A with street support, uses both powered lanes and both through lifts to visit both boarding sides, and exits to the same path. It checks portal ownership, rejected side glazing, sampled floor mesh, head and body clearance at both rates. The isolated test supplies a private surface key. Leave the live selector and portal registry unchanged.

## Kivenlahti loopback ride, 20 December 2026

Use the [Finnoo loopback setup](metro-finnoo-access.md#kivenlahti-loopback-ride) with the archived geometry20 trunk and both supplements. Choose Monday noon, M1 from Matinkylä towards Kivenlahti. Stay aboard through Finnoo. At Kaitaa walk northeast along the platform to the opening left of the escalators. Take the first lift to 1, continue past the ticket readers and check the closed street hint at A. Ride down to M and up again on the adjacent escalator. Call the second lift to 1, descend to M, return through the screen and reboard.

Local Chromium on Metal completed this sequence at 15 and 60 Hz with journey movement, powered support and the live lift controls. Both runs arrived on 1122 and reboarded 1129. Compared the platform artwork and sign, incline walls, ticket hall and vestibule against the 16 operator photos above. The loopback doors are opaque and stop walking before the unverified sill. The isolated street fixture retains its open passage. Lift faces and the two-lane fit remain provisional. No public selector or street registration changed.

## Street front, 21 December 2026

The packed shell `bw989146920` is a plain box that hid the hall. When the street fit opens, the city hides that box and [facade.ts](../src/metro/kaitaa/facade.ts) draws the front on the same footprint. Collision keeps the mapped walls. The closed loopback keeps the box.

The operator views [approach](https://www.flickr.com/photos/lansimetro/52516395714/), [corner](https://www.flickr.com/photos/lansimetro/52516606920/), [canopy](https://www.flickr.com/photos/lansimetro/52516606855/) and [underside](https://www.flickr.com/photos/lansimetro/53408004478/), with the PES [elevated view](https://www.pesark.com/assets/images/art/Finnoo-and-Kaitaa-metro-stations_05.jpg), show a perforated screen that leans out to a prow over the glazed corner, a band of upper glass, a ribbed glass canopy on rods, a steel door surround and a red M on a pole. Heights are estimates scaled from the doors: 5.7 m to the eaves and 8.1 m to the prow. The cycle shelters and racks are missing. Their positions were not measured.

One dark guide 1 m wide leads from the doors to the lifts, with a branch between the readers to the descending escalator. The [2023 hall view](https://www.flickr.com/photos/lansimetro/53406901247/) shows the split. The exact lines are estimates.

## Validate A against the street tile

The operator still links the HSL map dated 14 August 2023. Compare the PES plan
and section above with M. Partanen's [street view](https://www.lansimetro.fi/wp/wp-content/uploads/2022/08/kaitaan-siskaynti-970X545.jpg),
[hall looking out](https://www.lansimetro.fi/wp/wp-content/uploads/2022/08/kaitaa-sisatilat-970X545.jpg)
and [island looking towards A](https://www.lansimetro.fi/wp/wp-content/uploads/2022/08/kaitaa-asemalaituri-970X545.jpg).
The street view shows the red name strip below the glazed canopy. The island
view places the lifts on the left and escalators on the right when facing A.
The lower lift approach now points to A. Looking back towards the trains,
Helsinki is on the left and Kivenlahti on the right. The close trim, exact
lettering and through-car door orientations remain inferred. The PES section
shows three lanes. This room retains two powered lanes and the existing lower
landing compromise. No client render was run during panic recovery.

Use `await fitKaitaaStreet(station,quality,surfaceKey,tile)` with the hydrated
`-74_11` tile for a packed check. Only an open result supplies a door and
fitted tile. Use that result's room once for the walk, geometry and disposal.
A missing tile, changed shell, wrong level, wall or low building face returns
the closed loopback room and a reason. Keep the original tile in that case.
The isolated `kaitaaAccess` fixture alone makes no claim about the city.

The local fit reuses the shell digest and pavement profile from `5307b92b`.
That earlier fit placed the packed path near +10.15 m and the apron end at
+10.124 m, 5.55 m out. The new check allows 5 cm at the shared path and
10 cm across the outer edge to accommodate the earlier corner differences
of up to 7 cm. It checks the full apron against collision outlines and a
2.1 m body clearance against building triangles. The bounded shell edit
replaces a 5.3 m frontage up to 3.22 m with side glazing and a lintel.
Only the central 3 m by 2.55 m passage admits walkers. The original wall
rings remain intact. The terrain mask follows the apron, hall, lift wells
and upper incline. The sill and glazing dimensions remain model estimates.

After compiling, run the focused test from the repository root.

```sh
KIVEN_CITY=/path/to/completed/city node --test tests/metro-kaitaa-access.test.mjs
```

This reads only `tiles/-74_11.rc`. It uses the December island fixture and
omits the citywide bridge and deck index. Both rates start 7 m outside,
cross the shared path, ride the escalators and each lift to both boarding
sides and return to native ground. The packed case also compares wall and
glazing rays, tests offsets of 1 m and 2 m and checks the original collision
rings. Without `KIVEN_CITY`, the journeys use a synthetic street tile and
the packed comparison skips. The current bake, street props, other deck
contacts, cab views and live registration remain unchecked. Keep A closed
in the shared runtime until those checks pass.
