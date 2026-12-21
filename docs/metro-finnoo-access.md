# Finnoo / Finno access from street to island

Use the [HSL asemakartta dated 1 October 2026](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/finnoo_865x1180_1.10.2026.pdf) for connections. North points left and slightly up in the cutaway. On the street plan Finnoonsilta C lies north of the Meritie building. The two buildings feed **one west platform entrance**. The [operator](https://www.lansimetro.fi/asemat/finnoo/) confirms the end, addresses and transport modes. Check [HSL terminal 2000107](https://reittiopas.hsl.fi/terminaalit/HSL%3A2000107?locale=fi) for temporary diversions before fitting paths.

## Build the connections

1. **A, Meritie 10, upper Meritienaukio.** Face the covered approach from the bus stops on the raised street. Enter the second floor and descend by the local escalator bank or accessible lift connection to the lower Meritie hall. Keep the outside plaza stair separate. HSL groups both street floors under 1. The [opening notice](https://www.lansimetro.fi/uutiset/finnoon-metroaseman-meritien-sisaankaynnille-avautuu-uusi-kulkureitti-1-10/) dates the upper opening to 1 October 2026. Preserve both floor heights even if the terrain predates the street raise.
2. **B, same building, lower Meritienaukio.** Enter directly from the bike parking and Syvänsalmenkatu side near Ridarinreitti. Put the WC wall beside the entrance. Join A passengers here before the long descent. Model the local lift stop separately from the long descent until through service is confirmed.
3. **Meritie to V.** Run the long escalators and parallel accessible lift route from the lower hall to an intermediate landing. Turn into the level pedestrian corridor toward the C junction. Länsimetro quotes about 34.5 m rise and 78 m frame length for the long escalators alone. Neither value sets the horizontal run. HSL draws the lift alongside the incline. Verify its machinery, door orientation and actual alignment before fixing the shaft.
4. **C, Finnoonsilta 36.** Enter from the plaza east of Finnoonsilta near stop 11. Place the glazed entrance, WC and angled lift lobby at street level. Descend by lift only to V. Leave a walk between the C lift doors and the common downward bank. The stair by the street approach on HSL does not establish a public stair to V.
5. **V to M.** At the junction sign A/B toward the corridor and C toward the street lifts. Provide a separate pair of lift doors and a short three-lane escalator bank down to the west vestibule. Cross the glazed partition to the island. A passenger from C changes lifts at V. From B use the long lift route then the common lift. From A also allow a step-free transfer at B. No direct street-to-platform ride is established. Keep emergency doors outside public routing.

## Photo checks by viewpoint

Dates below are capture dates from the [operator album](https://www.flickr.com/photos/lansimetro/albums/72177720307592207/) unless marked otherwise. The 2022 Meritie exterior shows today's B. Ignore temporary fencing, detour signs and unfinished ground.

| Space and date | Camera and features to match |
| --- | --- |
| A, 1 October 2026 | [Approach along the canopy](https://www.flickr.com/photos/lansimetro/55564285893/) and [looking up from the outside stair](https://www.flickr.com/photos/lansimetro/55564338389/) show the upper bridge, branching supports and edge rails. [27 August, looking out](https://www.flickr.com/photos/lansimetro/55529777855/) puts the clock and escalator well inside the glass facade. |
| A to B, 5 July 2026 | [Lower hall facing A](https://www.flickr.com/photos/lansimetro/55377050911/) shows glass lift doors left of the local escalators and an A sign before opening. Compare the [August construction view](https://www.flickr.com/photos/lansimetro/55460912128/) before aligning terrain. |
| B, 9 November 2022 | [Front](https://www.flickr.com/photos/lansimetro/52516534875/), [along the canopy](https://www.flickr.com/photos/lansimetro/52516602818/), [inside looking out](https://www.flickr.com/photos/lansimetro/52515580717/), [WC corner](https://www.flickr.com/photos/lansimetro/52516534725/) and [reverse oblique](https://www.flickr.com/photos/lansimetro/52516602698/) locate the projecting portal, tactile strip and screens. |
| Long bank | [Down](https://www.flickr.com/photos/lansimetro/52515579847/) and [up toward the bright head](https://www.flickr.com/photos/lansimetro/52516323534/), 9 November 2022. Compare [July 2026 shaft](https://www.flickr.com/photos/lansimetro/55377448400/) and [landing with Metro arrow](https://www.flickr.com/photos/lansimetro/55377448385/), both 5 July, for black ceiling strips, concrete returns and clear turning space. [PES upper transition](https://www.pesark.com/assets/images/art/Finnoo-and-Kaitaa-metro-stations_09.jpg) shows the glazing. |
| C | [13 July 2022 exterior](https://www.flickr.com/photos/lansimetro/52214712190/) shows the recessed C portal. [Operator interior, August 2024 upload](https://www.lansimetro.fi/wp/wp-content/uploads/2024/08/finnoo-finnoonsilta.png) and [PES wider angle](https://www.pesark.com/assets/images/art/Finnoo-and-Kaitaa-metro-stations_10.jpg) show four door fronts around the corner, columns, clock and floor guides. |
| V and M, 9 November 2022 | [V corridor](https://www.flickr.com/photos/lansimetro/52516055141/) shows the light and dark floor seam. [Common lifts](https://www.flickr.com/photos/lansimetro/52516533925/) show both destinations above paired doors and escape doors to the right. [Short bank](https://www.flickr.com/photos/lansimetro/52516054571/) and [second frame](https://www.flickr.com/photos/lansimetro/52516533800/) show three lanes from below. These do not show the reverse view from V. |
| Island, 9 November 2022 | [West toward glazing](https://www.flickr.com/photos/lansimetro/52516602383/), [east along benches](https://www.flickr.com/photos/lansimetro/52516055046/), [south train doors](https://www.flickr.com/photos/lansimetro/52516054821/), [north boarding edge](https://www.flickr.com/photos/lansimetro/52516602088/) and [across to the panels](https://www.flickr.com/photos/lansimetro/52516323934/). Compare [opening day, 3 December 2022](https://commons.wikimedia.org/wiki/File:Finnoo_metro_station.jpg) and the [architects’ views](metro-finnoo-kaitaa.md). |

## Fit and verify

- Keep [the compiled island](../compiler/metro_kivenlahti.py) on ways 1107365177 and 1107365178. Its −35.70 m is a [2012 design level](metro-kivenlahti-track.md), not an as-built survey. [Extension assembly](../compiler/metro_west_extension.py) currently emits empty entrances. Add separate A, B and C threshold anchors and shared landing nodes in compiler coordinates. Survey footprints and N2000 thresholds first. Never scale the cutaway.
- In [stationFrame](../src/metro/stations/frame.ts), x runs east from 0 to length (nominally 90 m). Facing west, blue waves are left on +z, south toward Helsinki via Matinkylä (2441601). Art panels are right on −z, north toward Kivenlahti via Kaitaa (2441602). Preserve the eastern service wall. In [pesInterior](../src/metro/stations/finnoo-kaitaa.ts) cut through the solid backing at x = 0 behind the two decorative glazed bays for Finnoo only. Continue the vestibule west beyond the island. Keep Kaitaa’s opposite landing unchanged.
- Still obtain measured floor levels, shaft centres, corridor bends and widths, bank runs, door clearances and overhead sections. Missing angles include C from inside toward the street, C doors at V, the reverse corridor, A lift controls, both tunnel mouths and cab views. The transfer at B is a conservative routing assumption. Verify lift stop lists and whether passengers can stay aboard from A.
- After implementation walk A, B and C to both edges and back by each available mode. Repeat step-free with escalators disabled. Check thresholds against both plaza grades, collisions through the west glazing, readable return signs at V and clear train doors. Recreate the linked island views and ride both directions through the ceiling transitions. The isolated checks below cover parts of this plan. Packed-city verification remains open.

## Local vestibule check

The [west vestibule](../src/metro/finnoo/west.ts) connects M and V to the [Meritie halls](../src/metro/finnoo/meritie.ts). The model now climbs 4.6 m from the packed island to V. The 14.4 m run and two through cars are estimates. The south side of V now opens to Meritie. The north side opens to the Finnoonsilta C corridor. The default island remains closed.

After building, run `node --test tests/metro-finnoo-*.test.mjs`. For an isolated WebGL inspection, pass `openFinnooWest: true` to the Finnoo PES interior and attach the vestibule group to the same scene. Use a 70° vertical field of view, 800 × 450 and the plan's world coordinates with heights relative to M. Look from (−4, 1.63, −3) to (9, 2.4, −3) through the screen and from (2, 1.63, −2.95) to (15, 6, −3) up the escalators. Check the right wall for depth ties. Reverse from (22, 6.2, −3) towards (12, 4, −3). Face the lift lobby from (12, 1.65, 2.8) towards (18, 1.65, 2.8).

## Local Meritie check

The 1 October 2026 HSL map above sets the order of the transfers. Reproduce the horizontal fit with `python -m compiler.metro_finnoo_access .local/sources/extent/osm/Helsinki.osm.pbf /tmp/kivenlahti21.json`. The two long escalator traces on ways 1107365163 and 1107365164 give a centreline run of about 66 m. The November 2022 view down the bank shows a middle lane between them. The inclined car follows way 1107365165. Compare the lower landing with the July 2026 Metro arrow view.

The B entrance at (−13148.41, 1954.32) faces the lower plaza. A at (−13175.42, 1940.04) opens onto the raised approach. The two local escalators follow ways 1563523062 and 1563523063. Both glazed through cars stop at B and A. They sit beside the bank near nodes 14231558758 and 14231558759. The model keeps the published 34.5 m rise between V and B. The [plaza plans](#meritienaukio-deck-and-lower-plaza) suggest about 6.3 m between B and A. The corridor bends, car dimensions, door sides and canopy lengths remain estimates.

The focused tests walk through the west screen to both canopies and back at 15 and 60 Hz. Repeat each journey on lifts alone. Check that the closed landing doors stop a walker before calling the car. These tests end at the local approaches. The separate C test covers the lift change. Street and train continuity still need a packed city.

Use the same camera as above. Pass the first and third coordinates to the indicated frame, and add the second coordinate to the M height.

| Frame | Eye | Target | Check |
| --- | --- | --- | --- |
| `plan.world` | 22.4, 6.2, −2 | 22.4, 6.2, −17 | Turn off V, destination board and floor seam |
| `meritie.long.world` | −3, 6.2, 4.5 | 1, 6.2, 4.5 | Inclined car header and clear sill |
| `meritie.long.world` | 60, 37.2, 0 | 30, 22.2, 0 | Return view down the shaft and ceiling grid |
| `meritie.hall.world` | −5, 40.7, 5 | 11, 41.2, 7 | B lift pair left of A escalators |
| `meritie.hall.world` | 4, 40.7, 6 | 0, 41.2, 0 | WC wall and lower street doors |
| `meritie.hall.world` | 21, 47.03, 8 | 29, 47.03, 8.8 | Clock, upper glazing and canopy |

For the software WebGL check, freeze the escalators at one second and shift both eye and target 0.1 mm along the first axis. Compare the two frames for solid patches that change colour. The first pass exposed a depth tie above the inclined lift. The revised header clears the lift casing. Fine tile joints and step edges still alias at distance. The isolated scene omits the surrounding plaza and uses simplified glazing.

## Meritienaukio deck and lower plaza

[Espoo’s street project](https://www.espoo.fi/fi/hankkeet/meritien-ja-ridarinreitin-katusuunnitelma-syvansalmenmetsan-puistosuunnitelma)
explains why the ground raster misses the entrances. The city raised Meritie
above the old Hylkeenpyytäjäntie grade. The board approved the plans on
13 December 2023. Read the circled design heights separately from the
existing heights on [7480/002A](https://admin.espoo.fi/sites/default/files/2024-02/7480_002A%20Meritie.pdf).

| Surface | Evidence and model choice |
| --- | --- |
| A | The upper plan pairs +9.7 with old +2.2 near the station. Use +9.7 m for the level deck and door. The street side slopes away. Stop the local walk before the bus stops. |
| B | The lower inset marks +3.4 on the paved bike plaza and +3.0 by the path. Use +3.4 m at B and under the deck. End before the downgrade. |
| Stair | [7480/401](https://admin.espoo.fi/sites/default/files/2024-02/7480_401%20Meritienaukion%20kansirakenne.pdf) shows three flights, turns, branching canopy supports and 700 mm concrete piers. The +7.83 line marks the underside. Neither that line nor the +5 section reference is a landing. |
| V | Subtract the published 34.5 m from B to get −31.1 m. Keep M at −35.7 m. The inclined car, four C cars and common lift pair meet at V. |

These are design anchors. No finished sill survey was available. The model
approximates the rounded stair with two square turns and 36 equal rises.
It estimates the pier spacing, canopy framing, bicycle stands and glass
returns. Walk from A along the deck to (42, 14), turn down through
(42, 7.58) and (47.6, 7.58), then cross (47.6, −2.8) to (0, −2.8) and B.
Look back from the lower flight at the underside and the rails. Compare
the two October photos and the November B views above.

Use `fitFinnooWest(station, quality, sample)` only with validated N2000
finished surfaces. The callback receives world x, z and either `deck` or
`plaza`. Return undefined for a missing layer. A bare terrain raster cannot
supply the elevated walk. The fit samples each approach at intervals of
at most one metre. A missing or nonfinite sample, a door more than 30 cm
from its design anchor or a path more than 15 cm from its door rejects the
whole fit before scene allocation. These are local modelling tolerances.
A valid fit moves the halls, lifts, stairs and portal contacts together.
The isolated factory keeps the design defaults. The loopback doors remain
closed and the fit has no public caller.

The focused CPU suite passed 32 tests on 20 December 2026. At 15 and 60 Hz
it covers both local cars, the incline, the four C cars, both common cars,
all escalator lanes, the outside stair and all three thresholds. The
direction checks trace rays to sign faces and record canvas drawing calls.
They check the left turn from C and the right turn from Meritie toward M.
Check legibility, stair framing, the revised short bank and actual street
joins in WebGL after the bake. The older render notes below predate this fit.

## Isolated Meritie street handoffs

Call `meritiePortals(scene, surfaceKey)` with one `createFinnooWest` scene and the host's surface key. Both doors share the group's contact, update and disposal. Mount and advance it once. Keep the west island opening enabled in an isolated scene. The factory leaves the station inventory and public registry unchanged.

The [1 October 2026 A approach](https://www.flickr.com/photos/lansimetro/55564285893/) and [view up the outside stair](https://www.flickr.com/photos/lansimetro/55564338389/) show how the pale guardrail turns past the branching canopy supports. The upper walk passes north of the opening in OSM relation 21457927, between outer way 1563523074 and inner way 1563523073. In hall coordinates walk from (50, 14.95) through (36, 14.95) and (36, 8.82) to A. The [B front](https://www.flickr.com/photos/lansimetro/52516534875/) and [reverse view](https://www.flickr.com/photos/lansimetro/52515580717/) show the flush paving at the lower doors. Follow way 1569649057 from (−0.3, −9.6) across the path at (0, −3.09) to B. These are bounded portions of the plazas. The new outside stair and bike stands occupy the lower plaza. Onward street paths remain outside the model.

The matin40 city stops at x = −12096. Neither door has a packed street tile. To reproduce the ground check, convert (25497000 + x, 6673000 − z) from EPSG:3879 to EPSG:3067 and sample the containing cell of MML L4131E. The A threshold and walk start give 2.325 and 1.986 m N2000. B gives 2.059 and 1.691 m. Neither pair establishes the finished plaza grade. The city plans above supersede the earlier 10.8 and 5.2 m estimates. Keep the handoffs out of public routing.

Run `node --test tests/metro-finnoo-*.test.mjs` after building. The CPU checks cross both thresholds in both directions at 15 and 60 Hz, probe the floor and overhead space, and check the glass, canopy posts and stair opening.

### Isolated WebGL check, 20 December 2026

Use the 21-station supplement and the extent PBF with the inventory command above. Sample the containing cells of `extent/helsinki/raw/terrain.tif` at (25497000 + x, 6673000 − z). The companion `coverage.tif` reads 2 throughout. The 1 m output grid resamples the same MML 2 m ground source, so this is an independent check of the fit using the expanded input, not a second survey.

| Hall points from street to door | Ground in m N2000 | Previous floor in m |
| --- | --- | --- |
| A (50, 14.95), (36, 14.95), (36, 8.82), (29.25, 8.82) | 1.920, 2.193, 2.117, 2.296 | 10.8 |
| B (−0.3, −9.6), (0, −3.09), (0, 0) | 1.773, 2.151, 1.973 | 5.2 |

The mapped thresholds fall in the same cells as the model doors. The ground difference between doors is only 0.32 m. It cannot resolve the two storeys shown by HSL and the operator. The later plan-based fit keeps the two approaches separate.

Render the high-detail group in Chromium WebGL 2 at the settings above, 1.6 m above each walk point facing the next. Look out from (21, 8) at A and (0, 4) at B. Look across the stair opening from (36, 8.82) toward (42, 11) and along B from (5, −2) toward (−4, −1). The software render showed both openings clear and the upper guardrail turning around the void. Compare the A stair photo with the [B canopy underside](https://www.flickr.com/photos/lansimetro/52516602818/). Low diagonal braces crossed walkable space beside the posts. A now forks above the 2.25 m clearance check and B uses straight roof beams. The framing dimensions are estimates. That earlier isolated view exposed the shaft beyond the deck edge and lacked the exterior stair, surrounding ground and transparent canopy glazing. The 15 and 60 Hz checks exercise walking and clearance separately from the still views.

## Isolated Finnoonsilta C and lift change at V

Use `finnooWestPortals(scene, surfaceKey)` for A, B and C together. The three
thresholds share one contact and one scene. C starts three metres outside
OSM node 10110998628 at (−13138.7944, 1799.2806). Its 2.04 m floor rounds
the 2.038 m L4131E terrain sample at that node. The finished level, facade
angle, WC position and apron limits are estimates. No packed street joins it.

Follow the 1 October 2026 HSL map and the C and V photo pairs above.
The four glazed fronts follow nodes 10132487407–10, facing the walk at
10132491423. Each car takes 35 seconds in motion from the OSM duration.
The [8 December 2022 lift footage](https://www.youtube.com/watch?v=Vfi_wZ3JBlA&t=255s)
and its description give four 40-person / 3,000 kg cars with glass doors.
Compare the [landing and cabin](https://www.youtube.com/watch?v=Vfi_wZ3JBlA&t=215s)
and the [walk around the bank](https://www.youtube.com/watch?v=hoLtugTkaks&t=840s)
with the [reverse approach](https://www.youtube.com/watch?v=hoLtugTkaks&t=900s).
The storyboard frames show a dark floor guide, grey lining and overhead strip
lighting. The fitted 2 × 3.3 m cars open on opposite sides at C and V.
The bank is one arc at V and C. See [the rebuilt halls](#rebuilt-halls-and-street-fronts-21-december-2026).
Car dimensions and plate positions are estimates. There is no
public stair or direct C–M car.
Follow “Vaihda hissiä / Byt hiss” to the common pair, turning left at M
signage. Return through V towards Finnoonsilta / Finnobron.

After building, run `node --test tests/metro-finnoo-*.test.mjs`. Check the
three street crossings, call from C while the cabin is at V, call from V
while the common cabin is at M, walk through the west screen and return.
Repeat for all four cars at 15 and 60 Hz. For WebGL use the camera above
with absolute heights. In `finnoonsilta.silta.world` look from (13.8, 3.67, 3)
towards (17, 5.3, 10) for the arc of doors. In `plan.world` look from
(80, −29.4, 113.6) towards (66, −29.9, 115) for the rear gallery. Compare the turn from (22.7, −27.67, 11) towards
(22, −27, 2). The isolated shell simplifies the reflective glass, fixtures
and ceiling. Train boarding, both tunnel mouths and street continuity
remain outside this check.

### C street landing and approach

The [July 2022 street view](https://www.flickr.com/photos/lansimetro/52214712190/)
shows two pale display panels, dark paving bands, a metal recess and the
C sign at its outer edge. The [operator view into the hall](https://www.lansimetro.fi/wp/wp-content/uploads/2024/08/finnoo-finnoonsilta.png)
shows blue rails and a suspended lift sign. Compare the
[PES view across the landing](https://www.pesark.com/assets/images/art/Finnoo-and-Kaitaa-metro-stations_10.jpg)
for the studded junction, dark guides and column in front of the four cars.
The guides fan out to all four calls in the model. The exact branches,
inner door line and rail layout remain estimates. Both door sets stand open.

The local slab measures 12 × 6 m in the model. The estimated 2 m recess
and 2.2 m inner vestibule share a 3.4 m walking opening. The slab runs out
level with the banked street on three sides.

Run `node --test tests/metro-finnoo-west.test.mjs` after compilation.
At 15 and 60 Hz walk from both sides of the slab through C and back.
Check the rails, screens and outer limits reject steps. The CPU rays
sample the opening at ankle, eye and overhead heights and continue from
the junction to each lift. For a future client check, face the portal
from (0, 3.67, −5) and look back from (0, 3.67, 7) in the façade frame.

## Rebuilt halls and street fronts, 21 December 2026

[Finnish Architectural Review 1/2023](https://www.ark.fi/en/2023/01/finnoo-metro-station/) prints PES-Architects' floor plan, section and site plan with photographs by Kari Palsila. They replace several estimates above.

| Part | Evidence and model choice |
| --- | --- |
| C lift bank | The plan draws one circular bank with concentric walls. [lift-fan.ts](../src/metro/finnoo/lift-fan.ts) puts four cars on a radius of 8.6 m, 27° apart, about a centre fitted to OSM nodes 10132487407–10 and the shell. Passengers board from the concave side at C and leave on the outer side at V. The radius carries an uncertainty of about 0.3 m. |
| C hall | The hall follows the façade line of footprint 988405304, about 35° off the platform axis. The pale ceiling, column, clock and dark lift glass follow photograph 065. |
| V | The corridor meets the round lobby through the glass gate. The gallery wall is concentric with the bank. |
| Rock | Photograph 077 and [Länsimetro's V view](https://www.flickr.com/photos/lansimetro/52516055141/) show sprayed concrete hanging in long vertical folds, lit from the soffit and from the dark paving. [rock.ts](../src/metro/finnoo/rock.ts) models the folds and bakes that light. The individual folds are invented. |
| Floor guides | V has a dark band 1 m wide with a pale line on its left. Halls A and B have one narrow pale line. Every line keeps its width and turns on a joined curve. |
| Street fronts | Photographs 036 and 048 show dark glass with white reeds at random angles. The skins follow footprints 737312588 and 988405304. Heights of 8 m at C, and 4.7 and 7.6 m above floor A, are estimates from the section. |

### Ground at the doors

The packed ground predates the raised plaza. It lies near +2.0 m at B, where [7480/002A](https://admin.espoo.fi/sites/default/files/2024-02/7480_002A%20Meritie.pdf) gives +3.4. [ground.ts](../src/metro/finnoo/ground.ts) banks the resident tiles up to the paving at 1 in 4 at B and 1 in 12 at C as they load. Trees and lamps move with it. Ground below +0.5 m stays, so the river keeps its bed. Remove this step when the city bake carries the surveyed plaza.

Deck A stands at +9.7 m and ends at a rail. The bake has no raised Meritie to join. Reach A by the outside stair from the plaza.

With a packed city, run the passenger journeys through all three doors:

```sh
METRO_LOCAL=/path/to/.local METRO_WEST_FILE=$CITY/matinkyla.json \
METRO_KIVENLAHTI_FILE=$CITY/kivenlahti.json KIVENLAHTI_CITY=$CITY \
node --test --test-name-pattern="M1 passenger" tests/metro-finnoo-west.test.mjs
```

## Kivenlahti loopback ride

Run `python -m qa.metro_matinkyla --local PATH_TO_LOCAL --matinkyla /tmp/matinkyla21.json --kivenlahti /tmp/kivenlahti21.json` against the archived geometry20 directory under PATH_TO_LOCAL. Only the verified Kivenlahti extension on loopback with `?qa&west=kivenlahti` mounts the west room. A, B and C stop at closed doors. The archive has no Finnoo street continuation.

Choose Monday at noon, M1 from Matinkylä toward Kivenlahti. Step off at Finnoo and use the north opening in the west screen. Ride the first common lift from M to V, turn north and follow the floor stripe to the four C lifts. Ride to C and check the closed entrance hint. Call a different car to C, descend to V, walk back and call the other common lift to V. Ride to M and return to an open westbound train door.

On 20 December 2026 the local Chromium Metal client completed that path at both 15 and 60 Hz with the journey movement and support methods and the live lift buttons. The arrival was M1 service 1122 and the next boarding was 1129. Compare the west screen, common bank, V turn and C lobby with the photos above. Door glazing and landing finishes remain simplified. The transfer distances and door orientation are still estimates.

### The bend toward C

The [operator's low view of V](https://www.flickr.com/photos/lansimetro/52516055141/)
shows a dark, irregular surface under spotlights opposite pale concrete.
The change of paving colour is flush with the pale guide. Compare the
[platform lift landing](https://www.flickr.com/photos/lansimetro/52516533925/)
before walking to the bend. [Continuous footage toward C](https://www.youtube.com/watch?v=hoLtugTkaks&t=750s)
confirms the relief on the right. The owner's corridor photo shows the
rock rolling over toward the black soffit, recessed uplights in dark
paving and transverse lights over the concrete side. The curved profile,
aggregate texture and fixture spacing are estimates.

From west-local (22.12, 11.5) on V look toward (66, 94.1) at eye height.
Reverse the view at the lift bank. Check that the joints of the pale floor
stop at the guide and the wall meets the ceiling without blocking travel.
Run the Finnoo west tests for clearance and the round trip at both rates.

The V corridor keeps its pale full-width floor and centre stripe aligned
with the lobby opening. The owner’s photograph shows the dark paving in
a separate recess beyond the downlights. Its modelled depth of about
2.4 m is an estimate. The round-trip test crosses the strip into the
recess and back at both simulation rates.

### Local street checks on 20 December 2026

I checked the 1 October HSL station map, 15 operator photos and the
owner’s view toward C against the client. The glazed opening on V sits
at (66, 94.1) on the stripe. Stand at (60, 82) facing the opening to
check the lettering and both jambs. The dark rock bay adds space on the
right and leaves the door centred on the pale corridor.

In local QA, tiles -69_9 and -69_10 must both decode before any entrance
opens. The fit samples the centre and 35 cm to each side at intervals
of at most 25 cm. Water, blocked paving and unrelated walls close the
route. C follows the measured doorway height within 30 cm of the model
and allows the larger of 15 cm and 8% of the distance from the door.
The packed setts drop from +2.017 m to +1.838 m over the first 3 m.
The old 15 cm limit rejected the whole station. At Meritie the ground
must match the interpolated L4131E samples within 35 cm. The deck at
+9.70 m and plaza at +3.40 m use the separate Espoo plan elevations.
These tolerances are modelling choices. Only the two replaced building
shells are suppressed. Check the closed prompt with geometry20 alone
and its absence on all three accepted approaches.

After building, run the following against the archived service. Leave
KIVENLAHTI_CITY unset for test ground. Set it to the completed kiven92
city root to exercise the packed terrain and add
`--terrain "$KIVENLAHTI_CITY"` to the client command.

```sh
export METRO_LOCAL=/path/to/.local
export METRO_WEST_FILE="$METRO_LOCAL/matin-rebuilt22.json"
export METRO_KIVENLAHTI_FILE="$METRO_LOCAL/kiven-rebuilt22.json"
export MATINKYLA_CITY="${KIVENLAHTI_CITY:-$METRO_LOCAL/matin40}"
node --test --test-concurrency=1 tests/metro-finnoo-west.test.mjs \
  tests/metro-finnoo-kaitaa.test.mjs tests/metro-west-clearance.test.mjs
python -m qa.metro_matinkyla --local "$METRO_LOCAL" \
  --matinkyla "$METRO_WEST_FILE" --kivenlahti "$METRO_KIVENLAHTI_FILE"
```

Chromium 160 on Metal at 1050 × 650 showed both platform approaches,
the common bank, V corridor, lift landings, long escalators and the three
entrances. For the island views face west from west-local (-36, 3) and
east from (-3, -3). The line 12 check covered five frames per direction
at each rate. The archived client returned from the closed C threshold
at 15 and 60 Hz in both directions. With two injected test tiles the
client also transferred to the street walker and back via C and via B
then A at both rates. The scripted journeys used the actual December 14
M1 runs 1155 to 1210 and 1122 to 1129. The archive returned a 404 for
vehicle-mark.json during these runs.

### Packed street checks on 20 December 2026

[HSL’s map index](https://www.hsl.fi/matkustaminen/reitti_ja_asemakartat)
still linked the 1 October diagram. The 24 operator views above show the
separate A and B approaches, lift change at V, common escalators and both
island edges. They do not establish finished street grades. The
[banked ground](#ground-at-the-doors) replaced two sloping ramps on
21 December 2026.

* From B, walk off the plaza to the gravel paths or to Meritie. From A
  take the exterior stair down to that plaza. For a step-free trip
  between the upper deck and native ground, use the local lift inside
  and exit at B.
* From C, walk off the apron on any open side. An obstruction on either
  approach closes the station.
* Check the C lobby from five metres outside the door. Look down the
  long escalators from long-local (69, −1.8) with pitch −0.44.
  The terrain and sea must stay outside the lobby, shafts and stairs.
  Keep the V door and stripe on the original corridor axis.

With both western supplements and the 6,508-tile kiven92 build, the
packed tests cover C, B and A by lift and B and A by escalator from both
M1 sides at 15 and 60 Hz. The four C routes use different cars. Reboard
the next available train after returning to the same island edge. Eastbound
uses 1155 then 1210. Westbound uses 1122 then 1129 via C or 1137 via
Meritie. The local station and its approaches reject saves. Native ground
accepts a walking save after leaving either path.

The Metal browser check used the same journeys with the live Metro and
street walkers and restored the saved walking positions in a fresh session.
An initial synchronous script crashed Chromium after 11 journeys.
Separate runs per rate completed, as did all 12 journeys in a single tab
with two animation frames between journeys on the combined Kivenlahti
build. The cause of the earlier crash remains unconfirmed.
Bus stop connections beyond these paths, the upper street, reverse V
photographs and surveyed lift dimensions remain open. This test does
not activate Finnoo publicly.
