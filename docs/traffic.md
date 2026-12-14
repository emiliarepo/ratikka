# Street traffic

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
- `focus` is {x,y,z}. The session supplies {key,s,flip,speed} for the controlled tram and other services, including off-camera trams. The first call seeds the fleet around the actual starting positions. The view limit defaults to 32.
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

Players still report stalled journeys. Rebuild how vehicles claim crossings, merges and shared lanes. Require room to leave a junction before entering it. Prevent a stopped queue from claiming space through its leader. Resolve circular waits deterministically and check that continuously eligible vehicles eventually get a turn.

- Exercise a blocked exit, a circular queue, competing turns, a bus merging across traffic, a cyclist and an articulated tram on a tight curve. For small fixtures enumerate vehicle orderings and check mutual exclusion and bounded progress once the exit clears.
- Extend [journey replays](../qa/road-ride.mjs) to all 30 playable directions with appropriate service days, multiple start times and 15 and 60 Hz steps. Keep the 17:32 Nihti, Karhupuisto, Hakaniemi and Havis Amanda approaches from the original departures. Exercise both driving and scheduled rides. Log the duty, time, position, blocked actor IDs and who is waiting for whom.
- Require every scheduled stop in order, actual progress between stops, no contacts, teleports or disappearing nearby vehicles and zero emergency passes on normal fixtures. Separate scheduled dwell, intentional braking and tram spacing from road stalls. Set a maximum permitted wait for each scenario and fail the replay on timeout.
- Retain [road-only recovery](separation.md#road-queue-recovery) for unavoidable blocks. Test it separately with a deliberately blocked lane. Verify it preserves tram spacing, doors and braking. Count every activation even if the journey completes.

## Release city replays

Build with `npm run build`. Run each command separately on the same local city.
Omit the rate to step at both 15 and 60 Hz. Omit `--full` for the shorter
approaches described above or the first two legs of other routes.

```sh
node qa/road-ride.mjs web/city 3-1 15 --full --no-recovery
node qa/road-ride.mjs web/city 13-0 15 --drive
node qa/road-ride.mjs web/city all --full --time=17:32 --time=07:30
```

The test selects the first service day of each line and books the next
departure. The cab test uses power, brake and door controls at the requested
time. It checks each open-door visit within 6.5 m of the physical berth,
including a change of route at a shared terminal. A normal run fails on
any road recovery, including another tram in the session. `--no-recovery`
disables that release for every tram. The timeout remains 45 simulated
seconds, or 15 around Havis Amanda. Each summary counts time with doors
moving or open, braking in motion, waits with road clearance below 10 cm
and other holds. Inspect the nearby tram list on a long wait for rail
spacing. CPU time covers the replay loop including validation and tile reads.

On the local 30-direction city at `326df46`, the 17:32 booking at Kuusitie
gave the 17:33 departure. At 15 Hz the car on way 38026874 and the car on
128932289 stopped together just beyond Karhupuisto. Both continued to request
power. Without recovery the duty clock stayed at 64117.31 s at 3963.50 m.
With recovery the tram touched road actor 12000621 at 3974.75 m. The
Messukeskus booking reached Olympia, but a separate line 4 duty needed
recovery at 1136.50 m. The full Nihti ride finished without a release.
