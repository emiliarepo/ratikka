# Motion stability on line 12

The owner reported flicker on the free-standing printed stop plate and the horizontal cab buttons. This is a local comparison against the landings build on 13 December 2026. No public release was tested.

Run `python3 qa/stability.py current` with the compiled city, Chromium and the project Python dependencies. The stock scene harness renders the actual track, city, fleet, sky and shadows at 1440 × 900. Crops go under `.local/captures/stability/current`. Times below are simulation sampling intervals, not a frame-rate benchmark. Measurements used Chromium 160 on M1 Max via ANGLE Metal, 24-bit depth, 0.065–8000 m clipping and summer clouds at 14:00.

## Stop plates

A solid carrier ended 1 mm behind each print. At 46 m a conventional perspective depth step near the image centre is about 1.94 mm. The carrier could win the depth test in patches. The print now fills a hole in a perimeter frame and casts a shadow. The split fascia at shelters uses the same construction. Existing canvas mipmaps and anisotropy remain enabled.

The camera approaches both faces of the pole at H0342 and H0888 in ten 20 cm steps, starting at longitudinal offsets of 5, 24 and 46 m. The 28° lens tracks the plate centre. The rear approach at H0888 looks over the shelter. Each central crop is compared against a second render with only that fixture's solid body hidden. The paired PNG shows the first sample and its reference. This comparison isolates interference from the carrier even when lettering moves through the crop.

| 46 m approach | Original RGB samples differing by more than 24 levels | Patched |
| --- | ---: | ---: |
| H0342 −Z | 18.92% | 0% |
| H0342 +Z | 23.54% | 0% |
| H0888 −Z | 4.99% | 0% |
| H0888 +Z | 14.80% | 0% |

At 24 m the patched crops matched exactly. At 5 m isolated samples still differed, with mean absolute error at most 0.003 on the 0–255 scale. The fixture count matched all 24 platform records, with unique names. The test uses one player and no timetable traffic. It cannot rule out every live traffic overlap.

## Cab

The pedestal and shelf both ended at 1.1985 m. The pedestal now ends 10 mm lower. The illuminated inlay extends into the cap, preserving its visible top and the key locations. A ray between two boots checks for one shelf surface. A separate local check with the desk picker selected all 16 wing keys in each cab and exercised their 6 mm travel and return. Each key retained 72 vertices and 36 triangles.

The single sunlight shadow map covers 152 m in 2048 texels, about 74 mm per texel. Its centre moves in 0.5 m steps. Moving shadow coverage affects even the spaces between keys. Hiding overhead wires left the inbound 60 Hz mean error at 0.929. Disabling shadows reduced it to 0.585 but left peaks of 45 levels. Lowering just the pedestal yielded 0.886. The patch softens direct light on the desk and shelf, fades grain at its own sampling frequency and restores mip filtering with 4× anisotropy on the LCD. No global shadow, renderer or camera changes are needed.

The cab camera holds yaw −0.31 and pitch offset −0.65 radians at 60° vertical FOV. Start at 7610 m on 12-0 or 65 m on 12-1. Compare consecutive RGB crops with fixed instrument data. Each strip shows three frames and the maximum absolute difference per channel.

| Laajasalo key crop | Original mean absolute error | Patched | Peak before → after |
| --- | ---: | ---: | ---: |
| 12-0, 15 Hz at 3 m/s | <0.001 | <0.001 | 1 → 1 |
| 12-0, 60 Hz at 9 m/s | <0.001 | <0.001 | 1 → 1 |
| 12-1, 15 Hz at 3 m/s | 0.455 | 0.081 | 20 → 4 |
| 12-1, 60 Hz at 9 m/s | 0.929 | 0.166 | 21 → 4 |

For the 90° view, nine half-pixel lens offsets compare each intermediate sample to the average of its neighbours. LCD error fell from 9.700 to 4.495 or less. Fixed-view LCD error was zero throughout. The wide-view text looks softer. High-contrast key edges still step during pans. Key interpolation error changed from 1.362 to 0.981 inbound and 0.909 to 0.914 outbound. Distant print remains too small to read. This pass does not address thin wire shimmer elsewhere in the scene.

The regression limits are 0.05 mean error for the carrier comparison, 0.7 for travelling keys, 0.1 for the fixed LCD and 6 for LCD interpolation. These are local review thresholds. Inspect the strips before interpreting results on another GPU.
