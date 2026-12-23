# Look at every street on the graphics chip

`qa.street_scan` stands on every mapped street, path and stair of a built city, looks around, and lists places that look broken. It draws small pictures with WebGPU inside Node, so it needs no browser. Use it beside [the world check](world-check.md): that one walks, this one looks.

```sh
npm install --prefix .local/dawn webgpu@0.6.2   # once, 137 MB, not part of the game or of npm ci
export PYTHONPATH=.
python -m qa.street_scan CITY --json .local/looks.json
python -m qa.street_scan CITY --cells 20_0 19_0             # a few tiles take seconds
python -m qa.street_scan CITY --pause .local/one-lane       # wait while that file exists
python -m qa.street_scan NEW --json .local/new.json --against .local/looks.json   # what is new
python -m qa.street_scan.sheet CITY .local/looks.json .local/sheet.png --kind 'gap under a house' --count 10 --seed 1
```

Pass `--map` when the source cache is elsewhere, as for the world check. `node --test tests/street-scan.test.mjs` tests the shader on a made-up house. It is skipped without the library.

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

The list is sorted by pixels, so what fills most of the view comes first. `size` is the gap, the height of the spike or how high the obstacle reaches, in metres.

`--against` takes the report of an older city, made with the same version of the tool. It prints how many findings of each kind came and went, and lists only the new ones. A finding is new when the older city has none of its kind within 12 m, so one that moved a little is known.

These are not reported:

- A house at the end of a way or beside a mapped passage, where a door is likely. The distance is the 2.6 m of the world check.
- Missing ground seen from below or on a deck.
- A single wall of a house that faces the wrong way. The compiler keeps one side of a sheet that the survey has twice. The game draws both sides of every house wall, so nobody sees a hole.

## What it costs

The whole city, 885,000 places on 7,000 km of ways, on an M1 Max that was busy with other work:

| | |
| --- | --- |
| Processor | 197 s, one core |
| Graphics chip | 75 s |
| Memory at the most | 0.9 GB |
| From start to end | 8 minutes |

Unpacking the tiles and building the houses takes most of the time, not the pictures. More pixels or more places cost little, and a second graphics chip would not help.

## How far to trust it

Three houses that once floated on line 11 and 12 are silent in the city of 23 December 2026. Lifted by a metre in a copy, all three are found.

Twenty random findings of the whole city were looked at and compared with the packed data after the last correction:

| Right | Unclear | Not a fault |
| ---: | ---: | ---: |
| 13 | 5 | 2 |

- Right were trees, lamps and a car in the middle of drawn paths, three floating walls and a spike.
- Unclear were racks that only touch the middle of a path, a path that may end at a door, and ground at the end of a tall wall.
- Wrong were a low roof edge beside a path and a ragged shore.
- `thing across` is two thirds of the list. The boxes for racks and cars are rough.
- `house across` does not know a door in the middle of a way. Use the world check to decide whether a way is closed.
- `inside of a house` is also reported when a way really leads through an open hall.
- `nothing below` mostly means that the eye stood under a bank or a deck. Read it as a lead for a wrong height of the way.

## What finds which fault

Each kind of fault should have something that finds it. A dash means that nobody finds it yet, and the [tracking issue](https://github.com/emiliarepo/ratikka/issues/1166) lists the next steps.

| Fault | Street scan | World check | Something else |
| --- | --- | --- | --- |
| Floating houses | yes | yes | |
| Open or missing house walls | yes | - | |
| Spikes of ground | on paved ground | kerbs with teeth | |
| Way blocked by ground, a wall or a house | as a lead | yes | `qa/wall_openings.py` |
| Trees, lamps and cars in the way | yes | yes | |
| Room for trams and trains | - | yes | `qa/rail-clearance.mjs` |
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
