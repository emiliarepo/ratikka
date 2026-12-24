# Bake only what changed

A proposal. No code exists yet. It builds on [one authority over heights](https://github.com/emiliarepo/ratikka/pull/1090).

## What it would save

Most changes to a rule or a source touch a small part of the city, but a full bake takes 104 minutes each time. With districts, a change in a few of them would take about 30 to 40 minutes. This is an estimate from the times of the steps, not a measurement.

| Step | Now | With a few changed districts |
| --- | ---: | ---: |
| Network, survey, streets on the ground, bridges | 18 min | 18 min |
| Land cover | 26 min | 1 min |
| Path gaps, outer streets, paving | 10 min | 1 min |
| Painting and planting | 21 min | 2 min |
| Buildings | 3.5 min | 3.5 min |
| Tiles | 16 min | 2 min |
| Road joins and lamps | 8 min | 3 to 8 min |

A change that reaches every tile, such as a new colour for asphalt, still takes the full time. So does a new survey.

`area_bake.py` already gives a picture of a few tiles in minutes. Districts would help with the full bakes that follow, about one or two a week.

## How the state splits

A district is 4 by 4 tiles, 768 m each way, as the street solver and the ramps use now. The regional city has about 1,200 of them.

| Part | What it holds | Scope |
| --- | --- | --- |
| Frame | Tram and train lines with their heights, timetable, authored places, chains of streets, decks | Whole city, always built |
| Ground | Heights, water, later the owner of each point | One grid, always built |
| District | Surfaces, paint, plants, props, lane lines, houses and packed tiles | Kept and used again |

A district reads the frame, the ground and the sources in its area and a rim around it. Its key covers all of these and the code of the steps. This is what `scripts/remember.py` does for walls and ramps. A district with a known key is not computed.

## How far each rule reaches

| Rule | Reach | Fits a rim |
| --- | --- | --- |
| Street solver | 200 m for streets, 24 m for ground | Yes, it works in such blocks today |
| Land cover, path gaps, outer streets | One tile and at most 12 m around it, by the shapes that touch it | Yes, already split by tile or feature |
| Banks, refitting of soil | 6 to 32 m | Yes |
| Paint, kerbs, planting | A few metres | Yes |
| Surveyed trees | 3 m | Yes |
| Bridge decks and passages below | The whole deck and its approaches | Stays in the frame |
| Lane lines | Up to the end of the street, which can be kilometres | Yes for painting. The chains stay in the frame |
| Lamps on streets without a survey | No limit, see below | Not today |
| Lamp register and road joins | 45 m, on finished tiles | Yes, as a last step like the ramps |
| Line 12 bed, railways, authored places | Their own length | Stays in the frame |
| Far horizon | Whole city | Built from finished tiles |

Three things have to change first:

1. **Estimated lamps.** Each one looks for the lamps placed before it within 24 m. Streets come in the order of the map, so a new lamp can move the next, and so on through the city. A fixed priority for each spot from its id would limit this. Lamps would move once.
2. **Heights.** The key of a district must cover the ground that the district reads. A pass that writes far away changes the key of tiles it only touches by rounding. `land.put` from the height plan shows which pass wrote each point, so this should come after its step 1.
3. **Shared lists.** Steps add to lists for the whole city, such as surfaces and counts. Each step must return the rows of its district instead.

## Proof and risk

- A district that is reused by mistake leaves an old street in the city. Every bake would compute some reused districts again and stop on a difference, and a release could use an empty cache.
- A bake with an empty cache must equal the present bake byte for byte, apart from the lamps in point 1.
- Memory does not get much better. Workers mostly share the pages of the main process. The main process is the large one, and most of it is the frame and the ground.

## Cost

Four pull requests, one after another: lamps, returned rows, the key and the reuse of districts, then the last steps on tiles. The first three need one full bake each to prove them, or one together.

## Recommendation

Wait. First land the faster stage and the trials with the final look, then step 1 of the height plan. If there is still more than one full bake a week after that, build this. If only one part is wanted now, keep the land cover: 26 minutes, one input that rarely changes, and none of the three obstacles.
