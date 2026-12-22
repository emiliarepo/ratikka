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

The driver can omit or invalidate WebGL timer queries. We exclude those samples only from GPU quantiles. The frame intervals include all measured frames. These are isolated runs on one development machine. Shader caches, background apps and thermals can affect results. Use the [full-route replay](performance.md#tools) to check movement and loading, and the [Rust window experiment](#rust-a-moving-journey) to see how presentation changes the result.

## Repeat the comparison

Follow the [Godot export and render steps](#godot-with-metal) with both cache passes. Use [the Rust commands](#rust-frozen-views) on that export and finish with the following command at the project root.

```sh
.venv/bin/python qa/compare.py
```

The report checks the pose, sun vector, output size, routes, sample counts and geometry run identifiers. It prints a Markdown table and writes local PNG paths, hashes, frame quantiles and missing GPU sample counts in `.local/compare/report.json`. The first experiment predates the geometry hash. The checker accepts that legacy run if all three records lack the field together. New exports include it.

## Portability

Use the [shared Electron package](desktop.md) to test Windows and Linux first. Verify on each OS, including window focus, save migration, input, GPU driver, DPI, audio, fullscreen and mouse lock, before describing a package as playable. The [wgpu backends](https://docs.rs/wgpu/latest/wgpu/struct.Backends.html) allow native experiments with Direct3D 12 or Vulkan on Windows, Vulkan on Linux, and Metal on macOS. [Godot Forward+](https://docs.godotengine.org/en/stable/tutorials/rendering/renderers.html) exposes the same families of devices. Keep the desktop shell's file loading and window code outside the game.

A migration should earn its cost in matched moving play. Retest wet cobbles, material response, cab legibility and the skyline at identical hour, season, FOV, output resolution and shadow coverage. Use the actual timetable and passengers, stream continuously in both directions, cross the loading boundary on foot, present to a real window and test cold launch and repeat journeys. A new renderer must keep the web version and share geographical and gameplay contracts.

## The native studies

These local experiments of 13 December 2026 are kept so a [later comparison](engines.md#next-graphics-comparison) can repeat them. They render exported city data. None of them is a game. The timings above replace their own first timings. Export every view again after changing the game, camera or surface labels. Keep all output in `.local`, because the exports contain private derived textures.

| Folder | What it draws | What it showed |
| --- | --- | --- |
| `native/godot` | Compiler files read directly by Godot 4.8 | A second program can read the city format. It loads a 5 × 5 block of tiles at once and stalls when crossing one |
| `native/metal` | The same four frozen game views in Godot | Soft light at the zoo and square. The tram side view was the costliest, at 7.65 ms GPU |
| `native/faithful` | The same views in Rust with wgpu | Correct positions, approximate materials. The CPU waits for the GPU every frame |
| `native/matka` | A moving line 12 journey in Rust | Background loading cut the 95th percentile frame on arrival of a tile from 27–29 ms to 11–14 ms. One 170 ms stall had no tile loading and no known cause |
| `native/rust` | A Metal study of the whole corridor, off screen | The exporter needs an old three-part track call and stops on a current build |

### Godot with Metal

Use the repository Python environment with Playwright and its Chromium channel, the local Three.js vendor files and a complete compiled city. From the project root on macOS, run

```sh
.venv/bin/python native/metal/bake.py --frames 360
PASSES='cold warm' sh native/metal/run.sh
python3 native/metal/report.py
```

Add `zoo`, `rain`, `sunset` or `side` for some views only, and `--web PATH` to the first command for another web root. The camera moves sideways by 0.88 m × sin and forward by 1 − cos over one cycle.

| View | Eye in local metres | Look target or unit forward | FOV |
| --- | --- | --- | --- |
| Korkeasaari | 2136.512, 5.865, −796.212 | forward −0.962319, 0.022462, −0.270995 | 57° |
| Rainy Rautatientori | −61, 8, −106 | target −105, 7, −210 | 52° |
| Kruunuvuorensilta sunset | 3357, 12, −274 | target 3104, 54, −486 | 40° |
| X54 platform side | −58.086, 3.862, −154.388 | forward 0.361902, 0.013252, −0.932122 | 51° |

### Godot city viewer

```sh
APP="/Applications/Godot.app"
G="$APP/Contents/MacOS/Godot"
PROJECT="$PWD/native/godot"
CITY="$PWD/web/city"
QA="$PWD/.local/godot"
mkdir -p "$QA"
"$G" --path "$PROJECT" --rendering-driver metal -- --city "$CITY"
```

Add `--route 12-0 --station 100` to start on the track, `--check` with `--headless` to only decode, and `--capture FILE.png` for a picture.

### Rust frozen views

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

Only Metal has been run. The image uses one shadow projection and sorts transparency per mesh, so crossing panes can blend in the wrong order.

### Rust, a moving journey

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

The export takes about 1.3 GB. Recorded rides come from a real session at 20 Hz. Tiles load from 215 m, block the frame if missing within 95 m and are dropped at 315 m.
