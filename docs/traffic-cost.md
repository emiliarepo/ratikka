# Line 12 traffic cost

The 60 Hz outbound CPU profile at `0bf1a06` showed work in road overlap tests, scheduled separation, garbage collection and clearance lookups. In the three files changed here, the largest individual lines included three fleet copies, building a string for each clearance request and looking up the same route groups for each approaching tram.

The road bound now receives just the fields its caller promises. The road update reuses assigned entries, including parked cabs, and projects the implicit X54 into a small road record. The selected tram still replaces the scheduled entry by identity. The timetable keeps its original number, even when a held entry survives a model change. This keeps assignment and display numbers out of the next model selection.

Separation refills stable route groups before each indexed update. The clearance cache buckets requests by the half-metre sample, then matches route, stock, flip, direction and braking horizon within each bucket. A road tick still invalidates all limits. The contact geometry, actor order and integration steps are unchanged.

## Local CPU replay

Node 20.18.0, prepared Espoo city, default 17:32 request and road seed 121212. Run `npm ci`, then `nice -n 10 node qa/road-ride.mjs web/city 12-0` and repeat for `12-1`. For the measurements below a local copy of that runner used both keys in order in one process, 15 then 60 Hz for each. It added final `game.train.s` and a `performance.now()` interval alongside the existing `process.cpuUsage()` interval. Each pair ran the base then the change, one process at a time. CPU includes user and system time across threads. Elapsed time includes scheduling delays. Both include replay assertions after journey start. The CPU profile ran separately.

All four runs matched for every serialized replay field except timings, including actor observations, holds, wait categories, dwell and braking. Each reached stop index 2 with zero stall alarms.

| Direction | Hz | Final chainage (m) | Frames | Actors | Observations | Longest hold (s) | Rail wait (s) | Other wait (s) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 12-0 | 15 | 513.428 | 2208 | 10 | 7897 | 13.667 | 13.600 | 0.067 |
| 12-0 | 60 | 513.428 | 8826 | 10 | 31579 | 13.767 | 13.750 | 0.017 |
| 12-1 | 15 | 1008.220 | 2178 | 11 | 4830 | 0 | 0 | 0 |
| 12-1 | 60 | 1008.220 | 8709 | 11 | 19332 | 0 | 0 | 0 |

Road and yield waits were zero. Times below are seconds, rounded after comparison.

| Direction | Hz | Pair | CPU base | CPU changed | Elapsed base | Elapsed changed |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 12-0 | 15 | 1 | 11.048 | 10.205 | 9.079 | 8.559 |
| 12-0 | 15 | 2 | 11.975 | 10.937 | 11.671 | 10.755 |
| 12-0 | 60 | 1 | 16.737 | 14.325 | 16.103 | 15.115 |
| 12-0 | 60 | 2 | 17.753 | 13.137 | 17.325 | 12.585 |
| 12-1 | 15 | 1 | 4.284 | 4.025 | 4.058 | 4.472 |
| 12-1 | 15 | 2 | 5.471 | 3.416 | 5.829 | 3.332 |
| 12-1 | 60 | 1 | 10.717 | 7.204 | 9.752 | 6.714 |
| 12-1 | 60 | 2 | 11.236 | 7.450 | 11.684 | 6.989 |

Summing both directions and pairs gives 12.8% less process CPU at 15 Hz and 25.4% less at 60 Hz. The host was shared and one inbound 15 Hz run took longer by elapsed time. Two pairs on this city measure only the first three calls. They do not establish full-route timing, browser performance or equality of every road pose.
