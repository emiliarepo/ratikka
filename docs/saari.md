# Saari at Yliskylän keskusta

Line 12 passes the long west wall of Kauppakeskus Saari at Yliskylän puistokatu 4. [NCC's project photo](https://www.ncc.fi/projektit/laajasalon-ostoskeskus-helsinki/) and the [library photo](https://kirkanta.kirjastot.fi/files/photos/medium/5bfbfbeeabb0e282411154.jpg) show the pale surround, dark mullions, two tiers of glass and warm metal panels. The model adapts those details to the tram side. The bay spacing and position of the hand-drawn SAARI lettering are artistic choices. The photos do not establish the exact west elevation. No images or tenant logos ship with the model.

## Survey and integration

The municipal mesh for 2018 building `b794489`, RATU 65280, remains in the city. The west wall runs from (5827.54, −1109.05) to (5837.35, −1010.36) in local east and south metres. The checked tile `30_-6.rc` has SHA-256 `eddf99d7388cbe12979f43809b366ab14a1143d1e6171668c6f1ced4853b3327`. The shell spans 1.89 to 21.20 m N2000. This wall ends at 15.39 m. The fascia stops at 15.32 m and projects at most 19 cm. Ground samples every 5 m at 40 cm out range from 6.17 to 7.87 m. The dark base extends down to 5.90 m to cover the generic windows where the ground dips.

The [eastern entrance pass](eastern-fronts.md) owns all three ground-floor doors. The local packed fronts file lacked Saari. Rechecking the pinned OSM nodes against the tile with `sources/fronts/east12.py` matched all three at 7.582, 10.108 and 8.240 m respectively. Their walls are untouched. The street landmark registry loads the west overlay within 325 m. It adds no collision, door, terrain change or building replacement.

## Repeat the review

Build with `npm run build` and run `node --test tests/saari.test.mjs tests/landmark-replacements.test.mjs`. The regression checks both detail levels, wall offsets, overlapping faces, the local roof limit and retirement.

Use the stage setup in [the street review harness](../qa/verkko.py) at 13:30 with summer clouds. Use eight frames per view at 1/60 s on high at 1100 × 620 and 1/15 s on touch quality 0 at 844 × 390. Set the seat in the initial drive options and apply the lens angles after preparation.

| Camera | Route | Distance in metres | View |
| --- | --- | ---: | --- |
| Arrival | 12-0 | 7600 | Forward cab |
| Departure | 12-1 | 46 | Forward cab |
| Arrival window | 12-0 | 7657 | Saloon seat 19, yaw −0.12, pitch 0.08 |
| Departure window | 12-1 | 46 | Saloon seat 24, yaw 0.37, pitch 0.08 |

Walk at (5810, −1050) on 12-0 and face (5832, −1059) with level pitch. The name reads best here. The arrival cab catches the wall at its right edge. The forward departure view misses it. The shelter partly covers the arrival window view and trees hide part of the name on departure. The upper setback and the other walls retain generic finishes.
