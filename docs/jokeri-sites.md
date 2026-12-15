# Four landmarks on line 15

Local implementation for the expanded city. The integration lead owns registration. Keep the smaller network unchanged.

| Stop | Building ID | Owner cell | Reference and model detail |
| --- | --- | --- | --- |
| Leppävaaran asema | bhsy1003715918 | -39_-29 | [Sello](https://www.ncc.com/our-projects/shopping-centre-sello/). Pale panel bands, dark bays, glazed shopfronts and raised letters on two red entrance pylons. |
| Aalto-yliopisto | bhsy101792024N | -36_-10 | [Väre and A Bloc](https://www.sttinfo.fi/tiedote/69503179/otaniemen-palvelutarjonta-mullistuu-kauppakeskus-a-bloc-avautui-aalto-yliopiston-kampukselle?publisherId=37936456). Brick fins, tall window openings and a glazed corner at the station. |
| Maunula | bw459827472 | -4_-36 | [Maunula-talo](https://www.finnisharchitecture.fi/projects/maunula-community-centre). Timber battens, dark upper ribbons and a low lit canopy facing the street. |
| Viikin tiedepuisto | bw8059222 | 19_-34 | [Infokeskus Korona](https://www.ncc.fi/media/pressrelease-container/2022/29e4eb18c3ec38da/). Faceted blue glass, horizontal rails and a pale directory blade. |

The photos informed original geometry and colours. No image, logo file or third-party model ships. The first two footprints come from HSY and the other two from OpenStreetMap contributors under ODbL. See [extent assembly](../sources/extent/build.py) for the pinned inputs. The normalized buildings GeoJSON used here has SHA-256 `fbe1b97b7ebe1edcaf64f0209fee1fb8b12414ea433a5593af15dd02b0229933`. The [site records](../src/landmarks/jokeri/sites.ts) copy the compiled outer rings and N2000 base and top values. All four are single-ring extrusions. Heights are compiler estimates. Preserve the edge order when updating thresholds and trim.

## Registration

Import `createJokeriSites` and `replacedIds` from `../landmarks/jokeri/index.js`. Pass the availability of both 15-0 and 15-1 to the factory. Add its group to the landmark layer, update it with the night fraction and dispose it with the city. When enabled, include the four IDs in the city's near buildings, horizon and generic decoration exclusions. Keep the shared replacement set immutable across cities. Retain the compiled collision walls.

Ignore the generated paths `/web/landmarks/jokeri/index.js`, `/web/landmarks/jokeri/sites.js` and `/tests/jokeri-sites.test.mjs` in the integration commit.

## Repeat the checks

Run `npm ci`, `npm run typecheck` and `node --test tests/jokeri-sites.test.mjs`. With the pinned extent cache and new owner and neighbouring tiles in place, run the following command.

```sh
RATIKKA_LINES=12,13,11,2,3,5,7,9,1,1T,5T,4,10,6,8,15 python -m qa.jokeri_sites
```

The [fixture](../qa/jokeri_sites.py) checks for footprint or altitude drift, door aprons blocked by neighbouring walls, threshold heights and track clearance. It samples 270 m of fitted rail per direction and compares ten seconds of cab movement at 15 and 60 Hz. It writes street, cab and window views to `.local/captures/jokeri-sites`. The portrait pass uses a 390 by 680 viewport, touch camera angles and no antialiasing. It turns the cab camera 0.54 radians toward Maunula-talo because the straight-ahead portrait frame misses the building.

The local WebGL fixture uses X54 interiors, compiled terrain and simplified neighbouring blocks. It omits trees, traffic, overhead wires and platform furniture. Three outer context tiles were unavailable during review, -40_-30, -5_-35 and 20_-35. Recheck sightlines with the full city. The adjacent block partly screens Maunula-talo on approach. Sello's trackside glass fills the passenger window and the sign is easiest to see from the plaza. Väre's station doors start at 7.53 m while the opposite frontage starts near 3.23 m. The floor transitions, directory graphics and rooflines remain simplified. No GPU timing or physical phone test was run.
