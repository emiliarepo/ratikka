# Line 6 passenger and road checks

**Line 6 remains Beta.** After the tight-bend correction, the Saturday 11:19 inbound replay served all 21 calls at both 15 and 60 Hz with no persistent road cycle or tram stall. The controller keeps the only physically clear turn available when both paths clip the wider planning margin. The [queue regression](../tooling/tests/queue-exit.test.mts) checks both vehicle orderings and body clearance. Repeat the full matrix and inspect the street approaches before promotion.

## Before the tight-bend correction

Six of eight full replays passed on the local
`matin-fixed21` bake. All eight served every passenger stop (176 calls)
without a 30-second tram stall. On Saturday’s 11:19 departure in direction
6-1, road users `12000065` and `12001015` blocked each other from 11:35:00
through 11:35:45 at both rates. This failed the road check even though the
tram reached H0826. The earlier geometry20 runs had no persistent cycle.

All four 6-0 rides continued at H0327 on the assigned vehicle as 8-1
(Monday 11:54, Saturday 11:48). The 6-1 connector was tested separately.

| Published departure | Calls per ride | Longest hold in s, 15 / 60 Hz | Peak delay in s, 15 / 60 Hz |
| --- | ---: | ---: | ---: |
| Mon 6-0 11:13 | 23 | 0 / 0 | 2.43 / 2.39 |
| Sat 6-0 11:09 | 23 | 1.00 / 1.22 | 10.60 / 10.65 |
| Mon 6-1 11:09 | 21 | 0 / 0 | 3.43 / 3.33 |
| Sat 6-1 11:19 | 21 | 7.53 / 7.57 | 19.20 / 19.13 |

Saturday's 6-1 delay peaked at H0312 and fell to 1.72 / 1.67 seconds at
H0310. Monday reached H0312 with 1.67 seconds of delay at both rates.
The sample covers four departures on one local bake.

Local client `3f7e9046c240`, week of 14 December 2026. SHA-256 prefixes
for paths, traffic, timetable, network and the included service feed are
`f5c4eca49104`, `8ab40d1805f5`, `221cf918a4d1`, `c4fbdb17cef8` and
`4a20749acba2`. The feed matched 676 trips on 6-0 and 674 on 6-1.
Street access and menu and map labels still need inspection.

## Reproduce on an expanded bake

From the repository root, set CITY to the new bake and FEED to its matching
service file. The temporary directory links inputs without modifying the bake.
Check the listed trip IDs before comparing results across cities.

```sh
npm ci
CITY="$PWD/web/city"
FEED="$CITY/service.rc"
(
  set -eu
  review=$(mktemp -d)
  trap 'rm -f "$review"/* && rmdir "$review"' EXIT
  for input in city.json paths.rc timetable.rc network.rc traffic.rc tiles; do
    ln -s "$CITY/$input" "$review/$input"
  done
  ln -s "$FEED" "$review/service.rc"
  failed=0
  for mode in list origin transfer connector; do
    node qa/service_acceptance.mjs "$review" 6 "--$mode" || failed=1
  done
  for key in 6-0 6-1; do
    for day in Mon Sat; do
      for hz in 15 60; do
        node qa/line6_review.mjs "$review" "$key" "$day" "$hz" || failed=1
      done
    done
  done
  exit "$failed"
)
```

The [ride harness](../tooling/qa/line6_review.mts) starts a fresh session
on foot eight seconds before the first linked departure at or after
40,000 service-day seconds. It checks the assigned vehicle, stop order,
stationary berth, alighting and reboarding, and displacement at each step.
It uses the [service limits](service-acceptance.md#reproduce) of under
45 seconds continuously frozen and under 300 seconds late. Delay measures
the first door opening above 90% against the adjusted arrival. The origin
uses adjusted departure. Monday's published 11:13 departure on 6-0 has an
adjusted start 49.63 seconds later. The other three sampled
starts match publication.

The road observer records a tram pinned by traffic for 30 seconds under
demand, excluding deliberate yields. The [queue monitor](../tooling/qa/flow_sweep.mts)
checks all active road actors once per simulated second for the same
directed blocking cycle persisting for 45 seconds. Both checks include
other traffic around the passenger. These runs do not measure body clearance.

## Platform checks

All eight origin checks found the assigned car stationary with doors open.
All eight independent transfers passed. Elapsed seconds include initial
boarding and alighting. A delayed through passenger may miss these connections.

| Published departure | Platform | Connection | Seconds at 15 / 60 Hz |
| --- | --- | --- | ---: |
| Mon 6-0 11:13 | H0803 | 3-0 | 34.60 / 34.55 |
| Sat 6-0 11:09 | H0801 | 3-0 | 78.07 / 78.07 |
| Mon 6-1 11:09 | H0702 | 10-1 | 114.87 / 114.87 |
| Sat 6-1 11:19 | H0302 | 7-1 | 31.60 / 31.55 |

The passenger leaves 6-1 at H0826. Four separate approaches followed
the same vehicle over the empty connector to H0827, where it became 6-0.
Reboarding passed at both rates on both days with no frozen clock and
1.67 seconds of delay.
