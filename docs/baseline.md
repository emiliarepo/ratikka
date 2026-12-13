# Reference audit • 13 December 2026

The workspace began with an unrelated starter README and icon. The separately supplied ZIP identifies snapshot `f88ce7cea981205ef8b69a73d1da2dc6883a1535` and has SHA-256 `a27030bc0668f58958931c869761ade7f4599b2bd54d476434f350370195ed44`. There is no history in it. The original source includes the hand-written dist folder, Three r160, a C/Wasm fallback, audio, compiled geography, a worker, tests, and an external hosting configuration. All stay in the local reference folder.

## Reproduce

With an authorized copy already extracted under `.local/reference/ratikka`, run `.venv/bin/python qa/reference.py`. Use `--root /path/to/ratikka` for another location. For manual play, run `python3 -m http.server 8080 --bind 127.0.0.1 --directory .local/reference/ratikka/dist`. The QA process binds only to loopback on a free port, opens a dedicated test profile, collects diagnostics and closes it. Node 20.18 needs `--experimental-default-type=module` because the handoff has no package manifest.

## Observations

All four Node suites passed. They exercise motion and grades in 28 directions, 18,183 weekly journeys, 569 non-terminal platform calls, 3,740 pitched roofs, 50,085 landscape placements and shader string assembly. The supplied wrong-direction audit found 10 isolated ambiguous samples and no sustained flags. The browser worker test completed 30 cases with zero invalid batches. A separate real draw in Kaisaniemi still logged a non-finite position in a 42-float geometry while computing an instanced bounding sphere. Worker validation alone misses this.

Headless Chromium 160 ran WebGL 2 through ANGLE Metal on the Apple M1 Max (32 GPU cores, 32 GB), 1440 × 900 physical pixels. An independent requestAnimationFrame observer measured 18 seconds of continuous power after each load. These are frame intervals including scheduling and presentation, not GPU timestamps. Initial readiness is approximate, measured after loading disappears with a fixed settling interval subtracted. These short single runs include other work on the machine.

| View | Intervals | Mean FPS | p50 ms | p95 ms | p99 ms | Worst ms | Approx. ready |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Kaisaniemi | 1,063 | 59.06 | 16.7 | 16.7 | 16.8 | 216.7 | 9.26 s |
| Kruunuvuorensilta | 1,080 | 60.00 | 16.7 | 16.7 | 16.8 | 16.8 | 6.31 s |

The city run included two intervals above 33.4 ms and one 84 ms long task. The cause of the longest gap remains unproven. Repeated, longer drives should track maxima alongside percentiles. Additional captures cover the zoo, landing, platform, Otaniemi, Sello, Maari and Patterimäki. The first camera shows coarse road edges, repeated facades, floating storefront detail and unrelated pedestrians. The bridge frame has compelling scale but the low sun washes detail out of the pylon and the red path dominates.

## Source and architectural audit

- The Python stages expect a missing BBBike PBF, HSL archive, Helsinki building, tree and regional land-use extracts, four Paituli DEM files, four original Freesound MP3s, generated raw and tags intermediates and temporary files named build7, green7, areas7 and g7. Some stages mutate output in place. A clean replay in arbitrary order is unsafe.
- Most positions use a linear longitude/latitude approximation around 24.94° E, 60.17° N. Arrays serve as identity. Buildings and landmarks can silently change style after a source reorder. Filtering often discards holes, clipped routes and bridges.
- Track assignment picks nearby segments independently, then smooths inconsistencies. Several later patches depend on exact coordinates. A graph of connected directed rail segments can constrain the whole journey and preserve the route through switches.
- The 10 m terrain was resampled to 16 m, shifted down and flattened in broad masks. Deck offsets, water tests, crossing exceptions and pedestrian limits use different approximations. The old on-foot corridor ends at 112 m and fog increases from 46 m.
- The game fetches large source arrays on startup. A second worker reads much of the same data. The initial local street build runs synchronously. Replacement street batches are rebuilt every 56 m and a late worker can trigger a main-thread fallback. A 3072² shadow map, four-sample target, reflection and post pass add GPU work.
- Preserve the ideas behind fixed-step dynamics, calibrated articulated cameras, scheduled movement, interleaved arrivals/departures, shared materials, map banding, reproducible scene starts and worker transfer. Rebuild them against named, versioned data. The old software rasterizer remains usable in the separate reference.
