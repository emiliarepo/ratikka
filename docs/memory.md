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

## Local phone tests with line 15 • 15 December 2026

The same client at `1515523` loaded the 2,171-cell release pack and the
3,632-cell extended pack. The changes below are local. The public edition
still uses the earlier loader.

The walker index kept each decoded JSON point for the whole session, even
though the simulation only needs horizontal coordinates, cumulative distance
and two flags once actors have their seeds. The index now stores doubles and
flag bytes. The table shows retained Node 20.18 heap plus ArrayBuffers in MiB,
after two collections, median and range of three fresh processes per side.
Both builds produced the same SHA-256 digest of visible people for each city
on flat test ground, sampling every 23rd loop at 15 and 60 Hz.

| Directions | Previous index | Compact index | People sampled |
| --- | ---: | ---: | ---: |
| 30 | 24.87 (24.87–24.92) | 12.29 (12.24–12.29) | 62,961 |
| 32 | 39.36 (39.36–39.37) | 19.47 (19.30–19.53) | 97,499 |

At title and again after reload, Chromium on a 440 × 956 touch viewport at
3× scale with reduced motion and Light reported these post-collection ranges
in MiB. Keep the two counters separate. The compact arrays increase backing
storage. Neither counter measures peak process memory.

| Directions | Previous JS heap | New JS heap | Previous backing storage | New backing storage |
| --- | ---: | ---: | ---: | ---: |
| 30 | 174.3–174.6 | 161.3–161.7 | 158.7–160.6 | 162.8–164.6 |
| 32 | 223.4–223.5 | 202.9–203.3 | 187.4 | 193.8–195.7 |

The loader now checks the first nonempty chunk and streams gzip or plain
JSON. Across non-tile RC files at title, explicit response ArrayBuffer reads
fell from 19,814,164 and 27,661,108 bytes respectively to zero in both runs.
These are cumulative bytes. The browser still constructs JSON values, and
tile workers still receive transferable buffers. On engines without native
base64 decoding, a preallocated byte array replaces the string iterator.
For the 32-direction height grid, three Node processes per side produced the
same 4,858,610 bytes. The immediate heap increase around fallback decoding
was 154.1–154.3 MiB before and 4.6–4.9 MiB after. Collection timing affects
that measurement. Modern browsers can skip this fallback entirely.

Hiding the map drops both display canvases and the cached raster while
keeping the prepared vector paths. The 390 × 844 touch check measured
2,267,004 pixels before hiding, zero while hidden and the original dimensions
on reopening. At four bytes per pixel that represents an estimated 8.65 MiB.
The browser decides when to reclaim the storage. The next open redraws the
raster. The Chromium desktop and touch captures matched the earlier PNGs.

### Reproduce

Build the client with `npm ci`. Repeat with each city under `web/city` and
the corresponding audio installed. Use fresh processes for the walker test.
For the earlier index, keep the same probe and build with the earlier
`src/walkers/index.ts`. The memory probe collects garbage only in Chromium
when the reload option is set.

```sh
RATIKKA_WALKER_CITY=web/city node --expose-gc tests/walkers.test.mjs
node --test tests/{rc,walkers,scene-data,kartasto,tiles}.test.mjs
python3 qa/kartasto.py
node qa/service_acceptance.mjs web/city 12 --transfer
node qa/service_acceptance.mjs web/city 12 --at 12-0=2000 --at 12-1=2000
for engine in chromium webkit; do
  key=12-0
  if [ "$engine" = webkit ]; then key=12-1; fi
  python3 qa/memory.py --engine "$engine" --reload-title --key "$key" --end 0 --out ".local/title-$engine"
  python3 qa/kiikari.py --engine "$engine" --out ".local/journey-$engine"
done
```

The reload runs boarded 12-0 in Chromium and 12-1 in WebKit. Both cities
passed each engine's 22-checkpoint line 13 and station replay, including
Continue and restarts. The separate line 12 tests covered transfers and
1,940–2,060 m in both directions on weekdays and weekends at both rates.
The jobs did not measure GPU time or a physical phone. Secondary bridge
mesh buffers alone grew from 40.3 to 63.5 MiB at title. They remain resident
and account for most of the difference in title geometry between packs.

## Desktop journeys before line 15

A desktop Safari player reported a memory reload near Maistraatintori on
line 11 in 1.3.1. The local renderer now expands rails, masts, wires,
platform bases, commuter railway detail, skyline buildings and tree crowns
around the viewer on desktop too. Desktop keeps the original uncompressed
façade attributes and full sign resolution. Secondary bridge slabs and
fittings stream independently on all devices. Their previous visibility
limits remain 2,200 m and 501 m from the effective span edge. Each loads
92 m earlier and retires 280 m beyond its limit, as for overhead batches.
The renderer keeps the shared wet deck material even with no slabs in range.

Run the following on the corresponding installed city. The recovery probe
requires line 15 and compatible turnbacks. It counts meshes submitted for
drawing, watches the backing buffers of disposed geometry with weak
references, and checks the same cab after leaving and returning to it and
after a WebGL interruption.

```sh
.venv/bin/python qa/memory.py --desktop --engine webkit --key 11-0 --end 0
.venv/bin/python qa/residency.py
node --test tests/{railings,opastinsilta,contact-network,mesh,rata,scene-data}.test.mjs
```

Local desktop WebKit at 1,100 × 700, line 11-0 at 54 m, used these unique
scene mesh backing stores in MiB. Both 32-direction builds used the duty
module from `43c7b19` because `79d54c8` rejects the Keilaniemi turnback.

| Directions | Revision | Rails | Overhead | Secondary bridge group | All meshes |
| --- | --- | ---: | ---: | ---: | ---: |
| 30 | 79d54c8 | 284.6 | 53.5 | 51.4 | 663.2 |
| 30 | Local | 4.2 | 1.4 | 18.2 | 156.6 |
| 32 | 79d54c8 | 401.2 | 80.6 | 78.7 | 878.5 |
| 32 | Local | 4.2 | 1.4 | 20.3 | 158.2 |

The canvas estimate stayed at 100.2 MiB for all four boarding samples.
In a separate 32-direction touch WebKit sample at Pasila (11-1, stop index
2), meshes held 135.5 MiB and scene canvases 47.2 MiB.
Desktop landmarks still held 64.7 MiB. The bridge group includes bespoke structures
that remain resident. These totals exclude the compact skyline input,
browser and GPU caches, decoded audio and other non-mesh allocations.

In Chromium with the 32-direction city, switching from Kaisaniemenpuisto
to Keilaniemi released all 1,911 observed buffers from retired geometries
after forced collection. At 513 m on 12-0, 11 rail meshes, 24 overhead
meshes and 14 generic crossing meshes drew on the first visit, on return
and after context recovery. At 15 and 60 Hz the cab showed continuous
rails and overhead lines at both line 12 test stops, Pasila and Keilaniemi.
The Keilaniemi street still has sparse frontage and broad bare verges.
These are fixed samples, not a check of every approach.

On the 30-direction city a separate Chromium passenger replay opened the
map seven times, revisited 11-1 and both line 12 directions, and advanced
12-0 from 513 m to 5,011 m at 8×. No tile or GL failure occurred. The three
11-1 visits at 937 m held 203.0, 204.4 and 210.6 MiB of meshes. Scene
canvases rose from 105.7 to 113.7 MiB there. This short run cannot establish
a steady state or rule out further growth. A long physical Safari journey
through Maistraatintori remains open.
