# Helsinki metro bores

## Host integration

Call `createBores(directions, stations, quality)` from `src/metro/bore/index.ts` with the fitted metro pack and either `light` or `high`. Add `group` to the same scene as the halls and the M300. Call `update(camera.position)` after moving the camera. Call `dispose()` when unloading the pack.

Track points use metres in the order `[s, x, y, z]`. The rail surface is at `y`. Each track has the island on its left. The lining meets the platform end planes at the island edge and 4.7 m outboard. The clear height above the platform is 4.15 m. The fitted alignment supplies the approach and departure tracks beyond the last stops.

The station module owns the walls within each hall. The bore module keeps the rails, sleepers and covered conductor rail continuous through the halls. Each section covers at most 72 m and uses two meshes. The camera controls visibility within 190 m plus the section half-length, with a 15 m vertical cutoff.

## Lighting

Use a near-black underground background. The capture scene uses `0x030407`, neutral tone mapping and logarithmic depth. The bores use vertex colours and a generated aggregate texture. The light pools and station spill need no scene lights or extra render passes. Light uses fewer arch segments and cables. High adds rail sides and fasteners.

For the M300, the fixture uses a hemisphere light with sky `0xfffaff` and ground `0x9398a1`. Its directional light is `0xfff3dd` at `(6, 7, -4)`. The two intensities are 0.68 and 0.42 in the tunnel views and 1.75 and 2.08 at the stations.

## Verification

Place the fitted pack at `.local/metro/metro.rc`. Run these checks from the repository root after `npm ci`.

```sh
npm run build && npm run typecheck
node --test tests/metro-{bore,m300,stations}.test.mjs
.venv/bin/python qa/metro_bore.py
```

The fitted clearance test skips when the pack is missing. It sweeps a rigid M300 car at 1 m intervals using its actual bogie chord. It checks the full body width between 0.23 m and 3.7 m above the rails against the High bore meshes. The wheel contact region below the body is outside this test.

The browser fixture renders the shared modules in headless Chromium. It advances the train by 16 m in one second and compares four frames at 15 and 60 Hz. Inspect the cab, curve, approach, platform, seat and departure sequences under `.local/captures/metro-bore/`. Each filename includes the quality, direction, station ID, view and step rate. The final frame omits the sequence suffix.
