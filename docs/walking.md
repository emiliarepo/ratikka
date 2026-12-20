# Walking response and follow camera

Use **1** for first person or **2** to follow your walker. See [tram controls](controls.md) for movement, mouse look and reduced motion.

Movement runs on the existing 120 Hz clock. A turn uses the midpoint heading for travel and commits the full angle to the camera. Forward and sideways input share a speed limit. The touch stick blends through the outer fifth of its radius. Mouse and touch look still apply directly. The shared velocity response also applies in the aisle.

The follow avatar measures displacement after collision and tram corrections. Turning in place leaves the feet planted while the camera looks around. A new walker resets the pose. On stairs each shoe samples its own ground level and the pelvis lowers to keep the legs within reach. This is an approximation. A shoe crossing a tread edge can change height abruptly, and close walls can shorten the follow arm enough to crop the feet.

## Repeat the checks

After building, run `node --test tests/{stride,life,lens,gamepad,walls,steps,interior,session-save}.test.mjs` and `.venv/bin/python qa/control_inputs.py`. With packed data also run `node --test --test-name-pattern='^12-[01] • walk, wait' tests/session.test.mjs`.

For matching WebGL frames, use clear summer noon, quality 0, 57° vertical field of view, follow view and no zoom. Start at stop index 0 on 12-0 and 12-1. For the stairs use 2-1 and the first packed flight in cell `-3_-19`. Start 0.35 m outside either end on its centreline, facing along the flight, with pitch −0.08 ascending and −0.56 descending. Hold forward for one second, release for 0.2 s and sample every 0.2 s. Compare 900 × 540 at 60 Hz with 390 × 760 touch emulation and reduced motion at 15 Hz.

The local run matched positions at all 24 paired samples. On a flat test floor a single 120 Hz tap travelled 9.9 mm including braking, previously 10.4 mm. After one second walking forward the stopping distance fell from 60.5 mm to 44.7 mm. These measurements describe the simulation, excluding input device latency.
