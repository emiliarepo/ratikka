# Building stability • local investigation, 13 December 2026

The owner reported conflicting building textures in motion. The acceptance checks are one visible shell per surveyed landmark, no repeated nonzero triangles on generic buildings, preserved upper storeys and openings at party walls, and repeatable moving views of the fitted street and residential façades. This is a local integration candidate. The public edition is unchanged.

## Geometry

The existing Helsinki LoD2 meshes and fallback extrusions come from the same source inventory as the city bake. No extra surveys or downloads were used. After centimetre packing, the compiler restores integer city origins and groups faces by their exact reduced plane equations, including reversed winding. Only a positive area intersection starts a repair. In particular, a parallel wall recessed by a centimetre stays separate. Adjoining triangles can join a repair to recover the full wall boundary rather than a triangulation diagonal.

The compiler dissolves redundant coverage, clips the losing shell to its exposed area and triangulates polygons including holes. Measured faces take precedence over fallback prisms within a winding priority, then stable building IDs decide ties. The retained face is double-sided. A cut requiring a fractional centimetre is kept unresolved unless the whole face is covered. This avoids moving a façade to fit a cut. A separate exact comparison removes repeats and zero-area triangles. A completely covered building fails the bake for review. Keep the independent replacement IDs in the compiler aligned with bespoke renderer kits. Both the detailed cell and its measured horizon copy receive the same repaired payload.

The landings snapshot contained 8,460 buildings. The independent packed-city check passed for 689 cells and 1,262 joins. Total faces including protected landmarks fell from 373,263 to 368,983. The isolated repack took about 5.1 seconds for the ownership step on the M1 Max. This was a rerun on packed records, not a full city rebuild.

| Generic shell audit | Before | After |
| --- | ---: | ---: |
| Collapsed triangles | 404 | 0 |
| Extra nonzero copies of exact triangles | 1,951 | 0 |
| Excess coplanar area, m² | 73,322 | 14,406 |
| Of which wall-dominant planes, m² | 55,734 | 3,725 |

Area counts each layer beyond the first and includes hidden bases and party walls. Wall-dominant means the largest normal component is horizontal. The remaining area includes cuts off the integer grid, especially overlapping horizontal bases. This audit cannot detect nearly parallel surfaces on distinct planes.

## Renderer and capture checks

Loaded and visible surveys 310 and 324 now own their individual horizon shells. Paanu owns both zoo records while visible. Independently batched proxies can return on a cold load, failed survey or distant view. The municipal buildings surrounding them stay in the same tile. No depth offset, camera change or global material override is required.

The wall shader uses a flat style and seed, exact noise texels for per-bay choices, and derivative filtering for fine brick, cornice and roof patterns. Fitted shop and entrance intervals reserve only the matching ground-floor bays on that wall. At Mikonkatu 19 the false upper arches are gone above the shop sign. The adjacent arches and the street door remain. Recessed display cases, glazing, projecting trim, residential balcony slabs and rails keep their original depths. A blank masonry strip can still show where the shop fascia ends short of a full storey. The reservation mask handles up to 23 bays per plane and does not change on detail-level switches, so more plain masonry can show after the fitted panels leave view.

Run after integration and a city bake.

    python -m pytest -q tests/test_facades.py
    python -m compiler.validate
    python qa/facades.py --audit
    python qa/facades.py redi casino viher nihti zoo station kaisa

The camera table is in the capture script. The test uses a 960 × 600 Metal WebGL canvas, 65 mm near plane, fixed summer light at 16 h, fitted decoration kits, and a four-metre traverse in both directions. Redi, Casino and Nihti additionally render at 15 and 60 samples per simulated second. These are sample intervals, not a frame-rate benchmark or a full line 12 drive.

On ANGLE Metal, Apple M1 Max, a diagnostic changed only the generic wall material from less-or-equal to strict less at each fixed pose. Count pixels where any RGB channel changed by more than 32. At Redi, the centre view dropped from 5,419 to 142 affected pixels. Over nine positions the range fell from 5,400–5,719 to 23–580. This exposes depth ties, not the number of pixels observed flickering during normal play. The separate 0.1 mm lateral jitter test at Redi changed at most two pixels before and one after. At the warmed station the jitter peak fell from 32 to 13. The overlaid generic window grid and roof stripes on the tower, platform hall and theatre disappeared. Photographic softness remains. The Nihti balcony view had no generic depth ties before or after. The casino and Viherniemi views still show a few ties, and the street trees and thin trim change at subpixel edges. These diagnostics do not prove every decorative layer is stable.

Scratch captures and logs are excluded from version control. The original and revised views are in the baseline and facades directories under the isolated capture folder. The integration patch also needs two small city lifecycle hooks for survey visibility and one decoration hook to supply the fitted shop manifest.

The subsequent integrated sweep with the [seven repaired buildings](leikkaus.md) counted 368,989 generic faces. It found zero collapsed triangles, zero duplicate triangles and 13,400 m² of excess coplanar area. Approximately 9,675 m² is in horizontal planes. This area includes buried surfaces. It is not a count of visible pixels.

## Depth precision in the live city · 14 December

The cab needs a near plane just 6.5 cm away while distant landmarks remain visible over kilometres. Ordinary perspective depth loses enough precision to merge separate roof edges and trim at city-block distances. The live renderer now uses Three's logarithmic depth buffer. Water and precipitation share the same depth convention. The optical effects and light spill invert the stored depth before estimating distance, fog or surface normals. Standalone scenes with conventional depth retain their existing conversion.

Run `.venv/bin/python qa/building_depth.py` against the expanded city. The script compares the same seven views, each shifted horizontally in eight 1 mm steps at 880 × 510, with the shadow map frozen. It counts pixel changes exceeding 32 levels in any colour channel across those steps. Counts include genuine edge motion and are useful for matched comparisons on the same hardware.

| Camera | Conventional | Logarithmic |
|---|---:|---:|
| Station clock, street | 853 | 769 |
| Cathedral, street | 1,222 | 1,096 |
| Station skyline | 4,840 | 209 |
| Cathedral skyline | 7,598 | 373 |
| Mikonkatu roofs | 4,614 | 584 |
| REDI | 1,478 | 1,148 |
| South Harbour | 2,042 | 1,666 |

Chromium on Apple M1 Max, ANGLE Metal. The largest gains are at distance. Exactly overlapping faces, fine silhouettes and changes between levels of detail still need individual checks. Fragment depth writes can affect GPU cost on phones. Recheck sustained play on hardware.

## Visible depth ties

Run `.venv/bin/python qa/depth_ties.py` after building the game with the 30-direction city. For a short check pass `valmet valmet-lever valmet-left x54`. The [diagnostic](../qa/depth_ties.py) also covers the seven city views above and both approaches to Koirasaarentie 43. Original frames and magenta masks go under `.local/captures/depth-ties`.

It holds the camera, lighting and geometry fixed and changes how opaque surfaces resolve equal depth. A change of at least four levels in any RGB channel marks a pixel. Restoring the original state must reproduce the frame exactly. A synthetic pair of overlapping panels must register and a separated pair must stay clear. The masks locate order-sensitive pixels. They cannot establish how often a player sees flicker in motion.

On 14 December the Valmet controller housing and desk both ended at 1.630 m in section A. Three rays from the cab hit both colours at the same distance. With logarithmic depth at 880 × 510 on M1 Max Metal, the straight view flagged seven pixels. Both angled views flagged 147. Lowering just the housing top by 1 mm in a temporary comparison reduced those counts to seven and three respectively. The shipped geometry is unchanged.

**Global fix queued.** Check generated and custom meshes for overlapping visible faces across batches. Give each exposed patch one owner. Preserve genuine seams, openings and intentional overlays. Require no competing top faces at the Valmet lever, then repeat the same check on other cabs, landmarks and ordinary buildings. Where the depth test is clean, isolate texture aliasing, moving shadows and detail transitions with matched 15 and 60 Hz camera runs. Include the station clock, Cathedral and Mikonkatu. Compare across all presets and retain mobile performance checks.

### Static panel ownership · local branch, 14 December

The shared [panel pass](../src/view/panels.ts) runs once when a static mesh is built. It groups known rectangular faces by axis and exact float32 plane, sweeps projected bounds and subtracts later opaque panels from earlier ones. Cuts keep the original plane, winding, vertex shading and paint code. A full cover drops the losing indices. Touching edges, distinct packed depths, openings and uncovered parts stay in place.

The shared city, station and tram builders now apply this to eligible opaque surfaces by default in both detail tiers. The [orientation checks](panel-ownership.md) cover diagonal and pitched pieces. Station geometry is checked in its own local frame before projection. Glazing, lettering, unrelated animated parts, arbitrary triangles and separate draws retain their own materials. Removing hidden rear faces on corbels and using thin vertical railing infill on the distant water towers preserved the two mobile civic budgets.

On 15 December, the Rautatientori replay compared two depth tests over the same cameras at 15 and 60 Hz. The moving views across both detail settings accumulated 20,008 depth-sensitive pixels before and 250 after. These are counts across sampled frames, not a citywide flicker rate. The station name occupies an exact section of the 51 cm ribbon. Its lettering and both painted sides share one plane and both edges. Some distant and cross-material conflicts remain.

Run after `npm run build` with the expanded city.

    .venv/bin/python qa/station_depth.py --out .local/station-check
    node --test tests/panels.test.mjs tests/mesh.test.mjs tests/tram.test.mjs tests/valmet.test.mjs tests/civic.test.mjs
    .venv/bin/python qa/depth_ties.py valmet valmet-left valmet-lever x54 artic sparakoff kallio clock cathedral

The 880 × 510 Metal check above went from 147 to 3 affected pixels at Valmet left, 147 to 7 at the lever and 18 to 4 at Kallio. Straight Valmet stayed at 7, X54 and Artic at 29 each, SpåraKOFF at 0, the station clock at 289 and the Cathedral at 77. The housing now owns the desk overlap at 1.630 m. The lever scale, perimeter trim and exposed desktop remain visible. The Kallio view retains the granite blocks and recessed openings. Isolated ties remain and the station and Cathedral views still need separate work.

The X54 high-detail model went from 97,632 to 98,912 triangles at the same 86 draws. Valmet went from 51,250 to 52,060 and Kallio from 48,410 to 49,238. In local Node 20 construction samples with a stub canvas (five warmups then 30 builds, disposal outside the sample), median times in ms were about 16 before and 16–18 after for Valmet, 29 and 27–30 for X54, 15 and 17–20 for Kallio. These noisy CPU samples cannot establish a frame-time change. Mobile GPU cost is unmeasured.

### Nihti site huts and bins · local check, 15 December

For the owner’s line 12 flicker report, the High cab at 2,200 m on 12-0 showed two clusters on the worksite across the bend. Rays hit the same end twice on the huts at (1456, −915) and (1515, −916). The painted body and the zinc end cap shared a plane. After float32 packing their edges can differ enough to split the visible end between two colours. The [site mesh](../src/sompa/index.ts) gives the exposed ends and their top strips to the zinc caps for all five huts and four bins. The painted sides, bottom and buried returns retain their dimensions. No change to tile data, depth state or triangle count.

Build with the 3,632-tile city installed. Run `node --test tests/sompa.test.mjs` and `nice -n 10 .venv/bin/python qa/nihti_depth.py`. For the baseline run the same [probe](../qa/nihti_depth.py) against 3c8ee08. It saves normal frames and magenta masks under `.local/captures/nihti-depth`. The ray test covers both end directions, two detail levels and the skirt. The first exposed ray returned two hits before and one after.

Whole-frame pixels sensitive to equal depth at 880 × 510, High optics, clear summer noon, headless Chromium 160 on M1 Max Metal. Both 15 and 60 Hz runs gave the same counts after 2/15 s of simulation at a standstill. Cameras are in the probe.

| View | Before | After |
|---|---:|---:|
| 12-0 cab, 2,200 m | 65 | 29 |
| 12-1 cab, 5,220 m | 77 | 52 |
| 13-0 cab, 37 m | 37 | 33 |
| Hut from west | 374 | 4 |
| Bin from east | 351 | 0 |
| Yard north of the tracks | 108 | 0 |
| Line 13 Juno exterior control | 12 | 12 |

The probe alternates normal, strict and restored opaque depth comparisons with the same resident meshes, shadows and animation state. It counts RGB differences of at least four levels and excludes pixels that change on restoration (0–2 per frame). This isolates sensitivity to which fragment wins equal depth. It misses overlaps that round to distinct depths. Inside the hut end, nine positions 1 mm apart produced 5,583 changes above 32 levels across eight successive comparisons before and zero after at both rates. The sampled rectangle excludes silhouette edges. These steps do not measure frame delivery or streaming transitions.

The older city-only probe on the baseline found 2 pixels at the station clock, 14 at the Cathedral, 40 in its skyline view, 21 at REDI and zero at Kallio and both Koirasaarentie views. That harness omits the tram and High optics. A separate High sweep found a remaining exact overlap on Tripla stone near (−726.44, 37, −3168.68) in the line 13 routebook station view. The Mikonkatu skyline and cab residuals still need attribution. A long sequence of teleports hit the existing streetfront atlas limit. The focused run stays in one district.

## Find flicker without a named object

Run `npm run build` and `node --test tests/overlaps.test.mjs`. CI checks the count and area of coincident triangle pairs per model, draw relationship and winding. A hidden internal face can count. Inspect the reported coordinates and the materials before changing a limit. Run `node qa/overlaps.mjs` to see near misses as well.

Use `paintedGeometry` for batches of static, opaque, vertex-coloured panels. Record the index offset when emitting each independent quad. The later panel owns a shared patch. Preserve triangle-only detail, separate moving parts, texture coordinates and transparent layers. Crossing draws and instances need separate checks.

Run `.venv/bin/python qa/landmark_motion.py --city CITY --routes 12-0 12-1 --label line12` to inspect every stop approach. Use `--routes all` for the network. The report in `.local/captures/landmark-motion/line12/stops.json` ranks the peak number of pixels that change by at least four colour levels when equal depth is rejected. Each stop has three headings, a frame and a mask for the worst heading. This measures sensitivity to depth ties. Thin geometry, reflections and shadow shimmer can still change in motion. Use `--models` for the longer pan, including both sides of the Elielinaukio planters.
