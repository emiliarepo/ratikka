# Traffic across the region

Two layers share the roads. The [interacting controller](traffic.md) keeps the
streets around tram lines, where cars meet trams, stops and signals. The flow layer in
`src/life/traffic/flow/` drives every other road near the player.

## Where the roads come from

The traffic compiler packs every road that cars may use into `traffic.rc`, under `ways`. It takes
directions, lanes, speed limits, bridges and roundabouts from the source map, and keeps the exact
points where roads meet. Lines that cross without such a point pass above or below each other. Lanes only for buses or for turning do not count. Daily volumes are the
medians described below, or estimates by class. The region has 42,110 roads, which add 0.78 MB.

Each row is `[rank, flags, forward lanes, back lanes, km/h, vehicles a day, x, z, dx, dz, …]`, in
decimetres. Phones and Light use only the main roads. `extract.py` writes the facts and `packRoads`
in `map.ts` turns them into rows. The flags are bits:

| Bits | Meaning |
| --- | --- |
| 0 to 3 | one way, bridge, roundabout, tunnel |
| 4 to 6 | who may drive along the line: 1 cars, 2 buses, 4 taxis |
| 7 to 9 | the same against the line |
| 10 and 11, 12 and 13 | bus lanes along the line and against it |
| from 14 | the hours of those bus lanes, as a place in `hours` counted from 1. 0 is always |

`hours` lists days (Monday 1, Tuesday 2, Wednesday 4 and so on) with the first and last minute.

`access` holds rows of the same form for the roads that `ways` leaves out: streets for public
transport, such as Eliel Saarisen tie below Huopalahti station, tunnels, and streets with a condition.
Every road of the net gets its rights from here as `open`, one value that route choice, new cars and waking up all read. Taxi bits, bus lanes and hours are kept, but nothing uses them yet. Only times count as conditions. Studded tyres, permits and the
dates of building works do not close a street. Service roads count when they are for buses only and have a name.

The step that makes `modes` keeps only lanes that lead round in a loop. It refuses about 2 km of bus
lanes for their surface, and that cuts off 27 km more. `ways` and `access` have no such rule.

`kerbs` holds the lines of the tram tracks that a kerb or a strip keeps apart from cars, so that no
lane is laid over them. [Track evidence](track-evidence.md#cars-on-and-beside-the-track) lists three corrections.

These four keys can be made again for a finished city in about a minute. `modes` stays as it is:

```sh
.venv/bin/python compiler/sources/traffic/extract.py web
node compiler/sources/traffic/roads.mjs web
```

The result is `.local/traffic/traffic.rc`. Do not use `compile.mjs` for this. On a finished city it also
finds lanes in the outer districts, and `modes` grows from 26,000 to 37,000 car sections.

### Cities without packed roads

`roads-worker.js` reads the `main`, `bridge` and `street` layers of the published street map,
`kartta.rc`, and stops the download there: about 6.5 MB on desktop, 0.6 MB on phones and Light,
which keep to the main roads. The map has no lanes or directions, so `map.ts` estimates them:

- Motorways, unnamed links, roundabouts and divided roads run one way, in drawing order.
- Sections already surveyed in `traffic.rc` keep their direction and speed.
- Daily volumes of the named main roads are medians of the Digiroad traffic counts (Finnish
  Transport Infrastructure Agency, CC BY 4.0). Itäväylä inside the city and all other roads use
  estimates by class.

## How it moves

- Lanes and turns are links with evenly spaced samples. Cars are rows in flat arrays, moved ten
  times a second by the intelligent driver model in `kernel.ts` and drawn between ticks.
- The clock decides every departure, so a time has the same traffic after Continue or a jump, and
  the result is the same at 15 and 60 Hz.
- Cars enter and leave beyond the view: 900 m on fast roads, 330 m on streets at High, less at
  lower settings. Queues hold new departures back when an area fills up.
- A lane keeps to the middle of its paving. Sections that run straight on share one cross-section
  where they meet, so nobody swerves or brakes at a point that only the map knows. Motorways, and
  roads that part or join at a small angle, keep to the line of the map. The lanes of a roundabout
  follow the edge of its island, since the arms widen the other side.
- Junctions grant one movement at a time across each conflict, main roads first. The stop line lies
  before the point where two paths first touch. After 12 to 31 seconds, longer the larger the main
  road, a side road takes its turn, and traffic on the main road that is still far enough away stops
  for it. Whoever wins a busy junction brings along those behind for up to eight seconds, as a green
  light would.
- A road whose queue reaches back to the junction before it goes before its equals.
- Between one-way roads no driver takes a hairpin turn, and nobody goes straight back to the road
  they came from while there is another way.
- Fewer drivers set out for a queue whose first cars have waited over 15 seconds. The roads that
  lead there pass this on.
- Paths of one-way roads that join take turns by their distance to the join. Every second of waiting counts as five
  metres, so a steady stream cannot hold the other path. A car too close to stop goes first.
- Nobody enters a road without space for themselves and everyone already on the way there, behind the
  first car that stands on it.
- In a roundabout, cars follow each other round and leave after one lap at most. A car enters only
  when there is still room for one more after it, or the circle would lock up.

## Cars on tram tracks

`flow/tracks.ts` and `flow/streets.ts` let the flow layer drive on tram streets too. The game still
closes those to it, as the next section says. `qa/one_ride.mjs` rides with the flow layer alone.

Every lane and turn knows where it lies on tracks, for cars and for long vehicles. Such a zone runs along
a track in the direction of the trams, or it is a crossing. Where a lane leaves too little room beside the
opposite track, it moves towards its own.

- Before a zone a driver needs a permit, which holds all zones up to the first place off the tracks where the
  whole vehicle can stand. The driver counts the gap they leave at rest and the distance from the stop
  line to the junction. They must be clear before the next tram could arrive.
- Drivers may follow the trams along a track, but only with room for everyone on it at the first place beyond.
  Whoever drives there already needs the way to the next junction at a time.
- A tram waits only for somebody who leaves its track and comes back onto it, and only if it need not brake hard.
  A tram in front of a driver never waits for them.
- Trams count from as far away as they could matter, section by section.

For comparisons, both `qa/wait_circles.mjs` and `qa/one_ride.mjs` sample stopped trams with closed doors
and a road blocker once a second. The first count covers the ridden tram up to arrival. The second covers
all trams within 330 m, including the ridden tram and the time after arrival. A nearby blocker can still
be some distance ahead. These counts alone do not show what caused a delay.

## Between the layers

The flow layer closes a section at street level that runs along or across a tram track, or that has
a track within 20 m where the controller drives a lane along the same road. A road that only runs
beside a tram line stays open, and so does a side road that touches the tracks only where it meets
the street.

Cars cross over where a side road meets a street the controller drives. `gates.ts` finds the turns
that fit. Each car has one owner:

- The flow layer owns it on the side road, up to the stop line and while it waits there.
- The controller takes it once the whole turn is clear of road users and trams, and owns it through
  the turn and along the street.
- After 20 seconds of waiting, drivers on the street who can still stop let the car out, for up to 20
  seconds at a time and never in front of a tram. They leave room for whoever is turning off.
- Nobody sets off less than 1.5 seconds ahead of the next car, which would stop it halfway across.
- A car that turns off stays with the controller until its rear has left the junction. The flow
  layer then takes it if there is room in the lane.

`exchange` in `region.ts` makes every move at the start of the next step of the streets, when both layers stand at the same time, by adding the car on one side
and at once taking it off the other. The car keeps its ID, looks, speed and place. Visitors leave the
controller when they fall asleep out of sight. When one of its own cars turns off, another sets out
far away. The more visitors there are, the more cars turn off.

Where no turn fits, a road ends at a gate: cars appear and leave only out of sight. While the player
is near, drivers choose another road and nobody sets out for one that leads only to a gate.

If these roads finish loading when a ride has begun, their cars drive in from beyond the view.
Each layer sees the vehicles of the other as bodies to queue behind, and pedestrians look for both.
The rebuilt motorway at Kalasatama keeps its own cars.

A bridge without a deck in the city has no height, so its traffic is not drawn over the gap.

## Drawing

The fleet draws every car, van, bus and lorry as instances of ten shapes in two levels, and one mesh
holds every lamp. Only snow ploughs and the snowed-in car have bodies in `src/life/people/vehicles.ts`.
`rolling.ts` decides who has a round body, how far the wheels rolled and where the front ones point.
A vehicle keeps its round body for 10% further than where it gets it. Phones and Light start them at 35 m.
Drivers signal from 30 m before a turn, but not where a road only bends or on the way into a roundabout.
Within 60 m vehicles have round bodies from `src/vehicles/cars/`, with see-through windows, turning
wheels and shadows. A lorry with a trailer is two of them. `hitch.ts`
puts its front axle, the pin and the trailer axles on the lane, so it bends in turns, and gives the
two bodies that other road users see. On tram streets the controller reserves the smallest box that
holds both, which is wider in a tight turn.

## Rust and WebAssembly

`node qa/flow-bench.mjs` compares the vehicle step with the same loop in
[Rust](../qa/flow-kernel.rs). Rust passes the speed test but saves far less than the
0.5 ms a frame that would justify a second language, so the game ships TypeScript.

| Vehicles | TypeScript | Rust, with copies | Rust SIMD, with copies | Worker, page time | Worker, round trip |
| --- | --- | --- | --- | --- | --- |
| 1,000 | 0.025 ms | 0.011 ms | 0.011 ms | 0.025 ms | 0.11 ms |
| 5,000 | 0.159 ms | 0.060 ms | 0.057 ms | 0.063 ms | 0.39 ms |
| 20,000 | 0.684 ms | 0.243 ms | 0.226 ms | 0.178 ms | 1.14 ms |

Medians in Node 20 on an Apple desktop with other work running (load 15), so read them as ratios.
The modules are 0.6 and 0.8 kB compressed and start in under 1 ms. The game simulates about 360
vehicles at Kehä I in the evening rush, where this loop takes 0.01 ms of a 0.19 ms tick, ten ticks a
second. The rest is following routes and junction rules. Even a free vehicle step could not save
0.5 ms a frame. Measure again if the count passes 5,000, where a whole tick takes about 2 ms.

Fixed 128-bit SIMD needs Chrome 91, Firefox 89 (90 on Arm) or Safari 16.4. The game already needs Safari 16.4
for import maps and decompression streams, so support would not have been the obstacle.

## Checks

```sh
node --test tests/region-traffic.test.mjs tests/side-roads.test.mjs tests/*-protocol.test.mjs
node qa/flow_watch.mjs web/city
node qa/flow_watch.mjs web/city --grid=1800 --minutes=2 --shard=0/4
node qa/road-ride.mjs web/city 12-0 60 --full --region
node qa/flow-bench.mjs [scalar.wasm simd.wasm]
```

Roads are looked over once a second, cars ten times. On a busy computer compare the instructions of
two builds instead of their times: `/usr/bin/time -l node --single-threaded` counts them on macOS.

`flow_watch` stands still in the evening rush and reports the longest waits, cars that overlap by
more than 0.1 m, jumps over 0.2 m and the time spent. Without a place it watches four busy spots for
seven minutes. With `--grid` it covers the whole region, one shard per process.

## Cars on tram streets

The interacting controller draws `cityCars`, 1.5 times the surveyed number of cars, on desktop.
Phones and the Light setting keep the surveyed number. Trams keep their times at 1.5. Average
milliseconds per 60 Hz frame at 17:30:

| Cars | Mannerheimintie | Kallio |
| --- | --- | --- |
| 1 | 0.19 | 0.16 |
| 1.5 | 0.19 | 0.37 |
| 2 | 0.33 | 0.37 |
| 2.5 | 0.50 | 0.58 |

Each tick is the fastest of three or four identical runs, on a computer busy with other work. The
controller ticks ten times a second, so the cost falls on one frame in six: typically 1.0 ms on
Mannerheimintie and 2.1 ms in Kallio at 1.5.

Most of a tick used to go on asking whether a point is on the tracks. Services that share a street
stack over a hundred nearly equal track boxes there, so the index encloses parallel ones in one box
and misses them all at once. Path samples are at most a metre apart, so two that are far apart also
rule out the next few. Both skip only work that cannot change an answer.

All of the traffic is out from six in the morning until about half past six in the evening. After
that the clock keeps some drivers at home (`awake` in
[day.ts](../src/life/traffic/flow/day.ts)), down to a twelfth at three at night. They leave and return
beyond 320 m, further than the game draws them. A fleet of fewer than 320 road users stays out all
night, because the game never moves those out of sight.
