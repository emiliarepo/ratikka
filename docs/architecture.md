# Runtime architecture

The working game has a single implementation on desktop browsers, touch browsers and macOS. A Swift AppKit window hosts WKWebView and serves the packaged files through a local scheme. [The engine assessment](engines.md) compares alternatives. The [Godot viewer](godot.md) renders the same geographic inputs through a separate native Metal renderer.

The [strict TypeScript build](types.md) emits modules into the web directory so the same module graph runs in all three clients. Edit application modules in `src/`, tests and tools in `tooling/`, and browser test expressions in `browser-tooling/`. Run `npm run build` to regenerate the runnable files.

## Boundaries

| Module | Owns | Dependency boundary |
| --- | --- | --- |
| `sources` | Acquisition, hashes, transformations and measured identifiers | No game, old build or renderer required |
| `compiler` | Ground, land use, bridge and track profiles, placements and deterministic tile packing | EPSG:3879 and N2000 metres converted to local coordinates. [RC v1](city.md) is the exchange contract. |
| `src/core` | Route math, 120 Hz traction, scheduled trips, movement, surfaces and save records | Plain numbers, typed arrays and portable state. Test with Node. The optional edge decoder runs in the tile worker. |
| `src/view` | City streaming, draw budgets, vehicle transforms, lighting and cameras | Draw using metres, +X east, +Y up, +Z south. Stage owns the frame and camera. |
| `src/ui`, `src/kartta` | Input, journey planner, instrument overlays, map and camera inspection | Browser DOM and Canvas. No network service required. |
| `native/desktop` | macOS, Windows and Linux packaging, custom scheme, file isolation, window and input | The published site and city in an offline Electron window |
| `native/godot` | Independent RC reader, terrain and building rendering, camera probe | A separate Metal proof, with provisional artwork and no gameplay |

## Camera and session flow

The title scene uses the same bridge, sky, fleet and terrain renderer as a journey. Each transition loads the immediate neighbourhood before revealing it. Tiles outside that ring arrive asynchronously. A new request replaces the desired tile set. Old worker responses are accepted only if still useful.

The simulation supplies a continuous horizontal distance in metres from the beginning of the extended path. The path tangent, measured grade and actual vehicle section lengths determine transforms. The driver owns a controllable cab. A passenger follows one schedule entry. Leaving a controlled car parks the cab at the platform. Saves reference the service identity and simulation day, preserve manual control state and camera choice, and stay on this device. The client can work offline after packaging. Timetable positions are simulated, independent of any live HSL feed.

## Changing the renderer

First read the same RC tiles and path files. Use the fixed cameras and compare landmarks, elevations, stop alignment and object IDs. Then consume the same simulation timeline, with an explicit translation layer for draws, audio and input. Keep time stepping and service math separate from GPU work. A Rust core, if justified, can consume the scalar contracts and target both native and WebAssembly. Preserve the output fixtures and replay them before switching the interactive client. A successful file import alone says nothing about gameplay or visual parity.

## Inspection

F2 suspends travel and unlocks the camera. Enter projected easting, northing and N2000 height or save a view to local storage and recall it. The crosshair reports a ray intersection, nearby source feature, tile and ground classification. The selectable grid shows passable points in green, blocked space in red and water in blue. The rail clearance overlay shows a 2.8 m wide, 4.2 m high reference envelope on the running lines. It is an inspection aid, independent of vehicle dynamics. The height grid uses actual metre-spaced surface queries. The PNG control exports a world frame without the overlay panel. Timings are rolling frame intervals, including any streaming stalls in view.
