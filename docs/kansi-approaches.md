# East Pasila approaches

These four landings replace the street joins in the [first crossing survey](kansi.md). Pedestrians can climb to the upper paths and the lower streets keep their own grades.

## Integration

After assigning `blocks.walls = building_walls(blocks,city)` in the bake, call `kansi.index_walls(blocks.walls, city)`. The occupancy stencil already consumes `city.kansi_blocks`. The client uses exact wall sweeps whenever the tile carries polygons, so the stencil alone cannot keep walkers out of retaining walls. Rebuild the city and run both checks below.

```
.venv/bin/python -m pytest -q tests/test_kansi.py
node tests/kansi-walks.mjs
```

The second check uses the baked grid, building walls, platform sections and client triangle lookup. It crosses six through walks from beyond their remote thresholds, follows both sides of the street below each span, checks the lower flights and tests four stop platforms in both directions. The original fixture uses synthetic terrain and checks wire and soffit clearances on lines 13 and 11.

## Sources and interpretation

Use the [Pasila inventory](pasila.md) and the existing northern Helsinki YLRE and OSM caches. No additional downloads or changes to rail heights. Upper bridge geometry keeps the four previously traced spans and their light wells. The approach strips follow YLRE street parts in local metres. End heights use approximate N2000 ties from the conditioned municipal grid. Retaining faces, ceramic courses, plinths, lights, individual step dimensions and handrails are modelling choices.

- Topparikuja follows s43439 and s43453 alongside the continuation of OSM w31229597. The lower southern stair uses s121988–90 and w45075750. Its first step is set back to leave a level crossing. The north side steps s136309 remain unmodelled.
- Opastinsilta uses s43486, s43488, s571363 and s43493 above Ratamestarinkatu. The lower centre flights follow s113424 and s113389, aligned with w35145274 and w35145276. The two elevated pavements stay separate beyond the bridge.
- Kirjurinkatu uses s533163 and the longer OSM stair w24552450. The south continuation follows w24424772 and w26345576. Street polygons s43361 and s43365 bound the separate lower road grades.
- Junailijankuja keeps the s43313 stair and s43318 western ramp apart, with the s639514 landing continuing into s43332. The south approach uses a continuous upper plaza. The secondary steps at s43335 remain simplified.

## Local review

The nine-cell partial bake covers columns −3 through −1 and rows −19 through −17. The contact solve also reads unchanged tiles outside this area. Compare each east and south metre-grid edge starting between the original span ends and within 8 m of its axis. The larger area extends 24 m past both ends and 24 m to either side. Values are maximum absolute height changes, in metres, including ground beneath solid structures.

| Crossing | Original street | Revised street | Revised larger area |
| --- | ---: | ---: | ---: |
| Topparikuja | 2.70 | 0.02 | 1.18 |
| Opastinsilta | 2.91 | 0.04 | 0.71 |
| Kirjurinkatu | 3.44 | 0.06 | 0.95 |
| Junailijankuja | 2.77 | 0.01 | 0.64 |

Repeat the summer clear-weather WebGL 2 cab views at 13:30 with 768 × 432 pixels, 57° vertical field of view and five 1/15 s simulation steps. Use 13-0 / 13-1 stations 4365 / 1534, 4580 / 1320, 4720 / 1179 and 4775 / 1109 m in table order. For the upper approaches, look outward from 2 m inside each end at eye height 1.6 m, aiming 10 m past it. Offset 3.8 m on paired spans and −4.5 m at the Junailijankuja stair. For street sides, place the eye 12 m either side of the axis, respectively 10, 3, 4 and 8 m inside each end. Aim at the corresponding bank 4 m past the end. Use 65° vertical field of view on foot.

Some untextured utility buildings obstruct oblique views. Banks beyond the street cuts and behind walls retain steep gradients. Stair treads sit over a continuous collision grade. These checks do not certify accessibility, surveyed dimensions, a full city bake or sustained frame pacing.
