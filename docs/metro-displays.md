# Underground departure boards

Import `createDisplays` from `./metro/displays/index.js` and construct it once per metro scene with the same service and quality as the station interiors. Add its `group` to the scene. Call `update(eye, clock, changes)` before rendering. The clock counts seconds from Monday, with no reset at midnight. Pass the journey’s individual train holds so that waiting passengers and each crew see the same departure. Call `dispose()` on teardown.

Each station has a double-sided board on either side of the island. The boards share an odd ceiling bay and each stays on its side of the centre line. At Hakaniemi the housings are narrower to fit the island. The green Ulos / Utgång arrows and exit letters keep their own bays. A board can obscure a distant sign when viewed directly along the row. Walk under it or step sideways to see the next sign. The housings start 2.4 m above platform level and stay over 1.7 m inside the edge.

Each face shows the next two trips, including their published Finnish and Swedish destinations beyond the playable section. Minutes round up until the 12-second boarding interval, then show zero through the exact departure instant. The next row advances immediately afterward. Both faces share one texture. Whole-second departures use a clock cache. A delayed departure can fall between seconds, so in that case the board compares its text before repainting. Boards beyond 100 m horizontally or 14 m vertically skip timetable and texture updates.

## Local checks

With the packed fixture at `web/city/metro.rc`, run `npm run build`, `npm run typecheck`, `node --test tests/metro-displays.test.mjs` and `.venv/bin/python qa/metro_displays.py`. The Node checks cover every installed departure with fractional delay, overnight and weekly wrap, unique positions by track, clearance, culling, texture reuse and teardown.

The headless fixture uses the compiled Three.js interiors and M300. It saves both walking approaches at 1.62 m eye height and a window view from a stopped train in `.local/captures/metro-displays`. For both quality settings it compares the final frames after one simulated second at 15 and 60 Hz. These are isolated scene checks. Window frames and nearby signs restrict some sightlines. Full journey integration and performance measurements are outside this fixture.
