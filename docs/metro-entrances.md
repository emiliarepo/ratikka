# Metro street transfers

Use `accessPoints(stations)` for the street prompt, map and return to walking.
Match on the station and entrance IDs. Letters can repeat within a station.
Prepare the street tiles first, then pass the chosen point and its route key
to `game.start({mode:'walk',key:point.key,point,time})`. The bearing faces the
walking route in radians clockwise from north. The key supplies an existing
tram session for the street simulation.

| Station | Exit | Street x, y, z in metres | Outward bearing |
| --- | --- | --- | --- |
| Ruoholahti | A | −1769, 3.73, 746 | −1.17 |
| Ruoholahti | B | −1769.45, 3.771, 753 | −2.89 |
| Kamppi | A | −891, 16.36, 139 | 1.08 |
| Kamppi | D | −657, 10.1, 32 | 0.97 |
| Rautatientori | A | −317, 4.14, −93 | −0.064 |
| Rautatientori | I | −303.4, 4.234, 42 | 1.53 |
| Helsingin yliopisto | A | 87.5, 6.34, −160 | 0.05 |
| Helsingin yliopisto | B | 72.6, 6, −253 | −1.54 |
| Hakaniemi | A | 194, 5.62, −1272 | −0.94 |
| Hakaniemi | D | 238, 2.82, −1059 | 3.08 |
| Sörnäinen | A | 813, 19.88, −1996 | −1.55 |
| Sörnäinen | B | 844, 19.85, −1999 | 2.18 |
| Sörnäinen | C | 875, 19.67, −1998 | −2.00 |
| Sörnäinen | D | 858, 19.74, −1969 | 2.97 |
| Sörnäinen | E | 902, 19.42, −1970 | 1.14 |
| Kalasatama | A north | 1727, 3.66, −1963 | 0.32 |
| Kalasatama | A south | 1725, 3.72, −1957 | 3.14 |
| Kulosaari | A | 3375, 10.52, −2098 | 3.10 |

The packed nodes identify the entrances. Runtime walls block the exact
Kamppi A and Rautatientori I coordinates. The offsets place the player on
nearby paving without changing the map. Vuorikatu uses the hand-built
landing height. Recheck the offsets and wall distances after a city rebuild.

Add the group returned by `createEntrances(stations,quality)` to the street
scene once. Call `update(eye,night)` each frame and `dispose()` on teardown.
The five-station pack adds two signs on the Itämerenkuja façade near
Itämerenkatu. A leads toward the street corner. B starts 4.45 m
west of the mapped node to clear the grass and stay within the 4.5 m
street prompt radius. At Hakaniemi A the walk follows Toinen linja uphill.
At D a two-sided sign spans the footpath between the raised Siltasaarenkatu
tram platforms. The exit faces south along that path.

In the five-stop pack, eight wall signs carry a projecting M, both station names and the exit letter.
University A retains the [Vuorikatu signs and stairs](yliopisto.md).
Several façades have no
modelled doors. On oblique approaches to Kamppi A and University B the M
is easier to see than the name. The same applies on Toinen linja. Summer foliage
can hide the A letter at Ruoholahti while leaving the M visible.

At Kurvi, A and B face opposite ends of the same building. C faces the street
from the façade across the narrow verge. D and E use two-sided signs. At E
the supports sit 2.5 m apart on the pedestrian island. All five starts use
the packed coordinates. D faces south along the paving because the westward
walk clips a kerb after 40 cm. The B inspection camera stands five metres
away to avoid a tree. On the return to C the projecting M is more visible
than the lettering.

At Kalasatama, both doors carry A. Use `n1110673069` for the north door and
`n1721173720` for the south door. Each walk starts on Hermannin rantatie
(Hermanstads strandväg) and heads away from the other door. [REDI](redi.md)
supplies the collision wall, the shared M and both Kalasatama / Fiskehamnen
signs. Check that the wall blocks movement four metres behind each start.
On the return walk the signs appear at an angle on the building side.

## Repeat the street checks

With the matching city and metro.rc installed under web/city, run

```sh
npm run build
node --test tests/metro-entrances.test.mjs tests/metro-map.test.mjs
METRO_FILE=/path/to/central/metro.rc node --test tests/metro-entrances.test.mjs tests/metro-map.test.mjs
.venv/bin/python qa/metro_entrances.py
```

The harness mounts the signs in the real street scene for an isolated
integration check. Inspect .local/captures/metro-entrances for the exit view,
the return approach and a frontal view eight metres from each sign except Kurvi B
(or the transfer at Vuorikatu). The frontal camera is for sign inspection only.
The walks start at the checked exit facing the street, run for six seconds, turn around and
walk back for six seconds. The client uses its own fixed simulation clock.

On the December Espoo city, all ten round trips passed at 15 Hz at noon and
60 Hz at 22:30 in both Light and High. The checks used summer clouds,
960 × 540 and a 66° field of view. Each walk covered 10.49 m outward and
finished within 0.04 m of the start. No spawn moved to a different position.
Pedestrians and traffic were visible in the samples. Other traffic phases
can briefly obscure a sign. This check covers the street side of the
transfer. It does not exercise the E prompt or the underground journey.

With the six-stop pack, the five Kurvi exits passed 20 round trips under
the same settings. Each start was unblocked at the packed height. Walks
covered 10.49 m outward and finished within 0.035 m of the start.
