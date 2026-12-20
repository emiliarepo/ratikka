# The disappearing rock at Kruunuvuorensilta

The owner reported flickering islands under T6 in the score and credits edition's moving title. The acceptance check is continuous rock coverage as the camera moves, with the original sea level, glints, reflections, sky, support geometry and title path. The observations below come from a local WebGL 2 build.

## What disappeared

The smallest retained coastline, OpenStreetMap way w1490624102, almost vanished for a single frame and came back. Its flat interior is at +0.34 m N2000, just 14 cm above the sea. This is separate from Nimismies (w38355186), Emäntä (w38355187) and the old construction island (w1033592478). The [city project notice](https://kruunusillat.fi/tiedotteet/pylonin-tekosaaresta-karisiian-kutupaikka/) describes removing the temporary fill and forming a submerged spawning ground. The notice describes the plan. It does not survey the final rock heights. The existing [completed works override](../compiler/overrides/shore.json) already restores open water around the three retained outlines. No shoreline or elevation change is needed.

At 19/60 s into the title, hiding water exposed an intact terrain mesh. Hiding terrain removed the rock. The dropout survived disabling reflections, shadows and the optics pass including light shafts. It also occurred with antialiasing disabled on the direct WebGL path. Cell 16_-3 stayed loaded at the same detail level during the failure. Increasing the near clip from 0.065 to 0.6 m recovered the rock, as did subdividing the water alone at the original near clip.

The depth comparison at a grazing angle was unstable with two triangles spanning the entire 20 km plane. [The sea mesh](../src/view/weather.ts) now uses 100 divisions along each axis, keeping triangle legs to 200 m in one draw. This adds 19,998 triangles without changing the camera, shader, reflection cadence, water height or bridge footings.

## Repeat the check

Run `python qa/pylon.py --matrix` against a compiled web edition. Use `--web PATH --out PATH` to compare separate builds. The quick default checks desktop quality at DPR 1. The matrix runs the first two seconds at all three quality tiers, DPR 1 and 2, at fixed 15 and 60 Hz simulation steps. These are capture intervals, not a throughput measurement. Increase `--seconds` to 27.8 for an almost complete title cycle.

The [probe](../qa/pylon.py) loads the actual title at 1280 × 800 and advances the production stage explicitly. Each frame projects 220 points in the rock interior through the moving camera. Reading the canvas excludes the menu overlay. The interior margin avoids waves and the median discounts small moving occluders. Each run writes an animated PNG crop and five frames around the largest change under the ignored capture directory.

For this sunset shot the maximum median absolute luminance change between adjacent frames must stay below 30 on an 8-bit scale. Drift from frame zero must stay below 55 and median luminance below 125. The last condition catches a rock that remains hidden throughout. Other surfaces can reuse the registered sample comparison with their own visible points and lighting limits.

## Local observations

On Apple M1 Max via Chromium ANGLE Metal the unmodified score and credits build failed all 12 combinations. Maximum median changes ranged from 141 to 175. The patched build passed all 12 with a maximum change of 2 and maximum drift of 2. At DPR 2 the renderer capped the three tier widths at 1280, 1472 and 2176 pixels. A separate 27.8 s pass at 15 Hz kept the rock visible through terrain detail changes on tiers 0 and 1. The default tier crossed all three terrain levels. Short front-camera drives near T6 advanced 9.93 m on 12-0 and 9.94 m on 12-1 in one second at both step rates.

The low rock still looks very flat. Tiny dark specks near the shore and subpixel edge shimmer remain visible in crops. The test targets broad disappearances and brightness drift on the central rock. It cannot catch every edge artifact, and the short drives check route motion rather than rock visibility from the cab. Other GPUs and sustained frame cost remain unmeasured.
