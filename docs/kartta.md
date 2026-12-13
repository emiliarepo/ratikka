# Kartta

The in-game Finnish map is an ES module in [web/kartta](../web/kartta/index.js). It uses the two playable RC paths, the timetable positions supplied by the game and the service shapes in network.rc. The map is north up. All positions, callbacks and focus lengths use the compiler’s local metres, X east and Z south.

## Build the detailed atlas

After the [city build](city.md), run this from the repository root.

```sh
.venv/bin/python -B -m compiler.cartography
```

This optional additional pass reads the cached Helsinki.osm.pbf, web/city/horizon.rc and web/city/paths.rc. It writes web/city/kartta.rc, a generated gzip member excluded from Git. Rebuild it after changing any of those inputs. The pass uses the existing Python environment and makes no downloads. For an isolated build use `--out .local/kartta` and serve that file at the normal city asset URL during QA. Without the atlas the map uses the original map.webp and loses regional geography, street names and detailed platform rendering. There is no remote tile provider.

The atlas records the input PBF SHA-256 in `source`. The QA extract had SHA-256 `46686832838e0abf876d372330a4d1f7749d6ccb5930363a22b33e2009f67b09`. Its 2,944,903-byte bundle included 746 sea rings, 494 place labels, 9,316 building outlines and 24 platform records. Projection uses EPSG:3879 before subtracting the city origin. Way and place records retain their OSM IDs. The coast is polygonized and simplified, ways are generalized to metre coordinates, and the relief is a shaded rendering of the compiler’s 8 m terrain. Boarding islands and bridge decks come from the compiled service geometry. Keep the existing attribution and source notices for [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under ODbL, [HSL](hsl.md), the [ground data](ground.md) and [physical rails](rails.md).

## Embed

Give the container a positioned, measurable area. The host supplies Manrope and Finlandica. For example, with decoded city data and callbacks in scope,

```js
import {createMap} from './kartta/index.js'

const map = createMap(container, {meta, routes, network, onPick, onStop})
map.show({key: '12-0', frame: 'line'})
map.update({key, player, traffic: table.at(clock), clock})
```

- `show` accepts `line`, `local` with a point, or `keep`. The optional selection is an object containing x and z or a playable key and stop index. `focus(x,z,metres)` uses the shorter viewport dimension. `fit()` frames the displayed service or network. A ResizeObserver also calls `resize()`.
- `onStop({key,index,x,z})` uses that direction’s actual stop array. The inbound journey omits Kaisaniemenkatu. `onPick({x,z})` passes other taps inside the city bounds to the host. The game decides whether a location is accessible.
- The player pose supplies x, z, tx and tz. Each traffic sample uses its own key and station s. Animation follows updates from the simulation, including pauses. At overview scales some vehicles near roundels, the player and route number are suppressed. The game provides the clock through the sampled timetable. There is no wall-clock extrapolation.
- `hide()` stops camera motion and pending drawing. `destroy()` disconnects the observer and removes the controls and canvases.
- Drag, pinch or use the wheel. The focused map also accepts arrow keys, plus, minus and Home. The line selector separates the drivable service, Linjasto and Vain kartalla. The regional overview uses one representative direction per numeric service and offsets neighbouring lines in screen space. Selecting a service shows all its supplied shapes and labels the first direction’s stops. Variants remain individually selectable.

## Render checks and limits

The isolated Chromium harness used qa/browser.py, ANGLE Metal on an Apple M1 Max, a 1440 × 900 mouse viewport and a 350 × 440 emulated touch viewport. For the repeatable outbound camera, fit 12-0, sample the timetable at 32,140 seconds and set the player to route.pose(3620). For inbound detail, centre on 12-1 stop index 9 with the default 900 m local framing and player station 6400. For the shared streets use Linjasto and focus(0, -400, 2100).

Both viewports returned the correct key and index for all 25 direction-specific stop taps at local scale. Tested drag, pointer-centred wheel zoom, a two-finger pinch, resize, hide/show, destruction, reduced update cadence of approximately 15 Hz in both directions, all 31 selector entries on touch and the missing-atlas fallback. These are isolated map checks. They do not measure frame rate with the full street renderer or constitute physical touchscreen testing.

At phone scale some close stops merge visually and labels are thinned. Zoom in to separate them. Regional fits may expose paper margins. The two-way and branching corridors can still bunch at junctions. Buildings and minor paths are restricted to the central area, and closed OSM ways omit some multipolygon courtyards, parks and lakes. Street labels use the longest segment of a way. Map-only services have no timetable animation or boarding action.
