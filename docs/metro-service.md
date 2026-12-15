# Metro service acceptance audit

Build the [two local packs](metro-extension.md) and check their SHA-256 hashes against the linked inventory. Run from the repository root with Node 20 or later.

```sh
npm ci
node qa/metro_service.mjs .local/metro-five/metro.rc .local/metro/metro.rc
```

After a source change, run `npm run build` before repeating the Node command. The [audit](../tooling/qa/metro_service.mts) accepts one or more pack paths. Missing files and failed checks return a nonzero exit status. Each completed pack prints one JSON record. `rides` and `drives` count successful cases. Each failed driving scenario reports a count and the first trip, starting stop, rate and error.

## Coverage

- For each of 3,838 dated trips, compare the three central departures against the feed. Use the fitted calls at the two outer stations. Check the current and following departure at every stop in the previous, current and next week. Wait through each gap between active runs, including the last service of the week.
- Start on foot at every boardable call, wait, board, alight and reboard the same train. Build the high-detail halls with the game station builder. Only the canvas paint operations use stand-ins. Cross each intermediate island on foot at 15 and 60 Hz, wait on the other side and board the return service.
- Sample the first trip of each distinct running-time pattern, the trip before the shortest headway and the final trip in each direction. Ride from each possible origin to the end and make the return connection. Drive each sampled leg at full power and step off after the doors open. At intermediate stops, reboard and check departure under automatic control.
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

The cab handoff keeps the actual train at the platform until its timetable catches up. If the driver steps off near departure, the train allows six seconds to board before leaving. The departure boards and seat view use the same adjusted departure. Only this train gets the extra boarding time. The direction clock is unchanged when the driver steps off.

Both packs passed the same audit after this change. The 208 extended and 112 central driving cases covered late shifts, early arrivals, taking over again and service handoffs. All 256 passenger rides passed. The minimum sampled spacing during delayed runs was 778.41 m on the extended section and 744.95 m on the central section. Both packs have the same 3,838 dated through trips. The three-station comparison has fewer boardable calls and longer gaps at the ends of the shorter modelled track.

These are CPU checks of the game service, journey, station geometry and walking controls. They do not test rendered alignment, keyboard bindings, announcement timing or GPU performance. Spacing checks sample positions and cannot exclude an overlap between samples. Full journeys use selected departures. The audit does not replay every trip at frame rate.
