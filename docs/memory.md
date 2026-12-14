# Keeping a passenger trip running on mobile

After a report of Mobile Safari returning to the loading screen at Ride startup and north of Kalasatama, we replayed both sections at touch resolution in desktop WebKit. Neither the old nor the new build spontaneously reloaded here. There is no physical-device log to distinguish a browser process termination, a lost graphics context or an unrelated page reload.

## What stays in memory

- Keep all logical stops, timetable entries, paths, platform edges and boarding areas. Build signs, shelters, posters and live displays within 285 m, show them within 253 m, and dispose them beyond 352 m. A coarse pointer uses half the texture width and height. Station names and departure times still update from the timetable.
- Stream the running rails and nearby commuter railway detail on mobile. Prepare geometry outside the visible radius and retire it further out. The same source samples generate the next visit. Reuse a single instanced box per secondary bridge for the railing posts and beams.
- Keep the CPU copies needed for recovery. On graphics loss, save a live journey, stop advancing the clock, clear input, release the old renderer bindings and suspend sound. Rebuild GPU state from the scene on restoration. This works even if the player already paused. After 12 seconds the recovery panel also offers a manual reload.
- A whole-page termination cannot run the graphics loss handler. A successfully started trip is saved immediately and periodically during play. Continue uses the most recent validated checkpoint if browser storage is available.

## Replay

Run each command from a prepared checkout with both lines. The two ride tests use the real menu and the line 13 shortcut, a 440 × 956 CSS viewport or its rotation at DPR 3, and 8× passenger time. They record state on entry and every 250 m. A reload, failed tile, WebGL error or lost context fails the test. The separate interruption test deliberately loses WebGL at the title, during Ride and on pause, then checks the clock, route identity and GL status after each restore.

```sh
.venv/bin/python qa/memory.py --end 5750 --out .local/captures/memory/outbound
.venv/bin/python qa/memory.py --key 13-1 --landscape --end 5800 --out .local/captures/memory/inbound
.venv/bin/python qa/context.py
.venv/bin/python qa/tiles.py
node --test tests/railings.test.mjs tests/rata.test.mjs tests/ilma.test.mjs
```

On 14 December 2026 with a Mac M1 Max and the same four-direction city, the following figures came from the first rendered frame sampled after boarding at Nihti in WebKit. The reference was the line 13 launch build, revision `d7ae1ae`.

| Retained at boarding | Launch build | Revised |
| --- | ---: | ---: |
| Stop models with signs | 47 | 2 |
| Estimated RGBA storage for scene canvases | 591.2 MiB | 114.6 MiB |
| Unique backing buffers for scene mesh attributes and indices | 364.7 MiB | 197.1 MiB |

Canvas figures count each distinct canvas once at four bytes per pixel. Mesh figures include interleaved buffers and instance transforms. These counts exclude other JS objects, decoded audio, browser caches, compositor surfaces and additional GPU allocations. Do not equate the change to a reduction in peak process memory. The revised 5.75 km outbound replay retained at most six stop models, 119.7 MiB of scene canvases and 203.0 MiB of mesh buffers at the sampling points. Inspect physical iOS behaviour, including backgrounding, after each substantial increase in city detail.

See [mobile layout](puhelin.md), [Light preset measurements](ilma.md), [city file validation](tiles.md) and [persistent state](session.md).

## First load on the 30-direction city

The full map has 2,171 cells. Keep coarse elevations and the skyline records,
then expand meshes near the viewer. Far terrain starts 48 m outside its draw
limit. A touch device starting on Light also streams distant façades, trees,
platform bases, wires and supports. The overhead batches retain their exact
contact points and their separate wire, light and mast cutoffs. The skyline
loads 64 m ahead of the visible horizon. Unload margins keep material and
geometry churn down on a return trip. Detailed building tiles still hide
their distant copies. The shared tree materials and shapes outlive each tile.

In desktop WebKit at 440 × 956, 3× scale, touch, reduced motion and Light,
the scene held the following mesh buffers in MiB on 14 December 2026.
The baseline was the same central build before streaming.

| Scene | Previous | Streaming |
| --- | ---: | ---: |
| Title | 294.2 | 122.0 |
| Line 10 outward | 330.4 | 169.1 |
| Line 13 outward | 322.4 | 155.1 |
| Line 10 return | 308.0 | 139.3 |
| Back at title | 304.9 | 132.7 |

Title captures matched byte for byte. Run `python qa/kiikari.py --engine webkit`
and repeat with `--engine chromium` for the separate 22-checkpoint replay
through 4.5 km, transfers, the station, Continue and two restarts.
Both engines passed. Retained scene buffers exclude queued source data,
packed elevations, the JS heap, transient decoding and render targets.
The test cannot establish peak process memory or why a physical phone
reloaded on launch. A long jump can still rebuild several batches together.
