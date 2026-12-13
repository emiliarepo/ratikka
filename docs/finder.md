# Live map finder

Open the map with M to pick a moving tram, a departure, a stop or your previous location. Only line 12 has simulated services. Other lines allow walking within compiled coverage.

## Hooks

1. Rebuild the HSL bundles with the updated `compiler.bake.hsl` step. It preserves the first four fields of each network stop, appends the Swedish name and retains `headsign_sv` on each route. No additional feed or download is required. The HSL feed dated 2026-12-12 supplies 53 patterns, 30 line identifiers and 363 distinct stop codes. The old bundle still works with reduced Swedish coverage. For this local bake the isolated compiler output in `.local/finder/compiled/network.rc` matched the scratch map JSON.
2. The stylesheet follows the journey styles. Pages opens Finder only for the in-session map. The original departure planner stays separate. Kartta passes the actual rendered traffic entry on a tap, retains drag and pinch handling, and exposes line and marker selection. Map-only labels and dots can select network stops. The map layer selector controls the drawing. The direction field filters the list and selects a layer.
3. Keep `Session.start` lookup by trip ID when integrating vehicle duties. Finder passes `rideId = entry.run.uid`, the service-day offset, key, current clock and longitudinal position. The displayed vehicle number can repeat. The traffic UID may refer to a physical vehicle shared across runs. Recheck both before committing a jump. Only routes present in the simulator can offer rides. Network shapes and timetables alone do not provide playable trams.

## Acceptance checks

Run `node --test tests/finder.test.mjs` with the city present. Run `.venv/bin/python qa/finder.py` in the same environment as the journey tests. The browser check requires the bilingual bake and writes captures to `.local/captures/finder/{desktop,portrait,landscape}/`.

- Start on foot at Railway Square on Monday at 17:32. Open the map, filter by tram and direction, then choose a fleet number. The camera test centres a moving car in a 260 m view and clicks or taps the canvas centre. Check both directions against the selected run and offset. The simulation tests also compare the exact position and clock at 15 and 60 Hz one week later.
- Find Kägeludden without accents, E0776, Järnvägstorget, H0303 and H0815. The shared stop defaults to a playable platform. A matching direction or line query can select a different service. The map permits walking at Viiskulma while the line itself remains map-only. The water pin at local (480, −864) and out-of-area Keilaniemi offer no walking action.
- Revisit the previous location after jumping between stops. Return revalidates the old coordinates on foot at the current time. It keeps one session-local location and does not restore a moving vehicle, a driving role or an earlier time.
- The local bake passed 171 covered landing cases, comprising distinct covered codes plus every playable platform visit. Ground checks use the compiled cell, surface height, occupancy, neighbouring steps and deck levels. Missing or wet points fail closed. The probe prefers footways within 18 m and can fall back to a road surface. It only searches the target cell. As elsewhere in the game, moving traffic and small street furniture are outside the static collision check.

## Capture notes

The panel leaves the marker clear in the 1440 × 900, 390 × 844 and 844 × 390 views. Long destination and availability labels can truncate in a closed phone selector. At very small scales vehicles can overlap adjacent stops or one another. Use the filtered list to disambiguate them. The current vehicle is represented by the player arrow. The simulator pauses on the map, so elapsed browsing time does not advance service. Touch checks use emulation. Physical phones and native WebKit remain unverified.
