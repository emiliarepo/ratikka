# Walking aboard line 12

The saloon shares its section positions with the articulated X54. The full WebKit journey test covers a seat change, cab takeover, exit, boarding and departure. The detailed aisle walk was verified in Chromium.

Walk through a fully open doorway or press E on the platform to board the nearest available entrance. Walk with WASD or the left pad. Click for mouse look, drag to look around, or use the arrow keys to turn. Point the centre dot down at a free cushion. The action shows its number. Press E or tap the action to sit, then again to stand beside the same row. At the active cab partition, face the driver’s chair and use Drive. K and the pause menu retain accessible seat selection. Q still takes over directly. Reboarding a manually parked tram with E returns to the controls.

A passenger’s position uses longitudinal metres from the middle of the body, positive toward cab B. Body construction and interaction share row and doorway dimensions. The camera follows the rendered section and blends over each bellows. Footsteps run on the fixed clock at real speed, independent of timetable acceleration. At a reversal the active desk and open side can change without moving the passenger. Exiting requires a stopped tram, an open door and a mapped platform at the door height. Walking out keeps the direction of gaze. The E shortcut selects the closest door with a safe landing.

## Local checks

With the continuity city installed, run the following from the integrated checkout.

```sh
node --test tests/{interior,duties,session,stride}.test.mjs
.venv/bin/python qa/interior.py
.venv/bin/python qa/play.py --profile desktop
```

The focused suite passed 35 tests. The interior checks cover both directions at 15 and 60 Hz, all five starting sections, local position across turnback and save, both body orientations at every stop, and all 68 targets across 22 fleet numbers. The larger suite has a pre-existing failure in the headway jump fixture, which does not supply the controlled vehicle ID.

The Chromium harness uses Metal on the M1 Max. It checks matching rendered seat positions and passenger IDs, pointer lock, keyboard walking, a touch stick, contextual seat changes, takeover, and walking through a held departure’s doorway in both directions. Captures go under `.local/captures/interior`. The joint view starts at body z −3.05 m, facing cab A with pitch −0.12 radians, twelve seconds after the selected departure. The target view uses the first free aisle cushion in section two. The desk view is 14.63 m from the centre toward the active end.

## Remaining limitations

Standing movement uses an aisle and door clearances. It does not simulate full pedestrian bodies or contact with moving traffic. Seat targeting uses an angular tolerance around each cushion, so an adjacent rider can obscure part of a window seat. The driver’s chair and dark glass dominate the approach view. Sitting, taking over and crossing the threshold change eye position in a single step. The pad tests emulate touch in Chromium. Physical phones and native WebKit still need review.
