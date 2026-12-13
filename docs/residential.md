# Line 12 residential overlay

Import `createResidential` from `web/residential/index.js` once per scene. Attach each non-null `kit.makeTile(tile, level)` at world origin alongside its building mesh. Supply hydrated RC v1 tiles, filtering any suppressed/replaced buildings in the caller. On eviction detach and call `group.userData.dispose()`. Call `kit.update(ctx)` after the sky computes night (0–1) and `kit.dispose()` after the last group retires. One shared instanced box batch and one single-pass transparent plane batch per populated tile. Level 1 drops secondary frames, side glazing, soffits, pipes, planters and shadow casting. Level 2 returns null. No per-frame geometry work.

## References and selection

- [Heka, Konttisatamankatu 8](https://www.hekaoy.fi/kohde/konttisatamankatu-8/) shows broad dark glazing between masonry piers, with set-back plant rooms. RC RATU 73235 has seven floors, a 1.40 m base and a 28.80 m maximum. The lower roof is at 24.80 m. Pair adjacent bays on long Nihti walls and leave existing roof volumes intact. A light grey-brown brick swatch would fit this block.
- [Helsinki, Merihaka](https://www.hel.fi/fi/kaupunkiymparisto-ja-liikenne/kaupunkisuunnittelu-ja-rakentaminen/suunnitelmat-ja-rakennushankkeet/merihaka) describes profiled concrete and coloured aluminium. Use tall concrete cheeks and painted fronts above the lower floors. Haapaniemenkatu 16 includes 1973–74 fourteen-storey towers 2041–43. Keep their wall palette cool grey.
- [Heka, Koirasaarentie 33](https://www.hekaoy.fi/kohde/koirasaarentie-33/) shows grey opaque returns, glazed uppers and dark brick. RC 64176–78 are six-storey 2018 blocks. Use shallow projecting forms as a visual approximation. Recesses would require changes to the underlying wall. Photographs informed proportions and colour only.

Limit work to district bounds and dated residential candidates with four or more recorded floors. Skip unclassified years, low mixed-use buildings, landmarks and nonresidential kinds. This excludes waterfront-labelled Koirasaarentie 31 (69022, two floors despite a 15 m envelope) and Pinkkarinkuja 4 (72882, two floors). No verified Luoto identifier was available. Never infer eligibility from height alone.

## Alignment and limits

Keep the shader's 38-step angular quantisation per radian, 58 cm plane buckets, hash(seed+4), bay pitches 3.35/3.15/3.42 m, 3.18 m storey estimator, seed % 251 and third-bay balcony phase in sync with layout.js. The thin shader grille remains visible behind some panels. Prefer a low door sill and subdued grille where a stack exists. Do not remove all fallback grilles as candidates are culled independently. Lighting comes from the original windows. The glazing estimates sky colour and blinds with angle and night. It does not sample the reflection buffer or respond to snow.

Three vertical mesh slices check wall support. Ring tests establish the outward side. Grade, occupancy and material samples reject compromised extensions and tile seams. This is a conservative visual filter with sampled coverage, not a clearance survey. Parapets follow shared wall/roof edges. Lanterns fit within the incircle of a near-horizontal top triangle. They are illustrative. Narrow or split triangles can omit features. Transparent panes within a tile have no individual depth sort. The distant level transition is abrupt. Terrain mounds and generic red brick remain especially visible looking east in Nihti.

## Local verification

From the project root with the line12 checkout and local city available, run
`.venv/bin/python -B .local/residential/test.py slow nihti east meri hopealaakso west roof finken outside night`.
Omit slow for ordinary timing. The local harness imports qa/stage.py read-only and intercepts the residential modules with Playwright. It installs the tile hook for the test only. Slow inserts 50 ms between static renders. These are opposing fixed views, not a route simulation. The supplied Hopealaakso capture was absent. Its stage eye (4143,10,137) lies inside the RC footprint of 66321. Use outside (4149,10,109) aiming at (4138,16,134), 62° at 14:00 summer clouds. East uses (1499,6,-958) toward (1581,15,-974), 65° at 14:00 summer clear. Meri uses (844,8,-930) toward (884,25,-1050), 59° at 14:00 summer clouds.

Measured on M1 Max Metal ANGLE Chromium 160 at 1440 × 900. Same-scene visibility toggle, median of three ten-render loops per state with a pixel readback. Timings are wall time per static render, exclude streaming and reflection updates, and are noisy.

| Camera | Added renderer calls | Added triangles | Hidden ms | Visible ms |
| --- | ---: | ---: | ---: | ---: |
| nihti | 6 | 62,164 | 1.29 | 1.41 |
| meri | 10 | 46,458 | 1.44 | 1.47 |
| outside | 9 | 161,948 | 1.23 | 1.34 |

Tile 8_-6 built 1,472 boxes and 281 planes in 3.9 ms cold and 1.0 ms on returning at night. Renderer counters include shadow passes. No frame-rate guarantee follows from these samples.
