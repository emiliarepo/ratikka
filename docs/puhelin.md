# Puhelin • 14 December 2026

This pass addresses the cropped dashboard, obstructed switches, passenger window pillar and crowded Bird and map controls. The integration lead owns rendering cost and lighting. No changes here to render scale, lighting, service data or mesh geometry. No release or on-device verification.

## Framing and operation

- Cab on a tall touch viewport raises the eye by up to 41 cm inside the cab, pitches toward the LCDs and offsets the projection to keep the approaching track visible. On 420 × 912 the vertical field of view reaches the existing 95° limit. Moving the camera backwards put it inside the driver's headrest. Landscape keeps the original 66° camera. At default zoom both side LCDs now fit, with the three centre panels and their buttons visible.
- The speed restriction repeats on a small HUD sign. The existing top strip carries stop name and distance. Power and brake sit together on the right, bell and reverse on the left. In landscape both groups sit above the physical console. The original desk raycast still operates the mesh itself. Tools and door actions have at least 44 CSS pixels per axis. The touch window seat looks further out through the glass. This preserves seat location and moves the near pillar to the edge of the wide frame.
- Bird hints dismiss on first touch or after four seconds. The question mark brings them back. On small landscape screens the flight modes sit along the bottom. The live City map has a **More map** button. It collapses the finder into a bottom strip, preserving zoom, location, selected detail and the action to walk or board. **Find a stop** restores the list. The map surface remains a separate gesture target. This changes the in-journey map only.
- Framing and styling target coarse pointers. The keyboard and mouse layout retains the existing controls and camera.

## Repeatable checks

Playwright runs a private loopback copy at DPR 3, emulated touch and full viewport. Air uses 420 × 912 and 912 × 420, the small phone 320 × 568 and 568 × 320, the tablet 820 × 1180 and 1180 × 820. Use the local preview directory with the matching web bundle, Python environment and browser harness. The optional baseline requires the unmodified copy in original. Run one browser at a time.

```sh
for engine in chromium webkit; do
  .venv/bin/python qa/puhelin.py "$engine" controls 12-0
  .venv/bin/python qa/puhelin.py "$engine" motion 12-0 12-1 13-0 13-1
done
.venv/bin/python qa/puhelin.py chromium reduced 12-0 12-1
node --test tests/finder.test.mjs tests/lento.test.mjs
```

The controls fixture starts at Rautatientori, 17.32, tram 638, summer clouds. The motion fixture coasts from 5 m/s, 35 m along lines 11 and 12 and 330 m along 13. At 35 m on 13-0 the train stopped immediately at 35.51 m, so that stationary sample was excluded. Driving advances in real time. Each orientation follows the previous one, with 450 ms settling, at least 1.8 s of requestAnimationFrame timestamps, then a screenshot outside timing. Passenger captures use the first linked departure after 42,000 s plus 12 s, preferred seat index 3. Exact street positions vary with wall time. Compare framing, not individual traffic positions.

## Results

The 40 motion windows cover the Air in both orientations for all six routes on each engine, plus both directions of 12 on the small phone and tablet. Raw timestamps are next to the captures. End speeds ranged from 16.2 to 24.5 km/h. The Chromium motion run on 11 and 12 preceded a desktop pointer guard and CSS clean-up. The mobile camera parameters are unchanged. WebKit and the controls passes used the guarded version.

| Mac emulation | Windows | Mean FPS range | p95 range, ms | Worst interval, ms |
| --- | ---: | ---: | ---: | ---: |
| Chromium 160 ANGLE Metal, Air | 12 | 60.0 | 16.7–16.8 | 16.8 |
| Chromium, other sizes | 8 | 60.0 | 16.7–16.8 | 16.8 |
| WebKit 27.2 Apple GPU, Air | 12 | 59.4–60.0 | 18–19 | 31 |
| WebKit, other sizes | 8 | 59.4–60.3 | 19 | 34 |

Short cadence samples on an M1 Max do not establish sustainable performance or a speedup. They exclude loading, warm-up and screenshot time. The original issue on iPhone Air still needs physical testing, particularly browser bars, sensor housing, thermal load, wire shimmer and LCD legibility. The tall camera makes close buildings lean towards the edges. Small text on the desk remains softer than the HUD. A 320 px phone can break long Finnish stop names mid-word. Looking around or zooming can still move physical controls under overlays. The passenger pillar remains visible at the edge in wide views. On 13-0 seat 3 was occupied and the simulator chose seat 0, facing passing traffic which briefly fills the window. No seating rules were changed.

## Interaction checks

Both engines passed all six viewport sizes on 12-0. The test projects the centre of a real door key into the viewport, checks that the desk ray hits it and that the canvas receives the event, taps to open, then taps the HUD to close. It checks target dimensions, map fold and restore, zoom and pin placement, pause, cruise, reopening and dismissing Bird help, and returning to the cab. The final portrait pass holds and releases both pedals with Playwright mouse pointers and taps the camera control. No page exceptions. Chromium log · WebKit log.

A separate Chromium check limited game updates to about 15 Hz. Both directions of 12 advanced over 7 m in 1.4 seconds in each Air orientation. The 20 finder and flight tests passed. The integration patch covers eight web files and the reproducible QA script. Verified with patch --dry-run -p1 against a private clone of the supplied web preview.
