# One authority over heights

A plan for the ground. It stays here while the work runs, then its rules move to [terrain](terrain.md).

## The problem

About forty places in the code write the ground, and each one can undo the last. In the city prepared on 23 December 2026, 125 places have a new step of more than 2 m on or beside a way. For 102 of them we know the cause:

| Cause | Places |
| --- | ---: |
| A tunnel mouth without an opening | 29 |
| A step beside the way, not on it | 25 |
| A bed for a track that is on a bridge or in a tunnel | 26 |
| The street solver | 8 |
| The last steps of the stage | 8 |
| Other | 6 |

## The rule

The map decides who owns a point of the ground, and the owner decides its height. Each point has one owner. A pass may write a point if its rank is the same as the owner's or higher. The survey itself is never written, so every pass can read it.

| Rank | Owner | Height comes from | May write |
| ---: | --- | --- | --- |
| 1 | Authored place, fitted Metro tile, station door | Its own module | Its own outline |
| 2 | Track on the ground | Railhead | The bed. Nothing for a track on a bridge or in a tunnel |
| 3 | Platform | Platform edge | The platform and 1.5 m around it |
| 4 | Opening: tunnel mouth or underpass | The street that leads in | The trench |
| 5 | Street, then path, then stair | The street solver | The way |
| 6 | Soil | Survey, banked to its neighbours | Everything else |

An authored place outranks the rest only inside an outline that it names. Outside it, its banks count as soil and stop at a way. Without that line the rule would still allow the hill beside the Pasila bridge to cover the streets in front of a tunnel, because an authored pass laid it.

The survey smears a wall over several metres, and the wall step may level that smear only where it is soil. Beside a way, the solver has already set the level.

The owner also decides the paint. A point that belongs to a street or path gets paving, even where an older city survey shows a lawn or the ground of a railway above.

Water keeps its surveyed level. At a level crossing the track wins, and its height is fixed for the street. Walls own nothing. They may move points sideways onto the wall line, by up to 1 m, also on a way, because that changes no height. They change heights of soil only, close to the wall. House feet change the house and leave the ground alone.

## The order

1. Read the survey and the water.
2. Decide, without writing: which tracks are on the ground, where bridges and openings are, and how high each deck must be to clear what is below it.
3. Lay the track beds and platforms.
4. Solve streets, paths and stairs together. Tracks, decks and doors are fixed heights. A mapped wall is a break, and each side is solved on its own. The steepest allowed ramp is a limit in the solver.
5. Cut the openings and lay the decks.
6. Bank the soil between them.
7. Set walls, then house feet. A wall reads the owner and level on both sides of a step, and decks count as ground there, so no parapet crosses a road that runs on over a bridge.

A walk through a stop under a bridge belongs to the paths that meet its ends. If the ground survey at the crossing rises more than 2.5 m above both entrances, the street solver carries their grade through the stop. Bridleways crossing under a bridge keep the survey on the open stretches. A path running entirely under a road deck takes its grade from the paths at both ends if an approach rises more than 2.5 m in one road width. Clear all four corners of each metre cell its centre line crosses.

At a bridge end the road owns its landing, even at the edge of a railway cutting. The extra two cells that protect its approach stop at the edge of that street, so a lower road beside it stays clear. A path crossing below the corner of the road keeps its own floor. So does a lower path leading to a separate bridge alongside. Where a ramp carries the path over the railway, meet the ground at the outer edge of the last slab and leave the space under the ramp open.

When clearing the lower path leaves an outer lane over the cut, the bridge carries the road until all its lanes meet the bank. Follow continuous deck returns past the first strip of level ground. Match the slope at the bridge joint and the height across the road at the bank.

The bridge solver measures clearance from that floor and fits the deck to the laser returns in sections up to 24 m long. Check the whole way from bank to bank. Each slab should be within 0.5 m of the scan, with at most three percentage points of grade change at a joint.

On a long straight slab, a continuous scan can show a crest that a straight line between the banks would miss. Fit the rise together with both ends, checking the grade at each bank and the clearance along the curve. At a fork the packed edges share the junction point. A ramp may raise its own approach, but a separate lower street beside it keeps its level.

Several passes work against this today. Tram beds and water are laid before the streets and again after them. `train_room.py` lifts a deck when its streets can no longer follow. `retaining_walls.py` and `ramp_ground.py` reshape streets that are finished, and the ramps run a second time after the walls. `restore_ground.py` puts back the published ground in the places where the rules still do worse. Each of those places is a fault of the rules and goes when its rule is right.

## How a pass is stopped

- Every write goes through `land.put(points, heights)` inside `with land.writing(name, rank)`. The grid is locked otherwise, so a writer that nobody listed stops the bake. For now a pass is only counted: how many of its points belong to a higher rank. From step 3 on, `put` leaves such points alone.
- The bake saves the owner and the last writer of each point beside the city, with the hash of the tile. The stage reads them, counts its own steps in the same way and writes `ground.json`. None of it goes into a release. Packed, the record of 19,262 tiles is 77 MB. See [which pass wrote it](terrain.md#which-pass-wrote-it). Each opening is saved too: its mouth line and direction, floor, headroom, the ground above and its owner, the side lines of the cut, the ways that go in and whether a station draws the portal. Points on a tile edge have the same owner in both tiles. A tile taken from a published city counts as authored.
- After each pass a check lists the points it was refused, and the steps over 1 m that are new on a way. It measures the ground as drawn, with the sideways moves along walls. A fault then names its pass.

## Steps

Each step is one pull request. The city can be built after each of them.

| Step | Change | Removes | Try it on |
| ---: | --- | --- | --- |
| 0, done | Beds only on the ground (#1061), stairs (#1078), tunnel mouths (#1088), passages below the railway (#1089) | The list of viaducts | Patterimäki, Mallaskatu, Kehä I, Eskolankaari |
| 1, done | Owners, one function for every write, refusals counted for each pass of the bake and the stage. Heights are the same to the last bit | Copies of the code that changes a finished tile | Ten areas and the 94 million points of the inner city |
| 2 | The solver reads the untouched survey, with the rail as a fixed height | The first tram bed | Leppävaara (-7340, -5573) |
| 3 | The railway steps of the stage respect the saved owners | `lower_tracks`, `keep_cover` and other lists of exceptions | Ilmala, Huopalahti, Kivistö |
| 4 | Ramps become a limit in the solver, 15% on streets and 35% on paths. Decks are lifted before it runs | `ramp_ground.py`, the late lift in `train_room.py` | Linnanrakentajantie |
| 5 | Mapped walls become breaks in the solver, and the wall step stops at a way | The parts of `retaining_walls.py` that reshape ways, level paving beside a wall and guess which side is up | The 37 ways that a wall closes |
| 6 | Authored places name their outline and write through `land.put`. Drop each one that the general rules match within 0.2 m | Some of the hand-made patches | One place at a time |
| 7 | A refused write stops the build | The repairs that then find nothing to do | Whole city |

A step is done when its tiles have no new step over 1 m on a way, ordinary street tiles nearby are unchanged, and somebody has looked at pictures of both. Steps 2 to 5 change the whole city, so each needs one full bake at the end. They can share it.

## What step 1 counted

Measured on 25 December 2026. "Refused" is what a pass would lose if it stopped at a stronger owner. "On ways" counts points of streets, paths and stairs, and "steps" are places with a new step of more than 1 m on one of them. A place is 32 m wide.

The bake of the whole region:

| Pass | Points | On ways | Refused | Steps |
| --- | ---: | ---: | ---: | ---: |
| Street solver | 125,572,659 | 55,722,875 | 368,590 | 4358 |
| Tram beds, second time | 2,518,575 | 1,100,988 | 0 | 98 |
| Decks of streets (`road_decks`) | 849,532 | 289,456 | 5651 | 516 |
| Dry and shore bridges | 191,918 | 61,818 | 2995 | 130 |
| Tunnel mouths | 26,484 | 2837 | 1659 | 87 |
| Line 15 passages | 25,664 | 9211 | 5979 | 42 |
| Line 15 bridges | 14,292 | 3355 | 6173 | 11 |
| Passages under houses | 13,079 | 740 | 0 | 12 |
| Safety cut under rails (`protect_railheads`) | 2116 | 29 | 736 | 0 |
| 36 authored places together | 792,004 | 165,398 | 0 | 128 |

The solver presses 341,508 points of track, by up to 8.7 m, and 27,082 points of platforms. The second tram bed repairs most of it. Authored places are never refused, so what they take from others is listed in the report of the bake instead.

The first passes run before the owners are known. This table is from the inner city, 94 million points:

| Pass | Points | Refused | Steps |
| --- | ---: | ---: | ---: |
| Hand-made landings and the square of line 9 | 167,434 | 0 | 22 |
| Tram beds, first time | 2,474,992 | 40,714 | 62 |
| Water, first time | 30,927,328 | 44,658 | 492 |
| Water, second time | 15,529 | 2752 | 29 |
| Shore bridges | 64,076 | 17,667 | 52 |

The shore bridges do write on ways, with 22,745 of their points.

The steps of the stage. The railway is counted in the whole region, the others in 2764 tiles from Leppävaara to Kulosaari:

| Step | Points | On ways | Refused | Steps |
| --- | ---: | ---: | ---: | ---: |
| Ring Rail | 626,918 | 10,195 | 5540 | 45 |
| Other railways and their slabs | 1,243,317 | 14,815 | 26,693 | 39 |
| Published heights, kept where they are close | 11,121,260 | 5,268,460 | 0 | 31 |
| Humps and banks at bridges (`under_decks`) | 12,934 | 6438 | 2663 | 73 |
| Ramps | 14,131 | 5361 | 703 | 45 |
| Walls | 364,261 | 48,921 | 60,648 | 1004 |
| Ramps after the walls | 359 | 135 | 14 | 0 |
| Restored places | 4279 | 2082 | 0 | 18 |

Every eighth point that the wall step moves lies on a way. Its steps are counted on the grid alone, without the sideways moves that put a step on the line of its wall, so many of the 1004 are the walls themselves. Of the published heights only 10,045 points moved more than 0.2 m.

## What can share a bake

| Bake | Steps | Goes away, by a rough count of lines |
| ---: | --- | --- |
| 1 | 2 and 3 | First tram bed and first water 10, `lower_tracks` and `keep_cover` with their lists 60, `protect_railheads` 15 |
| 2 | 4 and 5 | `ramp_ground.py` 200, the late lift in `train_room.py` 100, in `retaining_walls.py` about 110, second ramps 5 |
| 3 | 6 and 7 | One place at a time, the restored places and `restore_ground.py` 240 |

Steps 2 and 3 stop almost all refused writes of the bake and the railway, and the counts then show at once whether something else relied on them. Steps 4 and 5 rewrite the solver around ramps and walls and need fixed rails first. One bake for all four is possible, but a fault would be harder to trace.

Few authored places already match the general rules within 0.2 m. The writes of `vanhahalli` and `meilahti` are gone: without them 215 points of the inner city change, none by more than 8 cm. Three more move little, but have to wait:

| Pass | Points | Moved more than 0.2 m | Waits for |
| --- | ---: | ---: | --- |
| `north.canals` | 997 | 8, up to 0.55 m | The bank at the end of Hiekkasilta |
| `surface_cover` | 3 | 1 | Decks that keep the ground below them |
| `decks.cut` | 1859 | 91 | The same |

For the last two, centimetres count. All these modules also build steps, railings and paving, which stay. `yard.forecourts`, `toivo`, `bridge_paths` and `decks.profiles` never write at all. The other authored places in the inner city each move between 80 and 67,526 points by more than 0.2 m. They need the later steps, or stay authored.

## Open questions

- Railway heights are final only in the stage, after the bake. Step 3 works around that. Moving the railway into the bake would be cleaner, but it is a larger change and can wait.
- Tunnels longer than 60 m open for 18 m only. A drive through them needs a floor under the city and is not part of this plan.
