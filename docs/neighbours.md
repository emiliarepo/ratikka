# Street life in the local line 12 build

## Request and status

Integrated 14 December 2026. Use `python scripts/build.py --extras-only` for traffic, footpaths and marine life on an already baked city.
Keep cars, cyclists and people moving across tile boundaries, retain visible
identities around the player, and show the walk from the platform into the tram.
Check both travel directions and play on foot. Keep the existing avatar, tram
duties, driving controls and inspection cameras working.

## Reproduce

Use the [traffic](traffic.md) and [walking](walkers.md) acquisition and licence
notes. Both derived graphs use the cached BBBike Helsinki extract, ©
[OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0.
No new downloads were needed. Rebuild both bundles against the same staged city.
The traffic hash covers the city files in order. The walking hash additionally
includes filenames, so their digests differ. Keep generated files out of Git.

Run these commands from the integrated checkout after baking the city.

```sh
.venv/bin/python sources/traffic/extract.py web
node sources/traffic/compile.mjs web
.venv/bin/python sources/walkers/compile.py --city web/city
node sources/traffic/test.mjs web
node sources/walkers/test.mjs web/city .local/walkers/walkers.rc
cp .local/traffic/traffic.rc .local/walkers/walkers.rc web/city/
.venv/bin/python qa/neighbours.py web
```

The gameplay check also accepts a separate staged web directory. It uses
Playwright with the real stage at 1080 × 608 and saves local captures under
`.local/neighbours/captures`. It loads both bundles through the game.
The standalone stock camera without bundles retains platform groups.

## Behaviour and checks

* Directed lanes retain the source way geometry and connect through permitted
  shared nodes. The compiler checks centre samples at most 40 cm apart and
  checks both motor vehicle flanks for blocked ground, platform edges and
  height breaks. Simplification tolerances are 1.8 cm per horizontal axis and
  3.5 cm vertically. The scratch bake retained 3,787 car, 636 bus and 771 cycle
  sections and 1,822 walking circuits.
* The road fleet advances in 100 ms steps using elapsed session time. Pauses
  stop motion. Time jumps over one second skip catch-up. Tile eviction changes
  what can be drawn. It does not restart the road fleet. The traffic check
  fails if a previously visible road actor within 85 m goes missing on the
  next sample with the full city loaded.
* Crossing protection includes a swept tram body on bends, a check for room
  to clear the crossing and approaching trams on the same level. Smaller road
  networks start with fewer cars. Scheduled trams enter the simulation even
  outside the view. A ridden service is counted once.
* Pedestrians prefer previously drawn identities, pause behind slower walkers
  and make room for a passing avatar. The five doors follow articulated body
  frames including flipped services. A boarding passenger retains their ID,
  walks into the vestibule and rides with the body. Two standing places per
  door supplement the existing seated passengers.
* The GPU test starts at 08:30 at Kaisaniemenkatu outbound and Kaisaniemenpuisto
  inbound. Each cab and follow camera runs for two simulated seconds at each
  of 15 and 60 Hz. It checks unique IDs, plausible displacement, road centre
  clearance, scheduled traffic and the visible avatar. A loss is a missing
  previous ID 2–30 m away with a horizontal forward dot product over 0.8 times
  distance. The test does not determine occlusion.
* For boarding, the camera is 19 m behind the stopping point and 2.7 m to the
  platform side, 2.35 m above rail level. It looks toward a point 4 m ahead
  and 2.3 m to that side at pitch −0.11 and 64° field of view. The test opens
  the doors, tracks queue IDs for eight seconds and checks their displacement
  after closing and accelerating. Only selected boarding steps are rendered.

## Observations and limits

Chromium 160 reported ANGLE Metal on Apple M1 Max. Each drive covered about
14.7 m and each walk about 3.4 m. Seven waiting IDs at each stop boarded and
travelled with their tram through more than 3 m of departure. The isolated
180-second walker test followed one ID for 185.8 m over two tile boundaries
without a missed observation. The step rates are simulation inputs. They
do not establish sustained display performance.

In full-route Node sweeps at 12 m/s, 89 road IDs were seen outbound at 60 Hz
and 66 inbound at 10 Hz. Both passed the 85 m retention and sampled footprint
checks. Traffic update p95 was 1.43 and 1.81 ms respectively, excluding rendering.
Only 57,187 of 138,352 outbound and 8,250 of 19,775 inbound observations were
moving faster than 0.1 m/s. Long queues and deadlocks on small road networks
remain a limitation. No timeout removes a stuck vehicle.

The outbound cab shows a car by the shops and walkers on the opposite side.
The inbound park view has people on both sides, but some stretches still
look empty. Narrow platforms can bunch people close to signs or the avatar.
Crowd spacing, invalid surfaces and finite draw budgets can still hide actors.
Footprint sampling cannot exclude every corner clip on a turn. Passenger
state is local to the nearby tram and resets on time jumps. There is no
alighting model or continuous replenishment of a depleted platform queue.
Sparse connected routes on the islands and bicycle coverage need further work.

## Combined replay

The 14 December build contains 1,875 walking circuits. The integration run used a 1440 × 900 Chromium window with Metal on M1 Max. Each direction started a new game and advanced at 60 m/s as a streaming stress test with high quality lighting and actors enabled. Run `python qa/traverse.py --quality 2 --speed 60 --shots`.

| Direction | Frames | p95 gap | p99 gap | Worst | Above 33 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| 12-0 | 7,607 | 17.6 ms | 18.4 ms | 65.1 ms | 4 |
| 12-1 | 7,547 | 17.7 ms | 18.4 ms | 60.8 ms | 2 |

The stress run preceded the final ferry passengers and crossing-exit change. Neither this run nor the isolated controller checks measure physical phone or gamepad latency.
