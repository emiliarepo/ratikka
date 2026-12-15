# First departures at shared terminals

On the December 2026 service week, Saturday’s 07:30 selection for 5T
boards the 07:36 departure at H0238. The 06:50 inbound 7 becomes the
07:42 line 9. Its terminal reservation begins 22 seconds after the 5T
leaves. Stretching the approach over the whole available interval put
the 7 only 12.7 m from the berth at the passenger’s boarding time.
The 5T needed 39 m of clearance when it entered service 18 seconds
earlier. Separation correctly kept it outside the live fleet.

The same conflict affected Saturday 5T at 06:51, 07:06 and 07:21,
Saturday 7 at 06:20 and 06:35, and Sunday 1T at 10:50 and 9 at 10:56.
At the eight boarding times the incoming car was 6.6–17.2 m away.

## Planning

After reserving berths for a service day, compare each final approach
with depot entries at its platform. If the incoming car would already
occupy the clearance when a depot car appears, split the last leg into
two ordinary running sections. The car brakes to rest two centre spacings
short of the platform, leaving one spacing in reserve. It waits with
doors closed and starts the second section in time for the original
arrival. Existing loop queues keep their own positions. Short legs and
approaches without enough slack keep normal live separation.

Holding the incoming tram at the previous passenger platform until a
minimum-time run to the terminal would shift that departure by 251–387
seconds. The approach hold preserves every passenger call and handoff.
It is a simulated waiting position, not an observed HSL operating rule.

## Replay

Run from the repository root with the full packed city.

```sh
npm run build
node --test --test-concurrency=1 tests/start-slots.test.mjs tests/layovers.test.mjs
node qa/flow_sweep.mjs --starts --hz=15
node qa/flow_sweep.mjs --starts --hz=60
node qa/ajot.mjs web/city
node qa/service_acceptance.mjs --list web/city
```

The start sweep checks frame zero. The packed regression starts on foot
at each of the eight bookings, boards the actual car, compares its
position with the rider at each step, and follows the other car through
its handoff until its doors open.

## Depot protection on the 1.3.1 city

All 684 first departures passed at each cadence. The Saturday 07:30
5T replay with road traffic reached the next stop at both rates without
a frozen duty clock. Eight approaches used the new hold, lasting 257–378
seconds. Sampling directed rail gaps every half second across those legs
gave at least 54.57 m ahead and 426.01 m behind. These are timetable
measurements. Live traffic can still delay a car.

Before pooling compatible terminal loops, the weekly check covered
16,987 trips, 16,303 handoffs and 590 platform
visits. The same eight boarding and rail-gap regressions passed on the
separate line 15 city using its extended switch geometry.

With the [shared loop pairings](ajot.md#busy-termini) 673 central duties
start from the depot and 16,314 trips continue an earlier service. The
eight original regressions still exercise the same berth conflicts.
Reserve the 25-second dwell when setting departure times. Rejecting a
pair just because its printed turnaround is shorter can waste an entire
service interval. In the Saturday replay the 05:51 line 8 and 06:12
line 11 retain their 06:08 and 06:37 returns. Some tight turns leave
up to 25 seconds later to keep the doors open long enough.
