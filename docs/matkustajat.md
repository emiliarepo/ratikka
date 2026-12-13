# Helsinki Central platform travellers

The traveller simulation runs inside the station scene. See [Elielinaukio and the access checks](eliel.md).

Create `createTravellers(terminus, paths.yard)` from `web/matkustajat/index.js` after the station stock is fitted. Add its group directly to the world-aligned terminus group, call `update(ctx, eye.position)` after the station update and call `dispose()` on teardown. The yard child already has a rotation and translation, so attaching there would apply the transform twice.

## Behaviour and scope

Each of the 19 pads supplies a two-way walking circuit. A twentieth crosses the south concourse. Travellers follow paired lanes and turn at the ends. Occupied tracks receive more walkers and waiting groups. Companions share a demand threshold. The station surface and building queries reject obstructed routes and waiting positions. Player avoidance tries a lateral step, then suppresses the traveller if both sides are blocked. No city terrain reads, extra downloads or source assets are required.

The daily profile is illustrative. The fitted yard produced 36 travellers at 02:00, 174 at 06:00, 450 at 08:00 and 16:30, 217 at 14:00 and 83 at 23:00. At peak, 128 are waiting and 49 have cases. These are station totals before distance culling.

## Local checks

Run `node --test tests/matkustajat.test.mjs` for fixture checks of demand, companions, surface rejection, both directions, gait position at 15 and 60 steps per second, player clearance, culling and teardown. A separate local sweep of the fitted station sampled the circuits every 0.1 m. All 42,873 samples were on unblocked platforms.

With the city hook installed, run `.venv/bin/python qa/stage.py platforms platform7 western hall`. Inspected these cameras at their standard times and again in a scratch Chromium stage with summer clear weather, hour 8, clock 28800 through 28803 and the walker at the camera. The stage uses the game's city renderer without vehicle simulation or UI.

On M1 Max Metal WebGL 2 at 1440 × 900, timing only the traveller update over three simulated seconds per view gave median 0.4–0.5 ms and p95 0.5–0.6 ms at 60 steps/s. At 15 steps/s the median was 1.0–1.2 ms and p95 1.1–1.5 ms. Toggling the group for the final render added 27 calls and 191,598–211,806 triangles. These short CPU samples do not establish fullscreen frame pacing or GPU time.

## Remaining limits

The circulation is ambient. People turn back near trains and do not board through doors. Waiting groups remain in place and the repeated lane spacing can be apparent in long views. Distant figures retain the pedestrian rig with simplified silhouettes, update in staggered batches at 15 Hz and disappear beyond 96 m. The 24 m detail change can show in motion, particularly for luggage and foot shadows. Player avoidance can cause a sudden sidestep. Recheck clearance when adding furniture that is absent from the station surface query.
