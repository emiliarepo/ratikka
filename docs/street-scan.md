# Look at every street on the graphics chip

`qa.street_scan` stands on every mapped street, path and stair of a built city, looks around, and lists places that look broken. It draws small pictures with WebGPU inside Node, so it needs no browser. Use it beside [the world check](world-check.md): that one walks, this one looks.

```sh
npm install --prefix .local/dawn webgpu@0.6.2   # once, 137 MB, not part of the game or of npm ci
export PYTHONPATH=.
python -m qa.street_scan CITY --json .local/looks.json
python -m qa.street_scan CITY --cells 20_0 19_0             # a few tiles take seconds
python -m qa.street_scan CITY --pause .local/one-lane       # wait while that file exists
python -m qa.street_scan NEW --json .local/new.json --against .local/looks.json   # what is new
python -m qa.street_scan NEW --json .local/new.json --against live.json earlier.json      # and what is free again
python -m qa.street_scan.sheet CITY .local/looks.json .local/sheet.png --kind 'gap under a house' --count 10 --seed 1
python -m qa.street_scan.sheet NEW .local/new.new.json .local/sheet.png --kind 'way blocked' --beside CITY   # both cities side by side
```

Pass `--map` when the source cache is elsewhere, as for the world check. After a change of the shader run `node qa/street_scan/check.mjs`, which tests it on a made-up house. That needs a graphics chip and the library, so GitHub only runs the tests of the rest.

## How it works

One Node process unpacks each tile with the code of the game: ground with its shifted points, house shells with their roofs, retaining walls, quays, noise walls and secondary decks. Every 10 m, and at every bend, it draws four pictures of 128 pixels at eye height. Each pixel holds what it shows, front or back, and the depth. A compute shader then counts the pixels of each fault and keeps the nearest, so only 96 numbers come back for each place.

| Finding | What the pixels show |
| --- | --- |
| `gap under a house` | The foot of a wall 0.15 to 1.8 m above the ground at that spot, with something behind it visible below |
| `inside of a house` | The back of a wall less than 1.6 m above the ground, seen from outside the house |
| `spike of ground` | Steep paving whose top stands more than 0.4 m above nearly everything around it, often at the end of a retaining wall |
| `ground across`, `wall across`, `house across` | Something between knee and head in the middle of the way, before the next place |
| `thing across` | The same for a tree, lamp, bench, bin, rack or parked car |
| `nothing below` | The ground seen from below, or no ground where the tile has some |
| `wall not drawn` | No pixels: a cut in the house data names a triangle that it does not lie in, so the game leaves out that wall or roof |
| `low headroom` | On a walk below a deck outside a house, the gap from the ground to the deck surface is under 2.2 m. The size is the missing clearance in metres. The scan records this even where no camera fits. |
| `step in the way` | No pixels: the ground or deck jumps by more than 1 m from one metre of the way to the next, outside houses |
| `earth on a track` | No pixels: ground more than 0.8 m above the rails within the width of a vehicle, where the map source has the track in the open |

The list is sorted by pixels, so what fills most of the view comes first. `size` is the gap, the height of the spike or how high the obstacle reaches, in metres. For `wall not drawn` it is the area of the triangles in square metres.

`--against` takes the report of an older city, made with the same version of the tool. Its `.npz` file must lie beside it, because it has the heights. The answer comes in this order:

1. Ways that had no step of over 1 m and have one now, nearest to a line first, with the step in each city and its place. Look at these first. They are `way blocked` in the `.new.json` file, which the sheet can draw.
2. With more reports, such as one of a city that was not published: which of its new steps are gone again. The first report is always the one that counts as before.
3. How many findings of each kind came and went, and the new ones. A finding is new when the older city has none of its kind within 12 m, so one that moved a little is known.

The older city is not the truth, so a change is no fault by itself. `way raised` and `way lowered` list places where somebody now stands more than 1 m higher or lower than there, once for every 20 m. Each row has the largest step in the way before and now, and whether the map source has a bridge above the place or a tunnel below it. A hill that returns over a mapped tunnel is right.

Where decks lie over the ground, the scan follows the whole way and takes the levels on which it climbs least. A street over the mouth of a tunnel stays on its deck, and a path on the roof of a tunnel does not fall into the pit below. Flights of stairs count where the city has them. Most stairs have none and are only ground.

These are not reported:

- A house at the end of a way or beside a mapped passage, where a door is likely. The distance is the 2.6 m of the world check.
- Missing ground seen from below or on a deck.
- The walls of a house around somebody whose way leads through it.
- A single wall of a house that faces the wrong way. The compiler keeps one side of a sheet that the survey has twice. The game draws both sides of every house wall, so nobody sees a hole.

## What it costs

The whole city, 885,000 places on 7,000 km of ways, on an M1 Max that was busy with other work:

| | |
| --- | --- |
| Processor | 184 s, one core |
| Graphics chip | 68 s |
| Memory at the most | 1.0 GB |
| From start to end | 6 to 8 minutes |

Unpacking the tiles and building the houses takes most of the time, not the pictures. More pixels or more places cost little, and a second graphics chip would not help.

## How far to trust it

Three houses that once floated on line 11 and 12 are silent in the city of 23 December 2026. Lifted by a metre in a copy, all three are found.

Twenty random findings of the whole city, judged from their pictures only:

| Right | Unclear | Not a fault |
| ---: | ---: | ---: |
| 14 | 4 | 2 |

- Right were lamps, trees and racks in the middle of drawn paths, spikes, ground across a path and a house on one.
- Unclear were ground beside a tall wall, a wall that a path only touches, and two corners of houses.
- Wrong were a natural slope and a ragged bank.
- `thing across` is two thirds of the list. The boxes for racks and cars are rough.
- `house across` does not know a door in the middle of a way. Use the world check to decide whether a way is closed.
- `nothing below` mostly means that the eye stood under a bank or a deck. Read it as a lead for a wrong height of the way.

## What finds which fault

Each kind of fault should have something that finds it. A dash means that nobody finds it yet, so those are the next steps.

| Fault | Street scan | World check | Something else |
| --- | --- | --- | --- |
| Floating houses | yes | yes | |
| Open or missing house walls | yes, also from the data | - | |
| Spikes of ground | on paved ground | kerbs with teeth | |
| Way blocked by ground, a wall or a house | as a lead | yes | `qa/wall_openings.py` |
| Trees, lamps and cars in the way | yes | yes | |
| Room for trams and trains | - | yes | `qa/rail-clearance.mjs` |
| Step that nobody can take | yes | yes | |
| Earth over a track in the open | yes | - | |
| Bridge without a deck, step at its end | - | yes | |
| Water above its shore | - | yes | |
| Holes that only the ground shader cuts | - | - | pictures |
| Faults inside or on stations, landmarks and large tram bridges | - | - | station walks |
| Invisible walls, and walls to walk through | - | - | station walks |
| Wrong surface under a street | - | - | pictures |
| Two surfaces in one plane | - | - | flicker checks of the web edition |
| Mirrored or cut signs, missing textures | - | - | pictures |
| Shapes that only exist in snow | - | - | pictures |

## What it leaves out

- Holes that the client cuts into the ground around Metro and railway stations. They exist only in its shaders, so sea that shows through beside an entrance is not found.
- Station models, landmarks, the six large tram bridges and Pasilansilta. Near them a finding can stand in front of a model that hides it.
- Colours. A street that turns into grass looks whole here.
- Whether somebody can walk through a wall. The world check walks.
- What stands in passages, underpasses and stations below the ground.
- Dead ends. A way that ends at the wall of a garage ramp counts as blocked when that wall moves by a metre.
