# Line 12 loading and shader preparation

The stage hook creates one warmup per renderer and awaits it inside prepare,
after city preparation and fleet selection, before frame(0). It runs once at
title load and once at the first start. There is no per-frame hook.
The normal stage still owns the camera, visible scene, shadows and reflection.

Three compiles the live scene, including hidden objects, with the actual light
and fog state. A temporary 1 × 1 target selects the same linear output and
tone mapping path as the water pass. The canvas pass uses normal display
output. Each target is restored before yielding. The loader yields with timers
and limits readiness polling to 800 ms per phase. It uses Three's program
isReady when available, which reads KHR_parallel_shader_compile completion on
this build. A browser without that extension gets best-effort compilation.
There is no gl.finish, readback, forced drawing or polling during travel.
A hidden document skips warmup. Existing stage frame scheduling is unchanged.

At quality 1 or 2 on desktop, the title also samples six existing city tiles
through the normal reader. The shared decoration kits prepare shopfront,
quay, residential and rock materials on temporary geometry. The sample
groups never enter the scene and release their geometry after compilation.
Three drops a program with its last material. Three small compile-only meshes
keep smooth-shaded ground with edges, plain ground and granite programs alive
across evictions. They reuse the actual Lambert shader edits and cache keys.
They never draw or retain survey maps, sample masks or terrain buffers.
If changing these material families, also check the cache keys and attributes
in warm.js. The persistent landmark uses its full foundation footprint and the compiled
surface of each cell. Missing or slow reads leave normal lazy construction
available. Neither the streaming origin nor the active tile set changes.

On first play, desktop uses the existing monument loader and submits its
photo textures individually, yielding between uploads. This brings forward
about 7.4 MiB of local GLB requests on an inbound start. It retains those
resources earlier and can increase peak memory. A 600 ms limit on waiting
for the loader leaves late assets to normal rendering. Touch defaults and
quality 0 skip speculative tile and monument work. Quality changes, assets
arriving later and materials released on eviction can still require programs
during travel. GPU drivers can defer work until first draw.

## Integration

Use the stage hook after fleet selection. Run any future shader patches before
warmup so their actual program keys are compiled. Other target light counts,
shadow settings and post-processing can introduce different variants. The
timings below cover the current stage only. No stream origin change is needed.

## Reproduction

Run the integrated stage with the commands in [traverse.md](traverse.md).
Use quality 1, speed 60, both full journeys and the default eight camera
bands. The comparison used the same continuous replay in a local APFS copy
with the hook applied. The harness served the copy and sampled the page
clock at menu reveal and again after the drive readiness check. The supplied
baseline did not record ready times, so readiness uses separate fresh
contexts for the unmodified stage and the warmed stage.

## Measurements on 2026-12-13

Apple M1 Max, Chromium ANGLE Metal, 1440 × 900. Each row represents one
journey. Gap is the callback interval in ms. Threshold columns count gaps
strictly over each limit. Shader frames contain compile or link calls.

| Route | Build | Frames | Gap p99 | Gap max | >33 ms | >50 ms | Main p99 ms | Shader frames |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 12-0 | Baseline | 7593 | 17.5 | 169.1 | 6 | 3 | 7.3 | 33 |
| 12-0 | Warm | 7618 | 17.6 | 19.4 | 0 | 0 | 6.9 | 0 |
| 12-1 | Baseline | 7517 | 17.6 | 136.8 | 6 | 5 | 7.7 | 39 |
| 12-1 | Warm | 7536 | 17.6 | 24.6 | 0 | 0 | 6.9 | 2 |

Raw runs under the ignored .local/traverse directory were
20261213-224109-209167 and 20261213-225618-661146. The warm run had
2,679 clean probes, no long tasks, tile failures, page or GL errors.
An intermediate run (20261213-224942-255191) without retained programs
had one inbound 39.6 ms gap at s 2468. A separate replay there identified
the three reflection variants of ground and granite.

Times below are ms since navigation in one additional pair of launches per
direction. Launch order, caching and machine load can affect these timings.

| Route | Baseline menu | Warm menu | Baseline drive | Warm drive |
| --- | ---: | ---: | ---: | ---: |
| 12-0 | 2012 | 1977 | 2996 | 2962 |
| 12-1 | 1930 | 2053 | 2631 | 3088 |

The load screen still has synchronous work. In a diagnostic pass on the
intermediate build, the longest individual photo upload was 39.7 ms and the
largest scene compile submission took 33.7 ms. The loader yields between
uploads and passes. The inbound ready check reported 66 textures versus 49.
There was no direct GPU timing or physical mobile-device test. Chromium
touch emulation at 390 × 844, DPR 3, quality 0 passed with no speculative
landmark loads. A simulated never-ready program returned after 811 ms and
a hidden document made zero compile calls.

The hidden macOS WKWebView journey and snapshot passed with 32 active tiles.
A separate Chromium comparison at inbound s 2468, 3814, 4158, 4932 and
6663, exterior camera at 17:32, found matching shader source hashes for all
eight ground and granite vertex/fragment pairs. This checks shader source,
not pixel identity. In the final inbound run the two shader frames had gaps
of 16.2 and 16.6 ms. The 24.6 ms gap at s 6049 had 3.9 ms of synchronous
player work and no compile calls. Its cause is unresolved.

## Integrated run with the new turnbacks

A fresh Chromium 160 ANGLE Metal launch for each direction used 1440 × 900,
quality 1, eight camera bands and a 60 m/s accelerated survey. The test
includes streaming and switching views. Run
`.venv/bin/python qa/traverse.py --quality 1 --speed 60 --shots`.

| Route | FPS | Measured intervals | p95 | p99 | Worst gap | >33 ms | >50 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 12-0 | 60.00 | 7,611 | 17.4 ms | 17.6 ms | 27.8 ms | 0 | 0 |
| 12-1 | 59.99 | 7,548 | 17.4 ms | 17.6 ms | 37.3 ms | 1 | 0 |

All terrain probes, browser errors and GL checks passed. These are intervals
between application frame starts. They include scheduling and do not measure
display scan-out. The earlier baseline includes some different geometry, so
the change in worst gap cannot be attributed entirely to warmup.

## Full lighting, 14 December

With the atmospheric, wet material and foliage passes enabled, the first chase camera cut triggered a second compilation for the shadowless reflection scene. One 66.3 ms gap included 24 program operations and 63.2 ms of work in the main render. Warm the exterior materials under the reflection lights as well as the regular scene. The programme preparation runs during the illustrated transition.

The next accelerated traversal at quality 2, 1440 × 900 on Apple M1 Max (Chromium, ANGLE Metal) returned 59.97 and 60.00 fps for outbound and inbound. The corresponding p95s were 17.4 and 17.3 ms. Both p99s were 17.6 ms. The longest inbound frame was 21.0 ms. One outbound gap of 95.2 ms occurred around 4,330 m. The probe recorded no cell commitment or new shader work there, and 4 ms of main render work. The previous cut did not stall. Isolate remaining gaps with a browser trace before assigning a cause. The tests accelerate the route to 60 m/s and vary camera modes. Vehicle dynamics and physical mobile heat limits require separate tests.
