# Desktop terrain timing

Compare whole tiles at `dc6f0f9` with 96 m patches at `7a55551`. The two builds used the same seven-station city and audio. Only the terrain module differed in the compiled view directory. See [the image comparison](ilma.md#desktop-ground-in-motion--15-december-2026) for the geometry check.

## Repeat the comparison

Build both clients with the same dependencies. Set `A` to the whole-tile web directory and `B` to the patched directory. Serve local files only. Run these commands separately with no other browser benchmark running.

```sh
nice .venv/bin/python qa/terrain_cost.py "$A" "$B"
nice .venv/bin/python qa/sun_cost.py "$A" "$B" "$B" "$A" "$A" "$B" "$B" "$A" "$A" "$B" "$B" "$A" \
  --width 960 --height 540 --views tram return --frames 120 --warmup 40
```

The [moving check](../qa/terrain_cost.py) opens one page at a time and checks the game context for Metal. Each client starts with fresh browser storage. Six pairs alternate which build goes first. Each row gives the middle and 95th percentile samples at sorted indices 60 and 114 of 120. Missing GPU support gives `null`. A disjoint clock, invalid query or missing result fails the run.

- At noon, release the holding brake at 8 m/s on line 12. Start 500 m along 12-0 or 500 m before the final stop on 12-1. Warm up for 40 frames. Advance by 1/60 s per callback.
- Ride east from Sörnäinen with the noon metro fixture. Start rendering about 300 m before the portal. Measure from 54 m inside the tunnel to 98 m outside. Advance by 1/15 s per callback to include the daylight transition. The simulation runs faster than real time here.
- Compare the initial and final camera matrices, route distances and drawing buffer sizes across all moving runs. The stationary [sun check](../qa/sun_cost.py) uses the exterior tram and return cameras at 13:00.

## Local results

Headless Chromium 160.0.8195.19 used ANGLE Metal on an Apple M1 Max. Both clients used High at 960 × 540. The host had other active applications. Timing includes shared machine load.

Counters cover the whole frame across passes. Submission measures elapsed time around simulation and rendering on the main thread. It can include driver waits. WebGL elapsed queries surround the same work on the GPU timeline. These times overlap. Callback intervals use animation frame timestamps. They include browser scheduling and exclude physical display and input latency. The replay omits interactive controls and HUD updates.

Each row reports the median of six runs per build. Brackets give the minimum and maximum across runs in milliseconds. Draw and triangle counts are medians of frame medians. A used whole tiles. B used patches. The stationary runs used four pairs before the moving test and two after it.

| View | Build | Draws | Triangles | GPU p50 | GPU p95 | Submit p50 | Submit p95 | Callback p95 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 12-0 | A | 950 | 2,315,909 | 5.82 [5.68, 6.00] | 9.02 [8.61, 9.80] | 7.80 [7.20, 8.40] | 9.20 [8.50, 9.90] | 16.75 [16.70, 16.80] |
| 12-0 | B | 954 | 2,278,277 | 5.70 [5.63, 6.09] | 8.94 [8.89, 9.53] | 7.85 [7.60, 8.30] | 9.35 [9.10, 9.60] | 16.80 [16.70, 16.80] |
| 12-1 | A | 1,127 | 3,140,564 | 7.12 [6.95, 7.22] | 10.25 [9.42, 10.84] | 8.95 [8.50, 9.60] | 10.00 [9.70, 11.60] | 16.80 [16.70, 16.80] |
| 12-1 | B | 1,135 | 3,065,300 | 7.00 [6.85, 7.10] | 10.58 [10.28, 11.50] | 8.80 [8.40, 9.40] | 10.20 [9.80, 10.60] | 16.75 [16.70, 16.80] |
| portal | A | 439 | 1,799,556 | 4.23 [4.03, 4.38] | 6.85 [6.70, 7.36] | 4.20 [3.90, 4.80] | 7.75 [6.50, 8.10] | 16.75 [16.70, 16.80] |
| portal | B | 443 | 1,761,424 | 4.40 [3.95, 4.45] | 7.09 [6.48, 7.46] | 4.25 [4.10, 4.80] | 7.80 [7.30, 8.10] | 16.75 [16.70, 16.80] |
| return | A | 667 | 2,784,440 | 5.10 [4.88, 5.32] | 7.21 [6.76, 7.57] | 4.20 [3.80, 4.30] | 4.95 [4.60, 5.20] | 16.75 [16.70, 16.80] |
| return | B | 681 | 2,765,624 | 5.04 [4.91, 5.07] | 7.49 [7.09, 8.00] | 4.30 [4.00, 4.70] | 5.00 [4.70, 5.40] | 16.80 [16.70, 16.80] |
| tram | A | 957 | 2,091,903 | 6.19 [6.08, 6.45] | 8.27 [7.86, 8.65] | 6.40 [6.00, 6.90] | 7.30 [6.80, 7.60] | 16.70 [16.70, 16.80] |
| tram | B | 967 | 1,997,823 | 6.12 [5.98, 6.19] | 7.99 [7.62, 8.69] | 6.45 [6.20, 6.80] | 7.40 [7.10, 7.70] | 16.75 [16.70, 16.80] |

All 7,200 queries returned positive results with no reported disjoint event. All moving camera endpoints matched. The trams moved 15.67 m outbound and 15.41 m inbound.

**Ship the geometry reduction.** The moving views submitted 1.6% to 2.4% fewer total triangles at the cost of four to eight more draws. GPU and submission time ranges overlapped in every view. Both builds stayed near the 16.7 ms callback cadence even when GPU time varied by several milliseconds. The portal GPU median rose by 0.17 ms and both tram medians fell by about 0.12 ms. These samples establish no reliable speed change. They cover short warm runs on one desktop at a modest resolution. They leave sustained performance, cold starts and phones open.
