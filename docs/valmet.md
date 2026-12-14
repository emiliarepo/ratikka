# Valmet MLNRV II

Choose line 11 or 13 in Drive or Ride along, then choose the Valmet next to the Artic. Fleet number selection is available to drivers. Both modes accept `stock: 'valmet'` and an integer fleet number from 71 to 112. A missing or incompatible number selects 109. The X54 remains the default. The planner remembers the last number for each model and only offers compatible cars.

## Operating the tram

Drag the grip up to power or down to brake. W and S operate the same axes. OVET toggles the right doors at a platform. KELLO rings the bell. SUUNTA selects low-speed reverse when stopped with the doors closed. The driver stays in A, including while shunting. PYYHIN cycles automatic, off and on. Hold HÄTÄ for emergency braking. The lamps follow the door interlock and effort. The motor, running gear and door sounds use the existing synthesized Valmet voice.

At either terminus, continue around the forward loop with the same car and desk. Scheduled services retain the physical duty through the chart change. A player can stand up, walk past both joints, use a free seat or approach the cab to take control. Walk out through an open vestibule or press E. Press E beside a parked tram to resume driving. The first door hands off behind the cab partition.

## Dispatch and geometry

Both route keys for the line must be present, have only right-hand platform visits and link forward to each other. The runtime checks this against compiled route and turn data. Changing lines or selecting another unassigned car restores the X54. A selected scheduled car retains its duty ID and week offset on foot. Only that entry receives a replacement model, including after a saved walk resumes. The timetable and delay queue keep their original vehicle identities. The assignment is a game choice and makes no claim about real fleet allocation.

The vehicle kit loads on the first compatible start. The player mesh is reused for the assigned tram when viewed on foot. The same seat list supplies the saloon mesh, occupancy, camera, interaction targets and seat plan. Section positions follow the four bogies through three 6.4 m chords. The ends overhang the outer pivots by 3.66 m. The passenger camera blends the two end planes of each bellows and eases across stair nosings. Platform crowds target the door of the corresponding section and follow the tread height.

## Dimensions and anchors

The exported `valmetSpec` and `floorHeight(section,x,z)` use metres, +X right, +Y up, −Z forward. XYZ anchors are relative to the named section centre at rail height. The body is 26.52 × 2.30 m. Straight bogie centres lie at Z −9.6, −3.2, +3.2 and +9.6. Gauge is 1 m, axle spacing 1.8 m and wheel diameter 0.72 m. Empty mass is 33.5 t, rated traction 2 × 156 kW. In manual driving the power limit uses rated watts per kg of empty mass. Adhesion, jerk, brake performance, speed caps, the conservative separation margin and the timetable model remain shared with the X54. The model omits passenger weight and drivetrain losses.

| Section | Length | Door centre Z | Opening width | Floor and seats |
| --- | ---: | --- | ---: | --- |
| 0 A | 10.06 | −3.39, +2.88 | 1.58 | 0.91 high, 18 |
| 1 C | 6.40 | 0 | 1.52 | 0.39 centre, 10 fixed and 3 tip-up |
| 2 B | 10.06 | −2.88, +3.54 | 1.58 | 0.91 high, 18 |

- The four end entrances have inward folding leaves, a 0.36 sill and two intermediate treads. The single plug-slider entrance serves the low floor. Use section 1 for step-free boarding. Floor queries describe the deck within the body outline. They do not test walls or furniture.
- Capacity is 49 seated and 120 standing at four per square metre. For a seated person use each seat's section, x, floor, z and yaw. Set the camera from eyeY, allowing for the facing direction. The three sideways seats have fold set and yaw −π/2. Their cushions stay deployed.
- Driver eye in A is (0, 2.066, −3.674). The passenger preview uses (0.855, 2.09, 1.43) in A. The moving single-arm collector is in A at Z −1.55, or 9.78 m ahead of the straight vehicle centre. Its default contact height of 5.5 m is a simulator setting.
- Cab speed, clock, next stop, door, running and shunt indicators respond to state. Ticket readers and interior stop buttons are decorative. The wiper responds to rain and snow.

## Evidence and limits

[Kaupunkiliikenne, Kalusto, figures 1–2](https://kaupunkiliikenne.fi/kalusto/) gives the end elevation, length, overhangs, truck spacing, door pattern and window rhythm. [Suomen Raitiotieseura, HKL 71–112](https://www.raitio.org/suomen-raitiotiet-ja-raitiovaunut/helsingin-raitiotiet/raitiovaunut-hkl/kalusto/nivelvaunut-matalalattiainen-71-112-8-aks/) gives fleet data, wheel sizes, floor heights and the insert seating breakdown. The photographs of 77, 109, 110 and the insert of 74 guided the asymmetric body, visor, roof equipment and green waist. Treat the drawings and photographs as rights reserved. [Kalle Id, Nr II interior](https://commons.wikimedia.org/wiki/File:Nr_II_interior.jpg) shows the modernised high-floor saloon and is offered under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). All are visual or factual references. No image, diagram, logo or downloaded texture is embedded in the model.

Individual door positions and widths, step depths, colour values, seat placements, driver position, collector location and dashboard layout are estimates. The cab is a period interpretation. Exact cab photographs and a surveyed seating plan remain gaps. Close views still show a simplified angular visor, exposed truck frames, wide joint portals and flat panel edges. The low-detail car keeps closed doors, opaque windows and a moving pantograph, omitting seats, dashboard, wiper and most hardware. Reserve it for distant traffic.

The high stairs, narrow doorway beside the cab and seated passengers can restrict sightlines. Crossing a threshold or changing seats still snaps to position. Boarding groups may overlap one another or the player. Cab labels are small on a narrow phone. Wiper mode is local to the rendered car. Physical phone behaviour and an end-to-end live release remain untested.

## Reproduction

Build with `npm run build` and check with `npm run typecheck`. Run `node --test tests/{valmet,kahva,valssi,vaunu}.test.mjs`. The line 13 checks include all 135 door positions at 27 stops, scheduled and manual loop continuity, parking and reboarding, restore, cab takeover and drive checks at 15 and 60 simulated updates per second.

The same checks also cover 175 door positions across 35 visits when both directions of line 11 are installed. Run `.venv/bin/python qa/rolling.py` for the illustrated vehicle selector on desktop and three touch layouts.

Run `.venv/bin/python qa/vaunu.py` with that city and the Chromium test environment. It uses the real player start method, full stage and actual projected control hits. The cameras use 1200 × 750, 66° cab FOV, summer, both directions, the second stop at 14:17 for driving and the following departure for a ride. The stair view faces the cab from the low floor with pitch −0.25. Night checks start in rain at the fourth stop at 23:24. Outputs stay under `.local/captures/vaunu/`. The two-second stepped render checks compare travel, speed and controller angle. The input frequencies do not measure display throughput.
