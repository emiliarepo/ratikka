# Station, theatre, REDI and Valmet surface checks

Local WebGL 2 comparison against c7acce4 on 15 December 2026. The city data, cameras, simulation time and depth settings stayed fixed. No change to the public edition.

## Reproduce

After `npm ci`, run `node qa/overlaps.mjs redi asema teatteri valmet`. With the same local city bundle and Chromium, run `python qa/landmark_motion.py --models --label before` on 9051491 and repeat with `--label fixed` on the fixed build. Retain the output from both runs. The PNGs and centre-frame masks go under `.local/captures/landmark-motion/` in each checkout. The first commit contains the cameras and tests with the original geometry.

The camera rotates by 0.0004 radians per frame over 0.4 seconds. The 60 Hz sample uses all 25 frames. The 15 Hz sample uses every fourth frame including the endpoints. These are sample rates, not measured GPU speeds. Each frame compares normal and strict depth tests for opaque depth-writing surfaces. A pixel counts when any RGB channel changes by at least 4 out of 255. This detects sensitivity to depth ties. Moving edges, antialiasing and other models also affect the image. Ordinary motion alone cannot establish flicker.

## Mean sensitive pixels per 880 × 510 frame

Chromium 160 on Apple M1 Max, ANGLE Metal. The two line 12 cameras look toward the station from the corresponding route positions. Trees obscure much of the facade. The cab uses the Valmet driver camera with a downward look. The step and gangway cameras use the stationary car in its own coordinate system.

| Camera | 15 Hz before | 15 Hz fixed | 60 Hz before | 60 Hz fixed |
| --- | ---: | ---: | ---: | ---: |
| Station entrance | 237.9 | 10.7 | 268.6 | 9.8 |
| Theatre square | 66.9 | 66.7 | 68.1 | 68.1 |
| Theatre roof | 84.7 | 77.6 | 88.4 | 73.3 |
| Theatre stage wall | 221.3 | 42.0 | 237.3 | 40.0 |
| REDI approach | 90.3 | 23.1 | 91.0 | 21.7 |
| REDI west entrance | 2.0 | 2.0 | 2.2 | 2.2 |
| REDI tower roof | 107.4 | 76.3 | 109.9 | 73.0 |
| Valmet dashboard | 10.1 | 8.4 | 10.4 | 10.4 |
| Valmet step | 0.6 | 0.4 | 1.3 | 1.2 |
| Valmet gangway | 193.4 | 0.4 | 144.3 | 0.6 |
| 12-0 | 7.0 | 7.0 | 7.4 | 7.4 |
| 12-1 | 4.9 | 4.9 | 4.6 | 4.6 |

The thin stripe on the right portal pier and the competing copper patch on the theatre wall cleared. The grey gangway now meets both dark decks at their ends. The remaining roof and stage-wall pixels deserve closer inspection. The dashboard still has scattered sensitive pixels around the switch bank. The square and dashboard show no measurable improvement at 60 Hz. Across both line 12 pans only one pixel in frame 04 of 12-0 differed by one channel level.

## Geometry audit

The audit sums intersecting triangle pairs with the same facing in separate draws at coincident depth. A hidden contact counts, and the same patch can count multiple times. Areas below are square metres rounded to four decimals.

| Model | Before pairs | Fixed pairs | Before area | Fixed area |
| --- | ---: | ---: | ---: | ---: |
| REDI | 698 | 193 | 488.9373 | 24.2677 |
| Station | 24 | 0 | 19.3428 | 0 |
| Theatre | 4 | 0 | 7.0854 | 0 |
| Valmet first section | 68 | 0 | 0.0491 | 0 |

At REDI the road edge meets the shop walls and the tower trim ends under the cap. The largest remaining contacts are at the 11.42 m deck and supports. The station glazing behind the marquee and the theatre statue base were internal contacts. Visible improvements came from the portal return and roof edge in the same draws. The Valmet audit covers the first section with doors closed. The deck tests probe both ends of each bellows. Separate movement tests exercise folding and sliding doors and curved track. Opposite-facing contacts remain at the seals and joints, and the audit still finds overlaps within draws.

## Integrated retest

The two runs above predate the revised daylight and tree rendering. A repeat on the new baseline and the integrated client used the same controls. From the 530c152 checkout, point the script at the built web root from 001a01a for the first run. Give both checkouts the same packed city.

```sh
PYTHONPATH=qa python -c 'from pathlib import Path; import sys; import landmark_motion as m; m.ROOT=Path(sys.argv.pop(1)).resolve(); m.measure()' "$before" --models --label integrated-before
python qa/landmark_motion.py --models --label integrated-after
```

The 60 Hz mean changed from 268.6 to 9.8 at the portal, 237.3 to 40.0 on the theatre wall, 91.0 to 21.7 at REDI and 144.3 to 0.6 in the gangway. Both line 12 control cameras stayed at 6.6 and 4.9 respectively. The dashboard stayed at 10.4.
