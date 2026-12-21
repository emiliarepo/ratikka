# Runtime architecture

The working game has a single implementation on desktop browsers, touch browsers and macOS. A Swift AppKit window hosts WKWebView and serves the packaged files through a local scheme. [The engine assessment](engines.md) compares alternatives. The [Godot viewer](godot.md) renders the same geographic inputs through a separate native Metal renderer.

The [strict TypeScript build](types.md) emits modules into the web directory so the same module graph runs in all three clients. Edit application modules in `src/`, tests and tools in `tooling/`, and browser test expressions in `browser-tooling/`. Run `npm run build` to regenerate the runnable files.

## Boundaries

| Module | Owns | Dependency boundary |
| --- | --- | --- |
| `sources` | Acquisition, hashes, transformations and measured identifiers | No game, old build or renderer required |
| `compiler` | Ground, land use, bridge and track profiles, placements and deterministic tile packing | EPSG:3879 and N2000 metres converted to local coordinates. [RC v1](city.md) is the exchange contract. |
| `src/core` | Route math, traction, scheduled trips, movement, surfaces and save records | Plain numbers, typed arrays and portable state. Test with Node. The optional edge decoder runs in the tile worker. |
| `src/interior`, `src/lahijuna`, `src/valmet`, `src/x34`, `src/sparakoff`, `src/tram` | One folder per tram or commuter train type: body, cab, seats, doors and walkable floor | `core/stock.ts` picks the interior for a vehicle. |
| `src/metro` | Metro timetable, journey, trains, tunnels, stations and access | Loaded by `src/main.ts` on demand through `metro/client.ts`, and by `view/stage.ts` for street entrances. |
| `src/rata` | Commuter railway track, stations and lifts | Trains run in the tram session as stock `sm5`. |
| `src/view` | City streaming, draw budgets, vehicle transforms, lighting and cameras | Draw using metres, +X east, +Y up, +Z south. Stage owns the frame and camera. |
| `src/ui`, `src/kartta` | Input, journey planner, instrument overlays, map and camera inspection | Browser DOM and Canvas. No network service required. |
| `native/desktop` | macOS, Windows and Linux packaging, custom scheme, file isolation, window and input | The published site and city in an offline Electron window |
| `native/godot` | Independent RC reader, terrain and building rendering, camera probe | A separate Metal proof, with provisional artwork and no gameplay |

## Camera and session flow

The title scene uses the same bridge, sky, fleet and terrain renderer as a journey. Each transition loads the immediate neighbourhood before revealing it. Tiles outside that ring arrive asynchronously. A new request replaces the desired tile set. Old worker responses are accepted only if still useful.

The simulation supplies a continuous horizontal distance in metres from the beginning of the extended path. The path tangent, measured grade and actual vehicle section lengths determine transforms. The driver owns a controllable cab. A passenger follows one schedule entry. Leaving a controlled car parks the cab at the platform. Saves reference the service identity and simulation day, preserve manual control state and camera choice, and stay on this device. The client can work offline after packaging. Timetable positions are simulated, independent of any live HSL feed.

## Systems by transport mode

There are two simulations. `core/session.ts` runs trams and commuter trains, plus the walk between them. `metro/journey.ts` runs the Metro. While a player is in the Metro, `Session.shareWalk` keeps the street running on the same clock.

| System | Tram and commuter train | Metro | Shared today | Differs for a real reason |
| --- | --- | --- | --- | --- |
| Driving input and interlock | `core/drive.ts` `Cab` | `journey.ts` `manual` | `core/driver-controls.ts` | Metro signalling caps speed by the clear track ahead. Trams run on sight, with weather affecting adhesion. |
| Doors | `Cab.toggleDoors` | `doorCommand` | Commands and timing in `driver-controls.ts` | Motor speeds. Berth tolerance: 10 m against a platform-fitted limit. |
| Boarding and alighting | `Session.board`, `alight`, `boardable` | `MetroJourney.board`, `alight`, `boarding` | `walkingThroughDoor` | Metro checks clear width at the platform edge. |
| Position in the saloon | One `createSaloon` spec per vehicle, in its `interior.ts` | `m300/saloon.ts` | `core/stride.ts`, `interior/index.ts` `aisleGround` | Floor shape, seats, steps and door positions. |
| Timetable and dispatch | `core/service.ts`, `duties.ts`, `separation.ts` | `metro/service.ts`, `dispatch.ts`, `tapiola-service.ts` | None | Trams queue in traffic. Metro runs hold at signals and use the Tapiola turnback. |
| Cameras | `view/lens.ts`, `view/passenger.ts` | `metro/camera.ts` | `view/bob.ts` | Cab geometry. |
| Sound | `audio/index.ts` | `metro/sound/` | `audio/speech.ts` | Motor and door recordings, tunnel acoustics. |
| Displays | `lahijuna/passenger-displays.ts`, vehicle modules | `metro/displays/` | Clock formatting | Screen artwork. |
| Passengers | `view/passenger.ts`, `matkustajat/`, `walkers/` | `metro/passengers/`, `metro/crowd/` | `life/` figures | Standing room and platform layout. |
| Lifts | `rata/lift.ts`, `rata/station-lifts.ts` | `metro/access/vertical-lift.ts`, `inclined-lift.ts` | `metro/access/lift-car.ts` | Shaft geometry. |
| Saves | `SessionSave` | `MetroSave` | Number checks in `core/rc.ts` | Metro saves carry signal holds and the station floor. |

**Target.** One implementation per row. A vehicle or station supplies data such as floor bounds, door positions, motor speeds and berth tolerance. Move one row at a time: migrate every caller and delete the old path in the same change. Old saves must still load.

Metro station rooms in the released city come from `metro/access/whole-map-native-roster.ts`. The Metro always runs inside the city that `view/stage.ts` draws. A city without those rooms has no playable Metro.

## Finding unused code

After a build, `node qa/unused.mjs` lists modules no page can load, then declarations that nothing in the game uses. It follows checked references from the scripts in `web/*.html`, and names the tests and tools that still use each item. `--cut=src/a.ts,src/b.ts:name` shows what else becomes unused if those go. It can't tell that a condition is always false, so check flags and pinned revisions by reading.

## Changing the renderer

First read the same RC tiles and path files. Use the fixed cameras and compare landmarks, elevations, stop alignment and object IDs. Then consume the same simulation timeline, with an explicit translation layer for draws, audio and input. Keep time stepping and service math separate from GPU work. A Rust core, if justified, can consume the scalar contracts and target both native and WebAssembly. Preserve the output fixtures and replay them before switching the interactive client. A successful file import alone says nothing about gameplay or visual parity.

## Inspection

F2 suspends travel and unlocks the camera. Enter projected easting, northing and N2000 height or save a view to local storage and recall it. The crosshair reports a ray intersection, nearby source feature, tile and ground classification. The selectable grid shows passable points in green, blocked space in red and water in blue. The rail clearance overlay shows a 2.8 m wide, 4.2 m high reference envelope on the running lines. It is an inspection aid, independent of vehicle dynamics. The height grid uses actual metre-spaced surface queries. The PNG control exports a world frame without the overlay panel. Timings are rolling frame intervals, including any streaming stalls in view.
