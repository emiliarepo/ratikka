# Static mesh overlap audit

Run from the repository root with Node and the locked dependencies. The optional pixel probe uses the project's Chromium and Playwright environment.

```sh
npm ci
node --test tests/overlaps.test.mjs tests/panels.test.mjs
node qa/overlaps.mjs > .cache/overlaps.json
node qa/overlaps.mjs tripla ateneum
.venv/bin/python qa/overlaps.py
```

The default run builds nine isolated models from production code. Valmet includes the controller and all visible section A parts at their initial pose. The other keys are cathedral, asema (Central Railway Station), redi, saari, tripla, kallio, ateneum and teatteri. Cathedral and Saari use quality 2. Canvas drawing is stubbed for geometry extraction. No city bake is needed.

## Reading the JSON

Compare version, limits, site coverage, triangle counts and per-bucket pair counts and areas. Missing buckets have zero pairs. The five largest examples per bucket include a world-space point inside the clipped polygon and two zero-based triples of draw index, geometry triangle index and instance index. Each material group has its own draw. Indices follow traversal and buffer order and can change after rebuilding geometry.

- **coincident** requires both triangles to lie within 10 nanometres of each other's plane. **near** extends to 1 mm. Both require absolute normal cosine at least 0.9999999999. The gap is the maximum absolute vertex distance to the other plane.
- **within**, **instances** and **cross** distinguish one draw and instance, different instances in one draw, and separate draws.
- **same** and **opposite** compare winding after transforms and reflection correction. Opposite faces can still compete with double-sided materials.
- **pairAreaM2** sums triangle intersections projected onto the first plane. Three layers can count the same patch repeatedly. Contacts and areas up to 1e-10 m² are omitted. Tiny float32 seams can survive this threshold.
- **openNormals** lists directions from which both faces permit viewing and no opaque depth-writing triangle blocks the sample along a 1 km normal ray, ignoring the last millimetre. Empty means the sample may be buried or culled. Oblique views, transparency, material offsets and shader effects need separate review.

## Local observations before repairs

The WebGL probe renders each isolated model at night factor 0.7 with white ambient intensity 2. It aims a 35° camera from 2 m along the first open normal at the largest exposed same-winding cross-draw example. It reads pixel (128,128) in a 256-square buffer with the first draw ordered before, after and before its neighbour. Both models currently use direct mesh children in draw order. A null result means no exposed candidate among the five sampled. This tests draw-order sensitivity at one point. It cannot establish how often a player sees flicker.

- Tripla lamp triangle 1786 and stone triangle 24401 share 0.0103975 m². RGB changed from (115,107,97) to (255,255,252) and back. In [west.ts](../src/landmarks/tripla/west.ts) the 23.45–23.55 m lamp strip ends at local x −375.155 while a return wall starts at −375.260 on the same z −242.55 plane. The builder now trims affected strips to the return.
- Ateneum solid triangle 14295 and draw 1 triangle 324 share 0.0063502 m² at world (−102.823,8.421,−43.959). RGB changed from (254,206,130) to (76,60,53) and back. In [Ateneum](../src/landmarks/ateneum/index.ts) the 0.09 m bronze support and luminous disk centred at local (2.8,8.22,−0.48) share their front plane. The bronze support now ends above the disk face at 8.53 m.
- Cathedral triangles 23974 and 23988 share 70.695 m² at height 18.67 m with opposite winding and no open normal. Treat this as a possible internal join. Saari's largest same-draw coincidence is only 0.0000001104 m². Neither is evidence of a visible defect.

This local audit excludes interactions between separate sites, streamed city tiles, animation, GPU deformation and camera-dependent depth precision. The snapshots are deterministic inputs for a regression check. Raw overlap counts include intentional geometry.

## After the corrections

Both complete models produce no same-facing coincident pair across opaque draws. The model regression test verifies that the meshes are present before checking the empty bucket. The WebGL probe returns null when there is no candidate to test. Intersections within a single draw and partly concealed opposite faces remain in the report.
