# Road movement planning

The controller plans ten times per simulated second. A driver
can inspect a bend beyond the distance they can reserve. This distinction
matters when a lane doubles back over itself or two turns use the same
piece of road in opposite directions.

## How a movement gets space

Each driver samples their route before anyone moves. The request records
where they would first meet another body, a protected tram approach or a
stopped queue. The crossing test follows the whole road footprint until
it has three clear samples beyond the track. A bus must have room for
its rear. On a continuous shared street the controller checks a bounded
section of the lane and repeats the check as traffic advances.

The controller visits each neighbouring pair once, with the lower ID first.
It looks 36 m along each route even if a tram temporarily blocks one
of them. If neither path meets the other's current footprint, the two
drivers can use ordinary priority. Otherwise the controller tests
combinations of distances along the two paths. For example, cell
`(4, 2)` places the drivers four and two metres along their respective
routes. Overlapping bodies with a 45 cm approach margin exclude a cell.

Starting at the far edges of the grid, a clear cell can reach an exit
if either driver can advance one metre to another cell with an exit.
The driver also needs the same 2 m stopping buffer as in the actual
speed calculation. A manoeuvre that requires rolling forward into this
buffer can look possible on paper and still leave both drivers braking.
There is one more condition in the two metres before a track. A single
step into a crossing needs a clear path to its far side while the other
driver stays put. The scan records the next collision in each row and
column to check this without rescanning the path. This catches a stopped
car blocking the bus's turn while the bus approaches the car's exit.

An entirely clear row also identifies a place where one driver can
stand while the other takes the whole turn. A clear column does the
same for the other driver. When each car blocks the other's path,
a driver outside the crossing waits while one on the rails can move
towards such a gap.

A reachable first metre can be enough to open the other turn. If both
drivers would brake to a stop because their second cell has no exit,
one may take the first step in priority order. The second cell must
also be physically clear for that driver. A body within the 2 m buffer
or a blocked crossing still prevents entry. The controller checks again
before each tick of motion.

The planner stores one row of this grid. Two stopped drivers reuse
the geometric result until one moves. The controller checks the tram
and every other driver again on each tick.

A closed queue needs a separate capacity check. At network creation the
controller searches from each split for a short directed return. It groups
the shortest available loop under 72 m, twice the local planning distance.
A road belongs to at most one such loop. Before admitting more drivers,
the controller accounts for the length of each circulating vehicle, its
2 m stopping buffer and the 45 cm approach margin. It keeps 36 m available
for the next crossing where space permits. The entrance stop leaves
space for the entrant's nose and 6 m for half the length of a bus.
An empty loop can always admit one driver. Drivers request space at
braking distance or before they commit to a track crossing. A moving
driver keeps their slot while the approach remains open. Otherwise two
drivers can repeatedly take priority from each other as they accelerate
and brake. Once the driver's nose passes the entrance stop, they count
as an occupant until they leave the loop.

A driver braking behind a stopped vehicle checks where the queue
would end. If it would cover a crossing exit, the driver stops before
that path. This keeps the far side available even when a passing tram
temporarily prevents the crossing movement. The stop shortens the
grant while the planner still inspects the full crossing exit.
The driver checks the next track stop line too. When it would block
a neighbouring crossing, the driver waits before that crossing so its
queue can drain first.

A bus can cross the front of a queue and turn back across its tail.
The rear car may reach the turn while the front car is still braking.
If the front car is braking for that bus, the rear car checks where
it would stop behind the front car and leaves the turn open. Braking
for a different vehicle does not give the bus this priority.

A driver already taking a turn has priority while the rear clears.
Among other drivers, the longer wait wins, followed by track occupancy,
speed and stable ID. For each request in that order, the planner follows
the queue of blockers and grants space from the front back. Each driver
gets one visit per tick. This lets a rider cross in front of a bus when
the rider blocks a second bus that the first must pass.

The grant protects the path up to the driver's stop. A bend can swing
the rear into another approach as the queue starts moving. For the next
half vehicle length, the planner also protects the part of the body
behind the stop. This leaves the road ahead free for the queue to drain.
A final check of the actual steering and body position can stop
a granted movement. No waiting time can cancel the physical constraint.

Even a slowly approaching tram reserves its full sweep against oncoming
traffic in a parallel lane. Otherwise a bus can enter the swing of the
departing tram's tail before the tram has built up speed. A tram with
demand retains its approach while an existing queue drains.
The driver directly blocking it and those further ahead in the queue
can use the exit beyond the tram's stop limit. The current articulated body
remains protected. A parked tram releases its departure claim. A tram
serving passengers still protects an opposing turn during the door cycle.
If the tram already occupies a turn, stopping there can trap the queue
it needs to pass. When the full tram can clear the turn and still stop
10 m before contact with the opposing car, it can finish crossing.
See [street traffic](traffic.md) for the crossing fixtures.

A distant driver coasts between fixed steps of the local traffic model.
Before entering the active fleet on a track, that driver makes a movement
request against the nearby queue and trams. The same check applies when
placing the initial city fleet. A driver crossing the rails needs a clear
exit for the rear of the vehicle. A parallel lane can share the track for
an entire block, so a driver there only needs room to start moving. If a
stopped tram blocks a turn, the driver keeps their place in the incoming
queue until the turn opens.

## Tram clearance on curves

The road controller follows the assigned tram's section poses. It samples
every half metre along the rail and extends each sampled section by
25 cm at both ends. A parked tram or a driver clearing the approach uses the exact
current body with 13 cm clearance. The X54 keeps its 1.35 m half-width
including side allowance. An unknown fleet keeps both the long articulated
body and the straight envelope. The journey checks test each frame against
the assigned sections independently of the sweep cache.

After building, run `node --test tests/curve-clearance.test.mjs`. The
fixtures sample the bends near H0822 and H0658. On the prepared city the
through lane at H0658 cleared the X34 by 0.69 m, while the tighter turn
overlapped the cab by 0.24 m. At H0822 a car cleared the Valmet by 2.87 m
but overlapped the old straight envelope by 0.53 m. These are separating
axis measurements from the two stationary replays.

## Reading a replay

`traffic.inspect(focus, radius)` reports the latest fixed-step position,
heading, speed, wait, current road and blocker. A blocker can limit speed
well before the driver stops. The reason distinguishes a body, a rail
sweep, an opposing tram, an exit constraint, loop capacity and another
driver's grant.

`committed` records a live movement reservation. `grant` gives the planned
clear distance in metres before movement, including the stopping buffer
deduction.

`traffic.profile()` returns counts since `begin()`. Each nearby pair
needs at most 37 by 37 distance combinations. The counters distinguish
all pairs, cached pairs and pairs that required a grid. `cells` counts
grid cells visited and `peakCells` is the maximum across one tick.
Dense local queues still cost more than sparse traffic. The bound is
per pair, with the number of neighbours set by the active street grid.

## Shared-track turns

When a driver on shared track stops for an opposing tram, another car
can block the turn the first driver needs once the tram passes. In
[#401](https://github.com/emiliarepo/ratikka/pull/401), the controller
reserves the first overlap with the stopped driver's path on the rails.
Check that the turn stays clear during the wait and both cars can leave
afterwards. Keep the grade-separated control in the same test.

Use the [traffic protocol checks](../.agents/skills/verify-traffic-protocol/SKILL.md)
for the bounded fixtures. On a prepared city, repeat the [Line 9 rides](line-9-review.md)
and inspect `stalledLoop` in the [traffic sweep](flow-sweep.md) independently
of passenger arrival.

## Replaying the failures

Build the client and tooling, then run the focused road tests.

```sh
npm run build
node --test --test-concurrency=1 tests/road-clearance.test.mjs tests/traffic-parity.test.mjs
```

With the prepared city, these two bookings reproduced both failures
before the rewrite. Keep the 30-second alarm enabled for a normal run.
Use `--no-recovery` only to observe a longer wait. Clearance still applies.

```sh
node qa/flow_sweep.mjs --hz=15 --case=1-1,4,07:07,0,1 --case=9-1,5,11:17,0,26
```

On the Friday departure, two consecutive cars on a folded lane each
needed the other to leave first. On Saturday the tram stopped at 2,770 m
behind another mutual refusal. Test both a moving leader and a temporary
obstruction. An early grant can close the opposing driver's exit even
when neither body touches at the time of the decision.

Inspect the road loop audit as well as the tram's arrival. During
development a complete Saturday ride passed the original blockage but
left a circular queue at a later crossing. A subsequent run found a bus
and car waiting across two adjacent stop lines. The tests include
translated and rotated junctions, changes in approach distance, input
permutations, two tracks and a loop with a waiting tram. The opposing
U-turns also start on both sides of a sample boundary. Before the
passing-gap check, changing one start by centimetres could turn a
successful traversal into a permanent queue.

Repeat the line 5 walk, board and door exchanges with the original
stall checks at 15 and 60 Hz.

```sh
for hz in 15 60; do
  nice -n 10 node qa/flow_sweep.mjs --hz="$hz" --case=5-0,0,11:13,0,4,board --case=5-1,0,11:16,0,3,board
done
```

On the outbound trip a car entered the space needed by a turning bus's
rear while the bus followed a queue. In the other direction, a short
loop had room for one more car. Two approaches repeatedly exchanged
that slot before either reached the loop. The focused tests vary
vehicle size, speed, approach distance and arrival order. Check that
both approaches clear and only one entrant uses the last available slot.

### Opposing traffic at rejoin

On Monday 9-1 at 60 Hz, a bus rejoined beside an approaching car on
way 122869890. Both had room to start. Neither could pass the other
once the bus turned. The two drivers stopped each other by 41,822 s.

Check the same pair with the [portable bend test](../tooling/tests/turning-room.test.mts).
It moves the car 10 cm each way and checks immediate entry when the car
starts 15 m farther back. For the city replay, run
`node qa/flow_sweep.mjs --case=9-1,0,11:14,0,21,board --hz=60`.
In the local trace the pair planner rejected the placement at 41,813.98 s.
The bus rejoined at the same position at 41,815.98 s, after the car
passed. Check later queues separately.

## Local evidence

The controller at `4f0e159` ran on the city identified by the
[1.3.0 checksums](traffic.md#local-130-replay) with recovery disabled.
At 15 Hz the Saturday booking visited all 27 calls in 39,982 frames, with 446,726
road observations. The longest duty hold was 6.67 s. The controlled tram
had no road wait and the road audit detected no 45 s loop. At 60 Hz
the same booking reached all 27 calls in 159,917 frames with 1,786,248
observations, a 6.77 s peak hold, no road wait and no stalled loop.

A diagnostic copy of the replay recorded work on a shared M1 Max under
Node 20.18.0. CPU time includes the host, validation and logging. This
does not measure browser or GPU frame times.

| Full Saturday 9-1 | 15 Hz | 60 Hz |
| --- | ---: | ---: |
| Fixed road ticks | 26,654 | 26,652 |
| Movement requests | 696,078 | 695,675 |
| Nearby pairs | 738,306 | 738,780 |
| Cached pairs | 200,180 | 200,163 |
| Grids | 323,508 | 321,170 |
| Grid cells | 442,882,452 | 439,681,730 |
| Peak cells per tick | 188,922 | 191,660 |
| Process CPU seconds | 220.17 | 291.78 |

On the same controller, six first-leg bookings also passed at 15 and
60 Hz without recovery. Use the case values below with `--case=`.
The two extra bookings on line 12 exercise shifts outside the original
failure set. Times in this table are seconds.

| Case | Peak hold, 15 Hz | Peak hold, 60 Hz | Road wait, 15 Hz | Road wait, 60 Hz |
| --- | ---: | ---: | ---: | ---: |
| `1-1,4,07:07,0,1` | 0.53 | 0.40 | 0.47 | 0.40 |
| `1-1,0,07:30,0,1` | 0.53 | 0.40 | 0.47 | 0.40 |
| `6-1,0,17:32,0,1` | 40.27 | 40.37 | 0.80 | 0.80 |
| `3-1,0,17:32,0,1` | 0 | 0 | 0 | 0 |
| `12-0,0,09:13,0,1` | 0 | 0 | 0 | 0 |
| `12-1,3,14:41,0,1` | 0 | 0 | 0 | 0 |

The long Arabianranta hold remains. These replays cannot establish
network-wide liveness. The planner observes a finite distance, and its
pairwise exit checks cannot prove a solution for a larger group. A road
system with several overlapping loops can also exceed the capacity
model, which groups disjoint short loops within each mode.

### Paired CPU measurement

Three pairs of fresh Node processes ran the Nihti first leg
`--case=13-0,0,17:32,0,1 --hz=15 --no-recovery`. Each process used the
same host and city. The baseline used the traffic code immediately
after the opposing-turn precheck, before the movement planner. The
middle pair reversed the order. The table gives process CPU seconds
for each replay loop, including validation and tile reads.

| Controller | Pair 1 | Pair 2 | Pair 3 | Median |
| --- | ---: | ---: | ---: | ---: |
| Baseline | 4.317 | 4.395 | 4.301 | 4.317 |
| Movement planner | 4.731 | 4.873 | 4.546 | 4.731 |

The median rose by 9.6% on this leg. Both versions passed all three
runs with 1,455 frames each and no duty hold. Different movement
decisions produced 6,439 observations per baseline run and 6,447
per planner run. The planner visited at most 6,845 cells in one tick
here. The peak on Saturday 9 was much higher. This short comparison
does not estimate the cost of the busiest intersections.

### Parked vehicles

An unattended cab has no departure request or startup sweep. The parked
vehicle reserves its articulated body at rest with the same 13 cm
clearance during planning and motion. At both 15 and 60 Hz a car with
a 14 cm parallel gap can now pass, and a crossing just beyond the nose
also clears. Narrower controls still stop. A single road user delayed by
a static object can have no dependency cycle at all. The cycle monitor
alone cannot verify this behaviour.

### Walk-up boarding and crossing exits

These local runs used the road planner at `2d81fdf` on top of `0dfd606`.
The SHA-256 prefixes of the prepared city's `traffic.rc`, `network.rc`
and `timetable.rc` were `84d6a62082b8`, `c4fbdb17cef8` and `221cf918a4d1`.
Run the cases below as in the line 5 commands above.
Walking to board changes the departure phase enough to change which
vehicles meet on the approach.

| Case | Hz | Stops served | Frames | Road observations | Peak hold |
| --- | ---: | ---: | ---: | ---: | ---: |
| `5-0,0,11:13,0,16,board` | 15 | 17 | 23,868 | 349,587 | 0 s |
| `5-0,0,11:13,0,4,board` | 60 | 5 | 23,629 | 306,205 | 0 s |
| `5-1,0,11:16,0,17,board` | 15 | 18 | 25,346 | 353,619 | 0 s |
| `5-1,0,11:16,0,17,board` | 60 | 18 | 101,381 | 1,397,930 | 0 s |

All four runs passed the road loop audit. On the outbound replay an
earlier revision let a queue waiting at the next track block the exit
from the first one. A different tram on line 4 then waited for 30 s
even though the passenger had no road wait. On the return trip a
crossing exit extended past the planner's first 16 m of samples.
Stopping the search there while a tram passed let a third driver queue
across the far side.

The first legs of `12-0,0,09:13,0,1` and `12-1,3,14:41,0,1` passed
with zero holds at both rates. The Friday `1-1,4,07:07,0,1` control
had a peak hold of 0.4 s at each rate. The six-stop walk-up case
`7-1,0,11:13,0,5,board` had no road wait and rail waits of 2.40 s
and 2.38 s at 15 and 60 Hz. Both directions passed
`node qa/service_acceptance.mjs web/city 5T --transfer`. At H0409
the transfer from 5T to 4 took 174.53 s and 174.50 s respectively.

A full outbound 60 Hz run on the earlier `4389009` failed the
visibility check near the bridge approach at (637, 211). The sampled
street surface fell more than a metre below the road lane. The shorter
outbound case ends before this point. It cannot certify the full trip.

At `2d81fdf` the rejoin check requires room to start moving. That
check alone cannot establish that the driver can clear the first track
when a second parked tram blocks the route farther ahead.

The follow-up uses the crossing exit check at initial placement and
when a distant car returns. In the 9.3 m test, a car used to stop
across the first track for over 80 seconds behind a parked tram. The
through tram now passes before the parked tram leaves. The car then
crosses too. The test covers gaps of 9.3, 9.6 and 32 m at both rates,
including the small fleet that skips distance culling.

### CPU cost of the crossing changes

Five pairs of fresh Node 20.18.0 processes repeated the Nihti first leg
with `nice -n 10 node qa/flow_sweep.mjs --case=13-0,0,17:32,0,1 --hz=15`.
The host and city were identical. Only the two traffic modules changed.
The baseline ran first in odd pairs and second in even pairs. Values
are process CPU seconds for the replay loop, including validation and
tile reads on a shared Apple M1 Max.

| Planner | Pair 1 | Pair 2 | Pair 3 | Pair 4 | Pair 5 | Median |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `0dfd606` | 5.444 | 6.267 | 6.660 | 6.184 | 6.588 | 6.267 |
| `2d81fdf` | 5.343 | 5.614 | 6.521 | 5.922 | 6.043 | 5.922 |

All ten runs passed in 1,455 frames each without a duty hold. The
baseline saw 7,436 road observations per run and the revised planner
saw 7,437. The median fell by 5.5% on this leg. The ranges overlap and
the host was busy. The result gives no estimate of the cost at a crowded
junction or of rendering performance.

## Expanded city checks

The 1.4 rehearsal paired `dbc89de` with the rebuilt 3,632-tile city and its [bridge correction](road-joins.md). The passenger rides used all road actors, the normal 30-second alarm and the physical clearance limit. Each journey served all 34 calls, including a change to the paired platform at the far end. The longest wait was 1.14 seconds or less. In the previous controller the return trip could creep through a stationary bus beyond Viikin tiedepuisto.

| Line 15 from | Hz | Frames | Road observations | Stall alarms |
| --- | ---: | ---: | ---: | ---: |
| Itäkeskus | 15 | 54,191 | 317,760 | 0 |
| Itäkeskus | 60 | 216,761 | 1,274,763 | 0 |
| Keilaniemi | 15 | 53,294 | 307,115 | 0 |
| Keilaniemi | 60 | 213,172 | 1,205,704 | 0 |

Two first-leg checks covered every direction, including weekend services, with 441,225 road observations at 15 Hz and 1,765,495 at 60 Hz. The longest hold was 13.77 seconds while waiting for a tram. The line 5 walk-up check served all 17 outbound calls at both rates without a lost road actor or a road wait. The Saturday 11:17 line 9 return served all 27 calls at 15 Hz, with a six-second peak hold. Retest individual lines across service days before changing their labels. These samples do not establish that every queue clears.

```sh
for hz in 15 60; do
  node qa/road-ride.mjs web/city 15-0 "$hz" --time=10:50 --full
  node qa/road-ride.mjs web/city 15-1 "$hz" --time=11:05 --full
  node qa/flow_sweep.mjs --case=5-0,0,11:13,0,16,board --hz="$hz"
done
node qa/flow_sweep.mjs --case=9-1,5,11:17,0,26,board --hz=15
node qa/road-ride.mjs web/city all 15 --first-leg --time=07:30
node qa/road-ride.mjs web/city all 60 --first-leg --time=17:32
```

## Braking queue replay

The Saturday 11:13 outbound ride on line 9 served all 27 stops even
when a bus and two cars remained stuck after the tram passed them.
The local replay now completes without a stalled road loop at 15 and
60 Hz. Both first legs on line 12 had zero road and rail waits at both
rates. The portable test in `queue-exit.test.mts` repeats the turn
with and without a through car that briefly slows the bus.

```sh
for hz in 15 60; do
  node qa/flow_sweep.mjs --case=9-0,5,11:13,0,26,board --hz="$hz"
  node qa/flow_sweep.mjs --case=12-0,0,09:13,0,1 --case=12-1,3,14:41,0,1 --hz="$hz"
done
```
