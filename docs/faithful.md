# Rust renderer for the frozen line 12 views

Local rendering study, 13 December 2026. The acceptance check is to render all four indexed exports at their original pose and lens, repeat the shared camera movement, and retain separate frame and GPU timings. No game installation, site release or live route simulation is involved.

The timings in this document predate the final [unified lighting comparison](renderers.md). Run every stage again after changing the game, camera or surface labels.

## Reproduce

Run from the repository root on the development Mac with the existing local toolchain. Each input directory must end in the view name and contain its matching `scene.json` and `scene.bin`. Substitute `.local/compare` for `.local/metal` when testing a fresh export. Keep the output prefix separate from the input files.

```sh
export RUSTUP_HOME="$PWD/.local/tools/rustup"
export CARGO_HOME="$PWD/.local/tools/cargo"
export CARGO_TARGET_DIR="$PWD/.local/faithful/target"
export PATH="/opt/homebrew/opt/rustup/bin:$PATH"
cargo +1.100.1 test --locked --release --manifest-path native/faithful/Cargo.toml
cargo +1.100.1 build --locked --release --manifest-path native/faithful/Cargo.toml
for view in rain side zoo sunset
do
  "$CARGO_TARGET_DIR/release/ratikka-faithful" ".local/compare/$view" ".local/matched/$view" 360
done
```

The arguments are the input view directory, extensionless output prefix and optional moving frame count (default 360, zero for capture only). The executable writes a PNG and JSON using that prefix. Cargo selects Metal on macOS, Vulkan on Linux, and DX12 or Vulkan on Windows. Only Metal has been run here.

## What is measured

The loader reads each image once by ID, checks the end of the binary stream and retains the exported mesh transforms, indices, per-instance matrices and colours. It reuses the visible scene and detail levels selected during export. Each pass culls transformed bounding boxes. The solar vector is the normalised top-level `sun` array pointing towards the sun. Its fallback is the original Godot stage direction for each view. Exposure is 0.62 for rain and sunset and 0.66 for side and zoo.

The main target is 1440 × 900 HDR with four MSAA samples and reversed depth from 5 cm to 8 km. The renderer redraws a fixed 3072² directional shadow map each frame. It draws a separate 864 × 540 reflection from the first saloon window plane for side and the water plane for sunset, using the Godot layer exclusions. Rain traces wet terrain reflections against screen depth and uses the procedural sky on misses. The post pass adds depth-based occlusion, glow, directional scattering in zoo and sunset, tone mapping and rain streaks.

The first 60 samples hold the original pose. The next 360 use the same lateral sine and forward cosine displacement as `native/metal/motion.js`. Weather advances at one simulation second per 60 moving frames. An extra untimed render returns to phase zero for the PNG. Setup, timestamp readback and PNG encoding are outside the measured intervals.

Each `samples` row contains elapsed milliseconds between completed frames and GPU milliseconds from shadow pass start through post pass end. Unsupported GPU queries give null. The CPU waits for GPU completion after each submission. This measures serial offscreen work including command encoding and synchronisation. Browser presentation, window compositing, engine scheduling, gameplay, tile decoding and streaming have different costs. Compare like measurements across engines with care.

## Local measurements

One release run per original fixture on Apple M1 Max using wgpu 26 and Metal. City paths SHA-256 was `949e6467678642a02108031f1296d16cd3664fd90e9ede4342fbabe4819f47ee`. These fixtures used fallback sun directions. All 1,440 moving frames returned GPU times. No moving interval exceeded 33 or 50 ms. Percentiles use nearest rank after warm-up. Values in the first two columns of results are p50 / p95 / p99 / worst in milliseconds.

| View | Completed frame | GPU | Peak RSS MiB | Fixture MiB | Meshes | Instanced triangle total |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| Rain | 4.56 / 6.02 / 6.91 / 7.35 | 2.60 / 3.02 / 4.14 / 4.39 | 567 | 468 | 735 | 2,036,382 |
| Side | 6.40 / 8.22 / 9.38 / 17.31 | 3.04 / 4.46 / 5.57 / 6.77 | 579 | 478 | 753 | 2,157,984 |
| Zoo | 6.13 / 7.56 / 9.09 / 10.23 | 3.31 / 4.69 / 5.58 / 6.16 | 391 | 291 | 816 | 2,298,689 |
| Sunset | 4.84 / 6.28 / 7.32 / 9.13 | 2.34 / 3.35 / 4.08 / 5.24 | 232 | 159 | 642 | 1,352,222 |

Peak RSS is the process high-water mark including setup and capture, reported by getrusage on Unix and left null on Windows. Fixture bytes count vertex, instance, index and material data and texture mip levels. The allocated render targets add about 115.5 MiB before alignment and driver overhead. These estimates overlap process memory on unified-memory devices. Triangle totals count every exported instance before culling and exclude generated sky, water and repeated passes. JSON `pose_draws` counts fixture draws at phase zero in shadow, reflection and main pass order.

## Checks and limitations

Camera offsets, depth endpoints and percentiles have unit tests. Each original export matched its mesh and triangle totals, produced 420 sample pairs and yielded a byte-identical PNG when rendered separately at frame zero. A scratch copy with an explicit sun vector verified the override. Retain the source fixtures alongside measurements locally because a paths hash alone cannot identify lighting or texture changes.

Visual review against the original Godot and browser images found the signs, riders, windows, islands and bridge cables in the expected positions. The Rust material and light response is an approximation. It uses a single shadow projection, an ACES-style curve and sampled scattering. The side view has more building shade on the roof and pavement. The cab glass and foliage in zoo have different contrast. Rain can lose thin or offscreen reflections and still shows hard transitions along the cycle lane. The sunset glint is narrower and distant supports fade into haze. Transparency is sorted per mesh, so intersecting panes can blend in the wrong order. The fixed exports cannot test dynamic LOD selection, live vehicle movement or full-journey frame pacing.
