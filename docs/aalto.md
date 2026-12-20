# Otaniemi campus on line 15

[CityView](../src/view/city.ts) loads the campus with both line 15 directions present. The owner asked for more than large red walls. Check that the tram-facing bays have visible reveals and stone sills, the brick courses remain visible near the doors, and the auditorium steps and library roof lights read from above. Keep the two open courts and all mapped approaches.

## Sources and estimates

The [Alvar Aalto Foundation](https://visit.alvaraalto.fi/en/destinations/espoo/) describes the stepped auditorium, dark-red brick, black granite and copper of the former main building and the library’s clerestories and skylights. This informs the visible finish at Otakaari 1, where the [regional source](region.md) records concrete. [Länsimetro](https://www.lansimetro.fi/en/stations/aalto-university-station/) and [ALA Architects](https://scandinavian-architects.com/fi/projects/view/aalto-university-metro-station) document the station entrance and weathering steel. [Aalto University](https://www.aalto.fi/en/locations/maarintie-8) identifies the former TUAS building. No photographs or downloaded artwork ship.

The local XZ rings in `src/landmarks/aalto/sites.ts` come from the compiled HSY and OSM footprints. Keep these seven IDs in the expanded city only.

| Part | Source ID |
| --- | --- |
| Undergraduate Centre and auditorium | bhsy103399529N |
| Learning Centre | bhsy103399530P |
| Library entrance | bw1267922277 |
| Metro entrance | bhsy103532949J |
| Maarintie 8 | bhsy101572424T |
| Western lobby | bw91227660 |
| Western office | bhsy1021879383 |

Roof steps, bay spacing, glazing, courses, signs and door positions are estimates. The entrance roofs at the library and western lobby have solid mapped collision. Doors face the accessible perimeter. They are exterior details and do not open. A Bloc remains with the existing Jokeri model.

## Replay

Run `python3 qa/aalto.py before` on the base build and `python3 qa/aalto.py final` with the expanded replacements and group enabled. Compare the PNGs and eye coordinates in `.local/captures/aalto-{before,final}`. Both line 15 keys use the same walking and overview poses. The cab and passenger cameras follow their own track. Each comparison advances one fifteenth of a second in one or four simulation steps. These are rendering checks, not throughput measurements.

For the closer overview, use the bird setup with camera XYZ (-6660, 96, -1630) looking at (-6574, 10, -1780). The distant water and city stop at the loaded scene boundary. The fan’s side returns and the rear block ends still read as plain brick from high angles. The western office door faces a grass verge. Neither a new path nor a change to the ground model is included.
