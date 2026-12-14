# Input checks

The browser loads the compiled files under `web/ui`, `web/gamepad` and `web/desk`. Edit the matching TypeScript sources under `src`. The app passes a live Session and stage to Controls. Gamepad polling happens once per frame before sampling movement. The returned axes object is reused each frame. Copy it before keeping a history.

Run from the project root with the vendored Three.js modules and Playwright Chromium installed.

```sh
npm run typecheck
npm run build
node --test --test-concurrency=1 tests/{control-desk,gamepad,kahva,lento,session}.test.mjs
.venv/bin/python qa/control_inputs.py
```

The compile-only checks cover Player commands, gamepad modes, session input, the [journey lens](linssi.md) and the typed fleet. The Node tests cover remapping, held inputs after a context change, navigation repeat, movement at 15 and 60 Hz and variable steps, and lever picking after a body transform. Session journeys require the local city bundle.

The X54 uses the current cab's indexed geometry. The single-ended Valmet keeps its front desk when backing up. Its own controller handles wiper selection, sounds and mesh motion. Only doors, bell and reverse dispatch commands to the player. A low-detail Valmet without a desk has no pointer targets.

The isolated Chromium check uses a mobile viewport, real browser touch dispatch and injected standard gamepad snapshots. It exercises joystick cancellation, pinch zoom, simultaneous power and brake, hiding the controls, Bird lift, menu focus, drag versus click, pointer-lock release and lever geometry on both ends of a production X54. It also checks that a handled keydown reaches neither movement nor action dispatch. It needs no baked city or WebGL renderer. Physical gamepads, mobile Safari and full in-game cab visibility remain separate checks.
