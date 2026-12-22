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
| Helsinki Central tracks and trains on phones | 48 m before its edge | At its edge | 192 m after |

The gap between showing and dropping stops a small reversal from rebuilding everything. On phones, sign textures use half the width and height.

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
| Does recovery from a lost context work? | `.venv/bin/python qa/context.py` |
| Are textures uploaded twice? | `.venv/bin/python qa/streaming.py --check` |
| What does road traffic cost on the CPU? | `node qa/road-ride.mjs web/city 12-0` |
| Did a lighting change get slower? | `.venv/bin/python -m qa.immersion STAGE --against OLD_WEB` |

In `traverse.py`, **gap** is the time between two frame callbacks, **raf** is the browser's own timestamp and **main** is our work inside the frame. None of them is GPU time. The train position follows the clock, so a stall skips metres.

## Known gaps

- Nobody has confirmed memory use, heat or a long journey on a physical phone. Startup and map crashes on iPhone are in [known issues](issues.md#visual-and-platform-work).
- The browser may omit GPU timers. Leave those frames out of GPU figures only.
- Comparing the Three.js renderer with Godot and Rust is in [renderers](renderers.md).
