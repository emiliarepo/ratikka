# Tram service

Read this before changing timetables, vehicle duties, terminals, queues between trams, or how a ride starts and ends. Road traffic is in [traffic](traffic.md).

## Data

The timetable is one HSL GTFS week starting 14 December 2026. See [surveys](surveys.md#hsl-timetable). `timetable.rc` keeps the original HSL times, which the game shows as published. `run.arrive` and `run.depart` are a separate chart that a tram can physically follow. Rounded and repeated stop times in the feed need that adjustment.

- Times are service-day seconds and can pass midnight. Use the trip's service date, not the clock.
- HSL gives no vehicle blocks. Which car takes the next trip, where it waits and for how long are choices made by the simulation.
- H and N services stay off the playable list. SpåraKOFF appears now and then in ordinary traffic, and that should stay rare.
- `run.uid` names a dated trip. The entry's `uid` names the physical car and stays the same across a change of line. Use it for takeover and to avoid drawing a car twice. Fleet numbers are illustrative.

## Duties

[`DutyTable`](../src/travel/duties.ts) links each arrival to a later departure. [`turns.py`](../compiler/turns.py) and [`central.py`](../compiler/central.py) supply the turns. A turn has a `to` route and a `reverse` flag. Forward turns need enough common rail for the whole 34 m car.

- A car boards as soon as it and the platform are ready, and waits with open doors.
- A following car gets 22 seconds after a departure. Origins keep at least 25 seconds for boarding and intermediate stops 14 seconds.
- Compatible lines can swap at a shared terminal: 11 and 13 at Maistraatintori, 6 and 8 at Arabianranta, 1T, 5T, 7 and 9 at Länsiterminaali 2.
- Weekday 1 and 5 have no weekend trips. 1T and 5T run only at weekends, in the order 5T-0, 5T-1, 1T-0, 1T-1.
- At Yliskylä the arriving car uses crossover w1354191065 and reverses at H0889. The second island stays as scenery. Line 13 turns through the Nihti loop from H0871 to H0870 without passengers. It waits in the loop until its next departure, some five minutes on weekdays, because line 12 calls at both platforms in between.
- If a car from the depot would appear where an arriving car is already standing, the arriving car first waits at the stop before with its doors open ([`start_slots.ts`](../src/travel/start-slots.ts)). When another car needs that stop, it waits 78 m short of the platform behind closed doors. This keeps early Saturday and Sunday departures from being blocked, and costs up to about six minutes.

Holding positions at Nihti (219, 274 and 345 m before H0870) and Maistraatintori (120, 165 and 228 m before H0606) are estimates and need a check in the field or against an operating plan.

## Driver shifts

A shift follows one vehicle through its next one, two or four linked trips. The player takes the place of the scheduled vehicle, so its own car stays away for the whole duty. A shared loop can lead to several lines. The shift then turns onto the line its vehicle is linked to.

HSL publishes no vehicle blocks, so the links are the game's own and a shift never changes vehicle. Commuter trains and the Metro have no linked return trips in the game. Their shifts are single trips.

[`driver-shift.ts`](../src/travel/driver-shift.ts) scores every vehicle in the same way:

| Part | Points | Measure |
| --- | ---: | --- |
| On time | 40 | Leaving a served stop between 30 s early and 2 min late. The final arrival may be early. |
| Smoothness | 25 | Hard brakes, wheel slip and stops that end with a jerk, for each stop |
| Doors | 20 | Stops where the doors opened |
| Speed | 15 | Share of the driving time within the limit. The Metro's train control keeps to it by itself. |

A stop is smooth when the brake has eased to 0.6 m/s² or less in the last half second. One that ends on the full service brake costs a fifth of a hard brake.

The time during which another vehicle or a crossing holds the player back is taken off the delay. It lasts until the delay has been made up. Hard braking for traffic is not counted either.

## Trams behind trams

[`Separation`](../src/travel/separation.ts) keeps 39 m between car centres on the same rail, including shared rail of different lines. A held car keeps its identity and never disappears. At a merge the nearer car goes first, with the route key as a tie break. Trams also yield where two lines cross on the level.

- Only linked berths, equal route keys and the sharing table imply common track. Parallel or nearby rails never do.
- Late cars recover time from surplus dwell. A long delay moves into the next leg.
- After a time jump the last three minutes of traffic are rebuilt. Older disruption is lost.
- Late cars never shorten a stand that belongs to their driver (`run.stands`).
- Departure boards still show nominal times, so a blocked tram can be later than its board.

Passengers riding fast (8×) skip road detail far from the route. Trams always keep full track, stop and door logic.

## How a tram is driven

[`manner.ts`](../src/travel/manner.ts) notes how a tram is driven from stop to stop: the speed every half second, how long it stood, how late it left and where it rang. A run of the timetable can be given such a manner. The notes are a few kB, the last three rides are kept, and they never leave the device.

- Only `arrive`, `depart` and the speeds on each leg (`run.driven`) change. `Separation`, the signals and the road reservations read the place and speed of that tram as they do for any other, and nothing in them knows about it.
- It never leaves before its chart, never exceeds the limit of the track or a bend, and stands at least the usual 14 seconds. It repeats at most 90 seconds at a stop and 3 minutes of delay.
- It is back on its chart when it leaves for its last leg. Layovers, shared terminals and its next trip therefore stay as they were. A leg that would not leave time for that is driven as usual.
- The times change only while the tram and the stop where they begin are out of sight, and go back when the trip is over. A reload also puts them back.

## Accepting a line

A line is ready for players after whole rides pass in both directions at 15 and 60 Hz, on a weekday and a weekend day where it runs, with boarding at every stop, the turn, a transfer and the side streets.

```sh
node qa/service_acceptance.mjs web/city --list
node qa/service_acceptance.mjs web/city 5 9
node qa/service_acceptance.mjs web/city 5 9 --transfer
node qa/service_acceptance.mjs web/city 8 --origin
node qa/service_acceptance.mjs web/city 8 9 --connector
```

A full ride boards eight seconds before departure, leaves and reboards at every stop and flags a 45 second freeze or a 300 second delay. `--at 5-0=4850` checks a short stretch of track. Loading a city, starting mid-route and starting on foot all change the traffic around you, so state which one a result used.

`node qa/fleet_acceptance.mjs` checks saves and vehicle choice against an old and a current city. The old one must refuse an X54 where its platforms do not fit.

[Line 9](line-9-review.md) is kept as a worked example of a full review, with the traffic cases the protocol checks use.

## Gaps

- Trams obey signals only at Hopealaakso (city junction 655), where OSM maps the tram heads. Timetable trams stop there, and the player loses ten points of a shift for each signal passed at stop. No open source says what the heads at other junctions do for trams, so trams there only give way to what is in their path, and [the heads show just that](traffic.md#signals-and-signs).
- Segment timing, acceleration and many limits are approximations.
- No depot moves or overnight vehicle assignment beyond the reviewed starts.
- The tight Käpylä loop leaves 0.155–1.006 m at the doors. Do not claim level boarding there.
