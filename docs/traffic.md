# Street traffic

Read this before changing cars, buses, cyclists, pedestrians, boats or how they share space with trams.
The [regional network](region-traffic.md) drives all motor vehicles. The movement rules below
apply to cycle paths and to the isolated vehicle fixtures used to test reservations.

## Build

```sh
.venv/bin/python compiler/sources/traffic/extract.py
node compiler/sources/traffic/compile.mjs
node compiler/sources/traffic/test.mjs
```

The city needs a compiled client in the same `web` folder. The first step reads the pinned [BBBike Helsinki](https://download.bbbike.org/osm/bbbike/Helsinki/Helsinki.osm.pbf) file and the second writes `traffic.rc`. Rebuild when the map, paths, height grid or access rules change. The bundle stores a hash of the city it was made for.

Only shared OSM node IDs create turns. Water, blocked cells, steep steps, platforms and missing data break a lane, and separate parts of the graph stay separate. Lane widths and unmarked lanes are estimates. Demand follows Helsinki counts inside `[0.55, 1.35]`, which keeps junctions from locking. Buses follow roads, not a timetable.

## Rules for every change

- **Clearance is binding.** Nothing may drive through an occupied body to free a queue, at any speed setting or after any wait. An old 30 second fallback did this and was removed.
- Blocked actors are never deleted or moved, and identities stay the same.
- Keep IDs, times and coordinates out of the rules. Use them only to reproduce a failure.
- A tram that wants to leave keeps its claim while the queue ahead clears. A parked tram releases it but is still a solid obstacle.
- Test every fix at 15 and 60 Hz, and with the order of the vehicles changed.

## Signals and signs

Nobody obeys a lamp. Drivers, walkers and trams settle who goes first by the rules below, and [`lights.ts`](../src/life/traffic/lights.ts) shows what they settled. Never give a lamp a clock of its own, and never let a lamp decide who drives. People change their minds faster than a lamp may. So each lamp goes round in one order and keeps every colour for the least time in `lights.ts`: red, red with amber, green and amber for drivers, red, green and blinking green for walkers. Red with amber always leads to green, and it waits until walkers have red and the road across has it by the time of the green. Only two who both have the right to go may have green together.

- A driver has green with the right to go and red while they wait or somebody walks in front of them. The main road rests on green. Walkers have red until one of them walks up, and then green when nobody drives over their crossing within the next seconds.
- Drivers hear only one to three seconds before the line that they may go, and a lamp needs longer than that for its colours. So it turns green for whoever will be there within seven seconds, unless somebody else comes first, and stays green while the first in line waits for a moment. `node qa/one_ride.mjs web/city 12-0 6-0` counts the colours on which cars pass. About 2 in 100 pass on red. On red with amber it is 5 to 8, nearly all of them from a standstill.
- A tram has its arrow when its doors are shut and nothing stands in its way as far as the other side of the crossing, and S otherwise.
- [`roadside.ts`](../src/town/streets/signals/roadside.ts) places every post when a tile is read: signals at the crossings and stop lines that the map marks, signs at other crossings, where a lesser street meets a main road, and along the kerbs. A post needs firm ground, 2.1 m to the middle of any tram track and a free way over each crossing. The posts are among the props of the tile, so walkers, cameras and goods on the pavement go round them. At a crossing with signals the post stands before the strip. Where a lane, a track or a cycle way takes that room it stands past the strip or behind the cycle way. A sign on the same post hangs below every signal, so that neither hides the other. Around the centre 247 of 254 crossings have posts.
- The map stores only the tracks that no line uses. The tile reader sends those of the lines along with each request.

## How a movement gets space

`src/life/traffic/` runs ten times per simulated second and the view interpolates one tick behind.

1. Each driver samples the road ahead and records the first body, tram approach or stopped queue it meets.
2. For each nearby pair, the planner looks 36 m along both paths and tests which combinations of positions are free. A driver moves only when some order lets both get out.
3. A driver needs a clear exit for the rear of the vehicle before entering a crossing or the track. On long shared stretches the check moves along with the traffic.
4. A driver is always committed to a place where they can stop, and moves on to another one only while the order below still holds.
5. A final check of the real footprint can still stop a move.

**The order.** Imagine that everybody stood still at the place they are committed to. Then they must still be able to leave one after the other. Pairs alone don't give that: three drivers can each let the next one pass and all wait for good. So `keepOrder` tests the whole group before anybody moves up, and `wakesIntoCircle` before anybody wakes up. [`order.ts`](../src/life/traffic/order.ts) decides who could still leave.

- A driver who has to wait for this waits with the reason `order`, for somebody who can leave. If nobody can, waiting would not help, and they drive the way out that they looked at before.
- Who drives into a roundabout looks until they have left it, others 36 m.
- Nobody can hold a tram back. It counts as driving on to the first driver on its track, from as far away as drivers give way to it. So a driver in front of a tram also may not move up if that lets the tram cut others off. Whoever drives on ahead of the tram is not cut off.
- Bodies and the order never make a circle of waits. Giving way can add one, and then `breakOrderCycles` lets one of those drivers go.
- The order can't undo a lock that was there when the scene began.

**Head-on with a tram.** In a few narrow streets a lane lies on the track of the trams that come the other way. The order treats a tram as something that nobody can hold back, which is not enough there. `yieldHeadOn` adds three rules:

- Nobody drives onto the track if the tram could no longer stop before the place where they leave it.
- A tram that can still stop waits before that place until they are gone. It looks at their whole way off the track.
- Whoever has only that tram in front of them drives on, because it waits for them.

Road users far from the player sleep, and wake up 320 to 335 m away, beyond what the game draws. Whoever finds no room there drives on unseen and never appears inside the view. Only a cut, such as the start of a ride, places drivers near the player. Each one stays asleep while it would leave somebody nearby without a way past, at whatever angle they meet. A driver who could only wait where they wake up must leave that way open while the other rolls on a metre.

`node qa/wait_circles.mjs <city> 11-0 9-1` rides whole tram lines in the rush hour and lists every circle of road users and trams who each wait for the next. Any that lasts is a lock, also one the tram never meets. The cars of all other roads drive along, and the ride names who held the tram for a minute or more.

`node qa/cars_in_view.mjs <city> 11-0 --rate=1,8` rides with the chase camera and lists every vehicle that appears, vanishes or jumps within 200 m in plain view. `--phone=1` keeps only the tiles of a phone, and `--late=10` lets the other roads load ten seconds into the ride.

The 2 m stopping buffer in the plan must match the one in the speed calculation. If they differ, a plan can look possible while both drivers brake forever.

A tram asks for priority explicitly: the duty must be due, with its doors shut and little room left, or the driver must be applying power with the brakes off. The request is renewed while the tram stands still. A tram serving a stop also protects an opposing turn during its door cycle.

**The player on the track.** [`Courtesy`](../src/travel/courtesy.ts) shortens the free way of a timetable tram to 2.5 m short of the player. `Separation` does the rest, as for a car on the track, so queues, claims and recovery stay in one place. The tram rings and brakes at 1 m/s², also when that is too late to stop. It waits 10 seconds, or 4 when somebody was helped within the last minute, and then the player is led to free ground. Its claim on the road goes out only when a road user is in the way too. Commuter trains and the Metro cannot stop in time and do not try. A player who drives keeps full control.

Known long waits are at Arabianranta and Kampintori, see [#702](https://github.com/emiliarepo/ratikka/issues/702).

## Checks

```sh
node --test tests/flow-sweep.test.mjs
nice -n 15 node qa/flow_sweep.mjs
nice -n 15 node qa/flow_sweep.mjs --network --shard=1/16 --resume=baseline
.venv/bin/python qa/verify_traffic_protocol.py
.venv/bin/python qa/jam_watch.py --hours 8 --rates 15,60 --no-recovery
```

The sweep replays real departures and reports the duty, the blocker and who waits for whom. `--case=5-0,0,11:13,0,4,board` starts on foot, which changes the first few seconds of traffic. Repeat a 15 Hz failure at 60 Hz. A cycle is reported when the same actors wait for each other for 45 seconds. `node qa/road-ride.mjs` rides single journeys.

`python3 qa/verify_train_protocol.py --faults` does the same for the switches of the railway.

The protocol check models reservations only. It does not cover crossing leases, exits or bounded dwell with live traffic.

[`audit_berths.py`](../compiler/sources/traffic/audit_berths.py) measures offline where a vehicle's tail clears a junction. It does not show that stopping there is legal. The receiving lanes at Katajanokka (nodes 25413454 and 30556088) and Laajalahti still need a runtime fix, because public layers do not show stop lines or keep-clear areas:

- The [public areas register](https://avoindata.suomi.fi/data/en_GB/dataset/helsingin-kaupungin-yleisten-alueiden-rekisteri1) puts the four candidate stops inside the carriageway of Ankkurikatu (feature 48718) and Kanavakatu (feature 48398), checked 15 December 2026.
- The [KAMI street network](https://www.hel.fi/fi/paatoksenteko-ja-hallinto/tietoa-helsingista/kartat-ja-paikkatieto/paikkatiedot-tehokayttoon/digitaaliset-kartat) puts the nearest crossing centrelines 2.36–6.23 m away.
- [Drawing 7671](https://ahjojulkaisu.hel.fi/5F15662C-DEB9-CBCD-9780-947412300000.pdf), [approved 24 January 2025](https://paatokset.hel.fi/fi/asia/hel-2024-009145/b278b9c3-6fd5-4308-b099-47959b98b647), is a 1:500 design and not an as-built survey.
- [Drawing 8126](https://ahjojulkaisu.hel.fi/187E7594-1D74-CC70-950E-9D9AE6E00000.pdf), [approved 24 April 2026](https://paatokset.hel.fi/fi/asia/hel-2026-001830/1bdcbcc0-f621-4316-8b99-6eee35235f29), moves a crossing on Ankkurikatu–Linnankatu by 2.5 m. Nothing shows that it was built. The [2026 orthophoto](https://kartta.hel.fi/paikkatietohakemisto/pth/?id=690&l=fi) was flown on 14–17 April, before the approval.

## Pedestrians and station crowds

`src/life/walkers/` walks people on the OSM foot network and `src/life/people/` draws them. Density is an artistic choice, not a footfall estimate. They wait across the whole depth of the platform, clear of every doorway, of the spot where others get off and of the shelter and sign (`src/town/stops/footprint.ts`). Riders waiting at a stop walk to an open door and board. `src/life/tripla/` fills the Pasilansilta entrance and `src/life/central-passengers/` the platforms at Helsinki Central. Those crowds do not follow the train timetable.

`compiler/sources/walkers/` makes the walks. Pavements and paths come first. Then each walkable area of at least 300 m² gets routes between the points where paths meet its edge (`squares.mts`), clear of walls, fixtures and fixed scenes. Each stretch then gets one to three walks, by how busy it is: `routes.mts` closes a round through whatever still needs people. How many people walk on a street also follows its shops, the Metro entrances and the trams and trains that call nearby (`busy.mts`). The step needs only a finished city and the OSM extract, so `python compiler/sources/walkers/compile.py --city CITY --out FILE` renews `walkers.rc` without a bake. The client draws at most 22 people on a phone, 38 on Balanced and 50 on High, and those in the picture and in a strip beside it come first. Newcomers join in that strip or far away, where nobody sees them start.

Known gaps: groups can line up on narrow platforms, people can clip corners, and islands have few cyclists.

## Boats

`compiler/marine.py` lays six routes in open water with 1.25 m of depth, 18 m from bridge supports and 38 m from the pylon. Routes and timing are for scenery.
