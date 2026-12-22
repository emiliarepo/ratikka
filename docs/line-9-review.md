# Line 9 on the expanded city

Use this when you work around Ilmala or on Line 9 traffic. The results are from December 2026 test cities, named matin40 and geometry20. Repeat a check before relying on it for a newer city.

## Line 9 leaves Beta

On geometry20, Saturday’s 11:13 outbound tram served all 27 calls at
15 and 60 Hz without a persistent road cycle or tram stall. The
[matin40 matrix](#local-review-on-matin40) covers both directions,
transfers and the empty connector. The local selector and Explore map
both showed “9 Länsiterminaali 2 – Ilmala” without a badge.

Run `.venv/bin/python qa/corridor_review.py --keys 9-0 9-1 --sections 0`
on geometry20. The client rendered all stops at both rates. The scan
passed both directions with the Pasilansilta mesh and walking surface
loaded. Omitting the bridge had put the rail comparison on the ground
below the deck and blocked the H0664 and H0665 exit probes.
Run `node --test tests/pasila2.test.mjs tests/approaches.test.mjs`
for both levels at Pasila and the Ilmalantori loop and plaza.

The [Hakamäentie footways](#ilmalantori-visual-recheck-on-matin40)
north of the plaza still need a separate check after the compiler repairs
reach a full bake. On geometry20 the walk along w28520543 was blocked.
On matin40 the main deck paths and lower road passed both ways with
the starting level specified, but the three short footways still had
incorrect end levels. None forms part of the platform exits or tram loop.

## Local review on matin40

The [Line 6 review](service.md) identifies
the client, city files and shared traffic protocol results. The feed
matched 724 outbound and 701 inbound trips. All eight origins and eight
independent transfers passed. Saturday's H0824 change to 7-0 took
269.13 s at 15 Hz and 226.00 s at 60 Hz. All four separate approaches
from H0623 to H0622 continued as 9-1 with a peak delay of 1.67 s.

All eight passenger rides passed all 216 calls. The four inbound rides
continued as 7-0 at H0239. The longest hold and peak delay both occurred
on Monday inbound at 15 Hz.

| Published departure | Longest hold in s, 15 / 60 Hz | Peak delay in s, 15 / 60 Hz |
| --- | ---: | ---: |
| Mon 9-0 11:07 | 12.00 / 12.05 | 33.98 / 33.93 |
| Sat 9-0 11:13 | 6.67 / 6.73 | 12.99 / 12.94 |
| Mon 9-1 11:14 | 20.87 / 8.08 | 52.21 / 31.64 |
| Sat 9-1 11:17 | 15.40 / 15.48 | 21.90 / 21.98 |

The network scan found no failures or missing spans in 59,689 outbound
and 60,073 inbound samples. Three of five door probes reached H0257
and H0652. The other 16 warnings concerned terrain at Simonkatu,
Sturenkatu, Asemapäällikönkatu, Esterinportti, Eevanmäki and Länsilinkki.

Repeat the [visual and pedestrian checks](#repeat-the-visual-checks)
on this bake. Verify both terminal signs after the destination correction
and compare the selector with the map. From H0622 inspect the plaza edge,
then walk the lower road. Check the two footway ends beyond the Hakamäentie
deck outlines and the intermediate railway level separately. The earlier
captures below predate this bake.

### Saturday outbound road cycle

Seven of eight full traffic sweeps passed. Saturday outbound passed at
15 Hz and failed at 60 Hz. Both Saturday 11:49:42 inbound starts passed
at both rates, from the platform and between stops.

From the [temporary review directory](#reproduce-the-expanded-city-checks)
run `node "$root/qa/flow_sweep.mjs" --case=9-0,5,11:13,0,26,board --hz=60`.
The tram served all 27 calls. The road observer recorded the same two
cars blocking each other from 11:45:20 through 11:46:05 on way `73849836`.
A second run with request tracing reproduced the same cycle and times.

| Car | Local x, z in metres | Next way after 73849836 | First blocked sample |
| --- | --- | --- | ---: |
| 12000893 | −88.50, −2555.91 | 73852088 | 13 m |
| 12001048 | −97.85, −2545.62 | 73852092 | 11 m |

Both cars approached the rails before either secured room to leave.
Car 12001048 advanced from (−98.7, −2544.6) while 12000893 waited
at the crossing. Once the rail holds cleared, each driver's
planned path still met the other car's padded body before the 16 m exit.
The [controller](../src/life/traffic/index.ts) set both movement limits to zero
in `request`, before arbitration. Neither driver qualified for
`breakExitCycles`, which can release a courtesy hold only with clear
space beyond the exit. Check the approach before both cars reach their
stop lines. The blocked samples measure predicted overlap. The sweep detected no contact.

## Ilmalantori visual recheck on matin40

Chromium 160 on M1 Max Metal, client `06bd591f`, at 15 and 60 Hz.
Both directions and all 54 boarding points passed, with seven pole
detours. H0622 showed Länsisatama and H0238 showed Ilmala. The selector
and map agreed. This visual run did not retest Saturday traffic.

Walk the centreline of each way from both ends in 10 cm steps. Check
the selected surface and height at each end as well as completion.
The same failures appeared at both rates. Coordinates are local X/Z metres.

| Way | From the deck | Reverse start |
| --- | --- | --- |
| `w28520543` | Stops after 4.7 m at −1463.04, −4297.74 | Pavement at 25.43 m |
| `w466101182` | Stops after 6.6 m at −1379.33, −4219.69 | Setts at 22.96 m |
| `w466101184` | Completes at 35.05 m | Setts at 21.45 m |

Both main deck paths and all three lower-road segments passed both ways.
Maximum longitudinal steps on `w38325505`, `w1069057028` and `w25361757`
fell from 53, 69 and 61 cm to 6, 8 and 11 cm respectively. Jagged slopes
remain beside the lower road. The intermediate railway was missing at
the inspected crossing. Preserve the separate road levels when repairing
the approach paths.

## Passenger and traffic review on matin-fixed21

All eight passenger replays on the local `matin-fixed21`
bake passed all 216 calls. Both inbound departures continued as 7-0 at
H0239 at both rates. Four separate connector checks passed from H0623
to H0622 into 9-1, with a peak delay of 1.67 s. All eight origins and
eight independent transfers passed. The longest interchange was Saturday
at H0824 onto 7-0 (268.93 s at 15 Hz and 253.17 s at 60 Hz).

| Published departure | Calls per ride | Longest hold in s, 15 / 60 Hz | Peak delay in s, 15 / 60 Hz |
| --- | ---: | ---: | ---: |
| Mon 9-0 11:07 | 27 | 9.40 / 9.53 | 30.78 / 30.73 |
| Sat 9-0 11:13 | 27 | 6.67 / 6.73 | 12.99 / 12.94 |
| Mon 9-1 11:14 | 27 | 0 / 0 | 4.32 / 4.05 |
| Sat 9-1 11:17 | 27 | 15.47 / 15.53 | 20.31 / 20.27 |

Local client `3f7e9046c240`, week of 14 December 2026. SHA-256 prefixes
for paths, traffic, timetable, network and the included service feed are
`f5c4eca49104`, `8ab40d1805f5`, `221cf918a4d1`, `c4fbdb17cef8` and
`4a20749acba2`. The feed matched 724 trips on 9-0 and 701 on 9-1.

The separate traffic sweep passed all eight full rides and four short
Saturday checks on 9-1 (mid-route and boarding starts at both rates).
No 30-second road stall or 45-second blocking cycle triggered an alarm.

## Visual and pedestrian review on matin-fixed21

On 20 December 2026 client `a41d420f012d` loaded 4,685 tiles in the
city index. All five hashes above matched. Chromium 160 used Metal on
an Apple M1 Max. The drive selector and Explore map both showed
“9 Länsiterminaali 2 – Ilmala Beta”. All eight independent transfers
passed again, including H0664 to 2-1, H0824 to 7-0 and H0665 to 7-1.

**Before the [destination correction](https://github.com/emiliarepo/ratikka/pull/429).** Stand at the Ilmalantori boarding
point for 9-1 and face the pole beside the railing. It reads “9 Ilmala”
at both rates. The departing tram goes to Länsisatama. The packed
platform takes its track from the empty extension of 9-0 at 9,890.352 m.
[Stop furniture](../src/town/track/index.ts) takes the destination from that
track. Check the opposite terminal too. The H0238 shelter lists 9
with other services under Länsisatama even though 9 leaves for Ilmala.
Keep the directory labels separate from these static signs.

**Terrain beyond the railing.** From H0622 at local (−1431.70, −4191.16)
look left of the sign. Long, jagged earth faces flank the roads below
the plaza. The 12 m platform walk itself had only 4.5 cm cumulative
height change. Check the lower roads separately before treating those
faces as traversable. Repeated façades and sparse harbour scenery remain.

All 54 boarding points were clear at both render rates. The ground
probe walked 12 m both ways at 47. At H0822, H0824, H0655, H0659,
H0658, H0654 and H0231 it hit the pole 1.45 m along the platform.
All seven passed both ways with a 55 cm sidestep towards the tram,
3 m along and a return to the walking line. Kampintori passed 153
steps each way. Ground probes use 10 cm steps independent of frame
rate and omit moving crowds.

For side views, offset the boarding point 8 m perpendicular to the
track on each side at H0238, H0239, H0626, H0627, H0658, H0664,
H0665, H0824 and H0825. Look back at the boarding point with a 65°
field of view. Sixteen of 18 starts allowed the walk in both directions.
Two offsets landed on obstacles at H0626 (−1488.58, −3719.03) and
H0825 (−823.88, 224.16). Both stops were reachable from the opposite
side. These probes include rail crossings and platform steps.

### Repeat the visual checks

The script for this check, `line9_review.py`, is deleted. The last
commit that has it is `cc2f710c`. Line 12 controls ran first in both
directions. The 14 Line 9 starts covered the harbour, Kamppi, Pasila,
Ilmala and former queue sites at 15 and 60 Hz. All advanced
under power with no tile or WebGL errors. The platform views to look at
first were `walk-9-1-H0622.png` and `walk-9-0-H0238.png`.

The supplemental captures used 800 × 500, summer cloud at 13:00.
Repeat the platform views with the low preset at 15 Hz. For each of
the first 27 stops per direction, start a manual Valmet 20 m before
the packed stop distance at quality 1 with shadows and optics off.
At each rate take four full-power frames in cab then four in saloon
seat 6. The 216 frames saved as `front-KEY-CODE-HZ.jpg` and
`window-KEY-CODE-HZ.jpg` showed no broken approach. Passing trams
obscured some windows, including H0610 and H0304. These short starts
do not establish continuous clearance for every scheduled vehicle.
Screenshots remain local. No service label or public build changed.

## Reproduce the expanded city checks

Set CITY to the absolute path of the prepared bake. The [traffic sweep](traffic.md)
reads `web/city` relative to its working directory.

```sh
npm run build
for mode in list origin transfer connector; do
  node qa/service_acceptance.mjs "$CITY" 9 "--$mode"
done
node qa/service_acceptance.mjs "$CITY" 9
(
  root=$PWD
  review=$(mktemp -d) || exit 1
  cd "$review" || exit 1
  mkdir web && ln -s "$CITY" web/city || exit 1
  trap 'unlink web/city && rmdir web && cd "$root" && rmdir "$review"' EXIT
  failed=0
  for hz in 15 60; do
    node "$root/qa/flow_sweep.mjs" --hz="$hz" \
      --case=9-0,0,11:07,0,26,board --case=9-0,5,11:13,0,26,board \
      --case=9-1,0,11:14,0,26,board --case=9-1,5,11:17,0,26,board \
      --case=9-1,5,11:49:42,11,12,mid --case=9-1,5,11:49:42,11,12,board || failed=1
  done
  exit "$failed"
)
```

With the [shared-track turn fix](traffic.md)
merged in #401, the earlier geometry20 replay passed all eight rides.
The longest hold was 15.48 s and the maximum delay was 24.34 s.

## Historical review on 1.4.0

Four of eight full rides passed. The passenger reached
154 of 216 calls. Four trips stopped in road queues for at least 180 s.

Local review of 1.4.0 at `2b792ee4750c3149ee2f6373f3590369fb89bdb6`.
The [release criteria](service.md#accepting-a-line) apply to the service
in both directions. The review changes no label or published file.

### Original inputs and commands

Use the expanded 3,632-cell city for 14–20 December 2026. SHA-256 prefixes
are `baa222724f6d` for paths, `221cf918a4d1` for timetable, `80863c6c2dde`
for traffic, `4a20749acba2` for service and `c4fbdb17cef8` for network.
An earlier local rehearsal used different paths
and traffic. Its Monday 11:14 freezes after H0277 at 15 Hz and H0825 at
60 Hz and Saturday 11:17 freezes after H0344 are the regression cases.

```sh
npm ci
nice -n 12 node qa/service_acceptance.mjs web/city 9 --list
nice -n 12 node qa/service_acceptance.mjs web/city 9
nice -n 12 node qa/service_acceptance.mjs web/city 9 --connector
nice -n 12 node qa/service_acceptance.mjs web/city 9 --origin
nice -n 12 node qa/service_acceptance.mjs web/city 9 --transfer
nice -n 12 node qa/network.mjs web/city
nice -n 12 node qa/service_acceptance.mjs web/city 9 \
  --at 9-0=1087.96 --at 9-0=7654.88 --at 9-0=7817.88 \
  --at 9-1=2189 --at 9-1=2330.82 --at 9-1=4200.602 --at 9-1=7270.61 \
  --at 9-1=7451.5 --at 9-1=8915.5 --at 9-1=9885.5
nice -n 12 node qa/service_acceptance.mjs web/city 9 --at 9-0=2663.5 --at 9-1=3144
nice -n 12 node --test --test-concurrency=1 tests/civic.test.mjs tests/approaches.test.mjs
```

The [visual check](#repeat-the-visual-checks) ran after these.

### Coverage on 1.4.0

The feed and timetable match for 724 trips from West Terminal 2 and
701 from Ilmala. All four selected starts match published departures.
The largest adjusted start slips elsewhere in the week are 113.55 s on
Sunday outbound and 74.84 s inbound. The selector and map both displayed
“9 Länsiterminaali 2 – Ilmala Beta”. Recheck them together after any
label change. The samples do not cover every departure or Sunday traffic.

### Full rides

Each replay starts eight seconds before departure, boards the assigned
tram and checks alighting and reboarding at each passenger call. The
[service procedure](service.md) requires a hold
under 45 s and a delay under 300 s. Successful rows give peak hold
and delay in seconds. Failures give the last call reached.

| Direction | Day | Start | 15 Hz | 60 Hz |
| --- | --- | --- | --- | --- |
| 9-0 | Mon | 11:07 | 27 calls, 6.40 / 24.34 | 27 calls, 6.48 / 24.24 |
| 9-0 | Sat | 11:13 | 7 calls, H0822 | 7 calls, H0822 |
| 9-1 | Mon | 11:14 | 24 calls, H0277 | 8 calls, H0658 |
| 9-1 | Sat | 11:17 | 27 calls, 6.00 / 12.83 | 27 calls, 6.03 / 12.76 |

The two Saturday inbound runs passed H0344 and became 7-0 at H0239.
Monday inbound never reached the handoff. Both outbound departures
had a scheduled 7-1 predecessor and passed walk-up boarding at H0238.
That snapshot does not test the incoming ride on 7. All eight origin
checks passed. The four separate Ilmalantori approaches retained the
same vehicle over the empty H0623–H0622 connector into 9-1 and allowed
reboarding, with peak delay 1.67 s. The full outbound replay ends on
foot at H0623.

All eight independent transfers passed. Monday outbound changed to
2-1 at H0664, Saturday outbound to 7-0 at H0824, and both inbound
samples to 7-1 at H0665. The H0824 change took 226 s in both trials.
The full Saturday ride stalled before that stop. Starting at the
platform tests the interchange only.

### Track and street observations

The network scan covered 59,689 outbound and 60,073 inbound samples
without failures or missing spans. The largest support gaps were 72.3 mm
near Eevanmäki and 94.3 mm near Kanariankatu. The Pasila crossing left
at least 1.53 m beyond the 3.6 m clearance requirement in both directions.
Of 18 warnings, 16 concern coarse terrain at Simonkatu, Sturenkatu,
Asemapäällikönkatu, Esterinportti, Eevanmäki or Länsilinkki. Three of
five door probes reached H0257 and H0652. The remaining platforms passed
all five, including H0232. These are geometric probes, separate from the
actual alighting and boarding checks.

All 13 civic and approach tests passed without skips. All 48 fresh
Valmet approaches cleared the selected bends, Pasila crossing and old
and new freeze sites. Peak section travel per step was 0.747 m at
15 Hz and 0.187 m at 60 Hz. Peak yaw changes were 0.01944 and 0.00488
radians. The largest initial queue correction was 25.64 m backwards
on the Monday approach to 2,330.82 m. These snapshots start with
different traffic and stock from the full Monday inbound ride.

The headless client saved the first and last rendered frames of a second
under power after four seconds of acceleration at 13:00 in summer cloud.
The 15 and 60 Hz runs use fresh manual starts, with line 12 in both
directions first. Cab samples cover Saukonkatu, Pasila, Ilmalantori and
the three former inbound freeze locations, plus the two new stops in traffic.
The manual cab uses the default Valmet on line 9. Monday’s inbound
scheduled service used an X34. Passenger windows cover both
directions near Ilmala and the outbound approach to Kamppi. Repeated
façades and sparse harbour scenery remain visible. These short views
cannot establish clearance for every vehicle throughout a full duty.

All 54 passenger boarding points had an unblocked pedestrian view.
The 12 m straight walk worked both ways at 47. At H0822, H0824, H0655,
H0659, H0658, H0654 and H0231 the straight probe hit a stop pole on a
1.45–1.70 m platform. The collision was present 1.45 m from the start,
matching the difference between the boarding and pole offsets. A 55 cm
sidestep towards the tram, 3 m along the platform and a return to the
original line cleared all seven both ways. The Kampintori side street
passed 153 steps each way. These static ground walks omit moving crowds.

### Blocked crossings on 1.4.0

```sh
for hz in 15 60; do
  nice -n 12 node qa/flow_sweep.mjs --case=9-0,5,11:13,0,7,board --hz="$hz"
  nice -n 12 node qa/flow_sweep.mjs --case=9-1,0,11:14,0,26,board --hz="$hz"
done
```

All four traffic traces raised the 30-second road alarm. In each case
the first eight-second freeze and the alarm showed the same queue.
Distances below follow the packed path from its extended origin.

- **Saturday 9-0, both rates.** At 2,663.5 m the Valmet waited for
  car 12000217 on way 8014831 at (−882.82, 376.53). The car waited for
  that tram. A 7-1 at 9,094 m also waited behind cars 12000185 and
  12000195 in the same queue. Starting the 15 Hz walk 0.1 s earlier
  or later still reached a 45 s freeze, now behind 12000206 on way
  217847706 at 2,649.5 or 2,656.5 m respectively. Moving the final
  point of way 8014831 and the two matching turn starts by ±0.1 m in
  local z, in memory, gave 2,656.5 m in both trials. Changing the lane
  length can also shift seeded traffic. These variants establish
  sensitivity to the queue, not a single misplaced vertex.
- **Monday 9-1, 15 Hz.** At 8,915.5 m the X34 waited for 12000238 on
  way 1547283972. Its exit was blocked by 12000286 turning onto way
  655029414, which in turn waited for 9-1. This repeats the earlier
  H0277 failure at the same distance.
- **Monday 9-1, 60 Hz.** At 3,144 m the X34 and 12000865 on way
  73852092 waited for one another. The ride never reached the old
  H0825 location. A clear short approach there cannot clear this trip.

A reduced check, `tooling/qa/line9_queues.mts`, reported the first
available movement over 0.1 m or the state after 450 road ticks. It kept
the tram still and requested forward movement each tick. The script is
deleted. The last commit that has it is `cc2f710c`. The three original snapshots
all retained zero room. Moving the last car ±10 cm along its turn at
H0277 or ±3 cm along its lane at H0822 gave the same result. At H0658
moving the car forward 10 cm retained the block. Moving it back 10 cm
gave one metre of room on the first tick. That does not prove escape.

For the direct waits, I sampled 4.8 × 1.94 m car footprints every 1 cm
along the planned road, with the heading taken 1.75 m ahead. The minimum
separating-axis margins against the stationary stock were +2.87 m for
the Valmet at H0822 (car edge 677 to 672) and +0.69 m for the X34 at
H0658 (7649 to 7670, confirmed from the car's live path). The straight
34.5 m envelope overlapped both paths. The padded five-section model
also overlapped the H0658 path. The other H0658 turn to 7648 overlapped
the X34 itself by 0.24 m. Check the actual route before granting a turn.
These planar samples omit other moving vehicles and cannot prove that a
new controller releases the queue safely.

## 1.8.1: crossing re-entry and mid-route starts

These use the 1.8.1 traffic payload (SHA-256 prefix `fac36ca1c6cf`).
The paths and timetable still match the prefixes above.

- **Kampintori, Monday 11:07 outbound.** The tram served every stop, but
  a car rejoined active traffic near an already moving bicycle. Their
  forward paths became mutually blocked. Collisions were not needed to
  create the loop. Check the road wait graph as well as the tram's arrival.
  Deferring only the immediately trapped pair left a separate seven-user
  queue. The re-entry check also keeps the short reachable exit clear
  and accounts for the returning vehicle's stopping distance. It never
  advances the tram or changes the live rider's position.
- **Helsinginkatu–Karhupuisto, Saturday 11:49 inbound.** Starting between
  stops could seed road traffic against the timetable pose while separation
  had already reconstructed a hold 18 m behind it. The first step snapped
  the tram back into a car. Use the held pose before seeding roads. Verify
  both the mid-route start and ordinary boarding as distinct entrances.

```sh
npm run build
node --test tests/traffic-rejoin.test.mjs tests/player-jitter.test.mjs tests/session-save.test.mjs
for hz in 15 60; do
  node qa/flow_sweep.mjs --case=9-0,0,11:07,0,26,board --hz="$hz"
  node qa/flow_sweep.mjs --case=9-1,5,11:49:42,11,12,mid --hz="$hz"
  node qa/flow_sweep.mjs --case=9-1,5,11:49:42,11,12,board --hz="$hz"
done
```

The seeded control tests include abrupt braking, reversing, door commands
and changing frame intervals around scheduled trams and a synthetic
road crossing. These are bounded regressions, not permission to remove
the line's Beta label or a guarantee against every traffic queue.
