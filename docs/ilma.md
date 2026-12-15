# Ilma • 14 December 2026

The Light preset targets high-density touchscreens. These measurements come from test builds on an Apple M1 Max. Check actual device stability and temperature before drawing conclusions about iPhone performance.

## Scope

- Keep the 4× MSAA path where available, sky, clouds, people, trees, visible triangles and draw distances. The default coarse Light preset already disables the shadow map, planar reflections and HDR. Water now skips the mirror transform and sample when the uniform is off. Sky was already drawn at far depth after opaque geometry. No cloud samples were removed.
- Break 192 m terrain cells on coarse Light into nine 64 m patches at 1 m spacing or four 96 m patches at 2 m. Leave 4 m terrain intact. Each patch has a conservative enclosing sphere, independent GPU buffers and shared tile material. Three only uploads patches reaching a render pass. Compute heights and normals across internal boundaries using the original grid, keep outer skirts and reuse the material on detail changes. This trades more calls and some repeated edge vertices for fewer submitted triangles and fewer first-use uploads. CPU construction still visits the whole tile. Distant grids no longer submit zero-filled trailing index triples.
- Submit alpha-tested tree cards after nearby opaque surfaces on coarse Light to give depth rejection a chance. Keep two-sided materials, wind, alpha tests, species, façade geometry and the authored skyline. Visibility queries in QA only. No driver queries, speculative uploads or extra render passes in play.
- Only a coarse pointer with the 0.91 default, quality 0, reflections and shadows off, DPR at least 2 and at most 450,000 CSS pixels qualifies. Slider choices use 0.05 steps. After four consecutive half-second windows at ≥56 callbacks/s and ≤4% over 24 ms, raise the drawing buffer to 1.05. Fall back on one window below 48/s or ≥16% late. Retry after 10, 50 then 60 seconds of stable pacing. Ignore suspension gaps ≥250 ms. A normal resize resets the trial. The browser continues to lay out the HUD at native resolution. No forced downscale below the user's setting.
- On a coarse Light boot, pack large static bridge, skyline and selected landmark normal and linear RGB attributes into one signed normalised 16-bit stream before first upload. The two attributes use 12 bytes per vertex together, previously 24. Skip out-of-range values and dynamic buffers. Vertices, indices, procedural IDs and UVs retain their precision. This adds an initial CPU pass. Re-entering higher quality on the same phone keeps those attributes within half a signed step. Desktop boots retain float attributes.

## Reproduction

Run these separately, outside route benchmarks. The original directory is a private APFS copy of web before applying the patch. The combined directory contains web with both this and Puhelin applied. The harness writes screenshots and raw JSON to the local ignored directory under the scratch root.

```sh
node --test tests/ilma.test.mjs
for view in landscape portrait desktop; do
  .venv/bin/python qa/ilma.py original "$view"
  .venv/bin/python qa/ilma.py web "$view"
done
.venv/bin/python qa/ilma.py web portrait --slow
.venv/bin/python qa/ilma.py web landscape --slow
```

Playwright WebKit, Apple GPU on a Mac. Phone viewport 912 × 420 CSS pixels or rotated, DPR 3, touch, 4× MSAA. Desktop 1152 × 720, DPR 1, Balanced. Summer clouds, tram 638, 17.32, driver's camera, stop index 0. Start 12-0 then 12-1 in the same page. After settling and capturing, force 4 m forward per frame for 50 callbacks. This deliberately stresses geometry streaming. Screenshots and ANY_SAMPLES_PASSED queries run outside each sweep. Call intervals use the application's rAF delta. CPU timings include driver waits. Buffer totals count bufferData payloads, excluding sub-updates. Texture totals count typed 2D image and sub-image payloads and omit DOM images, storage and driver overhead. No GPU timers or memory-residency measurements.

## Results

Each pair shows original → candidate. Decimal MB. Triangles and draws are means per frame. P95 and maximum are callback intervals in ms. One short run each. No page errors, failed cells or reported GL errors in sweep probes.

| Phone, direction | Triangles, thousands | Draws | Buffer MB | Texture MB | P95 | Max |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Landscape 12-0 | 1127 → 1053 | 310 → 321 | 58.2 → 52.0 | 26.7 → 18.3 | 48 → 48 | 54 → 52 |
| Landscape 12-1 | 702 → 603 | 239 → 251 | 9.2 → 8.6 | 15.0 → 6.7 | 25 → 19 | 39 → 39 |
| Portrait 12-0 | 790 → 698 | 195 → 201 | 51.9 → 45.9 | 20.1 → 13.4 | 48 → 36 | 76 → 51 |
| Portrait 12-1 | 561 → 438 | 161 → 167 | 7.6 → 5.9 | 10.0 → 3.3 | 18 → 19 | 38 → 39 |

At Rautatientori the landscape cab submitted 249,216 terrain triangles, previously 284,352. At Yliskylä it submitted 250,496, previously 367,296. In the latter cab 53 of 70 tree draws passed no samples after moving them later, previously 41. Buildings passed no samples in 11 of 48 draws, previously 27. Ordering changes which surfaces win early depth tests. These binary queries cannot count overdraw or prove a draw safe to remove. At the end of the outbound landscape sweep all 45 bridge draws (288,932 triangles) and 26 landmark draws (328,042) passed no samples in both builds. A different eye can expose them immediately.

Landscape 12-0 peak stage work went from 36 to 35 ms, peak renderer submission 34 to 33 ms and tile construction peaked at 9 ms in both. One candidate 35 ms stage call had 32 ms renderer work, 32 first-seen objects, 3.46 MB buffer allocations, no typed texture uploads and no tile construction. No program links during the sweeps. The high peaks remain unexplained. Desktop callback p95 went from 81 to 42 ms outbound and 38 to 21 ms inbound. Desktop retained its original settings, shadows and scale. Cache, traffic, mirror phase and host scheduling vary. No sustainable speedup established.

In the last 60 settled phone frames each run stayed near 60 callbacks/s. Candidate portrait reached 441 × 957 in both directions. Landscape reached 957 × 441 outbound, retreated under the turn load and remained at 829 × 382 during the inbound check. The higher buffer has 33% more pixels than the default. In the separate moving Puhelin portrait check, limiting game callbacks to about 15 Hz for 1.4 seconds returned 1.05 to 0.91 outbound and held 0.91 inbound. Both directions advanced over 6.5 m from a 5 m/s coast near s = 35 m.

The corresponding combined landscape test recorded 21 callbacks per direction, 6.80 and 6.90 m of travel, and the same scale transitions. The controlled limit tests response to missed callbacks. It does not simulate a thermal throttle or measure input delay.

## Visual review and remaining checks

The landscape stop name and small desk markings are slightly clearer at 1.05. Cloud structure, fine overhead wires, tree crowns and nearby paving remain visible. Distant lettering remains soft and thin wires still show stair steps. The original portrait crop clips both side screens. The combined Puhelin moving frame fits all three, with visible leaning walls at the sides. No obvious new terrain cracks in these views. Test on hardware with sustained turns, bridge crosswinds, repeated ground transitions and cold starts in both directions. Check LCD readability, wire shimmer, memory plateau, battery, heat, input response and repeated resize cost before accepting the boost for release. No phone result or release approval is implied.

## Desktop ground in motion • 15 December 2026

On the way to Kalasatama a single dense 192 m tile could submit all 75,264 triangles even when only one corner entered the view. The streaming scene now uses four 96 m patches for each 1 m desktop grid, including the tiles forced to that resolution at the metro portal. Each pass uses Three's own camera and patch bounds. There is no visibility history or change to the tile selection, heights, shading or fog. The 2 m and 4 m desktop grids stay whole. Coarse Light on touchscreens keeps its existing subdivision.

Four patches repeat 391 vertices along shared edges and skirts per dense tile. The same 75,264 triangles remain available. A nine-patch desktop trial saved more triangles but added about 16 terrain calls per High tram frame and 18 near the metro platform. Four patches added about seven in each case.

### Local comparison

Mean terrain submissions per outdoor view, including the coarse background. Each row covers 16 paired views in headless Chromium at 960 × 540 with the seven-station city.

| Moving view | Preset | Whole triangles | Patched triangles | Reduction | Calls before → after |
| --- | --- | ---: | ---: | ---: | ---: |
| Line 12 | Light | 362,496 | 306,048 | 15.6% | 22.8 → 26.5 |
| Line 12 | High | 817,644 | 756,492 | 7.5% | 62.9 → 69.4 |
| Kalasatama viaduct | Light | 421,152 | 364,704 | 13.4% | 22.0 → 28.0 |
| Kalasatama viaduct | High | 905,664 | 802,176 | 11.4% | 61.3 → 70.0 |
| Kalasatama platform approach and departure | Light | 440,448 | 360,480 | 18.2% | 23.1 → 28.3 |
| Kalasatama platform approach and departure | High | 848,928 | 768,960 | 9.4% | 60.4 → 67.0 |

Of 96 before/after image pairs, 86 matched exactly. The largest difference was one 8-bit channel step. No new gaps or lighting changes were visible. The [paired desktop runs](terrain-cost.md) measured CPU and GPU time alongside frame intervals. The timing ranges overlapped. Sustained performance and physical phones remain unmeasured.

### Repeat the check

- Run `npm run build` and `node --test tests/ilma.test.mjs tests/metrosilta.test.mjs` with the expanded city. The checks compare every oriented face and normal, test visibility on reversal and exercise the real portal cut.
- Use the Python Playwright harness with both directions and simulation steps of 1/15 and 1/60 s. For line 12 start at noon coasting at 8 m/s, 500 m along 12-0 or 500 m before the last stop on 12-1. Advance four successive 1/15 s intervals. Use the cab for the first two samples and the window seat for the next two. The route distances agreed across rates. Separate tram runs had up to 3.8 mm of vertical camera variation.
- Use the metro views fixture's eastbound approach to the last stop and westbound exit from the first. Sample at 5 s before arrival and 4 s after departure. Repeat 16 s earlier eastbound and 16 s later westbound. From each start use four successive samples spaced 1/15 s apart, again cab then saloon. Metro camera matrices matched across rates.
- For each pose, render twice without advancing. Swap only the split fields for whole meshes made with `city.terrain.create(tile, level, undefined, field.material)` and restore them for the second draw. Count calls and indexed triangles under the terrain layer in `renderBufferDirect`. Compare the final canvas RGB values at the same camera pose. Dispose temporary geometry with the shared material retained.
