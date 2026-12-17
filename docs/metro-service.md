# Metro service acceptance audit

Build the [local sections](metro-kulosaari.md#reproduce-the-pack) and check their SHA-256 hashes against the linked inventory. Run from the repository root with Node 20 or later.

```sh
npm ci
node qa/metro_service.mjs .local/{metro-kulosaari,metro-daylight,metro-east,metro-five,metro}/metro.rc
```

After a source change, run `npm run build` before repeating the Node command. The [audit](../tooling/qa/metro_service.mts) accepts one or more pack paths. Missing files and failed checks return a nonzero exit status. Each completed pack prints one JSON record. `rides` and `drives` count successful cases. Each failed driving scenario reports a count and the first trip, starting stop, rate and error.

## Coverage

The eight-station replay covers 3,838 dated runs, 308 passenger journeys
and 340 manual driving cases. In the delayed runs the smallest sampled
centre distance was 91.40 m. The carriages together measure 88.22 m.

The train planner works outwards from Rautatientori in either direction.
Using the midpoint of the installed route moved some central calls when
Kulosaari opened. All three central departure times now match the source
on all five route lengths. The 470 eastbound trains that need an extra
28 seconds to reach Kalasatama recover eight of those seconds by Kulosaari.
No westbound departure from Kulosaari moves. These are fitted simulation
times. The input file retains the published minute values.

- For each of 3,838 dated trips, compare the three central departures against the feed. Use fitted calls on the outer legs. Check the current and following departure at every stop in the previous, current and next week. Wait through each gap between active runs, including the last service of the week.
- Start on foot at every boardable call, wait, board, alight and reboard the same train. Build the high-detail halls with the game station builder. Only the canvas paint operations use stand-ins. Cross each intermediate island on foot at 15 and 60 Hz, wait on the other side and board the return service.
- Sample the first trip of each distinct running-time pattern, the trip before the shortest headway and the final trip in each direction. Ride from each possible origin to the end and make the return connection. Drive each sampled leg under power, brake manually at intermediate platforms and step off after the doors open. At intermediate stops, reboard and check departure under automatic control.
- Run passenger and driving cases at 15 and 60 Hz with both normal and 4× time steps. Take over a passenger train, hold for five minutes at the origin, brake to rest, restart and serve each remaining stop. Separate cases use the emergency brake and hold for two minutes in a tunnel, hold four minutes at an intermediate platform, or give up the controls after five minutes alongside another active train.
- Check every pair on the same track at whole seconds across the week, at call midpoints and at each driving step. `minSpacing` and `minDelayedSpacing` measure sampled centre distances in metres. The minimum allowed distance is the M300 length. At handoff, check that each visible train keeps its position.
- Reject boarding after departure, starting a ride at the last stop, taking over in motion and opening doors between stops. Inject duplicate trains, a one-centimetre overlap and closed doors at a boarding call to check that the audit rejects each fault.

## Local baseline

On `78a84e4` the audit exited 1. The five-stop pack supplied 824 obstacles and the three-stop pack supplied 594. The weekly checks and sampled passenger journeys passed on both packs.

| Stops | Boardable calls | Gaps | Rides | Driving failures |
| ---: | ---: | ---: | ---: | ---: |
| 5 | 15,352 | 204 | 176 | 172 of 208 |
| 3 | 7,676 | 1,238 | 80 | 76 of 112 |

On the first eastbound run, driving one leg and alighting two seconds after opening the doors moved the train back 184.11 m on the five-stop pack. Reboarding failed. After a five-minute hold, alighting also moved another train back 54.91 m on the five-stop pack.

## Return to automatic service

An early driver can get off and reboard the same train at its actual position. A handoff near departure allows at least six seconds to board. A manual arrival starts a full platform dwell, even when the train arrives late with the power handle engaged.

The first version passed the ordinary journey checks. Repeated handoffs then revealed a collision. After 17 cycles of alighting, boarding, taking over and waiting six seconds, two 88.22 m trains were just 21.60 m apart. A separate five-minute halt made a background train travel at 102.87 m/s while indicating 16.72 m/s.

The dispatcher now records an absolute departure delay per train and stop. A blocked train waits at the preceding platform. The next one can wait a station farther back, or at the tunnel entrance. A train held at the entrance accelerates from rest. Services ahead of the driver continue on their own schedules. No published call in the pack changes. The station boards, passenger view and driver all read the same adjusted times.

Repeat the journey tests for both packs. They exercise 52 successive cab handoffs per direction and simulation rate, then require the queued train to serve the released platform. A ten-minute hold also checks that the train ahead keeps its original position and speed and that the delayed train can reach the next stop. The Sunday timetable test checks late service past midnight and rejects overlapping departures across the week boundary.

```sh
for pack in .local/metro-five/metro.rc .local/metro/metro.rc
do
  METRO_FILE="$pack" node --test tests/metro-{journey,service,displays}.test.mjs
done
```

All 208 extended and 112 central driving cases and 256 passenger rides passed the audit. The minimum sampled centre spacing during delayed runs was 91.28 m on the five-station section and 91.30 m on the three-station section. Both packs have the same 3,838 dated through trips. The three-station comparison has fewer boardable calls and longer gaps at the ends of the shorter modelled track.

These are CPU checks of the game service, journey, station geometry and walking controls. They do not test rendered alignment, keyboard bindings, announcement timing or GPU performance. Spacing checks sample positions and cannot exclude an overlap between samples. Full journeys use selected departures. The audit does not replay every trip at frame rate.
