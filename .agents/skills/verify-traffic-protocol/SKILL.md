---
name: verify-traffic-protocol
description: Check bounded road progress when changing RATIKKA traffic admission, exit reservations, tram draining, mixed car and bicycle re-entry, or anything that decides who may enter a junction or owns a road. Also check that trains never stand still for good or meet when changing separation.ts, trains.ts, or the switches and platforms that the compiler lists.
---

# Verify traffic progress

This page has two checks: the road below, and [trains](#trains) at the end.

Run from the root with Node 20+ and Python 3.11+ with pytest. Use `npm ci` on a fresh checkout. Rebuild before every comparison because the Python probes run the emitted controller in Node.

```sh
npm run build &&
.venv/bin/python qa/verify_traffic_protocol.py &&
.venv/bin/python -m pytest -q tests/test_verify_traffic_protocol.py &&
node --test tests/traffic-rejoin.test.mjs tests/queue-exit.test.mjs tests/receiving.test.mjs tests/road-clearance.test.mjs tests/*-protocol.test.mjs &&
.venv/bin/python qa/mutate_traffic.py
```

Each `tests/*-protocol.test.mts` takes one rule through every order of moves, or every scene of a grid, on the compiled code. Its first lines say what it covers. `qa/mutate_traffic.py` breaks copies of the build as listed in `qa/mutations/` and prints the test that noticed. Every fault must be caught.

## Read the results

A stationary queue can block a tram even if the tram eventually serves every stop. Require empty `current_failures` and a witness for each deliberate mutation.

- In `src/life/traffic/index.ts`, follow `planPair`, `reserve`, `admit`, then `breakExitCycles`, `keepOrder` and `breakOrderCycles` inside `arbitrate`. Only a lone cyclist pair can use `src/life/traffic/receiving.ts`’s `receivingPrefix`. A capacity wait pointing back to a courtesy exit can still release the occupant. Skipping that last step produces seven false ring alarms.
- Compare the compiled `breakExitCycles` result with the model for every two-, three-, and four-actor cycle over six wait variants. Only the first eligible exit in movement order may regain its independent limit. At or below the stopping buffer or crossing exit, it must stay held. The probe checks one arbitration decision, including cycles with no eligible exit.
- In `arbitrate`, check the off-track approach after `queueExits`. While a stopped driver on shared track yields to an opposing tram, reserve the first positive overlap with the on-rail portion of its turn. Keep `independentLimit` intact. The model checks contacts 1 through 8 m ahead with a 10 m body limit and a 2 m buffer. The tram, turn and approach must clear in three moves.
- The compiled probe supplies the body limit and samples perpendicular paths. It checks contacts from 0 through 11 m, a tighter limit, moving and off-track leaders, other holds, off-rail overlaps and approaches already crossing or requesting an exit. After the tram clears, a conflicting grant or the body limit must still protect the turn. Once the driver leaves, the approach can proceed. The West Harbour test in `tests/road-clearance.test.mts` checks both cars for contact over 18 seconds and removes the tram after six seconds.
- Follow `tick` and `railIndex().opposed`. A stopped, closed tram with a claim and at most 0.1 m of room must let a vehicle draining another tram pass this check. The probe also tests open doors, unrelated traffic, and 0.101 m of room.
- The scheduler explores every order of enabled moves under fixed dependencies. A ring pair must exit in four moves. Three courtesy waits and the road vehicle followed by two trams each get three moves. Assume a clear downstream path and that each enabled move completes. These bounds exclude idle ticks, new arrivals, steering, and later grant conflicts.
- For `createTraffic`’s `nearby` and `conflict`, replay the Kampintori fixture in `tests/traffic-rejoin.test.mts`. The returning car waits for the active rider. Both must pass z=260 without contact within 15 seconds at 15 and 60 Hz. Check both insertion orders, three offsets per actor, and car speeds of 0, 4, and 5 m/s. Keep the overpass control.
- `tests/wake-protocol.test.mts` takes `conflict` through a four-way junction without a city. One car, bus or cyclist is under way and another wakes up, on every pair of ways, over a grid of places and at two speeds. Both must leave within 40 seconds without contact. It covers two drivers at one junction. Three at once, trams and other junction shapes are only covered by replays such as Fredrikinkatu in `tests/road-clearance.test.mts`, which needs a city.
- `tests/bend-protocol.test.mts` does the same on one lane that turns, folds back or shifts sideways. Either the driver in front or the one behind wakes up, with a clear road or somebody in the way ahead. It also stops a queue of three awake drivers at every other metre of each bend. It has no junctions and no trams.
- `tests/order-protocol.test.mts` checks the promise that no group of drivers waits in a circle for good. **Safe** means that all could still leave one after the other from the places where they are committed to stop. The proof has four parts, each on the compiled `stranded`:
  - An empty road is safe.
  - Every step keeps it safe: a driver moves up, a driver joins or wakes up, a tram rolls on.
  - While somebody waits in a safe state, somebody can go. Bodies and the order never close a circle of waits, so every circle has a courtesy or a full roundabout in it that `breakOrderCycles` can release.
  - A tram never asks. It drives on to the first driver on its track. So it isn't enough to test the driver who moves up: the search also shows the locks this would leave.
- Its bounds are up to three drivers on every route over four places, four drivers on every route over two of four or three of three places, and a tram of one or two places with two or three drivers. A larger group follows from the step rule and isn't searched. Margins, corners between two points, and a stop that turns into a remainder while braking are outside this model. Only the junction, the roundabout and the two tracks in the same file test those, with the whole controller.
- Vary the size of a four-sided roundabout, both rails, the long vehicle and insertion order. Its crossing request can need more than one short arc. Nobody may ask to reserve the starting lane a second time, even if a queue beyond the next arc blocks the way.
- `tests/crossing-order-protocol.test.mts` checks the regional controller on two crossings with stopping room between them. At 15 and 60 Hz try every combination of three spacings, two speeds and either two arrival times for cross traffic or five for a moving tram. A stopped tram leaves the later junction free. After braking for a cyclist, the driver has to check the second tram again. On a clear approach the grant order stays stable.
  - Put the two noses at each of twelve distances from their own stop lines, including a submillimetre tie. Try both insertion orders. They must agree on one driver at the first tick and both must leave within 20 seconds without touching.
  - Run a queue around four short sides of a block with two exits. Try three sizes, two rail ends, a ring or ordinary street, both insertion orders, with and without a tram. Check the tram goes first and both cars leave without waiting together for 20 seconds or touching. Without a tram, try all 16 speed pairs. A moving queue keeps its course. Both cars must clear within 20 seconds.
  - For a merge before a rail crossing, stop both cars 0, 1 or 2 m before their lane ends. Try both insertion orders, two or three approach lanes, four block lengths, five sideways offsets and two rail positions. In all 1,440 cases the cars must pass without touching and clear in 30 s. They may never stand together for 20 s. Also check the moving approaches and bus in `tests/one-network.test.mts`.
- The same test drives two lanes into one before a short block crossed by rails. The 648 combinations cover three block lengths, two track positions, three starting points per car, three speeds for one and two for the other, in both insertion orders. They must never touch, must spend less than 20 seconds stopped together, and must both clear the block within 30 seconds.
- In `tests/order-protocol.test.mts`, try a car and one or two riders on all two-place paths through three places. Try every position of the driver in the queue, both orders of the riders and a tram one or two places long. Splitting the wait chains by vehicle kind must strand somebody on some maps. Checking them together must leave a move in every reachable nonterminal state. These 1,440 cases cover discrete stops and one straight tram route. Braking and city rides are checked separately.
- Move a stopped rider around a tight bend in 5 cm steps. Check every tick for contact. Move the rider beyond a crossing with and without a junction. The last car must wait off the rails. Repeat one level up to verify that the rider on the bridge does not hold up the street.
- Let a cyclist arrive after a driver enters a turn longer than the ordinary lookahead. `tests/crossing-order-protocol.test.mts` checks 192 combinations of the two starting positions, offset and riding speed. Neither vehicle may touch the other or keep both waiting for 20 seconds, and both must clear within 40 seconds.
- In `tests/crossing-order-protocol.test.mts`, vary when a rider reaches the second bend of a long turn. Both vehicles must clear within 40 seconds without touching. Check the exit of a rail crossing and a stopped turn owner with a queue of one or two riders. Keep the 07:30 ride on 9-0 followed by 9-1 in the junction checks. A car once touched tram 6-0 there at 07:53:37.
- Have a rider cross the same lane twice between junctions. Try a five by five grid of offsets, three starting points each and two riding speeds. All 450 pairs must clear in 24 seconds without contact or a mutual wait of 20 seconds. Repeat with the driver’s path omitted and with its braking distance omitted. Each omission must break the test.
- Put one car beyond the rails while the next is still turning in. Try three block lengths, two track positions, both approaches, three speeds and both insertion orders. In 72 cases the second car must stay off the tracks until the first moves. In 72 more the exit is open and both cars must pass within 18 seconds.
- At a fork, change the target before and after the crossing permit. Try two track positions for a car and one for a bus, three speeds and two driver IDs. In all 36 cases the old turn must be free immediately, the permit must lead to the chosen lane at every step and the vehicle must take that turn within 22 seconds.
- A bus with its nose in that merge can hold up the driver with the grant. In 81 scenes, vary each of three starting positions and the bus arrival over three values. A car waiting for the grant to clear must let the bus out. Check all three for contact, less than 20 seconds stopped together and clearance within 30 seconds.
- In 27 scenes a cyclist blocks the main road while waiting for the side road. Vary the rider position, side road arrival and starting point. The side road must move first. Everyone clears without contact or 20 seconds stopped together.
- On a fork without rails, vary the side road, chosen lane, gap, speed and insertion order. Removing the leader’s road must also free the follower’s ordinary turn while the queue cannot move.
- Vary the length of a short block and the approach speed. A cyclist sees the second turn while it belongs to the driver's crossing. Repeat without rails to check the grant stops at the first exit.
- Vary approach distance, speed and route for a single turn. Check that riders see the grant when the driver can no longer return it.
- Stop a car behind one to three bicycles in either insertion order. Its planned turn must leave the queue free to move. Repeat with a car occupying the far crossing and with an unrelated rider. Both still have to stop.
- Give a queue of one to three bicycles a crossing behind the last rider. Vary order and approach speed. A driver they need to move must leave room for that crossing. A rider returning to view must stay clear of a reserved oncoming turn. Repeat on a separate path and with a stopped car.
- Block two turns with riders waiting for the driver. Vary their order, position and the approach speed. Check that the driver uses the third exit without contact.
- Introduce the waiting rider after the exit has been reserved. Check that the driver gives it back and clears another turn without contact.
- Give two side roads the same exit. Let the main road wait for a rider who needs one of those drivers to move. Vary all three drivers' insertion order, rider position and queue length.
- Place one to three bicycles across a turn, with the head of the queue waiting for the driver. Vary their order and position. The driver takes an open exit without passing through a rider.
- Have the rider enter the crossing first. Vary position, speed and how far the driver has travelled through the junction. The bicycle must be free to leave the lane while its body still blocks the driver.
- After two drivers get permission, unload the first driver's exit. `tests/crossing-order-protocol.test.mts` varies the block length, side of the fork, lane, distance to the junction, insertion order and six route choices. Both drivers must leave without contact or a mutual stop of 20 seconds in all 384 cases.
- `tests/one-network.test.mts` unloads a reserved exit at seven points on the approach and in the turn itself. A driver still approaching has to grant a newly visible tram its crossing. Reusing the first turn’s number must also leave its new junction with no outstanding grants or debts.
- For cars on the regional network, `tests/one-network.test.mts` covers 96 encounters on 10, 16 and 39 metres of opposing track. Try a car and a bus, two speeds, four tram arrival times, with and without a following car. Nobody stops on the track or touches, the tram needs no braking and both drivers leave within a minute.
- `tests/head-on-protocol.test.mts` covers a lane on the track of oncoming trams in the path controller used by cyclists. Unlike the model above, it keeps the stop that a driver has accepted apart from where they are. One driver and a tram of one or two places never lock, on every route over up to four places. Routes that turn round on the track or skip a part of it are left out.
  - **Known limit.** Two drivers and a tram still lock on 183 of the small maps, and on 476 without the rule. There, somebody has accepted a stop beyond a track, the tram gets to that track first, and the driver whom the tram waits for needs their place. The test keeps that number from growing.
- `tests/gridlock-protocol.test.mts` drives more cars than fit into roundabouts and one-way blocks that are mapped as several ways, with the whole controller. Two cars also turn onto the track of a tram towards it. Each scene locks without one of these rules: every short loop counts who is in it, a corner is followed exactly between two points, whoever is stuck doesn't take the last room of others, a driver outside a circle lets it go first, and a driver keeps the stop that others count on. They never roll past it, and don't lose it while a car or a tram passes in front of them.
  - **Known limit.** These are chosen scenes, not a proof. In a random search with far more cars than on a real day, 22 of 1,720 full loops still locked, and 608 before these rules. In those left, everybody could still leave, but the only driver with a free way isn't allowed to go. Letting them go locks other scenes.
- `qa/wait_circles.mts` rides a real city and lists every circle of waits it sees. Include the current admission and merge decisions in the graph even where a driver has no queue ahead. The explanatory guesses from `delay()` about a more distant queue do not count as edges. It proves nothing about places or times it does not visit.

## Investigate a failure

Compare against controller sync commit `fbe07f73528e9f1b321341fcd17e96a03254f6c1` with `git log -p fbe07f73..HEAD -- src/life/traffic`. Check uncommitted changes too. Trace each witness through the controller in execution order. If a transition cannot occur, correct the model. If the controller reproduces it, record the actor IDs, blockers, and harm before changing production code.

With a prepared city, run the Monday outbound replay from [the Line 9 review](../../../docs/line-9-review.md). Inspect `stalledLoop` separately from arrival. A local fixture pass cannot establish route readiness.

After a controller change, rerun the faults. A fault that is found no times has to follow the new code. Give each new rule a model on the compiled code, and at least one fault that its test must catch. Advance the sync commit only after confirming the model matches the new code. Use `/maintain-formal-verification-skill` after intervening changes.

## Trains

**Promise.** No two trains are in the same place, and no train waits for ever. If it breaks, players see trains stand at Helsinki for the rest of the day, or run through each other.

Use it when you change `berthDistance`, `crossingDistance`, `clearOfSwitches`, `yardsOf`, `yardStart`, `throat`, `sameEnd`, `sharedDistance` or `occupied` in `src/travel/separation.ts`, `Separation.update`, `inPlace` in `src/travel/trains.ts`, or what the compiler puts into `sharing.meets`, `sharing.opposed` and `sharing.spans`. It needs Java 11+, and downloads TLC 1.7.4 to `.local/tools` once.

```sh
npm run build &&
python3 qa/verify_train_protocol.py --faults &&
node --test tests/train-yards.test.mjs tests/train-berths.test.mjs
```

This takes about two minutes. The same checks with fewer trains run in `tests/test_verify_train_protocol.py`.

### What it does

1. `qa/train-yard.mts` lays out a terminus as routes of the game: three platforms, a line that ends on each of them, a second line that also ends on track 1 and crosses the others on its way, and a way out from each. A separate stretch of track is used in both directions. It asks the compiled `separation.js`, for every pair of places, whether one train keeps the other from its next place.
2. `qa/models/TrainYard.tla` states the same rules in words of its own. TLC first compares the two. `differs` lists each pair where they disagree.
3. TLC then tries every order of moves of up to four trains. Trains come in, turn around and leave, or start late at a platform. A move is one train going from one place where it can stop to the next. `Apart` is the promise that no two are in the same place, and a state without a next move is a standstill. With three trains that come back again and again, `NobodyWaits` says that each one gets through, if their lines don't cross on the way in.
4. `tests/train-yards.test.mts` plays timed scenes of two to four trains through the whole `Separation`, where trains brake and arrive at the same moment. The model has no speeds, so only this test covers `committed` and ties.
5. `qa/models/train-faults.json` takes out one rule at a time from the compiled file. Each fault must show in the comparison, the model or a scene, by its name.

### Read the result

- `differs`: you changed a rule. Read the listed places, decide whether the code or the model is right, and change the model from the code, not from the result. Then break the new rule on purpose and add it to the faults.
- `standstill` or `same place`: the lines below it are the shortest way there, one move of one train in each line. Play the same trains in `tests/train-yards.test.mts`. If they get through there, the model is wrong.
- `waits for ever`: the lines end in a circle that can repeat. Check that trains really come back that often.
- `Cannot put in the fault`: the compiled text changed. Update `old` in `train-faults.json`.

### Bounds

- Up to four trains at one terminus, or four on one two-way stretch, and three for `NobodyWaits`. Larger numbers and other layouts are not proven. `NobodyWaits` assumes that a train which can go again and again goes at some time, and that late starts are few, because each one runs once a day.
- **Known limit.** A train that crosses the others on the way in can wait as long as two of them keep the switches busy without a gap. The check shows that path and expects it. Every train runs once a day and none can stand still for good, so the wait ends, but the model gives no time for it. Replays of late days measure it.
- Every train is an Sm5 at a real time (`live`). Trains on their stored times keep apart by the timetable, and `node qa/trains.mjs CITY` checks those.
- Two trains in the same direction cross each other's way only on the way in. Those that leave keep apart where their tracks join.
- Moves in the model are single steps. Trains that decide in the same moment are only covered by the timed scenes.

Last confirmed to describe the code at commit `051e1abd03db`. See later changes with `git log -p 051e1abd03db..HEAD -- src/travel/separation.ts src/travel/trains.ts`. Move the commit forward only after the comparison, the model and the scenes pass and you have read those changes. After changes that skipped this check, use `/maintain-formal-verification-skill`.
