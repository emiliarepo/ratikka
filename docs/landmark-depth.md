# Station and Cathedral depth ties

Local check against `5716372f`, 14 December 2026. The owner reported shimmer during camera turns. At the station, four overlapping half-depth blocks put shaded returns on the front of each clock tower wall. Each square course now has four panels and two caps. The portal trim ends at the stone jamb. At Senate Square, the pavilion bases and stair plinths provide the returns for the retaining walls. The two lower plinths reach the underside of the cap at 13.94 m. A ray through the fourth block joint on each side checks that masonry still backs the mortar up to the cap. Only the freestanding upper wall needs a separate backing.

Run `npm run build` and `node --test tests/landmark-depth.test.mjs tests/asema-geometry.test.mjs`. Rays through the tower and terrace must meet one face at the original wall position. The original geometry returned two. Only the stone buffer changed in the station fixture.

Run `.venv/bin/python qa/depth_ties.py clock cathedral city square` and `.venv/bin/python qa/landmark_motion.py` with the expanded city. The latter saves 25 frames per view under `.local/captures/landmark-motion`. Each pan spans 0.4 seconds at 0.024 radians per second. The 15 Hz sample uses every fourth 60 Hz frame. The line 12 cameras look toward the clock from 32 m after departure and 32 m before arrival at Rautatientori. The Cathedral uses separate street and skyline views.

Mean pixels per frame sensitive to equal depth across the whole 880 × 510 image, Chromium 160 on M1 Max Metal with logarithmic depth and frozen shadows.

| View | 15 Hz before | After | 60 Hz before | After |
|---|---:|---:|---:|---:|
| Clock street | 213.6 | 32.4 | 216.9 | 31.8 |
| 12-0 | 538.4 | 6.9 | 546.1 | 7.3 |
| 12-1 | 339.4 | 4.4 | 328.8 | 4.3 |
| Cathedral street | 69.3 | 15.4 | 60.2 | 15.7 |
| Cathedral skyline | 128.3 | 71.0 | 117.5 | 61.6 |

The fixed masks dropped from 289 to 26 pixels at the station and from 77 to 14 at the Cathedral. Skyline counts fell from 140 to 86 and 168 to 96 respectively. The Cathedral ties clustered on the terrace. The dome showed no comparable cluster. Thin window bars, clock markings and stair edges still change coverage during the pan. Some ties remain near neighbouring buildings. The separate moving-pixel count includes ordinary edge motion and cannot measure shimmer alone. These samples do not test moving shadows, mobile hardware or frame delivery.
