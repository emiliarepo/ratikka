# Rust and Metal city study

Local experiment on an Apple M1 Max with 32 GB unified memory, macOS 27.0
(26A5368g), 13 December 2026. The release executable uses wgpu 26.0.1 with
only the Metal backend enabled. It reported `Metal Apple M1 Max IntegratedGpu`.
There is no window, browser, display refresh limit, gameplay or UI. The
test renders to a 1440 × 900 texture, waits for each submission to finish,
and reads back selected stills outside the measured loops.

## Reproduce from the repository root

Use Node 20.18 and Rust 1.100.1 for aarch64-apple-darwin. The commands below
use an existing project-local toolchain. A fresh installation can use
`rustup toolchain install 1.100.1 --profile minimal` after the exports.
Use a completed RC v1 bake with compiled bridge surface rows. Set WEB to
the matching checkout's web directory. The measurements used the local
landings worktree while its compiler was in development.
The historical export calls the study checkout's two-argument `createTrack`.
The published v17 build now requires a third schedule argument, so pointing
this study CLI directly at v17 stops before writing triangle output. The
TypeScript migration preserves that historical contract; it does not update
the exporter to retarget modern web snapshots.

```sh
export RUSTUP_HOME="$PWD/.local/tools/rustup"
export CARGO_HOME="$PWD/.local/tools/cargo"
export CARGO_TARGET_DIR="$PWD/.local/rust/target"
export PATH="/opt/homebrew/opt/rustup/bin:$PATH"
WEB="$PWD/.local/worktrees/landings/web"
mkdir -p .local/rust
# Make a fresh snapshot once. Keep the same snapshot between comparisons.
test -d .local/rust/city || cp -cR "$WEB/city" .local/rust/city
time node native/rust/geometry.mjs "$WEB"
cargo +1.100.1 test --locked --release --manifest-path native/rust/Cargo.toml
cargo +1.100.1 build --locked --release --manifest-path native/rust/Cargo.toml
/usr/bin/time -l .local/rust/target/release/ratikka-metal-study 7600 \
  >.local/rust/bench.log 2>&1
cat .local/rust/bench.log
```

Omit the frame count to capture just the eleven stills. The optional integer
is the number of equidistant camera samples per direction, first stop through
last stop inclusive. Use a fresh output directory for another bake and
regenerate the triangle file whenever the data or game geometry changes.
The exporter and executable both read the snapshot under `.local/rust/city`.
The APFS clone avoids changing the dataset under an active measurement.

| Snapshot | SHA-256 |
| --- | --- |
| city.json | `61e04951711d5fc78434aad518744ed04aac4b97a4732eb4170133c6dce1bf63` |
| paths.rc, compressed | `949e6467678642a02108031f1296d16cd3664fd90e9ede4342fbabe4819f47ee` |
| paths.rc, inflated | `5fa5ed626525c1e9812f963bc4e178446a489668b6aaf1a19512c7e0019d1d11` |
| geometry.bin | `fd09aaab33204189b7b7b705860e4bbada94d481228f1363dfe7671f82730f73` |

## Work split

Node runs the project's original Three.js geometry builders offline. This
includes the six bridges using the compiled profile bands and station rows,
both main tracks, wires, platforms, stops, street props on detailed tiles and
the Tori, Ateneum, Ympyrätalo and skyline models. The exporter writes
1,351,076 triangles of local XYZ and sRGB colour plus the list of replaced
building IDs. It omits translucent surfaces, fin cutouts and canvas signs.
No scene pixels, environment maps or camera transforms enter the export.

Rust decompresses all 689 RC tiles in parallel, unpacks signed centimetre
heights and local building triangles, sets out window bays on shared wall
planes, reconstructs side rails and decodes ground IDs, edge crossings and
ambient occlusion. Terrain indices follow the web renderer's diagonal at
1, 4 and 12 m steps. Native tree instances use RC position, height, seed
and a conifer distinction. The WGSL shader expands up to 24 crown cards
per nearby plant. Local coordinates already incorporate the compiler's
EPSG:3879 origin and N2000 heights. Decorations leave route samples unchanged.

Every frame renders a 2048² directional shadow map and 720 × 450 planar
reflection, then a 4× MSAA main pass. The sea plane at 0.2 m reflects the
sky and rendered city through moving wave normals. Lighting is art-directed.
The two solar directions are independent of date and weather simulation.

## Captures and visual inspection

All output files below live in `.local/rust/`. Vertical field of view is in degrees.

| PNG | Eye | Look at | FOV |
| --- | --- | --- | ---: |
| square.png | −61, 8, −106 | −105, 7, −210 | 52 |
| sunset.png | 3357, 12, −274 | 3104, 54, −486 | 40 |
| deck.png | 3048, 26.8, −537 | 3133, 32, −485 | 57 |

The square matches [Godot](godot.md). The sunset and deck poses match
the web QA stage. Both 12-0 and 12-1 use the Godot route camera at 100,
1850, 3900 and 7490 metres, e.g. `12-1-7490.png`. The eye is 2.7 m above
the sampled path and looks 16 m ahead with the same offset and 52° FOV.

- Rautatientori shows the red kiosk, tree shadows, crossing stripes and
  paving edge. The kiosk shutters are blank. The low sun and reflected
  bridge silhouette work best at Kruunuvuorensilta, where the cable fan
  stays legible against the sky. Distant reflections break up into speckles.
- The inbound approach at 7490 m shows the corner buildings and rail curve.
  The thin crosswalk paint can obscure the rail head. Window and shop patterns
  repeat, and the fascia marks are decorative. No shop lettering is legible.
- The wooded approach at 1850 m inbound has cleaner shoulders after using
  the RC crossing codes. Multi-way joins still have small steps. Crown cards
  can look streaky on edge and switch detail abruptly. The caster shadows
  on the deck have visible stair steps. Terrain LOD boundaries lack skirts.

## Timing protocol

The clock covers camera sampling, sorting and culling, command recording,
queue submission and a blocking device poll. It excludes PNG encoding,
CSV output, presentation and frame sleeps. These are elapsed times through
GPU completion, not GPU timestamp queries. Each pose and direction gets
30 unmeasured warm frames. The fixed poses then animate water for 180 frames.
For both moving runs the water clock follows distance at 15 m/s, approximately
one simulated 15 Hz step per sample. The benchmark is uncapped. The CSVs
`12-0.csv` and `12-1.csv` give frame number, chainage, milliseconds and draw
calls across all passes. Percentiles use nearest ranks. FPS is frames divided
by total measured time.

## Results on this machine

| View | Frames | FPS | p50 ms | p95 ms | p99 ms | Worst ms | >33 / >50 ms | Draws |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Square | 180 | 211.27 | 4.23 | 6.32 | 6.76 | 6.88 | 0 / 0 | 644 |
| Sunset | 180 | 275.83 | 3.00 | 5.50 | 5.66 | 6.72 | 0 / 0 | 549 |
| Deck | 180 | 262.62 | 3.99 | 5.48 | 6.78 | 6.78 | 0 / 0 | 494 |
| 12-0 | 7,600 | 214.79 | 4.25 | 6.80 | 8.08 | 16.93 | 0 / 0 | 406–852 |
| 12-1 | 7,600 | 202.09 | 4.31 | 7.80 | 8.59 | 32.84 | 0 / 0 | 345–814 |

One outbound and five inbound frames exceeded 16.67 ms. The longest frames
were at 3797.5 m outbound and 777.4 m inbound. This run took 79.52 s including
the stills and warmups. No CPU or GPU clock controls were applied.

The offline Node export took 2.98 s and reproduced the same binary hash
on a second invocation. A fresh Rust process spent 224.0 ms reading RC tiles
and generating meshes, 36.6 ms partitioning the export, 52.7 ms on the
device and initial pipelines, and 244.9 ms preparing vertex and index
buffers. Total startup including remaining pipelines and storage was
621.8 ms. The first square draw then took another 125.71 ms. Disk and
driver caches were allowed to persist. A fresh process does not guarantee
cold OS caches.

The 779.6 MB vertex buffers and 345.6 MB land array stay resident. macOS
time reported 2.79 GB maximum resident set size and 3.99 GB peak memory
footprint, including staging. The model front-loads every tile. There is
no tile decompression on first entry. The result supports further work
on native rendering for this corridor. A larger area needs bounded residency
and an asynchronous upload budget. A full client comparison still requires
the tram, passengers, traffic, simulation, texture and signage parity, and
frame presentation. The [Godot viewer](godot.md) measures post-draw
intervals at fixed poses. The [web traversal](traverse.md) includes the
playing game and streaming. Those protocols cannot establish an engine
speed ratio from this renderer-only test.

## Source and licence notes

The [source inventory](sources.md) applies to the RC bake. Credit the City
of Helsinki, National Land Survey of Finland and HSL under CC BY 4.0, and
© OpenStreetMap contributors under ODbL 1.0. Preserve database obligations
and check [bridge references](bridges.md) before distribution. The exporter
uses the bundled MIT-licensed Three.js and the project's own mesh code.
No external textures, aerial imagery or reference-game materials were used.

The lockfile pins the crate graph. Direct dependencies wgpu, glam, base64,
flate2, png, pollster, rayon and serde_json offer MIT or Apache-2.0 terms.
Bytemuck also offers Zlib. Review transitive licences and notices before
redistribution. Cargo flags a future-compatibility warning for transitive
`block 0.1.6` on this toolchain. The local build and both unit tests passed.
Keep the snapshot, export, logs, captures and compiled outputs outside Git.
