# Following a manual or parked tram

Local integration work for line 12. The acceptance check is that both vehicles remain present through a pass on separate tracks, while a faster tram on the same rail stops behind a slower one. Followers must retain their identities, resume without a jump and only open doors at their actual stops. The public edition is unchanged.

## Operation

The simulation uses route metres at the centre of each car. The working spacing is 39 m for a 34 m car, allowing 5 m between ends on straight track. This is a simulation choice. The manual cab requests its existing service brake with a stopping allowance for jerk and reaction time, with a final travel bound in each gear. The scheduled follower uses a 1 m/s² stopping envelope and can regain at most 1.2 m/s per second up to its chart speed. It treats the leader's last position conservatively, so a moving queue can leave extra room.

Each session owns a Separation instance. In free running, entries come directly from the timetable. Once a follower loses time, the session advances a separate running clock for its physical uid, retaining its original service-day offset. A binary search in the current frame finds how much of the chart the car could actually traverse. This keeps position, door cycle, stop, departure countdown and change of ends on the same clock. A held vehicle remains present even past its planned finish. The first fully open frame of a delayed stop can recover surplus dwell. Keep at least 14 seconds between arrival and departure at intermediate calls and 25 seconds at origins, including linked handoffs. The normal opening and closing motion stays intact. A delay larger than the available dwell carries into the next leg. Closed-door layovers can also absorb delay before the next movement. Saves include the current run id, offset, chart time and speed. The underlying HSL data and nominal timetable are unchanged.

A new manual start takes over an occupied position within the spacing allowance, including a stationary linked departure at the same terminal berth. Subsequent refreshes exclude only the duty owned by the driver. Walking away leaves the parked vehicle in the simulation. The session patch removes the parked-car proximity filter. Rendering requires no separation test.

## Scope and gaps

- Equal route keys share longitudinal coordinates. The two duty paths of a linked terminal also share a berth. A reverse turn has an estimated 30 m switch allowance. Parallel tracks, bends, crossings and similar world positions alone never imply a common track.
- A fourth constructor argument can supply a signed distance function for shared rails. Return positive metres for a leader, negative for one behind and Infinity for unrelated paths. Use directed compiler edges and chainage transforms when adding common sections of 11, 12 and 13. No such network-wide mapping or junction dispatch is included yet.
- This is local following protection. It assumes vehicles enter with enough track space. It cannot resolve already overlapping saves, an independent service spawning inside an occupied origin, a queue extending beyond the first stop or conflicting movements through a switch. It does not repair conflicts between unmodified nominal duties.
- Short forward waits are stepped in at most half-second increments. Backward clock changes and jumps over an hour reset the queue. Starting a new journey normally resets it too. Selecting a live car at the same clock preserves the delayed samples. Station departure boards and the walking wait shortcut still use nominal service times, so a blocked departure may not be boardable when predicted.

## Reproduction

Run `node --test tests/separation.test.mjs` after integrating the session changes. The small fixture covers coincident independent paths, an explicit shared section, braking in both gears, three queued arrivals, expiry, save and recovery, map selection, boarding and takeover. With matching generated `web/city/paths.rc` and `timetable.rc`, the tests add a blocked linked berth in each direction and 28 line 12 sessions across both directions, seven HSL service days and 15 and 60 Hz. Each session holds the sixth stop through an arrival and then drives away, checking the following car's arrival and open doors.

The local surfaces checkout passed 71 Node tests including all 12 separation checks. The 12 checks also passed with the extended duty, route and service modules against the same line 12 city. These are CPU checks. Visual passes and validation on an expanded city are separate.

## Two trams at Finkensilta

Run `.venv/bin/python qa/passing.py` against the built game. A pair of scheduled services meet on the curve at the west end of the bridge. In the 14 December week the first example uses the 07:21 outbound and 07:20 inbound. The harness also looks up an equivalent pass in a newer snapshot.

At the two trams’ closest approach their centres were 3.66 m apart. The old visibility test treated a 36 m tangent at the player as straight track. It lost the inbound tram for 172 of 540 simulated frames at 60 Hz and 42 of 135 at 15 Hz. On an outbound manual takeover the same tram disappeared for 50 of 135 frames. Rendering now excludes only the vehicle under player control or displaced by it. The tests verify six passes, both directions, a stable physical tram object, visible sections, and a single instance of each service. All 1,620 simulated frames passed in Chromium on Metal, with a matching camera capture at 07:31:06. These are geometry and visibility tests, not frame-rate measurements.

## Road queue recovery

If road traffic alone prevents departure for 30 simulated seconds at a standstill, the service tram can creep at up to 1.8 m/s past the blockage. The exception ends at clear road, an intervening tram, a direction change, a stop or after 26 m. Objects stay visible, so the exceptional passage may briefly overlap a road vehicle. The normal timetable, doors and spacing between trams still apply. In the cab, keep applying power to use the same release. Braking cancels it. A timetable seek starts a fresh wait.

The 15 and 60 Hz fixtures in `tests/separation.test.mjs` check automatic recovery, the next platform visit, emergency braking and an occupied track.
