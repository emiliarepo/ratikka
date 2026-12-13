# Artic X54 driving position

[HKL’s Liikennepeili 3/2021, pp. 4–5](https://www.hel.fi/static/liitteet-2019/Kymp/HKL/LIIKENNEPEILI%203-2021_saavutettavuus.pdf#page=3)
shows the driver at a dark inclined desk with rotary selectors, a recessed
display and coloured keys. The driver describes separate door controls on
each side. The three LCD layouts, Finnish readouts, switch symbols, dimensions
and wiper motion are interpretations for play. No photograph is bundled.

## View and integration

Keep the first section eye at (0, 1.816, −2.962) metres, yaw zero, pitch
−0.087 radians, with **66° vertical FOV**. At 1440 × 900 the top of the desk
falls around row 635. All three displays fit, including the clock and door
state. A 62° view leaves less room below them. The master controller is
visible when looking down.

Pass the following optional values on each tram update alongside speed in m/s,
doors, doorSide, reverse, night and wireHeight.

| Field | Unit or meaning |
| --- | --- |
| weather, time | clear, rain or snow and absolute animation seconds |
| clock | Service seconds, displayed modulo 24 hours |
| traction, brake | Fractions from 0 to 1, brake takes precedence |
| nextStop, distance | Stop name and metres remaining |
| limit | Current speed limit in km/h |

Missing timetable values show dashes or blank space. Both X54 ends share
one instrument texture and one blade buffer. Door symbols use the common
door fraction and side supplied by the simulation. The second desk repeats
the same vehicle state, including direction and door side in the train's
frame. The buttons are visual details. No switch picking or individual leaf
diagnostics are included.

## Repeating the check

Use the streaming scene in qa/stock.py with its cab camera at 1440 × 900,
66° vertical FOV, pitch offset zero and speed 8 m/s. Set clock from the
scene hour, limit 40, traction 0.48 and the next route stop by chainage.
Use absolute time 0.36 s for moving blades. For rain set brake to 0.52
and traction to zero. Check these frames with the game UI hidden.

| Route | Chainage (m) | Hour | Condition |
| --- | ---: | ---: | --- |
| 12-0 | 234 | 14.45 | Clear and rain |
| 12-0 | 41.121 | 14.45 | Stopped with left doors open |
| 12-0 | 3760 | 20.1 | Clear bridge |
| 12-1 | 3760 | 23.5 | Clear night |
| 12-1 | 234 | 14.45 | Winter snow |

Use the stock station exterior preset for the nose and livery check.
In the dry cab test the renderer reported 469 calls and 46 textures,
compared with 467 and 46 before the edit on the same scene. These counts
do not measure frame rate.

The outboard blade tips remain visible at the edges in dry weather. During
a sweep the arms appear thin when viewed edge-on. The blades do not clear
a simulated water film. The small speed scale and switch symbols lose
definition at half resolution, particularly at night. The larger digital
speed remains the primary readout.

For the reduced-rate check, advance the car at 8 m/s for two seconds
with 15 rendered updates per second and compare the blade positions with
60 simulation updates per second. Every blade vertex matched at all 31
shared timestamps for 12-0 rain and 12-1 snow.

## Interior survey with the integrated game camera

Use the stage in `web/view/stage.js` with a 1440 × 900 canvas, quality and
resolution 1, shadows and reflections on, 66° FOV, summer and clouds. Prepare
drive mode at index 0, service time 56880, on 12-0 and then 12-1. Let five
frames advance at 1/15 s per frame after each camera selection. Choose the
view through `app.lens.choose(game, view)` before setting offsets in radians.
Change weather to rain on 12-1 for the blade check.

| View | game.seat | Yaw offset | Pitch offset | Check |
| --- | --- | --- | --- | --- |
| cab | — | 0 | 0 | LCD corners, lower windshield and both cheeks |
| cab | — | 0.58 | −0.45 | Grip, selector slot and left return |
| saloon | 6, 9, 25, 41, 58 | 0 | 0 | Upholstery, facing passengers and handholds |
| saloon | 9 | −0.28 | −0.36 | Cushion seams and plinth shadows |
| saloon | 25 | 0 | −0.8 | Wheel covers and aisle clearance |

The ochre follows the operator description linked in the vehicle notes.
The fine woven relief is a visual interpretation of the recycled leather.
The actual seat seams, grip, switch assignments and mouldings remain estimates.
The frame below the floor keeps its original underside and wheel centres.
The upper wheel arcs have covers under the seat banks.

Chromium on Apple M1 Max with Metal reported 295 scene calls in the 12-0 cab
and 338 at seat 9 before and after the edit. Summing indexed triangles across
the entire high-detail player hierarchy gave 70,040 before and 97,632 after,
including both cabs and moving parts. Both versions had 86 mesh instances
and 68 anchors. These counts exclude shadow passes from the model totals.
The simulation step tests camera integration and does not measure throughput.

Keep the cab framing for driving. Seat 6 gives a good mix of window and
interior. At some window seats the initial view is dominated by a mullion
or partition. Seat 18 is particularly obstructed. The headrest corners and
wheel covers still look angular close up, and the weave fades at distance.
