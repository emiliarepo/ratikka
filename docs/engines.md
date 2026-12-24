# Renderer choice • 14 December 2026

**Production uses Three.js and a shared offline city. Since 23 December 2026 it draws with [WebGPU](webgpu.md), and with WebGL 2 where the browser has no WebGPU.** The earlier [matched Metal scenes](renderers.md) informed that choice. The next graphics review is open to both Godot and Rust. No engine change has been selected.

## WebGPU and Rust/Wasm trials • 22 December 2026

The move was made on 23 December 2026 after all, and [the WebGPU guide](webgpu.md) describes the result. What follows is the reading from before.

This is a reading of `17bd307b` and Three.js 0.187. Nothing was built, run or timed for it. Line numbers refer to that commit. Rows marked *inferred* are reasoning. The rest is quoted from this repository or a linked source. Thresholds are proposals.

| Trial | Recommendation | First step |
| --- | --- | --- |
| Full move to WebGPURenderer | **No-go now.** It needs about 4,100 lines of GLSL rewritten, and no measurement shows draw submission limiting the frame. | None |
| WebGPU submission test with plain materials | **Go**, once the finished build has a CPU profile | [Experiment A](#experiment-a-plain-line-12-replay) |
| Rust/Wasm for traffic, pathfinding or tile decoding | **No-go now.** No profile shows typed-array loops dominating. | None |
| Building meshes in a TypeScript worker | **Go**, before any Rust | [Experiment B](#experiment-b-building-meshes-off-the-main-thread) |
| Rust/Wasm for a pure array loop | **Conditional.** Test only what Experiment B or a startup profile leaves expensive. | Same section |

### What the measurements say

All runs used Chromium on an M1 Max. The December 21 machine was shared, so treat its timings as approximate.

| Cost | Repository measurement | Would WebGPU reduce it? |
| --- | --- | --- |
| Draw submission | Line 12 cab 349 → 273 draws and 6.4 → 4.7 ms in the frame handler. Exterior 1,280 → 472 draws and 10.3 → 4.5 ms ([#536](https://github.com/emiliarepo/ratikka/pull/536)). | Possibly. The handler also contains simulation and scene updates. **Submission alone is unmeasured.** |
| Submission on a slow CPU | Touch with 4× throttling, exterior 529 → 288 draws and 29.5–37.2 → 17.9–24.5 ms ([#536](https://github.com/emiliarepo/ratikka/pull/536)) | The most plausible gain (*inferred*). No physical phone was tested. |
| Shader setup | Isolated 85.5, 147.1 and 149.0 ms reflection stalls. A repeat spent 69.1 of 91.8 ms in `getProgramInfoLog` ([traversal](performance.md)). | Pipelines can be prepared asynchronously. WebGL has a cheaper fix to test first, below. |
| First-use hitch | Frame 803 fell from 107.4 to 10.5 ms by not building hidden trains ([#529](https://github.com/emiliarepo/ratikka/pull/529)) | Already fixed without a new renderer. Current shader setup time is unmeasured. |
| Uploads | 3,234 buffers in one profiled draw. With uploads spread out and tunnels built on demand, the peak gap fell from 183.4 to 83.3 ms. Building tunnels on demand alone gave 83.5 ms ([#378](https://github.com/emiliarepo/ratikka/pull/378)). | Not by itself. The bytes still have to be copied (*inferred*). **Upload time is unmeasured.** |
| GPU time | Moving cab at 1440 × 900 on a Retina display: High 16.5 ms, Ultra 33.8 ms. Rainy night 18.5 and 42.1 ms ([#552](https://github.com/emiliarepo/ratikka/pull/552)). | Little for the same passes and pixels (*inferred*). No matched comparison exists. |

High is mainly limited by GPU time on a Retina display, not draw calls (*inferred* from 16.5 ms GPU against a 4.7 ms handler, in separate runs). WebGPU would matter most on phones and at lower quality.

Try this first on WebGL. Three.js 0.187 calls `getProgramInfoLog` only while [`debug.checkShaderErrors`](https://github.com/mrdoob/three.js/blob/r187/src/renderers/webgl/WebGLProgram.js) is on. It defaults to on, and RATIKKA never turns it off. Compare the same first-visit run with it off in release builds. The wait may simply move to the first draw, as the traversal notes warn.

### What breaks

The [Three.js manual](https://threejs.org/manual/pages/webgpurenderer) says `ShaderMaterial` and `onBeforeCompile` are unsupported and must become node materials in TSL. It calls the renderer experimental and still recommends WebGLRenderer for pure WebGL 2 applications. Its automatic WebGL 2 fallback uses the same node materials, so it does not run the current shaders either. Keeping today's renderer as the fallback means maintaining both sets.

Sizes count non-blank GLSL lines in template strings and are approximate. Small is under 50 lines, medium 50–150, large above 150.

| Feature | Where | Port |
| --- | --- | --- |
| `onBeforeCompile` | 61 hooks in 52 files, [listed below](#every-shader-hook) | Large, about 3,100 lines. Terrain (384) and buildings (371) are the biggest. Unported hooks are ignored, so the material loses its finish. |
| `ShaderMaterial` | `render/optics/lamps.ts:131`, `render/optics/index.ts:48`, `render/weather.ts:365` (sky), `render/weather.ts:374` (sea), `render/showers.ts:18` | Large, about 900 lines including the two rows below |
| Post-processing | `render/optics/index.ts:17–72`, `render/optics/steps.ts`, `render/optics/cinema.ts`. Custom chain with 10 targets, no `EffectComposer`. | Large, 571 lines |
| Local lamps | `render/optics/lamps.ts:119–198` | Medium, 82 lines |
| Render targets | `render/rainlight/index.ts:29`, `stations/parts/platforms/reflection.ts:34`, `render/optics/lamps.ts:121`, `render/optics/index.ts:17,20`, `render/weather.ts:341`, `scene/warm.ts:35` | Small each. Recheck depth range, texture orientation and MSAA depth. |
| Reflections | Wet street and tram glass in `render/rainlight/index.ts:40` with `render/rainlight/shaders.ts`. Sea in `render/weather.ts:400`. Metro platforms in `stations/parts/platforms/reflection.ts:34`. | Medium, about 100 lines plus the sea. The sea's oblique clip matrix assumes WebGL depth. |
| Shadows | `scene/stage.ts:166–167,658,867,930`, `render/rainlight/reflection.ts:19`, `render/weather.ts:378,422–437,588`, `render/optics/index.ts:90,131`, `render/optics/distance.ts:29`. Leaf depth in `town/flora/index.ts:160`. | Medium. In 0.187 the new renderer's [`shadowMap`](https://github.com/mrdoob/three.js/blob/r187/src/renderers/common/Renderer.js) has no `render` to wrap and no global `autoUpdate`. Move the pacing to each light and rebuild the distant shadow pass. |
| Instancing | 20 `InstancedMesh` sites: `town/water/boats/index.ts:151,168`, `life/central-passengers/index.ts:61`, `town/places/itavayla/index.ts:66`, `town/flora/index.ts:156`, `life/people/kit.ts:117`, `stations/parts/escalator/index.ts:101`, `stations/metro/tapiola/h-approach-mesh.ts:28`, `life/metro-crowd/rig.ts:63–65`, `stations/metro/sornainen/kurvi-bank.ts:136`, `town/landmarks/redi/detail.ts:106`, `stations/rail/index.ts:199`, `town/bridges/raised/railings.ts:27`, `life/wildlife/renderer.ts:63`, `town/landmarks/yard/index.ts:138`, `town/buildings/residential/index.ts:310`, `town/buildings/stone/display.ts:57`, `town/buildings/stone/index.ts:67`. Custom instanced buffers: `town/flora/blades.ts:153`, `render/showers.ts:11`, `render/optics/lamps.ts:122`. | Small. Plain meshes carry over. Hooks that read instance data need TSL. |
| Packed attributes | `render/packed.ts:23–25`, `town/ground/distant.ts:196–198`, `render/packed.ts:39`, `town/ground/distant.ts:332`, `vehicles/artic/geometry.ts:136`, `town/landmarks/olympia/finish.ts:26` | Small, but the first two block WebGPU. See below. |
| Clipping | `scene/metro-world.ts:162,390–394,514–538`, `stations/parts/platforms/index.ts:610`, `stations/parts/platforms/reflection.ts:80–88`, `metro/access/native-stage-frame.ts:6–16` | Medium. Global planes become `ClippingGroup`. |
| Renderer internals | `scene/warm.ts:39,50`, `render/rainlight/index.ts:48,161`, `render/optics/index.ts:13–16`, `ui/hud.ts:79`, `ui/inspect.ts:278` | Small. Startup becomes asynchronous. Context checks, program readiness and draw counters change. |

`packSurface` stores three 16-bit normals and three 16-bit colours in a 12-byte vertex, with colour at byte 6. Three.js 0.187 [rounds each up to four components](https://github.com/mrdoob/three.js/blob/r187/src/renderers/webgpu/utils/WebGPUAttributeUtils.js). WebGPU [requires](https://www.w3.org/TR/webgpu/#dictdef-gpuvertexbufferlayout) that offset to be a multiple of 4 and the attribute to fit the stride, so this layout should fail validation (*inferred*). Padding to 16 bytes adds a third to that buffer.

**A slice is possible, but not inside the live game.** Both renderers cannot share one frame. Use a separate page with the stretch already used by `qa/driving_frames.py`, line 12-0 from chainage 300 m for 174 m. A clear-day cab view needs terrain, edges, buildings, skyline, trees, tram finishes and stops, roughly 1,000 lines, plus the sky. Leave out the sea, rain, reflections, lamps, post-processing, Metro and any landmark finish out of view.

Three.js also ships [`WebGLNodesHandler`](https://github.com/mrdoob/three.js/blob/r187/examples/jsm/tsl/WebGLNodesHandler.js), which runs TSL materials in WebGLRenderer. It could let terrain move first while everything else stays GLSL. It excludes multiple render targets and the new post-processing stack, does not update fog automatically and cannot share instanced geometry. RATIKKA changes fog with the weather, so test that first.

### Browser support

| Target | WebGPU status on 22 December 2026 |
| --- | --- |
| Safari on Mac, iPhone and iPad | On by default [from version 26](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/) |
| Chrome | Mac, Windows and ChromeOS from 113. Android from 121 and Linux from 144 cover [some GPUs only](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status). |
| Firefox | Windows from 141 and Apple silicon from 147. [Not in stable](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status) for Linux, Intel Macs or Android. |
| Electron 45.7.0, the pinned desktop version | Uses [Chromium 156](https://releases.electronjs.org/release/v45.7.0). Expect Chrome's limits, including Linux (*inferred*). Not tested in the package. |

WebGL 2 must stay for older iPhones, Linux and unsupported GPUs.

### Experiment A: plain Line 12 replay

First take a CPU profile of the finished build with `qa.driving_frames --long`, on desktop and with touch at 4× throttling. **Stop if time inside `renderer.render` is under half of the handler median in both.**

Otherwise freeze the draw list at two Line 12 views, the cab at 300 m and the central exterior. Use the real geometry and matrices with plain built-in materials, unpacked normals and colours, and no shadows, reflections or post-processing. This needs no shader port and gives an optimistic upper limit on the submission gain (*inferred*).

| Item | Definition |
| --- | --- |
| Compare | WebGLRenderer, WebGPURenderer on WebGPU, and WebGPURenderer with `forceWebGL` |
| Runs | 1,250 frames along the same camera path at 1440 × 900, five alternating runs each, on an idle M1 Max and a physical iPhone on iOS 26 |
| Measure | CPU ms inside `render` (median, p95), GPU ms (median), frame interval p99, first-frame time, memory |
| Continue | WebGPU saves at least 1.5 ms median CPU on the Mac exterior view or 3 ms on the iPhone, in all five pairs. GPU median is no more than 5% worse, frame p99 is no worse, and `forceWebGL` CPU is within 10% of WebGLRenderer. |
| Stop | Any condition fails. Keep WebGL 2 and spend the effort on GPU passes. |

If it passes, port the clear-day slice above and repeat with matched images. Adopt the renderer only if the slice keeps at least two thirds of that saving with no visible loss. [Render bundles](https://threejs.org/docs/pages/BundleGroup.html) are a possible fourth run for static scenery. They give no gain on the WebGL fallback.

### CPU work and Rust

| Work | Evidence | Verdict |
| --- | --- | --- |
| Tile decoding | Already runs in up to three workers (`town/ground/files.ts:55`). Gzip and JSON parsing use browser code, and base64 does where [`fromBase64`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Uint8Array/fromBase64) exists. Per-tile time is unmeasured. | **No-go.** Most of the work is already native code off the main thread (*inferred*). A binary tile format would remove more. |
| Mesh building | On the main thread. `CityView.make` peaked at 8.1 ms and prop building at 6.9 ms on December 13 ([traversal](performance.md)). Current cost is unmeasured. | **Best candidate**, in a TypeScript worker first. `fillBuilding` already writes typed arrays (`town/buildings/index.ts:912`). |
| Traffic | A 10 Hz step (`life/traffic/index.ts:77`). Node replays of the simulation took 6.7–15.1 s for about 8,700 frames at 60 Hz, or 0.8–1.7 ms per frame, including test assertions ([traffic cost](performance.md)). | **No-go.** The code walks linked objects, maps and callbacks, so Rust would need a new data model. Fixing copies and lookups cut CPU by 25.4% at 60 Hz in the same tests. |
| Pathfinding | There is no runtime route search. Pedestrians follow compiled loops, at 0.61 ms median and 0.95 ms p95 with up to 56 people ([walkers](traffic.md)). | **No-go.** Too little to win. |
| Skyline checksum | SHA-256 in TypeScript over the 68 MB `horizon.rc`, in a worker (`core/sha256.ts`). The title waits for the first 20.1 MB. Time is unmeasured. | **Conditional.** A pure byte loop that suits Wasm. Smaller hashed chunks would let the browser's own hashing do it with no Wasm. |

- **Algorithm first.** Rewriting the tunnel loops in TypeScript cut 1,109.3 ms to 274.5 ms with identical buffers ([#529](https://github.com/emiliarepo/ratikka/pull/529)).
- **Copying.** Wasm works in its own memory. JavaScript objects and strings must be [serialised across](https://rustwasm.github.io/docs/book/reference/js-ffi.html), and results normally copied out before transfer (*inferred*). A worker can transfer finished arrays without copying, as tiles do now.
- **Phone memory.** Wasm memory can [grow](https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/Memory/grow) but has no shrink call, so its peak stays until the instance is released. Each worker needs its own instance. Touch launches already peaked at 792 MiB of JS heap and backing storage, and phone crashes are still [unverified](https://github.com/emiliarepo/ratikka/issues/639).
- **Threads.** Shared memory needs [cross-origin isolation headers](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/SharedArrayBuffer). None were found in this repository.
- **Delivery.** The desktop content policy (`desktop/package.py:64`) would need to allow Wasm, and `qa/check_tree.py` rejects committed `.wasm` files. The web build would gain a Rust toolchain.

### Experiment B: building meshes off the main thread

First record main-thread time in `CityView.make`, split into terrain, buildings, trees and props, on the finished build's long Line 12 run in both directions. **Stop if its worst frame is under 4 ms on desktop and under 8 ms with touch at 4× throttling.**

Otherwise move only the building arrays into the existing tile worker, in TypeScript, and transfer them back. If another part is larger, move that part instead.

| Item | Definition |
| --- | --- |
| Runs | Five alternating pairs, 1,250 frames in each direction, desktop and touch at 4× throttling |
| Measure | `CityView.make` p95 and worst, frame interval p99, tile request to visible time, peak JS and backing storage |
| Keep the worker | Worst `make` time halves, frame p99 is no worse, tiles appear no more than 10% later, peak memory rises by no more than 5%, and every buffer matches byte for byte |
| Then try Rust | Only if the worker's own array loop takes over half of tile-ready time and tiles arrive late. Continue if Rust, including copies, is at least twice as fast with the same bytes and memory limit. |

For the checksum, profile the worker during a touch start at 4× throttling. Try chunk hashes first. Consider Rust only if hashing the first 20.1 MB delays the title by at least 0.5 s and chunk hashes cannot be used.

### Every shader hook

Paths are under `src/`. Numbers are the lines where `onBeforeCompile` is assigned.

| Area | Hooks |
| --- | --- |
| City surfaces | `town/ground/terrain.ts:401`, `town/buildings/index.ts:552`, `town/ground/distant.ts:78`, `town/buildings/residential/index.ts:36`, `town/buildings/shopfronts/index.ts:176`, `town/stops/index.ts:418,428`, `granite/index.ts:160`, `town/water/quays/index.ts:31`, `town/water/piers/index.ts:65`, `town/places/koirasaaret/index.ts:215`, `town/track/groove/index.ts:120`, `town/buildings/stone/display.ts:15`, `town/bridges/finish.ts:188`, `town/bridges/pasila/finish.ts:122` |
| Plants | `town/flora/index.ts:22`, `town/flora/blades.ts:44` |
| Vehicles | `vehicles/artic/finishes.ts:91,132`, `vehicles/commuter/finish.ts:109`, `vehicles/commuter/saloon.ts:235`, `vehicles/sparakoff/kit.ts:142,172`, `vehicles/m300/finishes.ts:61,88,249,267` |
| Wet surfaces and glass | `render/rainlight/index.ts:57`, which wraps the terrain, deck and tram glass hooks |
| Landmarks | `town/landmarks/lansi/finish.ts:32`, `town/landmarks/civic/vesilinnat.ts:96`, `town/landmarks/ympyra/index.ts:19`, `town/landmarks/kamppi/index.ts:15`, `town/landmarks/olympia/finish.ts:35`, `town/landmarks/redi/detail.ts:21,51`, `town/landmarks/redi/index.ts:32`, `town/landmarks/laiturikatos/glass.ts:8`, `town/landmarks/laiturikatos/index.ts:20`, `town/landmarks/tripla/glass.ts:12`, `town/landmarks/vanhahalli/light.ts:10,49`, `town/landmarks/tuomiokirkko/index.ts:21`, `town/landmarks/halli/index.ts:241`, `town/landmarks/eliel/glass.ts:9`, `town/landmarks/yliopisto/index.ts:284`, `town/landmarks/asema/light.ts:9,67` |
| Metro and rail | `stations/parts/platforms/finishes.ts:126`, `stations/parts/platforms/reflection.ts:47`, `stations/parts/platforms/index.ts:617`, `stations/metro/aalto/a-native-clearance.ts:27`, `stations/metro/aalto/south-render.ts:23`, `stations/metro/aalto/skylight.ts:153`, `stations/metro/keilaniemi/platform.ts:70`, `stations/metro/keilaniemi/lighting.ts:96`, `stations/metro/kamppi/materials.ts:16`, `stations/metro/ruoholahti/harbour-square.ts:10`, `stations/metro/ruoholahti/harbour-hall.ts:18`, `stations/metro/university/finishes.ts:317`, `stations/rail/puistola.ts:112`, `stations/rail/airport.ts:164` |

## Next graphics comparison

- Repeat the four existing scenes with the current game as the baseline. Add a moving run past the apartment blocks on eastern line 12 and a rainy evening through Kamppi. Use identical city data, actor paths, camera, weather, resolution and time of day.
- Look for visible gains in contact shadows, foliage, glass, wet streets, interior lighting and atmospheric depth. Inspect fine roof details, tile transitions and reflections throughout a turn. Save short matched clips and record the costs below.
- Compare improvements in the current renderer with Godot and Rust/wgpu. Document the web, mobile and Mac delivery path for each option, including phone memory, fallback quality, asset conversion and the cost of maintaining shared gameplay. Preserve the compiled city and simulation checks whichever renderer wins.

## Initial alternatives

| Approach | Visual and streaming case | Cost and portability |
| --- | --- | --- |
| [Godot 4](https://docs.godotengine.org/en/4.7/engine_details/architecture/internal_rendering_architecture.html) | Native Apple Silicon Metal. Forward+ gives clustered lights, volumetric fog and screen-space effects. ArrayMesh, MultiMesh and threaded resources suit compiled cells. Author streaming budgets, waterfront reflections and foliage LOD explicitly. | MIT, small text scenes and [scriptable exports](https://docs.godotengine.org/en/stable/tutorials/editor/command_line_tutorial.html). The [web exporter](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html) uses Compatibility/WebGL 2. Renderer parity needs work. [DOGWALK](https://studio.blender.org/blog/our-workflow-with-blender-and-godot/) demonstrates a Blender workflow. |
| [Unreal Engine 5](https://dev.epicgames.com/documentation/en-us/unreal-engine/macos-development-requirements-for-unreal-engine) | Best integrated large-world authoring stack here. World Partition, HLOD, procedural tooling, foliage, lighting and Mass are demonstrated in [City Sample](https://dev.epicgames.com/documentation/en-us/unreal-engine/city-sample-project-unreal-engine-demonstration). Software Lumen is available on M1. Nanite and virtual shadow maps require newer Apple hardware. | C++ and commandlets can automate builds, but large editor projects and binary assets slow small iteration cycles. A separate browser implementation or streaming service would be needed. [Epic’s standard game royalty](https://www.unrealengine.com/license) is generally 5% above the first USD 1M subject to the applicable terms and exclusions. |
| [Unity 6](https://docs.unity3d.com/6000.0/Documentation/Manual/render-pipelines-feature-comparison.html) | Metal, C# mesh jobs, [DOTS](https://unity.com/dots) and additive scenes are a strong simulation fit. URP scales to [web and mobile browsers](https://docs.unity3d.com/6000.0/Documentation/Manual/webgl-browsercompatibility.html). HDRP raises the desktop ceiling at the cost of a divergent lighting and material pipeline. | Good batch-mode testing and profilers. Requires a C# gameplay port or a shared compiled core. [Plan eligibility](https://unity.com/products) and editor seat costs depend on revenue and funding. |
| [Three.js](https://threejs.org/manual/pages/webgpurenderer) | Direct WebGL 2 control, custom sky, water, shadows and instancing. Browser automation makes regressions cheap to reproduce. [Examples](https://threejs.org/examples/) demonstrate city generation, atmospheric shaders and progressive LOD. | MIT. We own streaming, culling, asset preparation and render scheduling. WebGPURenderer supports a WebGL 2 fallback. Custom GLSL and onBeforeCompile code requires porting to node materials or TSL. Measure GPU, main thread and frame pacing before changing APIs. |
| Shared city and distinct front ends | Survey coordinates, station tables, vehicle dimensions, tile boundaries, materials and validation stay common. Local offsets protect float precision. A native wrapper can share all gameplay and UI. A separate renderer has a larger lighting budget to explore. | Every additional shader, control path or duplicated gameplay rule needs cross-platform tests. Keep one authoritative compiler and one set of test journeys. |

## Evaluation gates

Use identical poses in central blocks, a wooded cutting, a platform and an open bridge. Record device, resolution, quality, cold load, memory, draw calls, p50/p95/p99, worst frame, long tasks and major tile swaps. Test 30/60/120/144 Hz motion separately. Headless logic checks are insufficient for visual sign-off. Capture real GPU frames and review shadows, contact with ground, switch movement, passenger sightlines and approach continuity. Track native-versus-browser material differences. Compare against 16.67 ms at the chosen resolution without claiming hardware performance from documentation.

## Rust option

[wgpu](https://wgpu.rs/) targets native Metal and browser WebGPU or WebGL 2 via WebAssembly. [Its production users](https://docs.rs/wgpu/latest/wgpu/) include Firefox and Deno. This is a credible way to share renderer code. It still leaves terrain streaming, scene management, materials, animation, tools and UI to the team. The biggest early gain is to keep physics deterministic, choose a compact language-neutral binary layout and benchmark long drives. A Rust core can be added behind a small C and Wasm interface if simulation or decoding becomes expensive. A second full custom engine would make current visual iterations substantially slower.
