# Line 6 passenger and road checks

## Line 6 leaves Beta

The local client on geometry20 used paths `4d35b6e8b6aa` and traffic
`69341ed46836`. Both Saturday rides passed at 15 and 60 Hz. The 11:19
inbound ride cleared the earlier queue at both rates. The [matin40
matrix](#local-review-on-matin40) covers the weekday rides and transfers.

The [access check](line-6-visual-review.md#packed-access-check) passed
all 34 cases on both cities. The client matches the old H0807 record
to the 1T berth only when the corrected track positions agree within
1 mm. The packed network and timetable stay unchanged.

Run `.venv/bin/python qa/corridor_review.py --keys 6-0 6-1 --sections 0`
on geometry20. Both directions passed the clearance, door and exit checks.
The client rendered all stops at both rates after the Line 12 controls.
The cab view showed the crossing ahead of the tram at H0807. The drive
selector and Explore map both showed “6 Eiranranta – Arabia” without a badge.

## Local review on matin40

Client `9ca4c8f2971e` used the 4,732-cell city for the week of 14 December
2026. SHA-256 prefixes for paths, traffic, timetable, network and service
were `5245a8eee029`, `5b5d57aa50fd`, `221cf918a4d1`, `c4fbdb17cef8` and
`4a20749acba2`. The timetable matched all 676 outbound and 674 inbound
trips in the feed. All eight origins, eight transfers and four connector
checks matched the [platform results](#platform-checks).

All eight rides passed all 176 calls without a 30-second tram stall or
a 45-second road cycle. Saturday's 11:19 inbound tram cleared the earlier
queue site at both rates. Its delay peaked at H0312 and fell below two
seconds by H0310. All four outbound rides continued as 8-1 at H0327.

| Published departure | Calls per ride | Longest hold in s, 15 / 60 Hz | Peak delay in s, 15 / 60 Hz |
| --- | ---: | ---: | ---: |
| Mon 6-0 11:13 | 23 | 0.00 / 0.00 | 2.43 / 2.39 |
| Sat 6-0 11:09 | 23 | 0.00 / 0.00 | 1.73 / 1.68 |
| Mon 6-1 11:09 | 21 | 0.00 / 0.00 | 3.43 / 3.33 |
| Sat 6-1 11:19 | 21 | 7.53 / 7.57 | 19.20 / 19.13 |

The network scan found no failures or missing spans in 50,533 outbound
and 49,351 inbound samples. Four of five door probes reached H0807.
Three reached H0321, H0330, H0320 and H0802. Eight terrain warnings
clustered at Erottaja, Ylioppilastalo and Päärautatieasema.

The original matin40 review requested a follow-up. Inspect every stop from the cab, passenger seat and
street in both directions at 15 and 60 Hz. Walk the approaches at the
five flagged platforms. Check rail clearance at the terrain warnings,
the waterfront and Hämeentie side streets, and the menu and map labels
together. This review used no rendered frames.

### Traffic protocol for both lines

The [bounded checks](../.agents/skills/verify-traffic-protocol/SKILL.md)
covered 1,548 cycles, including 336 with no eligible exit. All five
failure lists were empty. Each of the five mutations produced a witness.
All nine Python tests and 118 Node tests passed across the runs. The
Leppävaara and two Fredrikinkatu regressions used the historical fixture
with paths `baa222724f6d` and traffic `fac36ca1c6cf`. The route replays
used `matin40` throughout.

### Reproduce the network scan for both lines

The scanner loads client modules beside the city directory. For an
external bake, set `CITY` to its absolute path and run this after `npm ci`
from the repository root.

```sh
(
  set -eu
  review=$(mktemp -d)
  trap 'rm -f "$review"/* && rmdir "$review"' EXIT
  for entry in "$PWD"/web/*; do
    [ "${entry##*/}" = city ] || ln -s "$entry" "$review/"
  done
  ln -s "$CITY" "$review/city"
  node qa/network.mjs "$review/city"
)
```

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
