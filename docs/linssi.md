# Bird mode and journey cameras

See [Bird mode](lento.md) for flight controls and [passenger framing and transfers](ikkuna.md) for seated and standing views. The client builds these cameras from [the flight module](../src/lento/index.ts) and [the journey lens](../src/view/lens.ts).

## Interfaces

- The string export `birdPad` supplies the touch markup. Controls can assign it to `innerHTML` unchanged. The `FlightInput` interface extends walking axes with lift and precision. An empty input is valid on paused frames.
- `BirdPlayer` describes the player, page, sound and stage members used when entering and leaving flight. `Bird.leave` returns a promise. Returning to the map or pause keeps the journey paused. A failed reload displays the existing notice and still releases the flight controls.
- `LensSettings`, `FreeCamera`, `CameraGame`, `CameraFleet` and `CameraCar` describe the renderer boundary. The session owns the walker and rider. The lens sets optional avatar visibility on that same object. The in-car camera requires a player car only for interior views. The front window view looks ahead along the route by 5.393 m for Spårakoff, 13.44 m for the Valmet, 13.8 m for the X34 and 16.79 m for the X54. Only the X54 raises the cab eye in portrait on touch screens.
- A decoded building can omit its roof height. The cache skips nonfinite or missing heights. Ground bounds and sea level must be available to launch. A missing walker, rider, camera car or required DOM control gives a descriptive error.

## Checks

Run `npm run typecheck`, `npm run build`, `node --test --test-concurrency=1 tests/{lens,lento,ikkuna}.test.mjs` and `.venv/bin/python qa/lens.py` from the project directory with Playwright Chromium installed.

The headless check loads real controls, Bird, Lens, Three.js camera, audio and styles against a small local player fixture. Its initial pose faces east at the origin with a 66 degree field of view. Desktop at 1280 × 720 covers pace, wheel zoom, orbit, long flight and map return after a simulated scenery error. Emulated touch at 390 × 844 covers help dismissal, concurrent joystick and altitude holds, release, journey return and focus. This check uses local request interception and needs no server.

The Node checks cover both headings at 15 and 60 Hz, clearance and roof holes, all six train views, reversed cab placement, standing, walking occlusion and free inspection. Physical phones, full-city rendering and the known low-flight clipping around ornaments remain outside these checks.
