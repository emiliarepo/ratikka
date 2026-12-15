# Terrain uploads at block crossings

A 192 m tile uses the same land and edge textures at every detail level.
Desktop used to discard both textures with the old mesh. Three.js then
created new WebGL textures when the next mesh came into view.
`CityView.make` now passes the resident material to the replacement mesh,
as mobile already did. The old geometry still retires immediately.
Eviction releases the material and both maps. The queue order, load radius,
mesh resolution, shadows and visibility rules are unchanged.

## Reproduce the comparison

Use the expanded 32-direction city, audio and Playwright Chromium.
Save the emitted module from `0a701ae` after running `npm ci` there.
Copy it to `.local/base.js` in the revised checkout. Run these commands
from the revised checkout. Both profiles use the same city and client
apart from the selected module.

```sh
npm ci
cp web/view/city.js .local/final.js
for i in 1 2 3 4 5; do
  for side in base final; do
    .venv/bin/python qa/streaming.py --city-js ".local/$side.js" > ".local/$side-$i.jsonl"
  done
done
.venv/bin/python qa/streaming.py --check
.venv/bin/python qa/streaming.py --drive .local/before --city-js .local/base.js
.venv/bin/python qa/streaming.py --drive .local/after
.venv/bin/python qa/residency.py
FLORA_TILE=web/city/tiles/9_-10.rc node --test tests/{tiles,ilma,flora}.test.mjs
```

The profile renders a static camera sample every 35 m for 560 m on
12-0, 12-1, 15-1 and 10-0. The starts are 90, 6,800, 280 and 1,200 m
along each route. It drains the queue at each point, checks the requested
detail and renders at 720 × 405. These samples isolate streaming work.
The separate drive test advances the simulation at normal speed.

Each JSON line covers one route and preset. Sum the eight rows per run.
`changes` counts resident tiles changing level. `newMaterials` counts
replacements during those changes. `uploads` counts WebGL
`texSubImage2D` calls with a resident land or edge array. `repeats`
counts calls using an array already uploaded within that route sample.
`repeatBytes` sums those repeated inputs. A map uploaded before the
sample may count as a first upload again. These counters measure API work,
not GPU time, driver copies or retained memory.

## Local results

The city metadata SHA-256 was
`56fc76f040446547b3fc99fb39cffca836837dd51b2a82bc51dbaa874e9517c8`.
Across five alternating pairs on a busy Mac, each side processed 255
resident detail changes per run on Light and High combined.

| Per run | 0a701ae | Revised |
| --- | ---: | ---: |
| Replacement materials | 255 | 0 |
| Terrain uploads observed | 766 | 460 |
| Repeat uploads | 258 | 0 |
| Repeat input bytes | 215,484,180 | 0 |

The counts were identical across all five runs on each side. Total
`CityView.process` time had a median of 719.7 ms before (686.3–748.8)
and 682.8 ms after (660.2–702.6). The median longest call was 13.1 ms
(9.7–28.8) and 10.1 ms (9.5–10.7) respectively. The ranges overlap.
This timer includes tile construction and disposal, but excludes fetch
waits and subsequent WebGL calls. The upload reduction is repeatable.
A change in frame pacing remains unproven.

## Coverage and limits

The lifecycle check opens and focuses the map, then moves the tile at
`0_0` from high to middle detail and back. The baseline fails on the first
demotion. The revised client disposes the first geometry once and keeps
the material until eviction. A jump to line 15 followed immediately by
a return supersedes six reads. No stale tiles remain. In the separate
residency check all 1,926 watched buffers were collectible. Rails, overhead
wires and bridge draw counts matched on return and after context recovery.

The drive test uses 08:30, both line 12 directions, line 15 from Keilaniemi
and a walk by Kaisaniemenpuisto. The walking case starts with the selection
centre 31 m behind the player so a normal walk crosses the 34 m threshold.
Each run covers five simulated seconds at 15 or 60 Hz with one render per
step. The test saves the first and last moving frames and checks for ground
under the camera, GL errors and failed tiles. Across both presets that gives
16 runs and 32 images per build. Travel distances, selection counts and
final car counts matched. No new gaps were visible. The largest mean
absolute RGB difference among the 32 image pairs was 0.010 on a 0–255
scale. The images were not identical.

These short samples cannot rule out gaps elsewhere or establish sustained
frame pacing on a physical phone. See [memory checks](memory.md) for
longer journeys.
