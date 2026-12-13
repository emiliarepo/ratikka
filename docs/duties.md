# Line 12 through service

The HSL snapshot has 1,691 trips and no usable block IDs. A duty is the sequence of trips assigned to one simulated car for one service day. All decisions use the local timetable, path bundle and existing junction geometry. No new external assets or downloads are required.

## Integration

Use `dutyRoutes(routesFrom(paths), paths.turns)` and `new DutyTable(routes, timetable, paths.turns)`. The compiler stitches every matching stock fragment before assigning the crossover to an operating path. Keep the original routes for building the fixed rails and stop furniture. Use the driving routes for vehicle simulation and movement. The timetable extends the existing service module without changing its base class. The integration patch in the local QA directory adapts the stage, traffic, session, cab save, fleet, lens, tram displays and integration tests.

- `run.uid` identifies a dated trip. Save that and the service-day offset to resume a ride.
- `run.vehicle` and the traffic or ride entry's `uid` identify the physical car. Use this identity for takeover and suppressing duplicates. Fleet numbers start at 638 each service day. They are illustrative.
- `table.current(run, localSeconds)` follows onward trips, including large time steps. The departure chart takes ownership at arrival, with a single door cycle for the whole hold. Seats, body sections and passenger identities persist. `flip` indicates which end of the body leads in increasing route distance. Use it for the cab, lights and physical door side independently of manual reverse gear.
- `bodySections` solves the articulation from the same physical end on both services. Passenger and aisle positions remain body-local. The cab view follows the active end.

## Track and timing

At Rautatientori both stop records use H0342 and the same forward tangent. The through car follows the loop without changing ends. At Yliskylä the raw arrival point projects 19.107 m behind the departure centre, 3.222 m across the rails. The inbound driving path takes crossover w1354191065 to H0889, then changes ends there. The final 23.6 m share the outbound geometry in reverse. Its centre sits 12.557 m beyond the HSL departure marker, so the 34 m car clears the diagonal with 6.5 m of stopping tolerance and another metre to spare. This is a choice of one berth for the simulation. The registered H0888 island remains in the scenery.

The scheduler tries the next unclaimed departure up to 30 minutes ahead, permitting 65 seconds of initial lateness. It reserves a minimum of 25 seconds to board and at least 55 seconds after the preceding departure before the next arrival. When needed it stretches the last leg or delays the onward trip. Published trip data stays unchanged. These are simulation settings. In the current week 823 turns link at each end, with 45 separate duties. The largest observed departure delay was 59.76 seconds. The longest hold was 826.87 seconds.

Additional same-line loops and interlining use the third constructor argument, a map from incoming route key to `{to, reverse}`. Use `reverse: false` for a continuous loop, including a change of line number. Use `true` for a change of ends. Supply matched driving paths with coincident berths, compatible tangents and doors on the same physical side. A separate connecting track would need its own timed leg. There is no inferred connection based only on stop names. Multiple inbound routes competing for a single outbound key are unsupported.

## Checks and limitations

Run `node --test tests/*.test.mjs`, `node qa/headways.mjs web --strict` and
`.venv/bin/python qa/turns.py` after baking the city. Repeat the terminal
checks whenever the service date or local rails change. The tests cover the
weekly duty graph, through working, full diagonal alignment within 8 mm,
scheduled handoffs, save and resume, step off and reboard, manual returns
and takeover. Both platform captures showed the open doors facing the island.
The same car object and seated passenger IDs persisted across each turn.

Press R with the doors closed at either terminal, or select Return trip while
at rest. The latter keeps an open door cycle on the same physical side. A
short stop stays where the driver braked, including on the through loop.

The registered H0888 island remains visible as a second track. A duty without
a successor leaves the active schedule after its final dwell. A passenger may
stay in that car. Depot movements and overnight vehicle assignments remain
future work. The line-change rule is covered by a synthetic through working.
Only line 12 runs physical services in this edition.
