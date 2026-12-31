# Architecture

Use this to find which part of the code owns something, or before you share code between trams, trains and the Metro.

The working game has a single implementation for desktop browsers, touch browsers and the desktop apps. On Mac, Windows and Linux the same files run in an [Electron window](desktop.md). [The engine assessment](engines.md) compares alternatives. Earlier native trials were removed. [Their measurements](renderers.md#the-native-studies) remain.

The [strict TypeScript build](#types-and-the-build) emits modules into the web directory so the same module graph runs in all three clients. Edit application modules in `src/`, tests in `tests/`, tools beside the code they serve, and code for checks inside the page in `qa/page/`. Run `npm run build` to regenerate the runnable files.

## Boundaries

| Module | Owns | Dependency boundary |
| --- | --- | --- |
| `compiler/sources` | Acquisition, hashes, transformations and measured identifiers | No game, old build or renderer required |
| `compiler` | Ground, land use, bridge and track profiles, placements and deterministic tile packing | EPSG:3879 and N2000 metres converted to local coordinates. [RC v1](city.md) is the exchange contract. |
| `src/core` | Route maths, file records and frame timing | Plain numbers, typed arrays and portable state. Test with Node. |
| `src/render` | Materials, light, weather, packed meshes | Draw using metres, +X east, +Y up, +Z south. |
| `src/vehicles` | One folder per tram, train or Metro type: body, cab, seats, doors and walkable floor | `vehicles/stock.ts` picks the interior for a vehicle. |
| `src/travel` | Timetables, duties, driving, boarding, movement and saves. The Metro has its own in `travel/metro` | Portable state. Test with Node. |
| `src/town` | Ground, buildings, streets, track, bridges, water, landmarks and places | The optional edge decoder runs in the tile worker. |
| `src/stations` | Metro and railway stations, shared station parts, tunnels | `src/main.ts` loads the Metro on demand through `scene/metro-client.ts`, and `scene/stage.ts` loads the street entrances. |
| `src/life` | People, crowds, traffic, encounters, wildlife, winter | |
| `src/audio` | Music, speech and effects | |
| `src/ui` | Input, menu, trip page, instruments, map and camera inspection | Browser DOM and Canvas. No network service required. |
| `src/scene` | City streaming, fleets and cameras. Puts it all on screen | Stage owns the frame and camera. |
| `src/screensaver` | The game by itself: the frame, the city of lights and the cinematic ride | Fetched when it starts. Films through `lens.operator`, and never saves. |
| `src/landing` | The front page and its news | Canvas and DOM. Loads nothing of the game. |
| `desktop` | macOS, Windows and Linux packaging, custom scheme, file isolation, window and input | The published site and city in an offline Electron window |

A folder of `src/` imports only from the ones above it in this table. `python3 qa/check_layers.py` checks that, and holds the exceptions that are left. Put new code where the thing it describes belongs, not with the mode that uses it first. What two stations need goes in `stations/parts/`. A new folder directly under `src/` needs the owner's yes. Folder names are English, except place names.

## Camera and session flow

The title scene uses the same bridge, sky, fleet and terrain renderer as a journey. Each transition loads the immediate neighbourhood before revealing it. Tiles outside that ring arrive asynchronously. A new request replaces the desired tile set. Old worker responses are accepted only if still useful.

The simulation supplies a continuous horizontal distance in metres from the beginning of the extended path. The path tangent, measured grade and actual vehicle section lengths determine transforms. The driver owns a controllable cab. A passenger follows one schedule entry. Leaving a controlled car parks the cab at the platform. Saves reference the service identity and simulation day, preserve manual control state and camera choice, and stay on this device. The client can work offline after packaging. Timetable positions are simulated, independent of any live HSL feed. While the game follows the present, `travel/live-service.ts` gives commuter and long-distance trains the times of the real ones. Trains within 1.5 km of the player take new times only from their next stop.

## Systems by transport mode

There are two simulations. `travel/session.ts` runs trams and commuter trains, plus the walk between them. `travel/metro/journey.ts` runs the Metro. While a player is in the Metro, `Session.shareWalk` keeps the street running on the same clock.

| System | Tram and commuter train | Metro | Shared today | Differs for a real reason |
| --- | --- | --- | --- | --- |
| Driving input and interlock | `travel/drive.ts` `Cab` | `journey.ts` `manual` | `travel/driver-controls.ts` | Metro signalling caps speed by the clear track ahead. Trams run on sight, and `travel/traction.ts` gives each of their bogies its own grip. `Cab.rail` tells what lies on the rail. |
| Doors | `Cab.toggleDoors` | `doorCommand` | Commands and timing in `driver-controls.ts` | `doorTimes` of the saloon. Berth tolerance: 10 m against a platform-fitted limit. |
| Boarding and alighting | `Session.board`, `alight`, `boardable` | `MetroJourney.board`, `alight`, `boarding` | `walkingThroughDoor` | Metro checks clear width at the platform edge. |
| Position in the saloon | One `createSaloon` spec per vehicle, in its `interior.ts` | One `createAisle` spec per train type, in `m300/saloon.ts` | `core/stride.ts`, `vehicles/saloon/`, whose `createSaloon` builds on `createAisle` | Floor shape, seats, steps, door positions and door times. The Metro driver walks to the desk through a cab door. |
| Timetable and dispatch | `travel/service.ts`, `duties.ts`, `separation.ts` | `travel/metro/service.ts`, `dispatch.ts`, `tapiola-service.ts` | None | Trams queue in traffic. Metro runs hold at signals and use the Tapiola turnback. |
| Cameras | `Lens.walk`, `Lens.train`, `scene/passenger.ts`, `scene/clearance.ts` | `Lens.metro` | `scene/lens.ts`, `scene/bob.ts`, `vehicles/saloon/camera.ts` | Cab geometry and the width of the instruments. The Metro eye stays level and has a platform camera. |
| Trains on screen | `scene/fleet.ts` | `scene/metro-fleet.ts` | None | Trams come from a pool of models. A Metro train is made in steps while it is still out of sight. |
| Sound | `audio/index.ts` | `audio/metro/` | `audio/voices.ts`, `audio/speech.ts` | Motor and door cues, tunnel acoustics, and a mix of its own. |
| Displays | `vehicles/commuter/passenger-displays.ts`, vehicle modules | `stations/parts/displays/` | Clock formatting | Screen artwork. |
| Passengers | `scene/passenger.ts`, `life/central-passengers/`, `life/walkers/` | `life/metro-passengers/`, `life/metro-crowd/` | `life/people/` figures | Standing room and platform layout. |
| Lifts | `stations/rail/lift.ts`, `stations/rail/station-lifts.ts` | `stations/parts/access/vertical-lift.ts`, `inclined-lift.ts` | `stations/parts/access/lift-car.ts` | Shaft geometry. |
| Western station halls | None | `stations/metro/<station>/` | `stations/parts/hall/`: axis, escalators, lifts, decks, signs, glazed doors | Measurements, layout and finishes. |
| Saves | `SessionSave` | `MetroSave` | Number checks in `core/rc.ts` | Metro saves carry signal holds and the station floor. |

**Target.** One implementation per row. A vehicle or station supplies data such as floor bounds, door positions, motor speeds and berth tolerance. Move one row at a time: migrate every caller and delete the old path in the same change.

Metro station rooms in the released city come from `stations/metro/admission/whole-map-native-roster.ts`. The Metro always runs inside the city that `scene/stage.ts` draws. A city without those rooms has no playable Metro.

## Finding unused code

After a build, `node qa/unused.mjs` lists modules no page can load, then declarations that nothing in the game uses. It follows checked references from the scripts in `web/*.html`, and names the tests and tools that still use each item. `--cut=src/a.ts,src/b.ts:name` shows what else becomes unused if those go. It can't tell that a condition is always false, so check flags and pinned revisions by reading.

## Changing the renderer

First read the same RC tiles and path files. Use the fixed cameras and compare landmarks, elevations, stop alignment and object IDs. Then consume the same simulation timeline, with an explicit translation layer for draws, audio and input. Keep time stepping and service math separate from GPU work. A Rust core, if justified, can consume the scalar contracts and target both native and WebAssembly. Preserve the output fixtures and replay them before switching the interactive client. A successful file import alone says nothing about gameplay or visual parity.

## Inspection

F2 suspends travel and unlocks the camera. Enter projected easting, northing and N2000 height or save a view to local storage and recall it. The crosshair reports a ray intersection, nearby source feature, tile and ground classification. The selectable grid shows passable points in green, blocked space in red and water in blue. The rail clearance overlay shows a 2.8 m wide, 4.2 m high reference envelope on the running lines. It is an inspection aid, independent of vehicle dynamics. The height grid uses actual metre-spaced surface queries. The PNG control exports a world frame without the overlay panel. Timings are rolling frame intervals, including any streaming stalls in view.

## Types and the build

- Edit TypeScript only. `src/` builds the browser modules into `web/`. The tests and Node tools compile beside their sources. `qa/page/` and `media/film/` hold code that runs inside a page, compiled with settings of its own. A missing `.mjs` file means you have not run `npm run build`.
- Write relative imports with the browser's `.js` extension.
- Node 20 is the oldest version the tools support, which is why they are compiled instead of run directly.
- The files in `tests/types/` are compile-only contracts for callers. `npm run typecheck` checks them. It refreshes `web/` too, so do not run it while a browser reads that folder.
- The compiler remembers unchanged files in `.cache/tsc`. The build forgets them when an output is missing. After an edit by hand in `web/`, delete `.cache/tsc`.
- Treat downloaded files and saved games as `unknown` and check them once where they come in. Avoid casts that skip a check, silenced diagnostics and `any`.

What the main readers promise:

- `routesFrom` checks the version, route names, distances, finite points, speed limits and ordered stops of the packed paths. Routes keep any extra fields. Check that a key exists before you use one that came from outside.
- `Timetable` checks only the routes you ask for. Arrivals and departures hold one finite value per stop, and times after midnight or repeated times are valid.
- A `Trip` holds published times. A `BoundRun` adds the physical ones with any connecting track. `Departure` keeps the scheduled and the simulated time apart.

## Session, clock and saves

The simulation runs in steps of 1/120 s and accepts at most half a second a frame, so 15 and 60 Hz give the same result. Driving and timetables can run without ground. Walking and stepping off need the city's surface queries.

`isSessionSave` in [`session.ts`](../src/travel/session.ts) checks a saved game before anything uses it. A walk has a point and perhaps a parked cab, a ride has a rider and a trip, and a drive has the cab. Extra cab fields are rejected. A valid save can still point to a place that is no longer walkable, so keep the spawn check. Saving from the menu returns nothing.

Restoring a save, or jumping on the live map at the same time of day, keeps the queue of delayed trams.
