# Continuous line 12 profiling

Run from the repository root with the compiled web city, project virtualenv
and Chromium installed as in the README. Keep the machine idle, plugged in
and awake. Run one profiler at a time.

```sh
.venv/bin/python qa/traverse.py --quality 1 --speed 60 --shots
.venv/bin/python qa/traverse.py --quality 1 --speed 15 --views cab
.venv/bin/python qa/traverse.py --quality 0 --speed 18 --direction 1 --distance 300 --views chase,front
```

By default both directions run sequentially at 15 m/s, quality 1. Quality
0, 1 and 2 use the game's own resolution caps. Each direction has a fresh
browser context, a 1440 × 900 viewport at device scale 1, summer clouds and
a 17:32 departure. Check the actual renderer, settings and drawing buffer
in the result. The default camera sequence is cab, chase, exterior, saloon,
then the same sequence again, in equal distance bands. Supply a comma-separated
list to change it. Other supported cameras are aisle and front. A single
view gives a whole-route comparison without camera changes. Use identical
arguments and separate runs to compare builds. A view's location affects its cost.

The loopback harness launches the integrated game in QA mode, waits for the
loading screen to disappear, then wraps its existing Player.frame callback.
No frame sleeps or extra render loop. Each callback sets train distance to
the first stop plus requested metres per second times elapsed wall time,
clamped to the last stop or requested distance. The train's physics step is
disabled. Session time, traffic, camera, streaming, rendering, audio and HUD
continue through the normal player. A stall therefore skips more metres.
This tests continuous rendering and streaming, not service timing, physics,
passenger stops, input latency or a real speed limit. The final row includes
the interval to the next callback after reaching the endpoint.

## Reading a run

Each invocation creates a unique ignored directory under `.local/traverse/`.
For each direction, `12-0.json` or `12-1.json` contains raw frames, stop
chainages, probes and task events. Distances labelled s are metres from the
extended geometry origin for that direction. Subtract first for distance
travelled. Times are milliseconds on the page performance clock unless named
seconds. The companion `-summary.json` includes the following measurements.

- **gap** measures actual callback entry to next entry. **raf** measures
  successive browser-supplied animation timestamps. **main** measures the
  synchronous Player.frame call, including instrumented methods. It excludes
  probe book-keeping, browser painting and work between callbacks. None
  measures GPU execution or physical presentation. FPS uses callback gaps.
- The overall, per-camera, grouped and rolling statistics use nearest-rank
  percentiles and strict percentages over 22, 33 and 50 ms. Five-second
  windows start every second with a final window ending at arrival. Shorter
  runs get one partial window.
  Frames belong to the window containing their entry time. The top lists
  retain full frame data for the worst gaps and synchronous durations.
- Timers are inclusive. Stage contains render, city.update contains process,
  process contains make, and reflection can call render. Never add nested
  costs together. Method distributions count only frames invoking that
  method, summed per frame. Hooks lists the methods available on this build.
  Each tiles entry gives key, previous detail level (null for activation),
  new level and synchronous make duration. Compile and link time measures
  WebGL API calls only. GPU driver work may surface later. Synchronous
  program and shader log and status queries have their own timers.
- Groups overlap. Streaming means a nonempty render queue or pending reads
  after the frame. Backlog lists the longest uninterrupted stretches of this
  state. ReadMs includes fetch, worker processing and waiting for the main
  thread to resume, for reads started and completed within the replay.
  AfterTiles measures the following callback interval.
  HeapDrop marks a reported decrease over 1 MiB. Chromium's JS heap estimate
  is coarse, can include profiler storage and does not identify a GC event.
  Geometries and textures are renderer counts, not bytes. Calls and triangles
  describe the last render pass. Long tasks are browser observations matched
  to the largest synchronous frame in the overlapping callback intervals.
  Tasks can include unrelated work. These are associations, not causes.

Every roughly five metres the replay checks camera and draw state, all
active ground records and visible terrain mesh attachment. It samples the
route centre and 15 m to either side at 0, 40 and 120 m ahead. Raw samples
give tile key, surface kind, surface elevation and rail elevation. Water
and bridge decks are legitimate. Only expected cells require active tiles.
Probe overhead is in callback gaps. Failed tiles, GL or page errors and
suspect probes cause a nonzero exit after writing reports.

With `--shots`, a separate page after profiling visits both endpoints and
the quarter points at the selected views and departure time. The game is
paused while streaming settles. The capture manifest contains camera poses
and downward mesh intersections for up to 15 nearby locations per image.
Missing intersections in expected cells also fail the run. These are settled
reference images, not the exact moving frames. Mesh hits cannot detect shader
discard, bad texture masks, clipping, distant holes or all transient seams.
Inspect the PNGs alongside the probe locations.

## Initial measurements on 2026-12-13

Local checkout based on f225cdf, Apple M1 Max ANGLE Metal, headless Chromium
160, 1440 × 900 drawing buffer, quality 1, shadows and reflections on.
One stress run per direction at 60 m/s with the default eight camera bands.
These numbers describe this run only. The first run preceded the extra
program query, per-read and probe duration timers. Captures used the separate
settled pass. Local run directory `.local/traverse/20261213-224109-209167/`.

| Direction | Seconds | Frames | FPS | Gap p95 / p99 / max, ms | Gap % >22 / >33 / >50 ms | Main p95 / p99 / max, ms | Long tasks |
| --- | ---: | ---: | ---: | --- | --- | --- | ---: |
| 12-0 | 126.961 | 7,593 | 59.81 | 17.2 / 17.5 / 169.1 | 0.184 / 0.079 / 0.040 | 4.6 / 7.3 / 168.5 | 3 |
| 12-1 | 125.595 | 7,517 | 59.85 | 17.2 / 17.6 / 136.8 | 0.146 / 0.080 / 0.067 | 4.6 / 7.7 / 136.0 | 5 |

The highest five-second gap p95 was 17.5 ms outbound and 17.6 ms inbound.
The main issue was isolated stalls. Seven of the eight gaps above 50 ms
included compile or link calls. First priorities for follow-up tests follow.

1. Prepare shader variants for both the main and mirror render targets before
   first use. Check `createSky.reflect` and Three.js program initialization.
   At s 770, 1946 and 2832 outbound, reflection occupied 85.5, 147.1 and
   149.0 ms. Only the middle one coincided with a camera cut. A 950 m cab-only
   repeat at s 770.1 measured 91.8 ms between callbacks, including 69.1 ms in
   getProgramInfoLog, 4.7 ms in getShaderInfoLog and 1.9 ms in
   getProgramParameter. There was no queued tile work. This suggests a wait
   for program readiness. Removing a query could merely move that wait.
2. Investigate first use of newly visible resources inbound near s 6850.
   A 74.1 ms gap with shader activity was followed by a 136.8 ms gap with
   135.1 ms in render and no compile calls. Geometry and texture counts rose
   by 16 and 15 on that second frame. Trace uploads before assigning a cause.
3. Split or prepare CityView.ensureZoo earlier. It cost 25.1 ms at s 2263
   outbound and 24.7 ms at s 4158 inbound, outside the process loop's budget.
   Ordinary CityView.make peaked at 8.1 ms per frame both ways. Its customTile
   work peaked at 6.9 and 6.8 ms respectively. The longest observed queue
   stretches were 182.9 and 50.0 ms. The longer one overlapped the outbound
   camera cut and render stall. Heap drops showed no consistent stall pattern.

All 2,671 moving probes passed, with no failed tiles, GL or page errors.
The ten settled images showed continuous nearby surfaces and all 127 rays
over expected tiles hit. The bridge views still show sparse distant shore
detail. The saloon endpoints mainly show the side street, so a separate
cab-only run is more useful for checking the track at arrival. Short 40 m
checks at 15 m/s exercised qualities 0 and 2. They are smoke tests only.
