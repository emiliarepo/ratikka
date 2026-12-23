---
name: verify-traffic-protocol
description: Check bounded road progress when changing RATIKKA traffic admission, exit reservations, tram draining, mixed car and bicycle re-entry, or anything that decides who may enter a junction or owns a road.
---

# Verify traffic progress

Run from the root with Node 20+ and Python 3.11+ with pytest. Use `npm ci` on a fresh checkout. Rebuild before every comparison because the Python probes run the emitted controller in Node.

```sh
npm run build &&
.venv/bin/python qa/verify_traffic_protocol.py &&
.venv/bin/python -m pytest -q tests/test_verify_traffic_protocol.py &&
node --test tests/traffic-rejoin.test.mjs tests/queue-exit.test.mjs tests/receiving.test.mjs tests/road-clearance.test.mjs tests/*-protocol.test.mjs &&
.venv/bin/python qa/mutate_traffic.py
```

Each `tests/*-protocol.test.mts` takes one rule through every order of moves, or every scene of a grid, on the compiled code. Its first lines say what it covers. `qa/mutate_traffic.py` breaks copies of the build as listed in `qa/mutations/` and prints the test that noticed. Every fault must be caught.

Check for skipped fixtures. The Leppävaara replay needs `RATIKKA_PERKKAA_FIXTURE` matching the hashes in `tests/receiving.test.mts`.

## Read the results

A stationary queue can block a tram even if the tram eventually serves every stop. Require empty `current_failures` and a witness for each deliberate mutation.

- In `src/life/traffic/index.ts`, follow `planPair`, `reserve`, `admit`, then `breakExitCycles` inside `arbitrate`. Only a lone cyclist pair can use `src/life/traffic/receiving.ts`’s `receivingPrefix`. A capacity wait pointing back to a courtesy exit can still release the occupant. Skipping that last step produces seven false ring alarms.
- Compare the compiled `breakExitCycles` result with the model for every two-, three-, and four-actor cycle over six wait variants. Only the first eligible exit in movement order may regain its independent limit. At or below the stopping buffer or crossing exit, it must stay held. The probe checks one arbitration decision, including cycles with no eligible exit.
- In `arbitrate`, check the off-track approach after `queueExits`. While a stopped driver on shared track yields to an opposing tram, reserve the first positive overlap with the on-rail portion of its turn. Keep `independentLimit` intact. The model checks contacts 1 through 8 m ahead with a 10 m body limit and a 2 m buffer. The tram, turn and approach must clear in three moves.
- The compiled probe supplies the body limit and samples perpendicular paths. It checks contacts from 0 through 11 m, a tighter limit, moving and off-track leaders, other holds, off-rail overlaps and approaches already crossing or requesting an exit. After the tram clears, a conflicting grant or the body limit must still protect the turn. Once the driver leaves, the approach can proceed. The West Harbour test in `tests/road-clearance.test.mts` checks both cars for contact over 18 seconds and removes the tram after six seconds.
- Follow `tick` and `railIndex().opposed`. A stopped, closed tram with a claim and at most 0.1 m of room must let a vehicle draining another tram pass this check. The probe also tests open doors, unrelated traffic, and 0.101 m of room.
- The scheduler explores every order of enabled moves under fixed dependencies. A ring pair must exit in four moves. Three courtesy waits and the road vehicle followed by two trams each get three moves. Assume a clear downstream path and that each enabled move completes. These bounds exclude idle ticks, new arrivals, steering, and later grant conflicts.
- For `createTraffic`’s `nearby` and `conflict`, replay the Kampintori fixture in `tests/traffic-rejoin.test.mts`. The returning car waits for the active rider. Both must pass z=260 without contact within 15 seconds at 15 and 60 Hz. Check both insertion orders, three offsets per actor, and car speeds of 0, 4, and 5 m/s. Keep the overpass control.

## Investigate a failure

Compare against controller sync commit `67be5858c3378ed09f2f4f0011538a6146820f1b` with `git log -p 67be5858..HEAD -- src/life/traffic`. Check uncommitted changes too. Trace each witness through the controller in execution order. If a transition cannot occur, correct the model. If the controller reproduces it, record the actor IDs, blockers, and harm before changing production code.

With a prepared city, run the Monday outbound replay from [the Line 9 review](../../../docs/line-9-review.md). Inspect `stalledLoop` separately from arrival. A local fixture pass cannot establish route readiness.

After a controller change, rerun the faults. A fault that is found no times has to follow the new code. Give each new rule a model on the compiled code, and at least one fault that its test must catch. Advance the sync commit only after confirming the model matches the new code. Use `/maintain-formal-verification-skill` after intervening changes.
