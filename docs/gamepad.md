# Gamepad controls

The browser must expose a connected controller with a standard layout, four axes and at least sixteen buttons. If needed, press and release a button to let the browser detect the pad. Centre both sticks and release the triggers before setting off. The first compatible controller in browser order controls the game.

## Bindings

Letters refer to the standard face positions. A is south, B east, X west and Y north. On a PlayStation-style pad these correspond to cross, circle, square and triangle.

| Context | Controls |
| --- | --- |
| Menus | D-pad or left stick moves focus. Left and right change a selection, slider or time in five-minute steps. A activates a button or toggle. B, Menu or View goes back. |
| Journey | Menu pauses. View opens the map. A uses the current interaction, such as boarding, standing, sitting or stepping out. |
| Driving | RT applies power and LT brakes. Hold B for emergency braking. X operates the doors. LB changes direction when stopped with the doors closed and RB rings the bell. |
| Riding | X opens seat selection. LB takes the controls and RB cycles journey speed. Use the left stick in the aisle. |
| Walking | Left stick moves. Hold the left stick button to run. X waits for a tram near a stop. Either shoulder button toggles instruments. |
| Camera | Right stick looks around. Click it to centre. Y changes view. D-pad up and down zoom, left toggles instruments and right enters Bird mode. |
| Bird mode | Left stick flies, RT climbs and LT descends. Hold the left stick button for fast movement. A toggles cruise, X toggles orbit, RB changes pace and Y returns. |

Settings → Controls includes a gamepad switch, independent look speed and vertical inversion, and an A/X swap during play. Menu bindings stay fixed. Use another input device to re-enable a disabled gamepad. Free text search still needs text input. A browser may require a trusted mouse, touch or keyboard gesture for audio or fullscreen.

## Input behavior

The radial stick dead zone is 16%. A continuous response curve preserves direction and gives finer control near centre. Triggers rescale linearly from 5% to full travel. Stronger pedal input wins across devices for each pedal. The cab’s existing brake priority, acceleration and door interlock still apply. The gamepad never synthesizes keyboard events or requests pointer lock.

Movement and steering use the existing simulation clock. Camera pitch, stationary yaw and zoom integrate rates over real frame time. At default speed the maximum horizontal rate is 2.35 radians per second. The existing reduced-motion preference still applies to camera effects. Navigation repeats after 375 ms and then at 105 ms intervals. Actions fire once per press.

After blur, loss of visibility, disconnect, controller replacement or a switch between play and menus, each held input must return to neutral before it can act again. A held accelerator cannot block a fresh brake press. Disconnect clears gamepad input. A moving tram can coast. Buttons sampled only between rendered frames can miss very short taps.

## Verification

After building the client, run `node --test tests/gamepad.test.mjs`. With a compiled city, run `.venv/bin/python qa/gamepad.py` in the Playwright environment. The browser test injects standard Gamepad API snapshots into the production client. The repeatable Settings capture is under `.local/captures/gamepad/controls.png` at 1280 × 800. The amber focus ring surrounds the inversion switch. The panel scrolls to show later settings. It has no controller-specific glyphs.

The local Node checks matched simulated cab, walking and gaze results at 15 Hz, 60 Hz and alternating 15/30 Hz steps within 1e-10. Headless Chromium 160 on ANGLE Metal passed line 12 driving in both directions, seat and aisle interaction, walking under pointer lock, keyboard and touch interoperation, rain wiper movement, menus, pause, disconnect, blur and flight. The return drive, ride and walk used a 15 fps cap. These are input checks, not full-route runs. Physical trigger travel, controller drift, latency, browser-specific button mappings and comfort still need hands-on testing. The A/X swap is the only remapping provided.
