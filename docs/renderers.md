# The same four views on Apple M1 Max

The playable web game and the macOS app continue to share the same Three.js renderer. WebGL gives us the colour separation in the bay, legible wet paving and an image of the surrounding street in tram glass. Godot retains an advantage in the softer light on the square and shade at the zoo. All three are viable for this set of scenes. Improving composition, materials, ground truth and human activity benefits all three.

## Measured 14 December 2026 in Helsinki

The eye moves through a short arc over fixed city geometry and actors. Each renderer takes 60 warm-up frames and 360 measured frames at 1440 × 900. Values in the table are milliseconds, except the average frame rate and GPU sample count. Three.js uses Chromium 160 with ANGLE Metal, High, postprocessing, local lamps and the new glass and weather shaders. Godot 4.8 uses Forward+ on Metal. Rust wgpu 26 uses Metal and explicitly waits for each GPU submission to finish offscreen. Godot and Chromium can overlap CPU and GPU work. There is no frame cap. Do not rank full games from this table.

Scene | Renderer | FPS | Median | p95 | p99 | Worst | GPU p95 | Timed GPU samples
---|---|---:|---:|---:|---:|---:|---:|---:
sunset | Three.js | 323 | 2.9 | 4.5 | 4.9 | 5.4 | 2.674 | 339
sunset | Godot | 200 | 4.81 | 5.67 | 9.224 | 13.968 | 5.127 | 360
sunset | Rust | 155 | 7.027 | 8.537 | 9.856 | 9.964 | 5.797 | 360
rain | Three.js | 356 | 2.5 | 4.7 | 5.9 | 7.5 | 2.568 | 321
rain | Godot | 186 | 5.317 | 5.877 | 6.525 | 6.769 | 5.588 | 360
rain | Rust | 148 | 6.791 | 8.594 | 10.648 | 11.064 | 6.588 | 360
side | Three.js | 321 | 2.9 | 4.7 | 5 | 5.8 | 3.192 | 334
side | Godot | 131 | 7.553 | 8.037 | 8.281 | 12.455 | 7.884 | 360
side | Rust | 134 | 7.431 | 10.152 | 10.636 | 11.483 | 7.151 | 360
zoo | Three.js | 166 | 5.9 | 8.6 | 9.6 | 10.6 | 4.747 | 345
zoo | Godot | 205 | 4.846 | 5.056 | 5.806 | 15.203 | 4.896 | 360
zoo | Rust | 147 | 6.304 | 8.763 | 9.9 | 11.189 | 6.64 | 360

All three share the same solar vector, geometry, projection, actors and camera displacement. The procedural clouds, tone curves, reflection coverage, frame scheduling and shadow filters differ. Glass in Three.js can reuse an earlier camera pass. Godot runs an extra view every frame in the side scene. The native shaders now respect asphalt labels 23 and 24 at Korkeasaari. The old studies tiled them with stone joints.

The driver can omit or invalidate WebGL timer queries. We exclude those samples only from GPU quantiles. The frame intervals include all measured frames. These are isolated runs on one development machine. Shader caches, background apps and thermals can affect results. Use the [full-route replay](performance.md#tools) to check movement and loading, and the [Rust journey](#the-native-studies) for the effect of background loading.

## Portability

Use the [shared Electron package](desktop.md) to test Windows and Linux first. Verify on each OS, including window focus, save migration, input, GPU driver, DPI, audio, fullscreen and mouse lock, before describing a package as playable. The [wgpu backends](https://docs.rs/wgpu/latest/wgpu/struct.Backends.html) allow native experiments with Direct3D 12 or Vulkan on Windows, Vulkan on Linux, and Metal on macOS. [Godot Forward+](https://docs.godotengine.org/en/stable/tutorials/rendering/renderers.html) exposes the same families of devices. Keep the desktop shell's file loading and window code outside the game.

A migration should earn its cost in matched moving play. Retest wet cobbles, material response, cab legibility and the skyline at identical hour, season, FOV, output resolution and shadow coverage. Use the actual timetable and passengers, stream continuously in both directions, cross the loading boundary on foot, present to a real window and test cold launch and repeat journeys. A new renderer must keep the web version and share geographical and gameplay contracts.

## The native studies

These local experiments of 13 December 2026 rendered exported city data. None of them was a game. The owner had the code deleted on 22 December 2026, because it no longer matched the game. Commit `2f21cad3` is the last with it, under `native/` and `browser-tooling/native/`, and its version of this page has the commands. A [new comparison](engines.md#next-graphics-comparison) should export today’s game again. The timings above replace the studies’ own first timings.

| Folder | What it draws | What it showed |
| --- | --- | --- |
| `native/godot` | Compiler files read directly by Godot 4.8 | A second program can read the city format. It loads a 5 × 5 block of tiles at once and stalls when crossing one |
| `native/metal` | The same four frozen game views in Godot | Soft light at the zoo and square. The tram side view was the costliest, at 7.65 ms GPU |
| `native/faithful` | The same views in Rust with wgpu | Correct positions, approximate materials. The CPU waits for the GPU every frame |
| `native/matka` | A moving line 12 journey in Rust | Background loading cut the 95th percentile frame on arrival of a tile from 27–29 ms to 11–14 ms. One 170 ms stall had no tile loading and no known cause |
| `native/rust` | A Metal study of the whole corridor, off screen | Drew the corridor, but its exporter had stopped working on newer builds |
