# Sky and Baltic water

The sky traverses six levels of a shallow cloud bank, sampling a periodic
64³ R8 noise volume for shape, erosion and a short sunward shadow probe.
The projected path flattens near the horizon and blends into haze. Clear
weather bypasses the cloud loop. A warm lobe follows the existing low sun.
The original fixed moon and a sparse procedural star field fade in at night.

The sea uses an RG8 slope tile made from 16 periodic wave trains. Three
moving scales, a crossing wind direction and patches of stronger wind break
up reflected silhouettes. Mipmaps filter the shorter waves at distance.
The mirror projection maps slope changes into screen space. Both new maps
are generated once per sky, about 464 KiB combined including mip levels.
No downloads, new render passes or floating-point attachments are required.
The existing solar calculation, public uniforms, update call and caller's
reflection switches are unchanged.

## Repeating the captures

Use the journey QA stage scene with stock setup, WebGL2, neutral tone
mapping, 1440 × 900, time 80 s and wind 0.4. Serve the journey web directory
on loopback and intercept **/view/weather.js with the shader under test.
Save the stage capture function before stock setup and reset the stock game
view to exterior before stage shots. The stock presets are tower and cab
on 12-0. Stage presets are nihti, square (central), zoo (trees),
korkeasaarensilta (clear), nihti with rain, and midnight (night).
Additional stage shots use local xyz, vertical FOV in degrees and decimal hours.

| Shot | Eye | Aim | FOV | Hour | Season and weather |
|---|---|---|---:|---:|---|
| quay | 1535,5,-1136 | 1495,4,-1250 | 56 | 18.3 | summer clouds |
| moon | 2840,3,-431 | 2740,46,-500 | 59 | 1 | autumn clear |
| sun | 3020,5,-540 | 2948,13,-610 | 52 | 21.78 | summer clouds |
| gold | 3220,6,-360 | 3148,12,-430 | 53 | 22.26 | summer clouds |
| sea | 2960,2,-410 | 2910,-6,-510 | 62 | 15 | summer clouds |

## Measurements

The goal is 60 fps at 1440 × 900 on M1 Max. Headless Chromium 160 on
Apple M1 Max via ANGLE Metal produced the following requestAnimationFrame
intervals in milliseconds. Each run warmed 40 frames then recorded 180,
advancing shader time on a stationary prepared scene. The 544 × 312 planar
reflection refreshed every third frame except in the central cab where it
was off. The baseline used the original shader in the same engine.

| View | Original p50 / p95 / p99 | Revised p50 / p95 / p99 |
|---|---|---|
| Tower | 16.7 / 17.4 / 17.6 | 16.7 / 17.5 / 17.7 |
| Cab | 16.7 / 17.5 / 17.7 | 16.7 / 17.4 / 17.6 |
| Nihti | 16.7 / 17.0 / 17.2 | 16.7 / 17.5 / 17.7 |
| Gold | 16.7 / 17.1 / 17.2 | 16.7 / 17.6 / 17.7 |

For a lower-rate smoke test, the stock bridge cab advanced at 8 m/s from
3760 m for 80 frames, waiting two animation callbacks per frame. Reflections
updated every third frame for 50 frames then switched off. After 20 warmup
frames, p50 / p95 / p99 were 33.3 / 34.0 / 34.3 ms outbound (12-0) and
33.3 / 34.3 / 34.4 ms inbound (12-1). No shader errors appeared and sampled
WebGL getError calls returned zero. These short, display-paced samples
include scheduling noise and cannot establish GPU headroom, sustained
driving performance or iOS performance. No iOS device was tested.

## Visual limits

The tower now has broad violet undersides and pale lit edges. The bridge
reflection breaks into horizontal fragments and the low sun remains visible
through distant haze. Some cloud edges still flatten near the horizon.
The water plane has no physical displacement or wakes. Small bright glints
can shimmer, and direct water highlights do not trace local occluders.
With the mirror disabled, the fallback reflects a smooth sky gradient and
sun glow, losing cloud and shoreline detail. The midnight street remains
dark under trees. The moon is decorative and has no lunar calendar.
