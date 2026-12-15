# High ground materials

Run `npm ci` with the local city and audio installed, then run
`python3 qa/ground.py review`. Inspect the PNG and JSON files in
`.local/captures/ground/review`. Use `--quick` for High stills only.

The two line 12 sweeps travel at 6 m/s alongside the tram. Compare the
crossing and granite setts on 12-0 at 245 m with the asphalt and verge on
12-1 at 1,400 m. Check Rautatientori, the courtyard 48 m off the line and
the island stop for repeated patterns and abrupt changes in shade.
The full run checks the linked terrain and rain shaders on High and Light.
It advances the scene at 15 and 60 Hz in clear weather and rain. Snow is
a separate 60 Hz check. These are simulation steps, not measured frame rates.

High reuses the existing mipmapped grain channels for mineral colour,
asphalt aggregate and dry grass. Paving joints follow the projected pixel
width. Individual stone colours fade as rows become too small to resolve.
Rain uses the same recess and colour as the dry paving. The bridge shader
supplies those two values from its existing finish. Material IDs, tile
boundaries, markings, meshes and texture allocations stay unchanged.

In matched 960 × 600 Chromium Metal captures, the clear High road view at
60 Hz drew 626 calls with 486,657 active terrain vertices before and after.
The full renderer held 669 and 675 textures respectively. Streaming changes
the resident set between captures. The shader drops three noise reads on
High asphalt and adds arithmetic on stone. That capture did not measure GPU time.

The courtyard still has angular grass and sand boundaries. The crossing
still has a visible change in stone contrast with distance, and nearby
grass looks mottled. The shader cannot correct the ground polygons or
align each paving grid to its street.

## Integrated frame timings

A separate run measured the warmed renderer with the new daylight and trees in both builds. Use `python qa/sun_cost.py "$before/web" web web "$before/web" --quality 2 --views tram forest island sea tripla` with 001a01a in the first checkout. The second checkout was 6b121aa. Both used the same 2,171-cell fixture on an M1 Max with Chromium Metal at 1280 × 800. Each number is the mean of two runs. Each run warmed up for 30 frames and measured the next 90 using GPU timer queries.

| Camera | GPU median before → after, ms | GPU p95 before → after, ms |
|---|---:|---:|
| Tram | 9.19 → 8.64 | 11.79 → 12.27 |
| Forest | 7.35 → 8.14 | 10.02 → 11.89 |
| Island | 8.07 → 7.79 | 10.39 → 10.63 |
| Sea | 5.77 → 5.72 | 8.15 → 9.32 |
| Tripla | 7.69 → 7.49 | 11.63 → 11.75 |

All five comparisons retained the same draw and triangle counts. The 95th percentile frame interval was 16.8 ms or lower. Every GPU p95 rose, most in the forest. The build machine was also compiling tiles. These samples describe static cameras on this machine. They do not establish the cost during a loading spike or on a phone. Use the existing Light preset or Standard to keep this treatment off.
