# Kalasatama / Fiskehamnen

This local model follows the [daylight alignment and A landings](metro-daylight.md) and [REDI frame and references](redi.md). The signs, bench layout, exit doors, lights and materials interpret the existing landmark. The A doors mark the transfer point. No lift, interior path through the mall or crossing between platforms is modelled.

## Host contract

Use `createRedi(true)` together with `createKalasatama('light' | 'high')` for the outdoor metro pack. Mount the returned groups as siblings under the same world layer. Both use the REDI origin and rotation. Forward the station's world-space obstacles to the passengers and walker. Dispose the station when unloading the shell. Its three static batches need no frame update. Keep the floor visible whenever the shell is visible, including from the street. Other builds use `createRedi()` alone.

The original deck sides and soffits stay in the shadow batch. In daylight mode their widths increase to 4.95 m south and 4.92 m north. Only the station draws the tops at +13.30 m. Paving joints, warning lines and tactile ribs share a texture to avoid parallel faces. The north mall return at v = −22.14 limits the rear aisle east of u = 20. Approach signs hang above the passenger path. A boards sit above the paired doors, clear of the two landing centres.

## Repeat the local checks

Prepare the seven-stop pack under `.local/metro-daylight/metro.rc`, a northern surface city under `web/city`, and the two line 13 traces in `.local/sources/pasila`. Use the project Python environment with Playwright, Chromium and Pillow.

```sh
npm ci
npm run typecheck
node --test tests/kalasatama.test.mjs tests/redi.test.mjs tests/metro-m300.test.mjs
.venv/bin/python qa/kalasatama.py
```

The geometry tests use the packed rail samples and M300 bogie chords. They check a single deck surface, a level sill and 80 mm horizontal gap within 1 mm at both ends of all 24 doorways, open walking rays and both A landings. Missing local data skips the corresponding tests.

The headless fixture prepares line 13 in the surface client at 13:30 under summer cloud. It swaps in the opt-in REDI shell and adds the station and M300 directly. This checks scenery in the real renderer independently of the selector, service and street transfer flow. The camera uses a 64° vertical field of view at 960 × 540. The 120 images under `.local/captures/kalasatama` cover both approaches, platforms, exits and all twelve door views per side at 15 and 60 Hz with Light and High. In `jambs.jpg` the rows run Light then High, east then west, 15 then 60 Hz. Columns follow M300 door indices from zero.
