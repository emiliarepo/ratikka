# Performance

Use this when the game stutters, loads slowly or runs out of memory, or before you change streaming. The target is 60 frames a second.

## Rules

- **Measure on a real GPU, one run at a time.** Keep the Mac idle and plugged in. GitHub runners give no useful frame times.
- **Compare two builds in alternation.** Shader caches, heat and other apps move results more than most changes do.
- **Look at the worst frames.** An average hides the stall a player feels.
- A short drive says nothing about a phone. Memory, heat and long Safari journeys need a physical device.

## How the city streams

The city is cut into 192 m tiles, and terrain in each tile into 96 m patches so hidden ground can be skipped. Workers decode tiles. The nearest tiles get full detail, and a new request replaces the old wish list.

- **Changing detail keeps the material.** `CityView.make` hands the tile's material to its new mesh. Making a new one uploaded both ground textures again. In one test this removed 215 MB of repeated uploads.
- **Decode once.** Hydration changes the tile payload in place, so do not run it twice.
- **Workers stand alone.** The worker source in `src/core/files.ts` must not refer to anything outside its own function.
- **`Batch` merges geometry.** It keeps positions in double precision until the last step. Whoever creates a batch disposes it.
- **Shop signs live in one atlas per tile**, with 32 rows a sheet. They go when the tile goes. On a lost graphics context the canvases stay, ready for upload.
- **The skyline** packs its colours into a small palette. It drops a building only when a nearer model has drawn.

## Things built on approach

| What | Prepared | Shown | Dropped |
| --- | --- | --- | --- |
| Stop signs, shelters and displays | 235 m | 195 m | Beyond 300 m |
| Metro platforms, entrance halls and their people | From 450 m, up to 590 m at fast speeds | 245 m | Beyond 600 m, or 460 m at fast speeds |
| Railway stations | From 980 m | 740 m | Beyond 1 km |
| Helsinki Central tracks and trains on phones | 48 m before its edge | At its edge | 192 m after |

The gap between showing and dropping stops a small reversal from rebuilding everything. On phones, sign textures use half the width and height.

`src/view/works.ts` builds the stations a little at a time.

- **Builders are generators.** Put a `yield` in long loops. `complete()` runs the same code at once, so both ways give the same shapes.
- **One job runs at a time**, because the scratch arrays of an unfinished room stay alive between its steps.
- **A room stays hidden until it is whole.** `src/view/prime.ts` first compiles its shaders for the passes in use, paints its signs and uploads its parts, about 700 kB a frame, by drawing them at no size.
- **When a ride gets there first**, the last picture stays up and the loading cover comes down until the room is ready. In the street the rest is built on the spot.
- **`src/metro/approach.ts`** does the same shader work for stations that always exist, such as Tapiola.

## Shaders

`src/view/warm.ts` compiles materials behind the loading screen, with at most 800 ms a phase and 600 ms for the monument loader. Three small meshes that are never drawn keep the ground programs alive when tiles go. If you change those materials, check their cache keys there. Phones and Light skip the speculative part. A late asset or a quality change can still compile a shader during travel.

## When the graphics context is lost

The game saves the trip, stops the clock, clears input and suspends sound, then rebuilds from the scene. After 12 seconds it also offers a reload. If the whole page is killed, no handler runs, so a trip is saved when it starts and regularly afterwards.

## Tools

| Question | Command |
| --- | --- |
| Which frames stall on line 12? | `.venv/bin/python qa/traverse.py --quality 1 --speed 60`. Results go to `.local/traverse/` |
| What does ground cost? | `.venv/bin/python qa/terrain_cost.py` |
| What do sun shadows cost? | `.venv/bin/python qa/sun_cost.py` |
| How much memory does a long ride hold? | `.venv/bin/python qa/memory.py --end 5750` |
| Which frames stall near stations? | `.venv/bin/python -m qa.station_hitch STAGE --line M2`. Add `--slow 4` for touch, `--walk Kamppi` to come in from the street, or `--web OLD_WEB` for an older build |
| Is any station drawn before it is finished? | `.venv/bin/python -m qa.station_ready STAGE`. Add `--phone` for touch |
| Do stations still look the same after a rewrite? | `.venv/bin/python -m qa.station_hashes STAGE --against OLD_WEB` |
| Does recovery from a lost context work? | `.venv/bin/python qa/context.py` |
| Are textures uploaded twice? | `.venv/bin/python qa/streaming.py --check` |
| What does road traffic cost on the CPU? | `node qa/road-ride.mjs web/city 12-0` |
| Did a lighting change get slower? | `.venv/bin/python -m qa.immersion STAGE --against OLD_WEB` |

In `traverse.py`, **gap** is the time between two frame callbacks, **raf** is the browser's own timestamp and **main** is our work inside the frame. None of them is GPU time. The train position follows the clock, so a stall skips metres.

## What to improve next

Measured on the December 2026 build, mostly with other work on the machine, so compare rather than quote. "Touch" is desktop Chromium with the CPU slowed four times. In rough order of gain:

1. **Startup download.** At 25 Mbit/s the menu takes 23 s, and the main thread is idle for 18 of them. The terrain in `horizon.rc` is about 20 MB, nearly half of what arrives before the menu. Split it out and shrink it in a bake. Startup also makes about 890 script requests. Bundling needs a build dependency and a deploy change.
2. **Regional traffic map.** Desktop reads 6.5 MB of `kartta.rc` for road lines. Packing them under `ways` in `traffic.rc` removes that download, and the [game already reads them](region-traffic.md).
3. **Shader compiles on first sight.** One Metro run on touch waited 1.4 s on a single shader. Try compiling ahead in parallel. Turning off `checkShaderErrors` only moves the wait.
4. **Traffic on tram streets.** The controller runs on one frame in six, and that frame takes 6.3 ms on Mannerheimintie. Check fewer neighbours, or spread a tick over several frames. More cars wait on this.
5. **Deep platforms build in one frame.** Kamppi takes about 126 ms on desktop. Build it in slices.
6. **Tile streaming.** Touch frames peak at 82–90 ms on a fast run. `city.process` averages 1.6 ms a frame there.
7. **Garbage.** Each frame allocates about 1 MB.
8. **Simulation.** `Separation.update` is the largest part, about 0.4 ms a frame on desktop.

Drawing calls inside Three.js take 34–39% of our work in a frame, simulation 17–25% and street life 9–20%.

**Rust and Wasm** gain little here. The [traffic comparison](region-traffic.md#rust-and-webassembly) ran 2.5 times as fast and saved 0.01 ms a frame. The simulation works on objects and maps, which copy badly. Look again only for typed-array loops on the main thread, such as vertex normals and tile panels.

## Known gaps

- Nobody has confirmed memory use, heat or a long journey on a physical phone. Startup and map crashes on iPhone are in [known issues](issues.md#visual-and-platform-work).
- The browser may omit GPU timers. Leave those frames out of GPU figures only.
- Comparing the Three.js renderer with Godot and Rust is in [renderers](renderers.md).
