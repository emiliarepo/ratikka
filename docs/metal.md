# A second renderer for Line 12

Local study, 13 December 2026. Godot 4.8 stable (6b1d9928d) reported **Metal 4.0, Forward+, Apple M1 Max (Apple7)**. The browser comparison used Chromium 160 with ANGLE Metal on the same Mac. Both produced 1440 × 900 images. These are moving-camera tests in a frozen scene. The public edition and native gameplay have not changed.

The timings in this document predate the final [unified lighting comparison](renderers.md). Run every stage again after changing the game, camera or surface labels.

## Reproduce

Use the repository Python environment with Playwright and its Chromium channel, the local Three.js vendor files and a complete compiled city. From the project root on macOS, run

```sh
.venv/bin/python native/metal/bake.py --frames 360
PASSES='cold warm' sh native/metal/run.sh
python3 native/metal/report.py
```

Append any of `zoo rain sunset side` to each command for a subset. For an alternate complete web root, pass `--web /path/to/web` to the first command. The measured fixtures used the landings worktree and a single paths.rc SHA-256 of `949e6467678642a02108031f1296d16cd3664fd90e9ede4342fbabe4819f47ee`. The compiler continued to change after capture. Re-bake all views together after city changes.

The first command serves the QA stage on loopback and writes disposable buffers, textures, material metadata, the shared curb shader and web results under `.local/compare/`. It uses the actual stock, track, scenery and bridge constructors. A local operator mark, if supplied, remains in the generated textures and captures. Keep all output private. The runner assembles the Godot project there, including the generated shader include. It runs the installed Godot app at `--position -25000,-25000 --single-window` with VSync and the frame cap disabled. No Godot editor import is needed. Godot manages its own app cache under the study's separate project name.

Compare `.local/compare/<view>/web.png` and `metal.png`. The final pass writes the native image. Raw intervals are in `web.json`, `cold.json` and `warm.json` in the same folder. Set `FRAMES` for a different native sample count. Without PASSES the script only requests a normal launch. A normal launch can still encounter new shaders.

## What is shared

The fixture preserves indexed triangles, world matrices, instances, vertex colours, feature textures and terrain classification. Winding is reversed for Godot. The binary consists of typed array streams with byte counts in scene.json, kept local to this experiment. Godot builds ArrayMesh and MultiMesh objects without WebGL at runtime. Roads use the existing edge resolver from web/edges. No native route model, alignment changes, separate building placements or timetable are needed. The extraction step still depends on the web scene and its material conventions. A production port needs a portable material and streaming contract.

The camera uses the exported vertical FOV and unit forward vector. Every run advances through one cycle of the same path. The eye moves 0.88 m times sin(phase) along camera right and 1 − cos(phase) metres forward, with fixed orientation. Images show phase zero. The tram, traffic and people stay at the same poses. Sea ripples and rain animate on the Godot side.

| View | Eye in local metres | Look target or unit forward | FOV |
| --- | --- | --- | --- |
| Korkeasaari | 2136.512, 5.865, −796.212 | forward −0.962319, 0.022462, −0.270995 | 57° |
| Rainy Rautatientori | −61, 8, −106 | target −105, 7, −210 | 52° |
| Kruunuvuorensilta sunset | 3357, 12, −274 | target 3104, 54, −486 | 40° |
| X54 platform side | −58.086, 3.862, −154.388 | forward 0.361902, 0.013252, −0.932122 | 51° |

## Local measurements

Each cell gives p50 / p95 / p99 in milliseconds over 360 moving frames after 60 stationary frames. Smaller is faster. Nearest-rank percentiles. One pass per condition.

| View | Web frame | Godot warm frame | Web GPU | Godot warm GPU |
| --- | --- | --- | --- | --- |
| Korkeasaari | 3.70 / 4.90 / 5.90 | 4.92 / 5.56 / 8.60 | 2.39 / 2.76 / 3.25 | 4.79 / 5.23 / 5.46 |
| Rain | 2.20 / 3.70 / 4.20 | 5.38 / 6.48 / 10.60 | 1.67 / 2.47 / 3.31 | 5.24 / 5.97 / 6.64 |
| Sunset | 2.80 / 3.70 / 4.40 | 4.71 / 6.00 / 10.16 | 1.80 / 2.72 / 2.96 | 4.54 / 4.98 / 5.29 |
| X54 side | 2.60 / 4.20 / 4.70 | 7.75 / 8.34 / 8.77 | 1.70 / 2.56 / 3.87 | 7.65 / 8.20 / 8.48 |

The highest warm native intervals were 10.14, 19.35, 12.54 and 11.58 ms in table order. No native motion interval exceeded 33 ms in either pass. One browser interval in the X54 run reached 122.1 ms and crossed both 33 and 50 ms. Its cause is unknown. All other browser runs stayed under 7 ms.

| View | Godot first draw after cache clear / regular launch (ms) | Motion after cache clear p50 / p95 / p99 (ms) |
| --- | --- | --- |
| Korkeasaari | 49.73 / 34.97 | 5.06 / 6.78 / 8.85 |
| Rain | 37.23 / 25.76 | 5.25 / 5.88 / 7.09 |
| Sunset | 34.91 / 26.06 | 4.71 / 6.04 / 9.17 |
| X54 side | 47.78 / 61.46 | 7.71 / 8.11 / 8.32 |

Cold requests Godot's `--clear-shader-cache` before each view. Warm repeats the same view in a new process. Driver caches may persist. First draw measures from the prepared scene to the first frame_post_draw signal and excludes engine startup and geometry construction. Browser timing starts after the web capture. These runs cannot establish total startup latency or a consistent cache advantage.

Godot records frame_post_draw intervals and sums GPU times reported by the main and reflection viewports. Chromium runs with `--disable-frame-rate-limit --disable-gpu-vsync` and records intervals between render submissions. WebGL timer queries cover reflection and main rendering. Only completed, valid GPU results count (344, 315, 336 and 333 respectively). The two timing APIs sample different boundaries. Neither measures display latency. Shadows, ambient occlusion, volumetric scattering, scene reflections, sky and materials differ between renderers. The web pass was faster under these settings. This does not isolate engine overhead or predict full-trip performance.

## What the frames show

- At Korkeasaari the low sun sends light through the trees and the X54 sits in cool shadow. Broad leaf cards and a pale distant shore are still visible.
- In rain the kiosk lights spill onto granite and the road picks up the overcast sky. A few wet patches clip to white. Screen-space reflections lose objects outside the picture and the distant façades have simpler windows.
- At sunset the cables remain legible across the warm sky and the bridge reflects in moving water. The 864 × 540 reflection omits terrain to avoid looking up through submerged ground. Shoreline reflections and the brightest part of the solar path remain approximate.
- The X54 windows reflect the square, trees and vehicles while keeping the seats visible. This is the costliest view. A second 864 × 540 view mirrors the camera across the first saloon's side and excludes the tram. The common plane works on this straight platform. Curved consists, overlapping panes and the cab need separate treatment. The operator graphic is partly outside the frame.
