# Bird mode

Freeze a journey to explore the streamed city from above. Leave Bird mode from anywhere to return to the same point in your journey.

Choose **Bird mode** in Pause or press **G** during a journey. Your journey and its sound pause. Press **G**, **Esc** or **Return to journey** to resume. **P** and **M** return directly to Pause and City map. The sun button previews a summer evening without changing your trip time or saved weather.

| Control | Flight |
| --- | --- |
| Drag, wheel or pinch | Look around and zoom |
| WASD or left pad | Move horizontally, even while looking straight down |
| R / F or touch arrows | Rise and descend |
| Shift / Alt or tap the speed label | Fast and slow flight. Tap to cycle Glide, Fast and Slow |
| Space or Cruise | Start level flight or stop to hover. Backward cancels cruise |
| O or Orbit | Circle the tram when framed, otherwise the ground ahead. Move forward to close in, sideways to steer and vertically to change the angle |
| V or double-click | Centre on the nearby journey or ease toward the horizon farther away |
| H | Hide or restore flight controls |

The camera uses the existing streaming budget and leaves the original session, cab, timetable and lens controls in memory. The save remains a journey. A distant return holds the last image while the original area streams back in. Orbital targets are fixed while simulation time is paused.

## Local checks

After building the client, run `node --test tests/lento.test.mjs` and, with the compiled city and Playwright installed, `.venv/bin/python qa/lento.py`. The latter writes to the ignored `.local/captures/lento/` directory. The test starts line 12 outbound at 4,306 m and 9 m/s, then inbound 120 m before the end at 7 m/s. It checks the original cab and saved state after forced eviction, map and pause transitions, drag, wheel, cruise, orbit, portrait multitouch and H. It compares 15 and 60 Hz integration on both route headings. This is a motion comparison, not a graphics benchmark.

Reviewed Metal captures on Apple M1 Max at 1056 × 660 and 390 × 844. The bridge view frames the tram between the wires, the city view looks down the street beside the roofs, and the overhead capture shows the junction near Railway Square. Evening haze softens the islands. The water view has little foreground detail. The portrait speed strip sits close to the tail of the tram. Building protection uses compiled footprints and roof heights. Decorative projections, poles, trees and catenary can still intersect the camera. Orbit can rise abruptly over a roof and lose its centre. No new data sources or assets.
