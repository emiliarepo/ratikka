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

Three passes work against this today. Tram beds are laid before the streets and again after them. `train_room.py` lifts a deck when its streets can no longer follow. `retaining_walls.py` and `ramp_ground.py` reshape streets that are finished. `train_room.py` and `ramp_ground.py` arrive with the next map.

## How a pass is stopped

- In step 1 the bake compares the ground before and after each pass, and counts the points that belong to a higher rank. That also finds writers that nobody listed, and it cannot change a height. From step 3 on, writes go through one function, `land.put(points, heights, owner, pass)`, which leaves such points alone.
- The bake saves the owner and the last writer of each point beside the city, with the hash of the tile. The stage reads them, and they never go into a release. Each opening is saved too: its mouth line and direction, floor, headroom, the ground above and its owner, the side lines of the cut, the ways that go in and whether a station draws the portal. Points on a tile edge have the same owner in both tiles. A tile taken from a published city counts as authored.
- After each pass a check lists the points it was refused, and the steps over 1 m that are new on a way. It measures the ground as drawn, with the sideways moves along walls. A fault then names its pass.

## Steps

Each step is one pull request. The city can be built after each of them.

| Step | Change | Removes | Try it on |
| ---: | --- | --- | --- |
| 0 | Land what is written: beds only on the ground (#1061), stairs (#1078), tunnel mouths (#1088), passages below the railway (#1089) | The list of viaducts | Patterimäki, Mallaskatu, Kehä I, Eskolankaari |
| 1 | Add the owners and count refusals. Heights stay the same to the last bit | Nothing | Any ten tiles |
| 2 | The solver reads the untouched survey, with the rail as a fixed height | The first tram bed | Leppävaara (-7340, -5573) |
| 3 | The railway steps of the stage respect the saved owners | `lower_tracks`, `keep_cover` and other lists of exceptions | Ilmala, Huopalahti, Kivistö |
| 4 | Ramps become a limit in the solver, 15% on streets and 35% on paths. Decks are lifted before it runs | `ramp_ground.py`, the late lift in `train_room.py` | Linnanrakentajantie |
| 5 | Mapped walls become breaks in the solver, and the wall step stops at a way | The parts of `retaining_walls.py` that reshape ways, level paving beside a wall and guess which side is up | The 37 ways that a wall closes |
| 6 | Authored places name their outline and write through `land.put`. Drop each one that the general rules match within 0.2 m | Some of the hand-made patches | One place at a time |
| 7 | A refused write stops the build | The repairs that then find nothing to do | Whole city |

A step is done when its tiles have no new step over 1 m on a way, ordinary street tiles nearby are unchanged, and somebody has looked at pictures of both. Steps 2 to 5 change the whole city, so each needs one full bake at the end. They can share it.

## Open questions

- The wall step levels points within about 2.2 m of a wall, and often on pavements. Nobody has counted how many. Step 1 will.
- Nobody has checked yet whether the shore steps write on ways.
- Railway heights are final only in the stage, after the bake. Step 3 works around that. Moving the railway into the bake would be cleaner, but it is a larger change and can wait.
- One byte for each point is 0.7 GB for 19,262 tiles before packing. Nobody has measured it packed.
- Tunnels longer than 60 m open for 18 m only. A drive through them needs a floor under the city and is not part of this plan.
