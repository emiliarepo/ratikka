# Check a built city

`qa.world` looks for faults that a player would meet, and compares two cities. Run it on every new city before it is published.

```sh
export PYTHONPATH=.
python -m qa.world STAGE/city --against LIVE/city --json .local/new.json   # the whole of both cities
python -m qa.world STAGE/city --against LIVE/city --cells -2_-2 5_-8       # four tiles of both take a minute
python -m qa.world STAGE/city --against .local/live.json --strict          # against a kept report
python -m qa.world.sheet STAGE/city .local/new.json .local/sheet.png --kind 'closed by wall' --count 8
```

Pass `--map` when the source cache is elsewhere: the `features.jsonl` inside its `extent/osm`, because the survey and its manifest are read from beside it. Without the map only doors and the room of vehicles are measured, and without the survey the heights are left out.

## What it measures

| Group | Checks |
| --- | --- |
| `get through` | Walks every footway, cycle path, stair and passage and drives every street, with the ground and collision code of the game. Walls, railings and guard rails count even where the game lets people walk through them. A path is closed only when nobody gets past within 2.4 m. Steps from the platform to every open door of every tram, train and Metro stop |
| `vehicle clearance` | Room for trams, commuter trains, the Metro and lorries, every two metres |
| `height` | Ground against the survey at its own resolution, without bridges, tunnels, cuttings and houses. The totals give the whole distribution, not only outliers. Streets that tilt or climb too much, and rails that run up a bank |
| `structure` | Bridges without a deck, with a step at the end or too low, filled underpasses, ground over tracks, steps at the edge of a path, water on a slope or above its shore, and platforms and Metro entrances from which nobody can walk to a street |
| `looks` | Floating and buried houses, leaning walls, kerbs with teeth, jagged railings, scraps of paving, and trees and furniture in streets or water |

A finding is `severe` when somebody cannot get through, a vehicle drives through something, or a large part is missing. `seen` counts places near stops, entrances and lines. The list is sorted by how likely players are to come past.

## How far to trust it

Thirty random findings of each group were drawn and looked at in December 2026, before the last corrections. Look at a new sample when you change a check.

| Group | Not a fault | What was done |
| --- | --- | --- |
| `get through` | 6, and 5 unclear | Paths on a deck no longer start below it. What only the game's own models block is `medium` |
| `vehicle clearance` | 8, all Metro | Stations and the dive at Itäkeskus are left out |
| `height` | 0 wrong numbers, 6 where the survey shows the ground below a built square | Compare two cities rather than count them |
| `structure` | 5 | Nothing. Most are paths beside the landing of a bridge |
| `looks` | 23 leaning walls cannot be judged from above | Leaning walls and steep banks are never more than `minor` |

## Read the result

- The table never adds groups together. Look at WORSE before BETTER.
- `--strict` ends with 1 when players would meet more of any severe kind than in the other city.
- A finding is a lead. Draw a sample with `qa.world.sheet`, then look in the game before you change anything.
- A new line brings its own findings. The totals say how many kilometres and doors each city has.

## What it leaves out

- Stations and tunnels below ground, and the open Metro beyond Itäkeskus, where the client clears the way itself.
- Overlapping faces, gaps between faces and anything that only the renderer draws. Use the [picture checks](../.agents/skills/visual-check/SKILL.md).
- Underpasses are measured for ground that fills them, but nobody walks through them.
- Where the survey itself holds part of a bridge as ground, as at Ilmala, the bank under the bridge counts as the right height.
- A path whose whole length lies under another level is not walked.
- The map can be wrong or older than the survey. A path drawn through a real wall is reported.
