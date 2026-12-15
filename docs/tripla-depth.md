# Tripla podium depth

The line 13 station report near (−726.44, 37, −3168.68) lands on a limestone pier at the south shopfront. The dark fascia and chalk pier both covered its first 40 cm at exactly the same height. A downward ray through the packed geometry hit two tops. The fascia now owns that area and the pier retains its outer 5 cm lip. All podium shopfronts share this construction. The five batches and 59,548 triangles without optional forecourt details are unchanged. Only the stone buffer changed.

## Reproduce

With the F city under web/city, run these from the root.

```sh
npm ci
node --test tests/tripla*.test.mjs tests/pasila2.test.mjs tests/landmark-depth.test.mjs
.venv/bin/python qa/tripla_depth.py
```

For a short run append `cap approach station`. For comparison use the same probe and browser-tooling source at dc06c62. Save the output directory between runs. Normal frames and magenta masks go to `.local/captures/tripla-depth`, named by view, preset (2 High or 0 Light) and simulation rate. The ray test samples both sides of each pier edge and the lip at three frontages, including open space beside the lip.

Headless Chromium 160 on M1 Max ANGLE Metal, 880 × 510, clear summer. Each pose runs for 2/15 s at 15 or 60 Hz. The probe freezes shadows and changes only Tripla stone from less-or-equal to strict less, then restores it. Counts include pixels changing by at least four RGB levels in any channel that reproduce exactly on restoration. Both rates gave the same counts.

| View | High before → after | Light before → after |
| --- | ---: | ---: |
| Pier close-up | 24 → 0 | 24 → 0 |
| Approach | 78 → 71 | 78 → 71 |
| Station | 34 → 34 | 31 → 31 |
| Pasila | 2 → 2 | 2 → 2 |
| Tripla street | 0 → 0 | 0 → 0 |
| Hall roof | 21 → 21 | 21 → 21 |
| Forecourt | 56 → 55 | 56 → 55 |
| 13-0 cab | 4 → 4 | 7 → 7 |
| 13-1 and both line 12 cabs | 0 → 0 | 0 → 0 |

Nine positions along the viewing direction, 1 mm apart, isolate distance changes with the scene held still. In the central 20 × 20 pixels the largest single step over 32 RGB levels fell from 372 pixels on High and 373 on Light to zero on both. Farther back the same crop includes real edges. Its peak fell from 63 and 64 to six on both. The fixed station frame changed by just one pixel over 32 levels on High at 15 Hz. Equal-depth counts alone miss conflicts when depths round differently.

Line 12 at 2,200 and 5,220 m is an off-site control. The probe only tests the Tripla material, so a zero there says nothing about unrelated cab or city geometry. Remaining roof, court and station ties are unresolved. These samples do not cover streaming transitions, sustained driving or frame delivery.
