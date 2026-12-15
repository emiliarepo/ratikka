# Metro departure boards

Import `createDisplays` from `./metro/displays/index.js` and construct it once per metro scene with the same service and quality as the station interiors. Add its `group` to the scene. Call `update(eye, clock, changes)` before rendering. The clock counts seconds from Monday, with no reset at midnight. Pass the journey’s individual train holds so that waiting passengers and each crew see the same departure. Call `dispose()` on teardown.

Each underground station has a double-sided board on either side of the island. The boards share an odd ceiling bay and each stays on its side of the centre line. At Hakaniemi the housings are narrower to fit the island. The green Ulos / Utgång arrows and exit letters keep their own bays. A board can obscure a distant sign when viewed directly along the row. Walk under it or step sideways to see the next sign. The housings start 2.4 m above platform level and stay over 1.7 m inside the edge.

At Kalasatama each direction uses the deck selected by the service. A 3.38 m board hangs over the centre of each separate aisle, at least 0.75 m from either edge. The suspension reaches the REDI skylight 4.59 m above the platform. Both trains open on the right here. At Sörnäinen both open on the left toward the island.

Each face shows the next two trips, including their published Finnish and Swedish destinations beyond the playable section. Minutes round up until the 12-second boarding interval, then show zero through the exact departure instant. The next row advances immediately afterward. The last departure in each direction for a published service date carries “Viimeinen / Sista”. The next row can already show the following morning’s wait. The flag uses the order and service dates of the packed runs, so a delayed last departure retains the label after midnight. Both faces share one texture. Whole-second departures use a clock cache. A delayed departure can fall between seconds, so in that case the board compares its text before repainting. Boards beyond 100 m horizontally or 14 m vertically skip timetable and texture updates.

## Local checks

Run `npm run build && npm run typecheck` and then check each installed pack with the prepared city available for the surface stage.

```sh
for pack in .local/{metro,metro-five,metro-east,metro-daylight}/metro.rc; do
  METRO_FILE="$pack" node --test tests/metro-displays.test.mjs
  METRO_FILE="$pack" .venv/bin/python qa/metro_displays.py
done
```

The Node checks cover every departure with a fractional delay, service dates, weekly wrap, the open-door interval, platform side, clearance, culling, texture reuse and teardown. Check that no pack skipped.

The headless fixture saves both walking approaches, an M300 window, the last run and the board just after a morning departure under `.local/captures/metro-displays/<pack>`. The index in each filename follows station order from west to east in both directions. Compare the 15 and 60 Hz views at Light and High. Underground frames must match exactly. At Kalasatama the surface stage renders the two-deck REDI model and station at the service clock. Compare the lettering visually because the surrounding city moves. Window jambs can restrict the view. These checks cover isolated station visits and exclude full journeys and performance measurements.
