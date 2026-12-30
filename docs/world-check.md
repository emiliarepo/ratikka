# Check a built city

`qa.world` looks for faults that a player would meet, and compares two cities. Run it on every new city before it is published.

```sh
export PYTHONPATH=.
python -m qa.world STAGE/city --against LIVE/city --json .local/new.json   # the whole of both cities
python -m qa.world STAGE/city --against LIVE/city --groups 'get through' 'vehicle clearance'   # 5 to 8 minutes for each city
python -m qa.world STAGE/city --against LIVE/city --cells -2_-2 5_-8       # four tiles of both take a minute
python -m qa.world STAGE/city --against .local/live.json --strict          # against a kept report
python -m qa.world.sheet STAGE/city .local/new.json .local/sheet.png --kind 'closed by wall' --count 8
```

The other three groups take about 14 minutes for each city on a busy Mac. Pass `--map` when the source cache is elsewhere: the `features.jsonl` inside its `extent/osm`, because the survey and its manifest are read from beside it. Without the map only doors and the room of vehicles are measured, and without the survey the heights are left out.

Keep the report of the released city as the baseline: `--against REPORT.json` saves measuring it again, also with `--cells`. Measure it again after the check, the map or the client changes.

## What it measures

| Group | Checks |
| --- | --- |
| `get through` | Opens the tiles with the code of the game and names those it cannot open. Walks every footway, cycle path, stair and passage and drives every street, with the ground and collision code of the game. Walls, railings and guard rails count even where the game lets people walk through them. A path is closed only when nobody gets past within 2.4 m. Steps from the platform to every open door of every tram, train and Metro stop, and walks from platforms and Metro entrances to a street. Walks every end of a bridge both ways, from 5 m on the bridge to 8 m past it, with room to step 1.2 m aside |
| `vehicle clearance` | Room for trams, commuter trains, the Metro and lorries, every two metres. The check places roadside posts with the same tracks and signal heads as the game. |
| `height` | Ground against the survey at its own resolution, without bridges, tunnels, cuttings and houses. The totals give the whole distribution, not only outliers. Streets that tilt or climb too much, and rails that run up a bank |
| `structure` | Bridges without a deck, with a step at the end or too low, filled underpasses, ground over tracks, steps at the edge of a path, and water on a slope or above its shore |
| `looks` | Floating and buried houses, leaning walls, kerbs with teeth, jagged railings, scraps of paving, and trees and furniture in streets or water |

A walk that climbs onto a deck above its way, or onto a heap, tries again from the ground 6 m earlier before the way counts as closed. A person steps aside onto ground up to 0.7 m higher, not more. Without these two rules, small changes of the ground made a way look closed in one city and open in another.

A finding is `severe` when somebody cannot get through, a vehicle drives through something, or a large part is missing. `seen` counts places near stops, entrances and lines. The list is sorted by how likely players are to come past.

## How far to trust it

Random findings were drawn and looked at in December 2026, each time at places not looked at before. Look at a new sample when you change a check.

| Group | Sample | Right | Not a fault | Unclear |
| --- | --- | --- | --- | --- |
| `get through`, severe | the third 30, after corrections | 28 | 0 | 2 |
| `get through`, severe, into an underpass | 29 | 28 | 0 | 1 |
| `vehicle clearance`, severe | all 46 of one city | 46 | 0 | 0 |
| `height` | 30, before corrections | 24 | 0 wrong numbers | 6 where the survey shows the ground below a built square |
| `structure`, severe | 30, before corrections | 25 | 5, most beside the landing of a bridge | 0 |
| `looks` | 30, before corrections | 7 | 0 | 23 leaning walls that nobody can judge from above |

Use only severe findings of the first two groups as a bar for publishing. They were judged from drawings and measurements, not from pictures of the game. Compare two cities in `height` rather than count it. `has a step at its edge` also counts a retaining wall that stands beside a path where it should, so more of them is not worse by itself. Leaning walls and steep banks are never more than `minor`.

## Streets on the rails

```sh
python qa/streets_on_rails.py STAGE/city LIVE/city
```

It takes half a minute and names each street or path that crosses a track of the Metro or the trains at the level of the rails, where cars and trains would drive through each other. The ground can be the floor of a hall while the street is on its roof. It fails on a place that the second city does not have. Ways that nobody may use are left out, because the rescue roads of the railway end on the track. In December 2026 the only such place with a covered track was Itäkeskus.

## Read the result

- A run stops when the city changes while it is measured. `release` in the totals names the version that was measured.
- The table never adds groups together. Look at WORSE before BETTER.
- `--strict` ends with 1 when players would meet more of any severe kind than in the other city.
- `ON THE TRACKS` lists the ground, houses, bridges, walls, guard rails and lamps that a tram, a commuter train or the Metro drives into. `--strict` fails on a single severe one, with or without another city, because a fault that both cities have is no better. Until December 25, 2026 the Metro drove through earth in about forty places, and no comparison said so. The client's own models of the Metro beyond Itäkeskus count, because its trains must fit through them. Other station models are left out of this rule.
- A finding is a lead. Draw a sample with `qa.world.sheet`, then look in the game before you change anything.
- `ENDS OF BRIDGES THAT CLOSED` names each end that is open in the other city and closed in this one. `--strict` fails on a single one, because ten ends that open do not help somebody at the one that closed. An end counts as `medium` in the table: about 7% of the walks were closed in each of the first two cities measured, and nobody has sorted the real faults from the rest. So compare, do not count. A kept report from before December 25, 2026 has no ends, so measure that city again.
- Places that both cities have come first and decide `--strict`. Faults along lines that only the new city has follow in a list of their own.

## What it leaves out

- Stations and tunnels below ground. The open Metro is measured from end to end, and the first 30 m of every tunnel, with the ground that the client takes away there. Beyond Itäkeskus the models of the stations and tunnels are measured all the way. Ground up to 50 cm above the rails is not reported.
- Overlapping faces, gaps between faces and anything that only the renderer draws. [Look at every street](street-scan.md) finds some of it. For the rest use the [picture checks](../.agents/skills/visual-check/SKILL.md).
- Underpasses are measured for ground that fills them, but nobody walks through them. Only the first 6 m from an open way are walked, to find a mouth that is closed. A mouth filled with a slope that people can climb is found by `structure`.
- Where the survey itself holds part of a bridge as ground, as at Ilmala, the bank under the bridge counts as the right height.
- A path whose whole length lies under another level is not walked.
- The map can be wrong or older than the survey. A path drawn through a real wall is reported.
