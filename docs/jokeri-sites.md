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

## Combined production replay • initial local 32-direction build

Use the expanded city in `web/city` with the nine line 15 roles from
`c1c3e08` integrated. Run `npm ci`, then `.venv/bin/python qa/jokeri_gallery.py`.
For the isolated base `43c7b19` only, insert this temporary build after npm ci.

```sh
mkdir -p .local/replay
cp -cR src tsconfig.json package.json .local/replay
git archive c1c3e08 src/hetki/{street,neighbourhood}.ts | tar -xf - -C .local/replay
node_modules/.bin/tsc -p .local/replay --outDir web
```

Look in `.local/captures/jokeri-gallery` for `contact.jpg`, the full PNGs and
`results.json`. Filenames give subject, direction, view, quality and Hz.
One serial Chromium session uses 640 × 360 CSS pixels, touch at quality 0
and desktop at 2. Compare one 15 Hz step with four 60 Hz steps. These are
short pose checks, without physical device, performance or continuous walk
coverage. The initial run used two serial batches, adding the last three
edge points separately. Both direction keys reuse the same fixed site and
boundary walking eyes. Encounter walks approach from opposite sides.

On the first pack all 360 frames rendered. All four near owners matched
the authored footprint and heights, retained walls and had a single matching
skyline entry. Shared elevation samples agreed at the four owner cells and
three outer cells. Maximum paired eye displacement was 0.65 mm. Review the
original frames alongside whole-group pixel differences. A nonzero count
can include another actor or only a sliver of the subject.

- All 72 encounter walks and 32 landmark walks showed their subject. Check
  dragon with Maunula-talo behind it, the winter podium and the studio cat.
  The passing tram masks studio in cab 0. Seats and passengers screen small
  props, especially from seat 11. Both forward Maunula cab frames miss the
  facade. Sello fills the side window and its lettering crops at the plaza.
- Recheck west, north and east at the tile seams and four metres inside the
  city limit. The initial pack ends abruptly at X −8064, Z −7488 and X 7488.
  West shows blank haze beyond grass. North and east show buildings extending
  over apparent open water. The northern outer blocks also have blank walls.
  These need a shared terrain or perimeter treatment outside the four sites.
  The gallery samples valid walking spawns without proving a route from a stop.
