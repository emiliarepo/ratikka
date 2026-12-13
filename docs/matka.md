# Matka • line 12 in Rust

Local experiment, 13 December 2026. Can a moving, articulated X54 traverse the real corridor without a long frame each time the renderer reads a new cell? Compare the same journeys with background loading and blocking loads. Replay shorter segments with the entire working set resident. Check both directions at two simulation step sizes and present to an actual window without taking focus. This is a separate study. No change to the installed game or public site.

## Run locally

From the repository root, with the project Python environment, Playwright Chromium, a complete local web bake and the development Mac's existing Rust toolchain, run the following. The exporter uses the stock QA stage in a headless browser on loopback. Only export while the input is stable. Pass a different complete web folder as the last argument to export.py if needed. No reference game is involved.

```sh
export RUSTUP_HOME="$PWD/.local/tools/rustup"
export CARGO_HOME="$PWD/.local/tools/cargo"
export CARGO_TARGET_DIR="$PWD/.local/matka/target"
export PATH="/opt/homebrew/opt/rustup/bin:$PATH"
.venv/bin/python -B native/matka/export.py web
cargo +1.100.1 build --release --locked --manifest-path native/matka/Cargo.toml
cargo +1.100.1 test --release --locked --manifest-path native/matka/Cargo.toml -- --include-ignored --nocapture
.venv/bin/python -B native/matka/check.py
.venv/bin/python -B native/matka/bench.py
b="$CARGO_TARGET_DIR/release/ratikka-matka"
"$b" --route 12-0 --metres 3960 --frames 1 --sky sunset --view wide --out bay
"$b" --route 12-1 --metres 7090 --frames 1 --sky rain --out reverse
"$b" --metres 252 --frames 1 --view cab --out cab
"$b" --metres 190 --frames 240 --step 0.05 --passive --out surface
```

All artifacts, including the private derived textures, recordings, local PNGs and JSON reports, belong under `.local/matka/`. Do not distribute them. The 1.28 GB export includes a manifest with SHA-256 for each input, recorded against a local web snapshot with paths hash `cfc79560e1e7f2f91f14afb1d211f28541c2c650d6b7964100874cea536cea89`. The two Python checks accept an optional executable path. The default offscreen executable needs no browser. Rust uses wgpu 26 and winit 0.30 with Metal on macOS, Vulkan on Linux, and DX12 or Vulkan on Windows. Only Metal has been tested. Cargo reported a future compatibility warning in the transitive block 0.1.6 crate.

For a hands-on replay, run `"$b" --play --metres 190`. Click the window to control it. Keys 1 through 5 choose front, wide, follow, cab and saloon. Up and Down double or halve playback rate from ⅛× to 32×. Space pauses and Escape closes. Play mode advances on wall time for up to 36,000 frames by default. Early close skips the report. The optional fixed-size window has no HUD. The fixed-step benchmark uses `--window` or `--passive` to present, otherwise it stays offscreen. On macOS passive mode requests prohibited activation, no default menu, bottom window level and inactive creation after launch. It exits on focus gain. Platform focus rules vary.

The default route is 12-0 toward Laajasalo, with 360 frames from the first stop at 1/60 s per frame. Use 12-1 toward Rautatientori. The first recorded sample at or beyond `--metres` sets the starting point. Use `--step` for simulated seconds per frame, or `--tour --frames 1440` for the whole recording, including dwell. The cap for timed runs is 4,096 frames. PNGs show a separate offscreen redraw of the last pose. Choose `--sky day`, `sunset` or `rain`. Each output stem is overwritten on reuse.

## What runs

- The exporter starts a real ride Session at service time 55,750 for each running path. It samples train position, speed, doors and all five Route.sections chords at 20 Hz. The rides lasted 1,387.60 and 1,202.15 simulated seconds. Their peak recorded speeds were 14.48 and 16.46 m/s. Speed and curvature come from the game. Rust interpolates section positions and rotations with quaternion interpolation across heading wrap. The shader blends each pleat between its adjoining section ends and moves the appropriate door leaves.
- The exporter adapts the indexed streams from the Metal study and the renderer builds on [Faithful](faithful.md). A resident layer includes rail and wire blocks, 25 station fixtures, bridges, landmark geometry, coarse terrain, distant buildings, crowns and one full-detail tram. Canvas images are capped at 1,024 pixels on the long side. A shared foliage atlas avoids decoding the same PNG for every cell. The 228 independently addressable 192 m cells contain terrain with edge data, street furniture, buildings, shopfronts and local trees. The native process reads the prebuilt meshes. The export cost and Three.js construction of the meshes are outside the benchmark.
- A worker reads cell JSON and binary streams, interleaves attributes, decodes PNGs, generates mip chains and creates wgpu resources. It sends at most two completed cells ahead of integration. Requests start within 215 m of the middle section, measured to the cell rectangle. Missing cells within 95 m block the frame. Eviction occurs at 315 m. The distant surface mask and skyline suppression change with visible residency. The stream policy allows coarse scenery while waiting. Sync waits immediately on the same worker. Warm pins at most 24 cells before timing and uses the same visibility distances.
- Rendering uses 4× MSAA, HDR, reversed depth, a 3,072² shadow map, alpha cutouts, animated foliage and water, haze, tone mapping and approximate atmospheric scattering. Sunset adds a reflected camera and rain uses screen-space reflections. The measured tours use the day sky and front camera. The two other skies have separate visual checks.

## Timing protocol and local results

Apple M1 Max, 1440 × 900 physical pixels. Each process starts without resident study resources. The filesystem cache was left alone. Cold here means first native use of a cell in that process. No claim about physical disk misses. The 1,440 frames per tour advance 0.964 and 0.835 simulated seconds per frame, respectively. These are accelerated streaming tests. The city sections use 720 frames at 0.125 s per frame from 98 m outbound or 6,800 m inbound, crossing several load boundaries. Each includes 19 distinct cells. These runs are single observations on a shared machine.

The wall interval includes event handling, streaming, encoding, submission and a wait for GPU completion every frame. FPS is total measured frames divided by elapsed time. Startup ends after the first completed render, excluded from the percentiles. GPU timestamps run from shadow pass start to post-pass end, excluding preceding upload copies. Per-cell worker time covers file reads through resource creation and queued writes. JSON events record integration frame, worker time and logical allocation per cell. Frame −1 is setup. A frame's wait column measures time to the last required worker reply. Arrival statistics include any frame accepting at least one result. Synchronous loads can group several replies into a single frame.

| Run | FPS | p50 ms | p95 ms | p99 ms | Worst ms | >33 / >50 | GPU p95 ms | Startup ms | Peak RSS MiB |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 12-0 tour stream | 111.3 | 8.14 | 13.61 | 27.80 | 169.96 | 11 / 6 | 7.94 | 847 | 790 |
| 12-0 tour sync | 113.7 | 8.69 | 13.87 | 22.73 | 61.56 | 1 / 1 | 8.35 | 793 | 789 |
| 12-1 tour stream | 136.0 | 7.35 | 10.18 | 11.73 | 16.61 | 0 / 0 | 7.03 | 738 | 759 |
| 12-1 tour sync | 119.5 | 7.75 | 13.23 | 21.72 | 90.34 | 4 / 2 | 7.23 | 723 | 761 |
| 12-0 city stream | 143.5 | 7.05 | 9.59 | 10.89 | 11.20 | 0 / 0 | 6.90 | 767 | 802 |
| 12-0 city warm | 137.3 | 7.05 | 10.47 | 13.33 | 19.47 | 0 / 0 | 6.80 | 807 | 883 |
| 12-0 city sync | 128.1 | 7.27 | 12.53 | 17.24 | 28.11 | 0 / 0 | 7.29 | 848 | 800 |
| 12-1 city stream | 132.1 | 7.67 | 9.62 | 11.59 | 17.96 | 0 / 0 | 6.51 | 995 | 812 |
| 12-1 city warm | 133.2 | 7.68 | 9.30 | 10.62 | 15.68 | 0 / 0 | 5.90 | 929 | 903 |
| 12-1 city sync | 122.6 | 7.84 | 10.64 | 12.92 | 23.18 | 0 / 0 | 7.53 | 815 | 811 |

Both streamed tours loaded 125 distinct cells each. No reloads and no forced waits after startup. At most 14 were resident. Worker p50 / p95 was 5.52 / 17.30 ms outbound and 4.08 / 14.51 ms inbound. Frame p95 on arrivals was 13.93 and 10.63 ms respectively, against 27.30 and 29.39 ms with blocking loads. The longest synchronous waits were 45.03 and 42.96 ms. Streaming helps isolate frame time from those waits. It does not account for every hitch. The 169.96 ms outbound stall was at rest at Merihaka with no request outstanding, no arrival and 6.36 ms between GPU timestamps. Its cause is unresolved. A separate 50.21 ms frame did coincide with an arrival.

The resident base, horizon and vehicle account for about 593 MiB of logical GPU resources, render targets another 116 MiB. Peak active tile payload was 128 and 126 MiB on the tours. Pinning the city windows increased active tile payload from 128 to 171 MiB outbound and 125 to 186 MiB inbound. Resident tiles exclude in-flight worker allocations and alignment. Unix RSS is the process high-water mark including setup and capture. Windows reports null. Do not add these estimates together on unified memory.

Repeating the 12-0 stream tour produced the identical terminal PNG, 122.6 FPS, 7.83 / 11.39 / 13.61 ms p50 / p95 / p99, 45.55 ms worst and two frames over 33 ms. Neither was a loading frame. Arrival p95 was 12.25 ms. This variation makes a sustained frame-rate guarantee premature.

The 240-frame passive test acquired and presented an sRGB FIFO surface on the same Mac. Winit reported no focus gain. It returned 71.9 FPS, 10.88 / 24.13 / 100.24 ms p50 / p95 / p99, 184.67 ms worst, six over 33 ms and three over 50 ms. Startup took 2,926 ms and peak RSS was 728 MiB. GPU p95 was 7.35 ms. The two arrival frames took 10.84 and 10.98 ms. All six long frames were outside load activity. A bottom-level window can be obscured and scheduled differently. This measures application intervals up to present and GPU completion, without evidence of actual scan-out cadence or foreground playability.

## Checks and remaining gaps

Five Rust checks passed including heading wrap, signed cells and the local recording test. Sampling both entire journeys at 60 Hz gave a largest joint separation of 0.984 mm for each against a 3 mm test threshold. The Python check found open doors at all 13 outbound and 12 inbound stops. For 12 simulated seconds from 190 m outbound and 6,800 m inbound, 60 and 20 Hz replay had matching speeds and positions at shared times. Blocking 60 Hz, blocking 20 Hz and resident 20 Hz had byte-identical final PNGs per direction. The final images of each benchmark also matched across its tested policies. Asynchronous integration can still alter intermediate frames.

The retained bay capture at 3,960 m shows the full five-section car across the water. Also check the sunset follow view at 3,770 m (`pylon`) and sunset saloon at 3,926 m (`saloon`), each with one frame. The outbound curve and inbound rain views show the correct destinations. The first review exposed neon shop panels and torn tree cards. Decoding the panel attributes and reading the tree species before the vertex brightness ramp fixed those errors. Distant trees still look flat, repeated façades are obvious, reflections break near screen edges and there is a small green patch through the terminal paving beside the track. The exterior cameras can intersect scenery. Bright glare on glass can conceal interior detail.

The cab dashboard remains a frozen texture reading zero even in motion. Station LEDs are frozen at export time. No dynamic passengers, other traffic, input-driven physics, controls for driving, collision logic, moving wipers or audio are part of this test. The play controls were built but keyboard interaction was left untested to avoid taking focus. Inspect the remaining long frames with a foreground presentation trace before using this as evidence for engine selection.
