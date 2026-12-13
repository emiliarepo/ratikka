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
