# Traffic across the region

All cars, buses and lorries follow one network in `src/life/traffic/flow/`. They keep their
identity and their lane plan when they turn onto a tram street. [Cyclists](traffic.md) follow
their own paths. Each controller sees the bodies on the other paths and gives trams room to pass.

## Where the roads come from

The traffic compiler packs every road that cars may use into `traffic.rc`, under `ways`. It takes
directions, lanes, speed limits, bridges and roundabouts from the source map, and keeps the exact
points where roads meet. Lines that cross without such a point pass above or below each other. Lanes only for buses or for turning do not count. Daily volumes are the
medians described below, or estimates by class. The region has 42,110 roads, which add 0.78 MB.

Each row is `[rank, flags, forward lanes, back lanes, km/h, vehicles a day, x, z, dx, dz, …]`, in
decimetres. Phones and Light draw fewer cars over a shorter distance. `extract.py` writes the facts and `packRoads`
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

The tunnel bit follows the covered part of a road through a join. The net adds
the extra sections at the end so existing road numbers still seed the same trips.
Drivers keep their lanes underground. They reappear at the far portal, without
using the paving or reserving the tracks on the street above.

The step that makes `modes` keeps only lanes that lead round in a loop. It refuses about 2 km of bus
lanes for their surface, and that cuts off 27 km more. `ways` and `access` have no such rule.

`kerbs` holds the lines of the tram tracks that a kerb or a strip keeps apart from cars, so that no
lane is laid over them. [Track evidence](track-evidence.md#cars-on-and-beside-the-track) lists three corrections.

These four keys can be made again for a finished city in about a minute. `modes` stays as it is:

```sh
.venv/bin/python compiler/sources/traffic/extract.py web
node compiler/sources/traffic/roads.mjs web
```

The result is `.local/traffic/traffic.rc`. After a ground change, run
`node compiler/sources/traffic/compile.mjs web` instead of the second command. It surveys
cycle circuits on the new tiles. Only `modes.cycle` is needed. The game routes cars and buses
over the regional ways. Both the compiler and the city packer reject missing or empty cycle
circuits.

The game needs the packed roads. The worker builds one network from the same rows on every
device. Ship this client together with the city containing the access rules and kerbs.

## How it moves

- Lanes and turns are links with evenly spaced samples. Cars are rows in flat arrays, moved ten
  times a second by the intelligent driver model in `kernel.ts` and drawn between ticks.
- Across a junction wider than 30 m, the turn follows the street between its lane ends.
  Keep the original grade at tunnel mouths and when the tiles are missing, the way is blocked,
  or the surface differs by over 1.2 m. The grade check allows 16% plus 10 cm per sample.
- The clock decides every departure, so a time has the same traffic after Continue or a jump, and
  the result is the same at 15 and 60 Hz. Side streets stagger departures by lane so roads with the
  same estimated volume do not all empty at once. Near tram lines, car lanes without rails or
  a measured count use local estimates. Two-way residential streets get one departure per
  150 m of travel at free speed below 36 km/h, or 120 m at higher speeds. One-way residential
  streets get one per 100 m. Slow main roads get 40% of the usual estimate. Other local lanes
  get at least one per 100 m before the lane caps of 300 and 560 departures per hour. These
  are tuning values for visual density. Local demand follows the tram streets' day curve,
  with a floor of one sixth at night and full strength from a 5% share of weekday traffic. Counted roads follow the full hourly profile.
  A one-way main street with at least two lanes takes the full class estimate
  unless a return carriageway runs within 35 m of its midpoint. That span
  allows for tram tracks and platforms. The estimate follows the only way in
  back to the last choice of approaches with the same lane capacity.
  Divided roads keep half the total on each carriageway. Named road counts
  and single-lane estimates are unchanged. On a
  counted arterial the peak caps are 700 departures per hour for a single
  lane or 1,000 per lane on a wider carriageway. An undivided arterial with one lane
  each way that continues into another arterial allows one departure every 2.5 seconds
  at peak (1,440 per hour). Each driver still needs space to enter.
  On start and after a jump the
  initial spacing uses 68% of posted speed on these roads to allow for signals.
- Cars enter and leave beyond the view: 900 m on fast roads, 330 m on streets at High, less at
  lower settings. When somebody has waited over 40 seconds, fewer drivers set off towards that queue. An ordinary wait
  for a gap keeps nobody away.
  Six passes spread this reduction back along the approaches. Waiting on one road
  does not cut off departures on unconnected roads. Unmeasured side streets near tram
  lines can start local trips beyond view even when all their approaches are loaded.
- A car that is due to drive in waits up to 20 seconds for a gap. It used to be dropped, and so was every car from a side
  street beyond a main street that is loaded farther out than its side streets. Only half of the counted cars came. Now these
  start over 110 m away, behind buildings that hide them from the player. None joins a main street that already
  holds what its count asks for. A car that waits counts twice there, so a street with a queue gets fewer.
  On 16 rides near Kaisaniemenkatu at noon and 16:30 the [forward cone](#cars-ahead-of-the-driver)
  held 3.0 motor vehicles on average. The model predicted 3.3.
- A street that trams drive along is never bare by day. Whatever its class or count says, each of its lanes beside the
  tracks asks for a car every 40 m on High, or every 45 m where the map calls it residential, such as Hämeentie. The
  turns into it ask for the same number on the lanes clear of the rails, or the cars would leave at the first corner.
  Counting the lanes on the rails too made a queue on Kaisaniemenkatu that held a tram for 81 s. At night a twelfth is left.
- When such a street is short of cars, side streets up to two junctions away give it some, up to 450 an hour each. With 900 a block beside line 9 filled up and locked. These
  cars start at least 110 m away, where houses hide them from the tram and from 35 m to every side of it. A side street
  with four cars waiting gives no more, nor does one within about 250 m of a driver who has waited for 60 s, or the cars
  lock around a block. A limit of 25 s counted ordinary red lights, and kept Hämeentie at 300 cars an hour instead of 790. Cars from 330 m away alone did not fill the street: most had turned off before
  the tram came, and asking for more only made queues.
- Room beyond a track ends at the next track on that lane while somebody ahead still turns in, as they may have to stop before
  it. Measured to the end of the lane, a second car stopped on the first track, and the tram, that car and the one before it
  waited for each other for 781 s.
- [`kerb.ts`](../src/life/traffic/flow/kerb.ts) brings the surveyed parking bays to life in the whole region. Nobody stands anywhere
  else, so tracks, pavements, crossings and cycle lanes stay free, and a street without bays, such as Kaisaniemenkatu, has none.
  From 7 to 18 a van within 18 m of a shop can have its hazard lights on, at most one to 90 m. A taxi can wait with its driver.
  Each car leaves once in 25 minutes by day and once in 100 at night, if it gets out in one go past whoever is parked ahead. The driver signals for
  six seconds and then waits until nobody on the road would have to brake, with 90 m of free track behind for a tram.
  A car keeps the body, paint and place it had while parked, so nothing changes in view.
- Where drivers turn follows the counts. Habits alone sent 2 % of them off a busy street into Kaisaniemenkatu, where
  the model asks for a quarter. `balance` scales the turns of each junction until every street gives and gets its share.
  Roundabouts are left out. Few drivers turn into a street that is jammed. A main street that is short of cars draws up to three times as many, one with a queue fewer.
- A ride starts with the cars that the counts ask for on main streets, also where the blocks are short. Measure a
  street from a moving tram: one that is parked in the only lane keeps the street ahead of it empty.
- A driver who waits 20 seconds for a road that is not loaded, or holds up a tram, asks for that
  road. If it is too far away, they leave there, out of sight, instead of holding up everyone
  behind them.
- A lane keeps to the middle of its paving. Sections that run straight on share one cross-section
  where they meet, so nobody swerves or brakes at a point that only the map knows. Motorways, and
  roads that part or join at a small angle, keep to the line of the map. The lanes of a roundabout
  follow the edge of its island, since the arms widen the other side.
- Junctions grant one movement at a time across each conflict, main roads first. The stop line lies
  before the point where two paths first touch. After 12 to 31 seconds, longer the larger the main
  road, a side road takes its turn, and traffic on the main road that is still far enough away stops
  for it. Whoever wins a busy junction brings along those behind for up to eight seconds, as a green
  light would. A through movement on a counted arterial gets up to sixteen seconds off the rails.
  Where both approach and exit are clear of tracks, traffic continuing along a counted arterial
  can get the same sixteen seconds across a tram crossing. Every car still checks for a gap between trams
  and space beyond the tracks.
- Where several through lanes widen, the inside lane also feeds the new lanes. Where two lanes
  of the same arterial converge on one, the drivers take turns. Crossing traffic still needs a grant.
  With equal priority and equal waits, stopped drivers compare the distance
  from each nose to its own stop line, rounded to the nearest centimetre.
  This gives the same answer when braking leaves two cars a fraction of a
  millimetre apart. Ties go to the earlier slot.
  Before waiting at a full exit, follow the queue through its next turns.
  If the whole queue has stopped and nobody can leave, try a different exit
  and check the whole crossing again, including every tram and the space to
  stop beyond the rails. Recheck the route that was granted as the driver
  moves, so the first step forward never sends them back to the full exit.
  A driver with a grant goes before a stopped queue without one outside the merge.
  A stopped driver on the approach can have their nose at the merge but no
  permission to enter. If their exit is blocked and the other driver holds the
  turn out of the shared lane, the holder goes first. A moving car or one
  already in the turn still counts when judging braking distance.
  When the grant holder stops at the merge, cross traffic waiting for that
  grant cannot take priority over a driver who can clear the merge.
  A driver also gives up priority when a cyclist blocks the turn while
  waiting for a car at the head of a conflicting approach.
  Nobody lets a driver go first who stands there for a cyclist, or who can only leave
  after them. That second driver can wait at another junction, behind whole queues, so
  the last refusal of each stopped driver is followed from one to the next.
  The first driver of a queue that holds up a tram goes before others, also where the
  lane crosses the tracks long before the junction.
- A grant to enter a turn and a reservation for a later turn on the same crossing both
  give the driver priority. Junctions, roundabouts, rail crossings and queues behind a
  cyclist check the driver on the approach, in the turn and still clearing the exit.
  The zipper compares the two drivers’ grants before deciding who can still brake.
  A request for a gap gives no grant. Room beyond the turn and time before a tram
  arrives remain separate conditions.
- Before a turn, drivers check whether an oncoming cyclist can reach it while accelerating
  at 1.1 m/s² up to 4 m/s. A rider waiting for another vehicle has to let it pass first.
  If that driver has stopped for the rider, the rider can finish crossing the front
  of the vehicle with the same five centimetres of clearance as along its side.
- **Reservation order.** A driver asks for the first crossing on the approach
  before the junction. The permit includes every turn needed to reach the first
  place clear of the tracks. A separate grant beyond it can follow once the
  driver can no longer stop before the crossing. Braking can make that crossing
  a decision again. Return the later grant and its plan together before checking
  the earlier crossing again. If an exit goes out of range, give back the
  approach grant before reusing the turn number. Drivers already in the
  junction keep priority until the rear clears.
- A driver can reserve a turn behind a queue only while the driver ahead
  can leave. If the driver ahead loses the way out, a follower still able
  to stop returns the turn, even at a junction without tracks. Only return
  the crossing permit that starts at that turn. An earlier permit can
  still protect the rear.
- The permit follows the chosen turn. A driver changing course gives up
  the old turn and all unused exits at once. The new route must have room
  beyond the rails and time before the next tram. Keep protection for any
  crossing still under the vehicle.
- Measure room beyond a crossing up to the rear of the nearest vehicle
  ahead. While turning in, check both the turn and the receiving lane.
  Once in the lane, only the queue ahead matters.
- When a tram is catching up to a driver blocked at a junction on shared track, the driver
  tries another legal turn after three seconds. The turn still needs a free exit and permission
  to cross the tracks.
- A road whose queue reaches back to the junction before it goes before its equals.
- Between one-way roads no driver takes a hairpin turn, and nobody goes straight back to the road
  they came from while there is another way.
- Fewer drivers set out for a queue whose first cars have waited over 40 seconds. The roads that
  lead there pass this on.
- Paths of one-way roads that join take turns by their distance to the join. Every second of waiting counts as five
  metres, so a steady stream cannot hold the other path. A car too close to stop goes first.
  So does whoever stands right in front of such a car, or the three would wait for each other for good.
- Nobody enters a road without space for themselves and everyone already on the way there, behind the
  first car that stands on it.
- A request to cross several short blocks can run back to its starting lane.
  Count that lane from the beginning. If a queue blocks the far end of
  the requested path, follow the last driver there until the next check,
  even when the first block is empty.
- In a roundabout, cars follow each other round and leave after one lap at most. A car enters only
  when there is still room for one more after it, or the circle would lock up.

## Cars on tram tracks

The game and `qa/one_ride.mjs` use the same street controller, including cyclists. The replay
follows scheduled trams and checks the boxes of each tram section against both halves of a lorry.

Every lane and turn knows where it lies on tracks, for cars and for long vehicles. Such a zone runs along
a track in the direction of the trams, or it is a crossing. Where a lane leaves too little room beside the
opposite track, it moves towards its own. The clearance check includes the swing of
a tram section at both ends of each track segment, even across a search cell boundary.

- Before a zone a driver needs a permit, which holds all zones up to the first place off the tracks where the
  whole vehicle can stand. The driver counts the gap they leave at rest and the distance from the stop
  line to the junction. They must be clear before the next tram could arrive.
- Drivers may follow the trams along a track, but only with room for everyone on it at the first place beyond.
  Whoever drives there already needs the way to the next junction at a time.
- A tram waits only for somebody who leaves its track and comes back onto it, and only if it need not brake hard.
  A tram in front of a driver never waits for them.
- A driver can cross ahead of a timetable tram that must still wait at a stop. Its earliest
  arrival beyond that stop includes the wait until departure. A player can set off early, so
  drivers leave room for that even with the doors open.
- Trams count from as far away as they could matter, section by section.
- Drivers keep clear of the nose of a tram up to 12 m past a bend, where it still swings out.
- Nobody drives into a short stretch between two junctions if the queue ahead will fill it once it stops.
- The driver in front goes first, also when the one behind has already reserved the turn.
- A scheduled tram comes no sooner than the speed signs and bends of its track allow, so nobody waits for one that
  is still winding round a terminal loop. Its braking room at its speed there stays free. A tram that is early
  for its next stop drives slowly, and drivers know from its driving plan when it will pass. That holds for the tram the player rides in too. Only one that a player drives may be faster.
- A driver takes only the bends slowly and the street between them at its own speed, so a long way out does not
  count as a slow one.
- **The queue in front of a tram goes first.** Twenty seconds before the tram arrives, the first driver on its track gets
  priority at the junction, and so does everyone whose cars fill the way out. A driver who stays in front of the
  tram for others to cross further on may leave as soon as those will be off the tracks before the tram can come.
  - They may need several short roads free at once and are refused for one of them at a time. The others keep all of
    them free for three seconds after each refusal.
  - If another tram drives past in front of them, the others leave them the gap behind it.
  - They need no place to stand off the tracks: they may drive on along them as far as the next junction.
  - After six seconds they, and whoever else stands on tracks, take whichever exit beyond the tracks has room, also past a short street, instead of waiting for the one they wanted.
  - While a queue stands on the tracks, no car drives in from beyond view within the 250 m blocks around it.

For comparisons, both `qa/wait_circles.mjs` and `qa/one_ride.mjs` sample stopped trams with closed doors
and a road blocker once a second. The first count covers the ridden tram up to arrival. The second covers
all trams within 330 m, including the ridden tram and the time after arrival. A nearby blocker can still
be some distance ahead. These counts alone do not show what caused a delay.

## An order for drivers and cyclists

Before granting a crossing, check that everyone can still leave in
some order. Include a cyclist who is returning to view, a driver who
is turning, and anyone waiting for either of them. A stopped car can
still block the way out with its nose. A rider can still reach a second
bend while the driver brakes at the first one.

1. Compare both paths through the first place beyond the conflict where
   the whole vehicle can stop. Count the ground already occupied and the
   distance each will travel before it can stop. A rider who has stopped
   still needs a way past the front of the car. A driver already on the
   rails needs the exit until the rear is clear.
2. Before either advances, try the new stopping place. Follow each
   dependency, including a rider waiting for another rider and a driver
   waiting for room in the next lane. Remove everyone with a clear way
   out, then everyone who waited only for them. The tram goes first up
   to the first vehicle already on its track. Use the same test
   (`stranded`) when a rider joins the street. Follow the connected
   queue to a clear exit or a repeated vehicle, with no limit on its
   length. A missing exit at the edge counts as blocked until loaded.
   Traffic behind the group cannot take a place it already occupies.
3. If the move would leave a circle, wait before it takes away the last
   way out. Give up any unused turns that would block whoever can still
   leave. Keep protection under a vehicle until it clears. A change of
   turn cancels the old request and its unused reservations together.
   The new route has to pass the same checks.

A tram never asks permission. A vehicle already on the track gets the
way out first. Every other refusal must name the body, reservation or
missing exit that keeps the move unsafe. Recheck as those change.
Among eligible conflicting requests keep the oldest first. With a clear
downstream exit and a finite group, someone can always move and each
completion shortens the queue. This does not promise a time bound for a
closed exit or an uninterrupted stream of trams.

On 31 December 2026 this was compared on 140 rides: 14 tram lines both
ways at 07:30, 08:00, 12:00, 16:30 and 17:15. Every ride arrived, no road
user touched a tram and none arrived later. Circles of 20 s or more went from six to
none, and the longest hold of a nearby tram from 105 s to 30 s.

## Cyclists

Cyclists use the compiled cycle paths in `modes.cycle`. They plan locally even when fewer than
320 of them ride across the entire map. At a fork they look up to 144 m along streets with only one exit and
take another way if the route would force them onto shared track. A
crossing or a track on another level leaves the straight route open. Drivers look 2.5 seconds along the bicycle route for a turn across their lane, allowing a reaction interval to see the turn and another to brake.
Before starting a turn, drivers check both ends and the first two segments of the
exit lane for riders coming either way, including those alongside the car. The prediction covers the time to clear the
turn and two reaction intervals, up to ten seconds.
At the edge of the view, a rider returning towards a car or across its path
must leave room for both to stop. Drivers allow for riders accelerating from
a stop on bends, including bends between junctions.
Drivers follow the rear wheel when a cycle path merges with a lane.
A driver overtaking a cyclist leaves a metre between the two bodies, or half a metre
if the cyclist stands still. The player and simulated riders use the same gap.
After ten seconds holding up a queue, a stationary player moves to a free spot
beside the lane. A tram rings and brakes as it does for a pedestrian.
A rider waiting behind someone cannot set off through them. A tram waiting on
a queue lets the cyclist in front of it clear the crossing, even if the driver
who needs that space has reserved a conflicting turn.
A stopped tram also lets a cyclist pass if the queue in front of it waits for them, through any number of
cyclists and drivers in between. The tram could not move before that cyclist does. Other cyclists still wait for the tram.
The cyclist keeps that right for three seconds after the last driver stood still for them, since the queue creeps on as they make room.
At angled crossings, cyclists leave room for an approaching driver to brake.
If a driver stands there for a cyclist and blocks the cyclist's own way further on, the cyclist stops
before the turn that the driver needs. Halfway through it neither of them could go on.
A cyclist riding against the traffic may pass a standing vehicle whose queue waits for a cyclist with 10 cm less room
than usual. A lorry fills its lane so far that otherwise neither could go on.

A stopped bicycle shortens the space beyond the tracks. Count everyone
already granted entry before admitting one more car, including when
the crossing and the queue are on the same lane. Check every point of
the turn against the bicycle. The rear can sweep over a wheel between
two points where there was still clearance.

A cycle path can cross a lane twice between junctions. If a car already
blocks the second crossing or cannot brake before it, the rider waits
before the first one. Check the next 36 m along the paths. When the car
has already entered a longer turn, an approaching rider needs to see the
rest of that turn too. Follow a grant across short connecting lanes to
its last turn. For a single turn, the rider sees the grant as soon as
the driver can no longer stop before the line and give it back.

A driver stopped behind bicycles cannot claim priority over the riders
who must move first. Follow the queue to its head. Those riders still
check the car and its braking distance, including where their path
crosses the lane again. A driver turning alongside the bicycle can still
cross its path before both are going the same way. Once the rider is in
the lane, the driver has to wait for the bicycle to leave. Both still
check for the other vehicle and its braking distance. Leave room for the
front wheel even after coming to a stop. Time spent waiting never changes
the space needed by either body.

Follow the drivers yielding to one another as well as the queue of
bicycles. A driver cannot ask another to yield if the first driver
needs the second to move. The second driver still checks occupied
turns, the receiving lane, trams and people in the way.

Follow a stopped line of bicycles to its front. If the first rider needs
space under the car waiting for the last rider, the driver gives up the
unused turn and requests another legal exit. Changing course still
requires a clear receiving lane and permission to cross the tracks.

The street controller passes every active cyclist on a road surface to drivers
and the shapes of the motor vehicles back to cyclists. Trams use the shortest clearance from
those two groups and from any crossing already reserved.

## Drawing

The fleet draws every car, van, bus and lorry as instances of ten shapes in two levels, and one mesh
holds every lamp. Only snow ploughs and the snowed-in car have bodies in `src/life/people/vehicles.ts`.
`rolling.ts` decides who has a round body, how far the wheels rolled and where the front ones point.
A vehicle keeps its round body for 10% further than where it gets it. Phones and Light start them at 35 m.
Drivers signal from 30 m before a turn, but not where a road only bends or on the way into a roundabout.
Within 60 m vehicles have round bodies from `src/vehicles/cars/`, with see-through windows, turning
wheels and shadows. A lorry with a trailer is two of them. `hitch.ts`
puts its front axle, the pin and the trailer axles on the lane, so it bends in turns, and gives the
two bodies that other road users see.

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
node --test tests/region-traffic.test.mjs tests/one-network.test.mjs tests/*-protocol.test.mjs
node qa/flow_watch.mjs web/city
node qa/flow_watch.mjs web/city --grid=1800 --minutes=2 --shard=0/4
node qa/road-ride.mjs web/city 12-0 60 --full
node qa/one_ride.mjs web/city 12-0 12-1 --time=16:30
node qa/flow-bench.mjs [scalar.wasm simd.wasm]
```

Roads are looked over once a second, cars ten times. On a busy computer compare the instructions of
two builds instead of their times: `/usr/bin/time -l node --single-threaded` counts them on macOS.

`flow_watch` stands still in the evening rush and reports the longest waits, cars that overlap by
more than 0.1 m, jumps over 0.2 m and the time spent. Without a place it watches four busy spots for
seven minutes. With `--grid` it covers the whole region, one shard per process.


## Counting vehicles at the roadside

Run `node qa/passage_counts.mjs web/city A07` for Hesperian puisto or leave off the
site to measure all five. A05 is Runeberginkatu and B08 is Mäkelänkatu. Each run
starts with a fresh street network and a fixed observer for ten simulated minutes.
The clock starts at 08:00, 12:00 or 16:30 on a weekday. A car, van, lorry or bus
counts once when its centre crosses the line. Cross traffic, trams and bicycles
are excluded. The two directions are towards the centre and away from it.
Each passage changes the hourly estimate by six. The output also gives vehicles
in a 200 m by 44 m rectangle at the start, after ten seconds and on average.
This wider count includes side streets and stopped traffic.

[Helsinki's counts](sources.md) are an independent comparison. The simulator uses
daily road totals and class estimates with a common weekday profile. It does
not replay the city’s hourly observations. The daily estimate for Bulevardi gives
about 245, 188 and 272 vehicles per hour per direction with an even split and
the weekday profile. Hämeentie at Lintulahti became a public transport street
after the last available daily count. That figure cannot set a target for through traffic.

## Cars ahead of the driver

Run `python3 -m qa.cab_traffic STAGE OUT` or the [cab check](city-checks.md).
Each approach lasts 21 samples, a second apart. The first, middle and last
pictures are fixed by the game clock. The JSON lines give the tram position,
the count of passenger cars and the visible area and bounds of each motor
vehicle. Stopped cars in traffic count. Vehicles in parking bays do not.
Buses, vans and lorries have separate types in the samples.

The probe draws the opaque parts of the fleet with the cab camera. It keeps
pixels whose depth matches the street frame within 15 cm to allow for rounding
and different sample positions. Buildings, the dashboard, pillars and other
vehicles can hide all or part of a car. Transparent surfaces and on-screen
controls may still cover pixels. A car counts at 144 pixels of visible area
in a 1440 × 900 picture, equivalent to a 12 × 12 square. This is a working
threshold for spotting a car at a glance. Keep the areas so a different
threshold can be tried without another ride.

Count what the driver sees and not only how many cars are awake, and count at the strength the page uses (1.25). At
strength 1, which phones use, the gain looked larger than it is. On 2 January 2027 these were the vehicles in view within
95 m of the cab, over 13 departures from 15:30 to 17:40 and 21 seconds each, before and after the rule for tram streets:

| Street | Before | After | Seconds without any |
| --- | --- | --- | --- |
| Hämeentie | 1.1 | 2.5 | 24% → 1% |
| Mannerheimintie | 1.8 | 2.6 | 15% → 3% |
| Kaisaniemenkatu | 4.0 | 7.1 | 28% → 11% |
| Bulevardi | 0.3 | 1.1 | 73% → 16% |
| Kampintori | 3.1 | 8.0 | 8% → 2% |
| Telakkakatu | 2.3 | 4.4 | 21% → 6% |

Mannerheimintie has one lane for cars each way on most blocks, and its lights let through no more. Asking for a car every
30 m there brought 2.7 in view. The Kaisaniemenkatu ride begins in a street without car lanes, behind a bend.

The earlier Kaisaniemenkatu comparison sampled once a second from 250 m before the
stop to 150 m past it. It took motor vehicles within 150 m and 53° either side of
the tram heading. It sampled roofs every four metres. It included queues, side
streets and vehicles about to disappear around the bend. The expected number
came from lane length, departure rate and assumed speed. The 9,000 vehicles
a day here are a road class estimate. Helsinki has no hourly counter on this block
in the [weekday series](sources.md). [HSY’s air quality report](https://julkaisu.hsy.fi/material/sites/rekisteri/syt/2024/ilmanlaadun-vuosiraportti/1g02vmyys/Liiteosio_2023.pdf#page=41)
gives 10,400 vehicles a day at Kaisaniemenkatu 3. Treating its two lanes as
one side of a divided road left only 4,500 before the hourly adjustments.

In a short line 9 replay before the correction from the central
station, the 19 samples from 120 to 25 m before the stop averaged 2.4 vehicles
in the cone. Of 45 vehicle observations, 31 were at least 100 m away and none
was closer than 64 m. From the stop to 150 m beyond it the mean rose to 5.1,
including 1.8 stationary vehicles. The average over the whole section hides
the empty foreground on the approach.

[South of Vilhonkatu](https://www.hel.fi/static/ksv/kaava/ak13011_selostus.pdf#page=14)
motor traffic travels northeast with line 9 towards Ilmala. Cars can pull away
while the tram brakes for the stop. The Pitkäsilta counter farther north
includes traffic from other approaches. At 16:30 in 2024 its 15-minute counts
were 135 towards the centre and 138 away, including 22 and 19 buses.
On [Mannerheimintie](https://www.hel.fi/fi/kaupunkiymparisto-ja-liikenne/kaupunkisuunnittelu-ja-rakentaminen/suunnitelmat-ja-rakennushankkeet/mannerheimintien-peruskorjaus)
both directions carry cars. A07 recorded 124 and 161 motor vehicles in the same
quarter, including 12 and 13 buses. The totals exclude trams and motorcycles.
There is no separate taxi column. On [Hämeentie](https://www.wsp.com/fi-fi/projects/hameentie-ennen-jalkeen-2)
between Hakaniemi and Sörnäinen buses, taxis and local access share the street.
Private cars cannot drive through. [Helsinki’s 2023 survey](https://www.hel.fi/static/liitteet/kaupunkiymparisto/julkaisut/aineistot/aineistoja-01-24.pdf#page=18)
estimated 5,100 to 7,450 vehicles per day in both directions together,
including 2,300 to 2,400 buses. These totals cannot set private car demand.

The 16:30 rides in `qa/wait_circles.mts` count moving passenger cars once a
second before arrival. The CAB line gives the median and the number of seconds
with none visible. SECTION splits those seconds by the last stop reached.
The check uses the front section of the tram, a centred desktop
view at 16:9 and 66° vertical field of view, and a 150 m radius. A building
roof above the sightline to the car excludes it. This estimate omits occlusion
by window pillars, trees and other vehicles.

The traffic simulation reads the same deck triangles as the Pasilansilta
scene, including before the station loads. A bridge split above the yard
uses the deck height at the split. A missing deck still leaves a gap.
