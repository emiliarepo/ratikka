# Siilitie B: clean lower lift floor

The [matched original B walk and lift proof](metro-siilitie-b-native.md)
found a green sliver in the lower car. The physical car and its route
passed; this follow-up removes only the unwanted terrain drawing. It
starts from `01fae2d` and does not change the door, lift, native walk,
paving, rail, traffic, save or previously measured case.

## Scope

Clip only near-terrain fragments inside the existing exact B shaft's
1.332 m × 1.870 m floor rectangle, in station-local coordinates, between
+5.970 and +6.240 m. The mask is renderer-only. Its upper edge clears the
89.47 mm worst protrusion with margin. It ends just 15 cm above the
lower tray and cannot reach the upper hall or extend onto the apron.
The 28_-21 near-tile material owns
it; the adjacent tile and distant terrain stay entirely unchanged. It
is enabled only for the matching private B launch and the exact paired
16-station release. The pre-existing terrain cut paths remain in place.

The overlay does **not** create new triangles, change LOD, lower a shared
height, remove the physical apron, affect the A belts, or shift the
under-bridge roads, train or platform. The visible solution preserves
the original tray rather than painting over the grass with a duplicate
floor. Nothing here changes what the physics engine sees or deploys.

## Exact CPU proof

- Same archive verifies city, Metro, paths, roads/traffic, horizon and
  both tile fingerprints. All 2,520 established 3 cm samples repeated;
  2,040 were over 8 mm proud before, with 89.47 mm maximum. Not one
  above-tray terrain point in the owned floor remains eligible to draw.
- Nine actual Three.js mesh rays at lower car eye height resolve to the
  original metal tray after applying the same fragment eligibility.
  Five near external rays retain the identical original terrain world
  intersections. Negative probes include lower frame/apron, upper hall,
  rail approaches, A, and all four shaft boundaries.
- The same 1/2/4 m positions/indices, Ground bytes and sampled support,
  near-shadow flags, adjacent shader, and distant program are unchanged.
  The real material has the scoped `discard` before terrain shading and
  composes with existing cut snippets instead of replacing them.
- `npm run prepare`, `npm run typecheck` and 13/13 exact CPU A/B tests
  (including both native routes and carriage behavior) pass. The CPU
  visibility calculation is not an unrecorded second hardware ride.

## Matched High still

One approved Chromium High capture used ordinary Explore with the same
paired game/city, date, viewport and lower-door view as the old B shot.
The steadied camera was within 2.9 cm horizontally and 0.21 mm vertically,
with identical pitch and a 1.20° yaw difference; this is a matched view,
not a pixel-perfect alignment. The green floor strip visible before is
absent now. In a fixed 456 × 20 px patch covering the old strip, a simple
RGB-green diagnostic counted 6,437 pixels previously and none in the
new still. The nine mesh rays and 2,520 exact probe samples independently
establish the floor result without depending on the camera match.

The actual near-terrain material had the cut on 28_-21 only. The original
scene was retained, the lower lift remained parked, and there were zero
page or WebGL errors. Chromium exited cleanly. This validates the visible
finish on the exact private branch, not another lift ride or a release.
Other browsers and a combined deploy remain unverified.

```sh
npm run prepare
SIILI_CITY=/path/to/exact/city node --test tests/metro-siilitie-b-cabin-finish.test.mjs \
  tests/metro-siilitie-native-a.test.mjs tests/metro-siilitie-native-b.test.mjs \
  tests/metro-siili-lift.test.mjs
python qa/metro_siilitie_b_finish_still.py http://127.0.0.1:PORT \
  --previous-trace /path/to/the/passed/B-roundtrip.log --out /path/to/cab.png
```
