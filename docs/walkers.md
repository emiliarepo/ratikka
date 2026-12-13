# Everyday pedestrians on line 12

## Build and verify from the repository root

Use the repository Python environment with osmium and pyproj, Node 20 and the
installed project dependencies. The regular city build must already have
produced city.json, paths.rc and the listed tiles under web/city.

```sh
.venv/bin/python sources/walkers/compile.py --city web/city
node sources/walkers/test.mjs web/city .local/walkers/walkers.rc
```

The Python entry point accepts `--out` for a second build or a different
staging area. The default gzip JSON output remains local. Keep it out of Git.
The test compares its city digest with the files on disk and requires a
rebuild if they differ.

## Sources and geometry

* © OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright).
  Use the [BBBike Helsinki extract](https://download.bbbike.org/osm/bbbike/Helsinki/Helsinki.osm.pbf)
  cached by `.venv/bin/python sources/acquire.py` at
  `.local/sources/osm/Helsinki.osm.pbf`. The 12 December 2026 extract used here
  has SHA-256 `46686832838e0abf876d372330a4d1f7749d6ccb5930363a22b33e2009f67b09`.
  Preserve attribution and the ODbL terms for the derived walking network.
  This run used the cache and required no new downloads.
* The RC city supplies N2000 ground, blocked cells, deck sections, platform
  geometry and line 12 alignment. The bundle records the live PBF hash in
  `osm` and SHA-256 over each relative filename followed by its bytes in
  `city`, in the order city.json, paths.rc, then tiles in metadata order.
  The tested city digest was
  `3789bff9a4876cdc21d246c2757813f2c7c55936dbd94b0bb6636e08f0a94fd0`.

The PBF retains access tags and shared node IDs. Projection uses EPSG:3879
before subtracting the city origin and reversing north to local south.
Every loop point stores [x, z, OSM node, outgoing OSM way, crossing, passing lane].
A crossing requires a mapped crossing way or a short edge incident to a
crossing node. Ordinary walks use pedestrian ways, shared paths and living
streets. The compiler checks the RC surface at intervals up to 40 cm,
rejects blocked ground, platforms and large steps, and protects the line 12
rail corridor outside crossings. It also checks both passing offsets before
enabling them. The 42 cm offset tapers over two metres at junctions.

Seeded spanning trees give simple closed circuits through actual shared nodes.
Dead ends, isolated strips and sharp reversals drop out. This leaves sparse
coverage where there are few connected paths, particularly on the new islands.
The central area has more actors per metre. This is an artistic density choice,
not a measured footfall estimate.

## Runtime integration

Load the decoded bundle once through the city file loader when the host stages
it. Replace the old waiting, tile path and seat loops. Keep car generation,
the player avatar and the existing Life update in the host.

```js
import {createWalkers} from '../walkers/index.js'

const walkers = createWalkers(bundle, city.ground, routes, paths)
const trams = [...game.traffic]
if (!game.walking) trams.push({...game.train, key:game.key})
const people = walkers.update({
  clock:game.clock, focus:eye.position, forward:fwd, trams, cars,
  walker:game.walker, limit:maxPeople
})
// On stage teardown
walkers.dispose()
```

Pass each tram once when the ridden service is already in traffic. Each needs
`{key,s,speed,doors,doorSide}` with route chainage in metres, signed m/s,
door fraction and side ±1. The terminal matches both route chainages by stop
code. Door centres follow the five X54 section frames in tram/body.js and
view/fleet.js. Cars use `{x,y,z,kind,yaw,speed}` with yaw in radians and
forward along local −Z. Include approaching traffic even behind the camera.
The optional forward vector limits drawing only. The session clock in seconds
controls motion, so a separate dt is ignored. Backward jumps and gaps over
one second reset local delay and queue state. Local delays also expire outside
the simulation area. Actor identities and nominal phases are independent of
tile loading. The returned array uses Life poses walk and stand. No outdoor
seat assumptions, onboard actors, local encounters or player controls are added.

## Observations on Apple M1 Max

The build contained 1,817 circuits of 185–1,047 m, including 1,379 spanning
multiple tiles. The gzip file was 810,570 bytes. The Node test followed one
identity for 180 seconds at 12 Hz over 262.7 m and one tile boundary. It was
culled in 37 of 2,160 samples. Tests also cover replay after time jumps,
player clearance, a moving car, draw limits, surface contact and platform
boarding on both directions. The largest consecutive displacement was
0.1421 m at 12 Hz and 0.0285 m or less at 60 Hz. Node update time was
0.61 ms median and 0.95 ms p95 with up to 56 actors in these stop tests.

For the local Playwright capture run
`PYTHONPATH=. .venv/bin/python .local/walkers/render.py` in the test checkout.
The scratch script and screenshots stay outside Git. To repeat elsewhere,
serve web with qa.browser, intercept the walkers.rc request with the local
bundle and inject the runtime at the existing Life update in view/street.js.
Keep a switch for the original actors. Open /?qa at 1280×720, freeze the
player loop, prepare drive mode at 08:30 and use platform indices 0, 1, 22
and 23. Place the free camera at route.pose(s−19, side×2.7), 2.35 m above
the route, aimed horizontally toward route.pose(s+4, side×2.3) with pitch
−0.11 and 64° field of view. Render doors closed, then open after 1.2 and
8.2 seconds. For return service at platform 0 use the inbound stop chainage.

Chromium 160 reported ANGLE Metal on Apple M1 Max. With the 40-person cap,
Railway Square showed 27 people before and 40 after, with 421 and 415 total
draw calls. Kaisaniemenkatu showed 28 and 40 with 604 and 597 calls.
Streaming changes the scene totals between frames. The new views showed
roughly 101k and 66k more triangles respectively. The intercepted neighbour
update including the original actor computation and Life submission took
0.4–0.7 ms p95 over six simulated seconds per view at 12 and 60 Hz. These
are CPU update measurements, not full-frame timings. At the inbound terminal
13 visible waiting passengers fell to five at both step rates. At outbound
Kaisaniemenkatu 13 fell to six.

## Remaining visual gaps

The new views show pedestrians farther along the pavement and staggered groups
at the doors. Some groups still line up along narrow platforms. The Life rig
has a limited set of standing gestures. Boarding ends at the doorway and
does not transfer an identity into the saloon. A stationary observer can
exhaust a queue until the stop reloads or the clock jumps. The spacing filter
can briefly hide a person when paths converge or the draw budget fills.
Vehicle prediction assumes constant heading and speed, without signal phases
or forced vehicle braking. Curves, late vehicle spawns, street furniture,
sub-cell obstacles and OSM/RC disagreements can still cause clipping.
