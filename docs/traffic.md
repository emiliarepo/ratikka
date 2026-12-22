# Street traffic

This covers the controller on streets around tram lines. Every other road uses the
[region-wide flow layer](region-traffic.md).

For current checks, start with the [controller](traffic-controller.md),
[city replays](#release-city-replays) and [traffic sweep](flow-sweep.md).
Earlier runs below used different city profiles and some allowed a tram to
creep through a blockage. [Clearance now remains binding](#clearance-remains-binding).

## Build and inspect

Run from the root with the repository Python environment, Node 20+ and the active compiled Helsinki city. The city is read-only. Each tool accepts an optional first argument pointing to a different compiled web directory. The offline source is the Helsinki PBF acquired by the existing sources/acquire.py workflow.

```sh
.venv/bin/python sources/traffic/extract.py
node sources/traffic/compile.mjs
.venv/bin/python -B -m pytest -p no:cacheprovider -q sources/traffic/test_extract.py
node sources/traffic/test.mjs
.venv/bin/python sources/traffic/render.py
```

The default game directory is `web`. The two build stages write `.local/traffic/graph.json` and `.local/traffic/traffic.rc`. The latter is gzip JSON, version 1. Rebuild whenever the PBF, origin, paths, height grid or access rules change. The test compares the city hash and audits transition IDs and endpoint equality against the extracted graph. The last command requires Playwright Chromium with WebGL 2. It intercepts requests in memory, uses the city’s actual terrain, building, street, track and life modules, and writes centre.png, east.png and overview.png under the same ignored directory. No server, site changes or reference game are required.

## Integration

Load `traffic.rc` once. The stage attaches the same traffic instance to
`Session` and `Neighbours` before starting a journey. The session advances
the fleet and exchanges clearance with every tram. The street view reads
interpolated positions with zero elapsed time.

```js
const traffic = createTraffic(data, city.ground, routes)
game.roads = traffic
game.start({mode: 'ride', key: '13-0', index: 0, time: 17*3600+32*60})
// On each frame
game.advance(dt)
const actors = traffic.update({dt: 0, focus: eye.position, limit: Infinity})
const cars = actors.filter(a => a.kind !== 'cycle')
const riders = actors.filter(a => a.kind === 'cycle')
life.update({time: game.clock, season, night, people: [...people, ...riders], cars})
```

- dt is elapsed simulation seconds. Use zero for pause. Clock is accepted for API compatibility. Simulation advances solely by dt, without wall-clock reseeding or midnight jumps. Construct a fresh instance on city replacement.
- `focus` is {x,y,z}. The session supplies {key,s,flip,speed,doors} for the controlled tram and other services, including off-camera trams. The first call seeds the fleet around the actual starting positions. The view limit defaults to 32.
- Output is the nearest visible actors within 215 horizontal metres, sorted by squared distance d then stable numeric id. Every actor has kind (car, bus or cycle), x, y, z, yaw in radians, speed in m/s and a braking flag after motion starts. Motor vehicles have type matching kind. Riders have pose 'cycle'. The local forward vector is (-sin(yaw), -cos(yaw)) in x,z.
- The 10 Hz fixed-step simulation interpolates poses one tick behind. Neither culling nor tile eviction resets actors. The live surface supplies final y. Unknown, blocked or mismatched surfaces suppress a pose. Offline samples supply heights away from loaded tiles. There are no runtime network requests or renderer dependencies.

## Evidence and limits

The source is [BBBike Helsinki](https://download.bbbike.org/osm/bbbike/Helsinki/Helsinki.osm.pbf), © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0, local response last modified 2026-12-12 16:28 UTC. PBF SHA-256 is `46686832838e0abf876d372330a4d1f7749d6ccb5930363a22b33e2009f67b09`. Preserve attribution and ODbL obligations for the derived database. City surface inputs retain their own source licences. This local build is unpublished. The bundle records the live PBF hash and a SHA-256 over city.json, paths.rc and tile bytes in city cell order.

OSM node IDs define topology, so touching geometries alone never create turns. Each compiled edge retains its source way w and directed node IDs a and b. Its p polyline and each next entry [destination index, connector polyline] use local [east, N2000 height, south] metres relative to the EPSG:3879 horizontal origin. The compiler tests cubic joins and lane lines at intervals up to 0.85 m against Ground, then simplifies them. Water, blocked samples, steep height discontinuities, missing coverage, platforms and unsuitable deck strips break connectivity. Only recurrent components of at least three sections and 900 m of surveyed lane length near the line survive. This is a component threshold, not a minimum individual itinerary. A seeded route planner favours through movements and avoids recently visited sections where there is a choice.

This is ambient traffic. Buses follow eligible roads without a service timetable. Each direction has one representative lane chosen from directional counts, through and turn indications and bus restrictions. Widths and unmarked lanes are estimates. Construction ways, pedestrian-only links, tunnels and unsupported access are excluded. Explicit bicycle access admits shared paths. Via-node no/only turn restrictions and mode exceptions are evaluated. Via-way restrictions conservatively close entry. Reversals and turns over 135 degrees are excluded. Unmapped temporary closures, unusual conditional syntax and real traffic light phases are unresolved. Separated graph components remain separate, including gaps around Korkeasaari and the new bridges. No motor traffic is fabricated across those gaps.

Vehicles check projected oriented footprints on the same level, brake for leaders, yield across conflicting approaches and check tram clearance. In a journey the forecast follows the tram's route and articulation. A standalone pose without a route key uses a straight tangent over 2.4 seconds. Long-running queues can still lock at constrained junctions. The simulation does not delete or relocate blocked actors. No pedestrian collision model, steering animation, pitch or suspension is included.

## Crossing control on the line 12 release

A vehicle entering from rest could misjudge an approaching tram at z = 75.02 and overlap it for three updates. The simulation reserves an exit, accounts for acceleration during the crossing and checks two clear observations. The rebuilt network passed six full 12 m/s sweeps in both directions at 10, 15 and 60 Hz with zero reported tram or road contacts.

## Initial fixture, 2026-12-13

The 681,563-byte build contains 3,270 car sections, 570 bus sections and 4,781 cycle sections. The extraction and graph tests verified 10,578 connectors. The city input digest was `8e9732dc8374bf3d4b446cf4982f54a0839980f157e707021f59e6413d4f29b4`.

The overview draws retained lanes and turn connectors, with travel arrows on longer sections. Red shows the two line 12 traces. Thin coincident lines occasionally obscure one another. The centre camera at (112, 15, −247) looks toward (142, 5, −298). It shows a white car in the right lane on Kaisaniemenkatu and two buses beyond the crossing. The east camera at (4830, 42, −239) looks toward (4864, 15, −290). A rider follows the red cycle strip and opposing cars stay on their respective sides of the rails at Gunillankallio. Density is low in the foreground. The QA scene omits vegetation and far scenery, leaving a visible horizon cut. Captures are at simulation time zero in summer daylight.

The Node benchmark uses a full constant-speed 12 m/s camera and tram sweep in each direction, a fresh fleet per run, the real ground queries and up to 64 visible actors. It records fixed-step continuity, visible footprint contacts and the fraction of actor observations moving above 0.1 m/s. Timing includes traffic updates and culling, excluding rendering, city loading and validation assertions. These are local observations, with no frame rate guarantee.

| Sweep | Seen IDs | Moving observations | Mean update | p95 update | NPC / tram contacts |
| --- | ---: | ---: | ---: | ---: | ---: |
| 12-0 at 60 fps | 149 | 130,029 / 276,180 | 0.411 ms | 2.589 ms | 0 / 0 |
| 12-1 at 10 fps | 117 | 13,325 / 36,524 | 2.318 ms | 2.826 ms | 0 / 0 |

No consecutive observation exceeded the 12 m/s displacement bound. The stationary fractions show that congestion remains substantial. The conservative exit check prevents entry into a blocked crossing but can stall entire approaches, especially around Kruunuvuori. Counts refer to sampled visible bounding boxes, not a proof of collision freedom across arbitrary journeys.

## Local six-route traffic check (14 December 2026)

In progress, unpublished. The 14.4 Helsinki hour cab views at 11-1 s9298
and s9378 show two different movements. At H0880 the bus crosses at
s9345, 47 m ahead of the stationary tram centre, then turns into the
opposing lane. The hill car follows that lane, 3.27 m to the left when
abreast. Neither touches the stationary X54 in a ten-second replay.
Use the routebook cab at 1000 × 625, summer clouds and eight 1/30 s
frames. Traffic is persistent, so replay order affects the exact frame.

A separate bus and car jammed on way 754999583 around s9410 for over
140 s. The bus now tracks 1.10 m farther into its own lane on that
directed bend. The normal survey still checks both flanks. Only that bus
edge and its incoming turn changed. The 6,221 car, 845 bus and 1,430
cycle sections keep all 10,328 transitions. In a fresh fleet with no tram,
both IDs pass and clear the bend within 31 s. Rebuild traffic.rc after
applying the change. Inspect from 11-1 s9415, right 15 m, height 17 m,
aim at s9408 with FOV 58° around simulation second 27. The bus runs close
to the inside kerb. This checks the local compiled road, not a field survey.

The moving test now reports initial coverage and actual encounters
separately. A frozen scan every 200 m must see over 50 actors. A drive
must see at least half that count and encounter actors in every third of
the route. The moving IDs can differ from the starting set. The original
flat quota failed at 49 on 12-0 despite 75 in the frozen scan. Retain the
position, contact and persistence assertions independently of density.

## Passing a road vehicle on shared track

At 10 Hz an unbraked tram could catch slower traffic on 11-0 at 240–403 m
and on 11-1 at 9,245 m. An opposing bus could also foul the nose near the
85 m turn. Repeat the checks at Hopealaakso around 11-1 at 8,661 m and 11-0
at 821 m at 4, 8 and 12 m/s. Keep the 34 m straight envelope and the five
articulated sections in the checks. They differ on bends.

The road planner samples the route every half metre. Drivers reaching a
conflict yield before entering. A car already on shared track can leave
while the tram follows at a safe distance. A stopped car can delay a
departure. The controls and scheduled drivers use the same physical
clearance. The camera and visible vehicle count play no role in the decision.
The longer Artic envelope can lead to conservative braking with the Valmet.

Build the TypeScript modules and run `node --test tests/road-clearance.test.mjs`.
The longer traffic replay for every line runs with `node sources/traffic/test.mjs web`
after a city rebuild. Check contact frames, stopped time, disappearing actors
and the fraction of traffic encountered along the route independently.

## Line 13 at Sompasaari

The six-direction city reproduced [a standstill](kiikari.md#the-1732-replay) on the default 17:32 Ride
from Nihti. At 667.50 m the game clock advanced while the selected duty
stayed at 63270.60 s. A cyclist on the rails was waiting for a car turning
from way 160807826 onto 461766151. The approach lane cleared the tram's
flank. Stopping just behind the cyclist put the tram's nose in the way of
the car's turn.

At an occupied crossing, clearance now checks the planned turn of an
oncoming vehicle already committed to the crossing. The tram leaves space
for the turn and follows the cyclist out. The same rule applies in Drive
and Ride. The checks use positions and planned paths, independent of IDs,
time of day and route names.

Run `node --test tests/road-clearance.test.mjs` after building. The small
two-turn circuit reproduces the original wait at 81.50 m without city
files. Both road users must complete their turns in order with
continuous positions, distinct identities and no footprint contacts.

Run `node qa/road-ride.mjs web/city` for the real timetable, shared tracks,
surface tiles and road network. At 15 and 60 Hz the test boards at Nihti
and checks the next two stops. The reverse check starts at Kalasatama
and crosses the same junction toward Sompasaari. Use `--full` to start
both at their termini and run to the last passenger stop. The test checks
the duty clock and identity, the 34 m tram envelope and its five sections,
road-to-road contacts, motion bounds and lost road users within 85 m.

On the local six-direction replay the outbound duty resumed after holds
of at most 4.67 s at 15 Hz and 3.65 s at 60 Hz before Polariksenkatu.
Both reverse runs reached Sompasaari. The four runs recorded 316,284
road-user observations with no contacts, jumps or nearby losses.
The ten-direction city seeds a different fleet and already cleared this
crossing before the change. To keep the same half-metre sweep with more
simultaneous trams, reservations now construct body samples on demand.

## Line 3 approaching Karhupuisto

On the local ten-direction city, choose All lines, line 3 from Meilahti
(`3-1`), Ride and the default 17:32 time. The 17:33 departure boards at
Kuusitie. On the original replay the duty froze at 63983.55 s and
3469.50 m, 49 m beyond Urheilutalo. The next stop displayed was
Karhupuisto (H0256), still 380 m ahead.

Cars on way 16995846 queued across the tracks as two approaches merged
onto 30242135. The driver on the rails claimed priority through two
stopped cars, preventing the other approach from clearing the merge.
The simulation now checks the queue before moving any driver. A driver
unable to advance two metres behind a stationary vehicle keeps its
physical space but cannot reserve the next merge through that vehicle.
On the adjacent curve, a stationary tram inside the approach radius
allows a car to leave only if its planned exit clears the tram's body
and reservation. A moving tram retains its time-to-clear protection.

Run `node qa/road-ride.mjs web/city 3-1` to replay the full approach
at 15 and 60 Hz. Starting at the park would seed a fresh fleet and
miss the queue. The test continues through Karhupuisto to Kallion
virastotalo (H0254), checking every intervening stop. It also checks
the Valmet's three sections, including the cab and tail swing, against
the full road-user footprints. Append `--full` for Olympiaterminaali.

With the road changes alone, both 15 and 60 Hz runs opened the doors
at Karhupuisto at 17:47:42 and Kallion virastotalo at 17:49:33. The
selected duty never froze. The 800,242 road-user observations across
the two runs recorded no contacts, jumps or losses within 85 m.

## Traffic rewrite backlog

Check how the [reservation controller](traffic-controller.md) handles crossings, merges and shared lanes. Require room to leave a junction before entering it. Prevent a stopped queue from claiming space through its leader. Resolve circular waits deterministically and check that continuously eligible vehicles eventually get a turn.

- Exercise a blocked exit, a circular queue, competing turns, a bus merging across traffic, a cyclist and an articulated tram on a tight curve. For small fixtures enumerate vehicle orderings and check mutual exclusion and bounded progress once the exit clears.
- Run [journey replays](../tooling/qa/road-ride.mts) on every playable tram direction in the selected city with appropriate service days, multiple start times and 15 and 60 Hz steps. Keep the 17:32 Nihti, Karhupuisto, Hakaniemi and Havis Amanda approaches from the original departures. Exercise both driving and scheduled rides. Log the duty, time, position, blocked actor IDs and who is waiting for whom.
- Require every scheduled stop in order, actual progress between stops, no contacts, teleports or disappearing nearby vehicles and no movement through occupied crossings. Separate scheduled dwell, intentional braking and tram spacing from road stalls. Set a maximum permitted wait for each scenario and fail the replay on timeout.
- Test the [stall alarm](separation.md#road-queue-recovery) with a deliberately blocked lane. Check that the tram waits beyond the timeout and resumes only when the lane clears.

A stopped tram with a real request to move must keep its place while the existing
queue leaves. New arrivals must wait until the tram passes, and the
queue must then resume. Exercise this with both travel directions,
different crossing distances and the queue head needing to cross
the same sweep. Keep route IDs and coordinates out of the rule.

## Release city replays

Build with `npm run build`. Run each command separately on the same local city.
Omit the rate to step at both 15 and 60 Hz. Omit `--full` for the shorter
approaches described above or the first two legs of other routes.
Use `--first-leg` for the first two berths on every direction, including
the ones with longer default approaches.

```sh
node qa/road-ride.mjs web/city 3-1 15 --full --no-recovery
node qa/road-ride.mjs web/city 13-0 15 --drive
node qa/road-ride.mjs web/city all 15 --first-leg --time=07:30
node qa/road-ride.mjs web/city all 60 --first-leg --time=17:32
node qa/road-ride.mjs web/city all --full --time=17:32 --time=07:30
```

The test selects the first service day of each line and books the next
departure. The cab test uses power, brake and door controls at the requested
time. It checks each open-door visit within 6.5 m of the physical berth,
including a change of route at a shared terminal. A normal run flags a
30-second road-only stall on any duty. The old `--no-recovery` option
suppresses that diagnostic to measure longer waits. A tram must wait
for space in either mode. The journey limit is 45 simulated seconds,
or 15 around Havis Amanda. On the first leg from Arabianranta only,
a confirmed wait behind another service can add up to 55 seconds. This
covers the scheduled inbound crawl around the bend. The 17:32 line 6
replay at 15 Hz measured 83.2 seconds for the longest single hold.
The extended allowance cannot cover a road-only stall.

Each summary separates waits behind another service through a road queue
(`yieldWait`), other road limits below 10 cm (`roadWait`), tram spacing
(`railWait`) and unclassified holds. Door activity and braking in motion
are separate counters. At eight seconds the log includes the limiting road
actor, nearby actors, source ways, who they are following and nearby trams.
CPU time covers the replay loop including validation and tile reads.

On the local 30-direction city at `326df46`, the 17:32 booking at Kuusitie
gave the 17:33 departure. At 15 Hz the car on way 38026874 and the car on
128932289 stopped together just beyond Karhupuisto. Both continued to request
power. Without recovery the duty clock stayed at 64117.31 s at 3963.50 m.
With recovery the tram touched road actor 12000621 at 3974.75 m. The
Messukeskus booking reached Olympia, but a separate line 4 duty needed
recovery at 1136.50 m. The full Nihti ride finished without a release.

## Local reservation controller

Every 100 ms the controller reads a common snapshot. It samples road
footprints a metre apart through bends, up to 16 m in ordinary traffic
and 29 m for opposing approaches, or farther when braking requires it.
Before entering a rail crossing it checks through the exit, including
three clear metres, up to 27 m. A longer shared lane needs a separate
check for oncoming trams. The rail index keeps route
distances so that check can follow the track around a bend. It also checks
the actual movement available to a vehicle already in the crossing.

At Koirasaaret and Korppaanmäki the next conflict can lie well beyond
the first turn. A bus or convoy can enter a narrow lane against an inbound
tram while the tram is still more than 200 m away. The opposing lane
check looks along the next 260 m of track for a moving tram, or 70 m at
up to 1 m/s. These are local settings based on those approaches. A tram
serving a stop protects a shorter 26 m departure, enough for the nose,
half a bus and the three-metre gap. A driver held at that entrance
continues to wait between door closure and movement. A parked tram
without such a claim leaves distant crossings available. When a road
turns from one alignment into an opposing lane, the controller compares
its heading 16 m ahead with the tram's direction and keeps the longer
70 m check through a standstill. A driver already blocking departure
can still clear the physical body.

At Metsolantie a car passing a platform brushed the 25 cm turn
margin while remaining clear of the 13 cm physical sweep. Waiting
for the inbound tram to pass then held line 1 for 74.93 s. When the
lane is parallel both now and 16 m ahead and the tram is stopped,
a new claim uses the physical margin. Existing claims and turns keep
the wider margin. The 07:30 first leg at 15 Hz then had a longest
hold of 0.53 s across 28,889 observations.

At Viiskulma, a service about 250 m behind the passenger tram could
reserve a turn through it. The blocked cars then queued across the
passenger tram's own path. The controller checks for a nearer stopped tram on
the same alignment before granting that longer claim. It compares
route distances on the same line and nearby track positions, headings
and heights for lines that share rails. Both trams retain their physical
clearance checks.

A vehicle holds its current footprint even when it cannot move. A stopped
queue cannot reserve a merge through its leader. When two approaches
compete for the same exit the controller protects the leader's turning arc,
including when a third car is blocking it. Only a future position counts
when identifying a leader. Two cars at Eira had room to move but the
45 cm margins around their bumpers still touched. Counting that as a
future conflict left each car waiting for the other. At a tighter gap,
aiming ahead around the bend swung the rear bumper into the follower.
At up to 2 m/s a car can steer towards the lane tangent and then return
to its ordinary heading. The correction uses a minimum turning radius
of four metres. The centre follows the original lane and both the road
and rail clearance checks still apply.

Off the rails, a driver joining a stopped queue leaves the side street
open if the projected stopping position would block cross traffic. Moving grants last for the
distance through the conflict. The controller orders requests by an existing
grant, waiting time, position in the crossing, speed and stable ID. A final
footprint check can still veto movement. The controller keeps the existing
outer simulation rings, persistent routes and fixed steps.

The tram checks both ends of a road user's interpolation. It keeps the
straight envelope and each articulated section at half-metre intervals.
Five-metre groups cache a bound enclosing all corners of every section.
The bound allows the diagonal of the clearance margin because a corner
can use that margin on both axes at once. Only a negative bound test
skips the individual checks. An opposing turn can use space beyond a
tram's actual stop limit while the tram protects its present body and
its remaining approach.

### Priority when a tram has stopped for traffic

Speed alone cannot distinguish a tram waiting to move from one parked
at a stop. The timetable and the cab now request the crossing explicitly
when the road is the tighter constraint and no more than two metres of
room remain. The duty must be active and due to move with its doors
shut. The cab needs traction input, closed doors, a released interlock
and no brake or emergency input. This also works in reverse.

A request holds the articulated approach for the current 100 ms road
decision. The request must be renewed while the tram is still. Once
it starts, the same duty and direction retain the claim until the tail
passes the old nose by one metre. This prevents a second approach
taking the crossing during acceleration. A stop without a fresh request,
opening doors, reversing or changing lines releases the claim.

The controller follows the current blocking actor and its road queue
towards the head. Those drivers can use the space beyond the tram's
actual stop limit to clear their exit. The tram body and every section
of the sweep up to that limit stay protected. New arrivals wait outside
the full approach. A side or rear margin already touching a neighbour
does not establish a second leader. The tighter checks for physical
occupancy apply at every step.

On the 1.3.0 city at `042cff0`, seven different cars in succession
stopped the 17:33 line 3 at 6697 m after Fredrikinkatu. The 45 s
limit failed. A first trial that simply protected the whole approach
created a new cycle. A second tram reserved the exit needed by three
cars ahead of it. The small regression tests now exercise both failures
in every ordering. The new arrivals test runs in both gears at 15 and
60 Hz, with recovery disabled. The queue test also uses a 33 cm side gap.

When the road queue ends at another tram in motion or serving open doors,
the following tram waits for that service. The road-only recovery clock
starts afresh once that dependency clears. A stationary obstruction with
no such dependency retains the original emergency passage. Its activation
is a replay failure even on a different duty from the passenger's.

Run the small cases separately from a city sweep.

```sh
node --test --test-concurrency=1 tests/road-clearance.test.mjs tests/traffic-parity.test.mjs
node --test --test-name-pattern='road|diagnostic|cab braking' tests/separation.test.mjs
```

The optional fourth argument to `createTraffic` starts a fixture from
directed edge indices, distances, speeds and stable IDs. The production
planner still chooses legal turns. The tests compare interpolated traces
in every input ordering and check a 20 cm margin for four approaches,
four occupied exits, the Fredrikinkatu merge, both Eira gaps and a
turning bus crossing a cycleway. Other cases cover the rear of a bus
at a double track, an approaching tram around a
bend, a rider crossing in front of a stopped queue, a waiting rider in
a convoy and a queue waiting at open doors. The Kaivopuisto fixture
holds the tram still for a further seven seconds after closing the doors
and checks that both the opposing car and the tram can then leave.
It also starts 30 m short of the berth with the doors closed.
Two other cases distinguish a stop behind a car from a departure and
check both tram orders on a shared approach.
These are bounded checks. They do not prove liveness for every road graph.

### Local verification on the release data

The replay uses the 30-direction city copied from the owner's web-110
worktree. SHA-256 values for the three compressed inputs follow.

| Input | SHA-256 |
| --- | --- |
| `paths.rc` | `abad76d18680ba5011929cc699208ecf2e3d2191c122d21db385a9c6af0a2f92` |
| `traffic.rc` | `3cd3b80929421292eab9168c9baa0bd850974906fc9b03977554e87c303408b8` |
| `timetable.rc` | `3f9d999e5bf9946e18e4f47e95d9d5e2f2281847fa3b592a9cc6b0dbe447d190` |

On the first local controller commit (`c26e7d1`), the 17:32 Kuusitie
booking selected the 17:33 departure. It reached
Olympiaterminaali at 15 Hz. The longest hold was 5.93 s. All 25 berths
opened in order. Across 36,721 frames and 418,659 road-user observations
the replay reported no contacts, excessive displacements, nearby losses
or emergency releases on any duty. The first legs in all 30 directions
passed at 07:30 and 15 Hz and at 17:32 and 60 Hz. Together those 60 runs
covered 2,119,473 road-user observations with no emergency releases.
The longest single hold was 88.97 s at Arabianranta on line 6. The
first-leg sweep does not cover the middle or the end of those routes.
These results describe a local branch. The public edition is unchanged.

After the Eira and departure changes, the same full Kuusitie ride at
15 Hz reached all 25 stops in 36,615 frames with 370 distinct actors
and 407,501 road-user observations. There were no contacts, excessive
displacements, nearby losses or recovery activations. The longest
hold was 13.73 s at Alppila. The trip included 3.20 s of road-only
waiting and 13.07 s behind another service through a road queue.

At `b7c4150` the same departure at 60 Hz with recovery disabled for every duty
also reached all 25 stops. It logged 145,911 frames, 374 distinct
actors and 1,662,249 observations without contacts, excessive
displacements or nearby losses. The longest hold was 13.77 s, with
1.97 s of road-only waiting on the trip. The terminal doors opened
9.1 simulated seconds earlier than at 15 Hz. The step rates need
not produce identical queues.

The `b7c4150` evening 60 Hz sweep of all 30 first legs passed with
1,709,543 observations and no recovery. The morning 15 Hz sweep
passed 29 of 30. The parallel-lane correction above passed the failed
Metsolantie case on its own. Testing then switched to the 1.3.0 city.

### Local 1.3.0 replay

The integrated test applied the change from `575ddc2` to `042cff0`
and built against the city-120 data. SHA-256 values for the compressed
inputs follow. Only the timetable matches the web-110 inputs above.

| Input | SHA-256 |
| --- | --- |
| `paths.rc` | `42937d35bf14d2f1847c13ad4b4b8b354d1406a45b4e4f4d580895e6b5ff4d33` |
| `traffic.rc` | `3359dd5e71ac82e33e307c728fad210216d1066f48333d7c1b3ce3402fe03627` |
| `timetable.rc` | `3f9d999e5bf9946e18e4f47e95d9d5e2f2281847fa3b592a9cc6b0dbe447d190` |

Both 17:32 Kuusitie bookings took the 17:33 departure on 14 December.
Each opened all 25 stops in order through Olympiaterminaali. Neither
run reported contacts, excess displacement or losses within 85 m.
The 15 Hz run recorded no recovery on any duty. The 60 Hz run disabled
recovery for all duties.

| Rate | Frames | Observations | Distinct road users | Longest hold | Road-only wait over trip | Arrival clock (s) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 15 Hz | 36,096 | 420,246 | 376 | 13.73 s | 13.07 s | 65,575.33 |
| 60 Hz | 144,380 | 1,689,730 | 378 | 13.77 s | 10.83 s | 65,575.32 |

The 07:30 first leg on 1-1 at 15 Hz reached Metsolantie with
28,950 observations, no recovery and a 0.53 s peak hold.
The scripted cab replay on 13-0 at 17:32 and 15 Hz reached Polariksenkatu
with all three door visits, 16,013 observations and no road hold or
recovery. These are local results. The 30-direction sweeps above used
earlier controllers and data. A full multi-period, two-rate replay of
every line on this build remains outstanding.

### CPU cost on the Nihti departure

Two batches of three pairs ran `node qa/road-ride.mjs web/city 13-0 15`
on a shared Apple M1 Max with Node 20.18.0. Each pair ran the baseline first, then
the new controller, in separate processes with the same replay script.
The baseline used the `326df46` controller with the recovery hook from
`75c1e12`. The first batch tested `b7c4150` and the second tested
`575ddc2`. Both used the same web-110 data for comparison with the
original controller. Each replay covered 2,801 frames over 186.67
simulated seconds from 17:32, with no holds or recoveries.
The baseline saw 20,639 road-user observations and the new
controller saw 20,197. Positions and exits changed with the grants.

| Replay loop | Pair 1 | Pair 2 | Pair 3 | Median CPU seconds |
| --- | ---: | ---: | ---: | ---: |
| First baseline | 5.805 | 5.936 | 6.151 | 5.936 |
| `b7c4150` | 6.140 | 7.155 | 6.819 | 6.819 |
| Second baseline | 7.290 | 7.324 | 6.146 | 7.290 |
| `575ddc2` | 7.275 | 8.054 | 6.868 | 7.275 |

The first batch showed a 14.9% increase in median CPU. In the
second batch the two medians differed by only 0.2%, but the new
controller used about 10% and 12% more CPU in the last two pairs.
Variation between baseline runs is large enough to rule out a firm
speed comparison. This measures process user and system time for
the whole replay loop, including validation and tile reads. It does
not isolate steering cost or predict browser frame times. Dense
intersections and longer runs still need matched measurements.

### A player leaves the cab

A parked tram remains a physical obstacle. Opening its doors and stepping
away releases its departure claim. Previously the waiting car in the
crossing fixture stopped 47 m ahead of the cab indefinitely, including
when a second tram needed that crossing. A car facing an active scheduled
tram still yields during the boarding stop.

The regression covers both a newly parked tram and a car that was already
yielding when the driver stepped off. The perpendicular tram must have
positive clearance after the car moves and no outstanding dependency on
the parked cab.

### Arabianranta departure on line 6

On the local 1.3.0 data above, the 17:32 booking on 6-1 stalled at
229.72 m at 60 Hz with recovery disabled. Car 12001639 on way 5065861
was waiting outside the tram sweep with no remaining exit reservation.
Its position on another track let its projected turn replace the actual
blocker. The controller then sent it forward to clear the tram, but its
turn ran into the stationary nose. Neither could proceed.

An indirect turn now needs a live crossing reservation. A direct
obstruction still constrains the tram even after its reservation expires.
The regression in `tooling/tests/road-clearance.test.mts` checks both
cases and preserves the extra space for a committed turn.

Run `node qa/road-ride.mjs web/city 6-1 60 --time=17:32 --first-leg`
at 60 and 15 Hz, with and without `--no-recovery`. All four local runs
reached Arabiankatu without contacts or recovery. The earlier wait at
211.50 m for traffic yielding to 6-0 remains. The longest hold was
40.37 s at 60 Hz and 40.27 s at 15 Hz. Road-only waiting totalled
0.80 s in each replay.

### Saturday line 9 at West Terminal

On the original public city, Saturday trip `1009_20261211_La_2_1117`
stopped at 9,886.50 m between H0344 and H0239. At 15 Hz car 12000209
on way 943313199 entered a crossing with a 25 m exit reservation.
Only after it travelled another four metres did the controller check
its turn against 5T-0, boarding at H0238 for the 12:03 departure.
The car stopped across the sweep of 9-1. When 5T-0 left, the car moved
about a metre before the stationary 9-1 blocked it in turn.

The controller now checks the opposing turn while the driver can still
wait outside the crossing. The adjacent-track test in
`tooling/tests/road-clearance.test.mts` checks that the first track stays
clear and the driver completes the turn after the opposing tram passes.

On a local replay of that trip at 15 and 60 Hz, all 27 calls and the
handoff to 7-0 passed. Against `1f9081c`, the first 26 call times matched
within a millisecond and H0239 came 159.00 and 159.02 seconds earlier.
The longest holds fell from 153.53 and 153.67 seconds to 30.07 and
30.02 seconds. Peak delays were 142.93 and 142.77 seconds.

The H0344 to H0239 leg passed 6,152 and 24,614 road-user observations
without contacts, jumps, nearby losses or recovery. Both full rides
used the former fallback before H0344 near 2,770, 2,796, 3,138,
3,164 and 8,915.5 metres. See the [later Line 9 results](line-9-review.md) for the same service on geometry20.

### Clearance remains binding

The 30-second fallback used to let a cab or a scheduled duty enter an
occupied crossing at walking speed. Its timer also ran on unobserved
trams. This could free one queue by driving through the car at its
head. Travel is now bounded by both rail separation and actual road
clearance, including intermediate steps on accelerated rides. An
explicit jump to another departure reseeds road actors.

A cab uses one identity while requesting priority, moving and parking.
The grant expires when it parks. An optional observer flags 30 seconds
of continuous road-only waiting for diagnosis. It cannot change
clearance. The player still controls braking and power.

The focused 15 and 60 Hz fixtures keep the obstruction in place after
the previous timeout. Both gears wait for a real exit. The scheduled
duty serves the next stop once the obstruction clears. These checks
establish collision behaviour at a blocked lane. The network sweep
checks separately whether traffic can actually get out of the way.
