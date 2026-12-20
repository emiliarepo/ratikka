# Traffic sweep

Append `,board` to a case to arrive on foot eight seconds before
departure, board the selected duty and test every following door exchange.
This keeps the initial traffic scene consistent with the service acceptance
suite. For example, `node qa/flow_sweep.mjs --case=5-0,0,11:13,0,4,board --hz=15`
starts at 11:12:52. The ordinary ride selector puts the passenger aboard at
11:12:49. The three seconds change the starting road traffic.

Build with `npm run build` and supply the matching compiled city in `web/city`. Run from
the repository root. Tests need no city.

```sh
node --test tests/flow-sweep.test.mjs
nice -n 15 node qa/flow_sweep.mjs
nice -n 15 node qa/flow_sweep.mjs --starts
nice -n 15 node qa/flow_sweep.mjs --network --list
nice -n 15 node qa/flow_sweep.mjs --network --shard=1/16 --resume=baseline
```

The default screen runs six single legs at 15 Hz. It samples three lines
in both directions, with morning departures, daytime boarding along a
route and evening jumps into moving trips. The local screen used 31.6 CPU
seconds inside the replay loops on the tested city. Loading the city and
starting sessions cost extra. Use `--shard=1/6` for one of the six cases.

`--starts` checks only frame zero for each scheduled duty without a
predecessor. This finds occupied starting berths cheaply. Remove
`--starts` from a replay to continue to the next stop.

`--network` samples an actual departure per direction, service day and
active hour. It rotates between initial legs, approaches to stops shared
by many routes, intermediate boarding and mid-leg starts. Selected hours
also get full rides to retain queues and delayed vehicles. Shared platform
counts approximate conflict risk. Neither this sample nor the default
screen covers every trip. Use `--list` to print the cases without driving.

Shards are one-based and partition the ordered list by position. Schedule
each shard once, serially on a shared machine. Use the same resume name to
restart an interrupted batch. Each completed case writes one JSON file
atomically under ignored `.local/flow-sweep/<name>/`. Existing results,
including failures, are emitted again. **Use a fresh name after changing
code or city data.** The cache distinguishes simulation rate, stall reporting
and frame-zero runs but does not fingerprint the build.

## Reproduce a finding

Each stdout line is a JSON object with a replay command. Any failure sets
a nonzero exit status. Repeat `--case` to run multiple bookings. The fields
are direction, service day (Monday 0 through Sunday 6), booking time
(HH:MM or HH:MM:SS, including after-midnight service hours), zero-based
boarding and final stop indices, then optional `board` or `mid`. The latter starts at
the scheduled temporal midpoint of the first leg. A booking uses the
next available trip. The result records the actual trip and vehicle IDs.

```sh
nice -n 15 node qa/flow_sweep.mjs --case=5T-0,5,07:30,0,1 --hz=60
nice -n 15 node qa/flow_sweep.mjs --case=9-1,5,11:17,0,26 --hz=15 --no-recovery
nice -n 15 node qa/flow_sweep.mjs --case=1-1,4,07:07,0,1 --hz=60
```

Recheck 15 Hz failures at 60 Hz. Road clearance always limits motion.
By default the sweep flags a continuous road-only stall at 30 seconds.
The historical `--no-recovery` option lets that diagnostic run to the
longer freeze threshold. The sweep checks the controlled vehicle's presence, staging, stop
sequence and berth, road actor jumps and disappearance, tram body contact
and road collisions. It snapshots a frozen duty clock at eight seconds
and fails at 45 consecutive seconds or five minutes past expected arrival.
Door time with a progressing duty clock counts separately as dwell.

A second check samples the active road fleet once per simulated second.
The same directed cycle of waiting road actors must persist for 45 seconds.
This finding survives to the end of the ride so later recovery or contact
can also be reported. Chains follow tram vehicle IDs via rail spacing and
road constraints, then numeric road blocker IDs. A repeated ID closes a
loop. A road user yielding to a tram reports only its route key. Nearby
vehicles provide context and the trace stops there to avoid guessing a
vehicle identity. A cycle outside the active fleet cannot be observed.

## Local observations on 1f9081c

The public city copy produced 3,671 network cases across 30 directions.
Both rates reproduced the staged Saturday 5T-0 and Saturday 9-1 recovery
at 2,770 m. With recovery disabled at 15 Hz, the latter duty froze for
45 seconds behind cars 12000803 and 12000801. Friday 1-1 also exposed
cars 12001313 and 12001314 waiting on each other on way 79690660 at
both rates. The tram itself waited less than a second there. These are
local findings. The complete network matrix has not been run.

The depot scan found eight staged bookings among 684 starts. All eight
also failed on frame zero in 60 Hz replays. Saturday affected 5T-0 at
06:51, 07:06, 07:21 and 07:36 and 7-0 at 06:20 and 06:35. Sunday
affected 1T-0 at 10:50 and 9-0 at 10:56.
