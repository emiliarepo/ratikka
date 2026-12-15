# Line 8 on the combined 1.4 city

**Recommend retiring Beta for line 8** on this city and controller.
The observed tail overlap came from adding a second camera car. The
live encounters and the passenger runs cleared the sampled concerns.
This review changes no label or runtime behavior.

Local review at `0a701ae`, week of 14 December 2026. SHA-256 prefixes
for paths, timetable and traffic are `baa222724f6d`, `221cf918a4d1` and
`80863c6c2dde`. Only the timetable hash matches its counterpart
in the earlier review at `ab420e19` (see that revision’s eligibility report).
The old [central sample](service-acceptance.md) predates the new berth bookings.

## Two views of one departure rail

The old photos added a stationary Valmet 36 samples before indices 83
and 5967. At Monday 13:00 the actual 8-0 Valmet waits at H0128 at
53.602 m. The extra car sits at 46.998 m on 8-0 or 5930.602 m on the
8-1 connector, about 6.6 m behind the same booked car in both pictures.
The two projected body intersections measure 45.806 and 45.819 m².
Only the camera fixture supplies that second car. H0129 is the last
passenger stop in the opposite direction. Its empty continuation circles
the depot back to H0128.

Run `.venv/bin/python qa/line8_review.py` after `npm ci` with the matching
city, Playwright Chromium and Shapely 2. The diagnostic starts on foot
with a fresh road fleet for each window. At every simulation step it
compares the target direction with other scheduled trams within 150 m
of the platform. Each footprint is the union of pitch-adjusted rectangles
in the renderer’s articulated section poses, using stock dimensions and
a 2.45 m envelope for X54. At the smallest gap it repeats the run,
checks that the traffic poses agree, then projects each visible section’s
mesh vertices into a convex hull. The hull gap includes fittings and
fills recesses. It is measured at the closest rectangle sample, not
minimized separately. Neither method measures swept 3D separation
between steps.

| Scene | Body gap in m, 15 / 60 Hz | Mesh hull gap in m, 15 / 60 Hz |
| --- | ---: | ---: |
| Saturday Ruusulankatu, two X34s passing | 0.1355 / 0.1324 | 0.2208 / 0.2171 |
| Saturday depot return beside arriving Valmet | 1.4563 / 1.4569 | 1.4214 / 1.4229 |
| Monday Arabianranta, 8-0 and 8-1 | 4.3755 / 4.3755 | 4.2665 / 4.2681 |
| Saturday 6-0 beside 8-1 | 4.3754 / 4.3753 | 4.3191 / 4.3192 |
| Saturday 8-0 beside 6-1 | 4.3743 / 4.3743 | 4.3218 / 4.2675 |
| Control 12-0 beside 3-1 | 0.2048 / 0.2046 | 0.0879 / 0.0872 |
| Control 12-1 beside 12-0 | 0.3010 / 0.3010 | 0.0583 / 0.0591 |

Local PNGs go to `.local/captures/line8` with scene, rate and camera
in each filename. Compare `pass-60-street.png` with `yard-60-street.png`.
The first shows the tail swinging clear on the curve, the second shows
two parallel Valmets. The platform and forward cab views alone can hide
the closest corners. The extra views use both cab eyes and passenger
seat 6. These samples cover selected encounters, not the full week.

## Platforms and structures

Both directions of 6 and 8 use H0327. The loop approach runs beside
the waiting car before it returns to the departure rail. Monday’s
11:04 and 11:14 departures now follow incoming 6-0 trips, each with
245 s at the berth and 55 s between the preceding departure and arrival.
Saturday’s 11:12 follows 6-0 with 240 s at the berth and 120 s after
the previous departure. The old 22 s interval and late arriving 8-0
are gone from those bookings.

The drive selector and walking map both showed “8 Ruusulankatu – Arabia
Beta”. At Monday 13:00 all 30 directional stops were inspected from
the platform. From `stopPoint`, walking 12 m back along the initial
tangent and testing the reverse in 0.1 m steps worked at 28 stops.
At H0243 and H0318 the direct line meets a stop post after 1.9 and
1.2 m. Moving 0.4 m toward the rail, walking past and returning to the
original line worked at both.

Valmet cab and seat 6 checks covered the railway at 890 and 935 m
outbound and 4310 and 4350 m inbound. Both approaches were open.
The depot circuit was visible at 5290, 5500, 5750 and 5890 m inbound.
Near local (923, −3456), the Hämeentie rails are at 10.94 m and line
13 at 3.70 m. Both lower cab views (3183 and 2720 m) show the opening
between piers. The 7.24 m difference is rail to rail, not headroom.

The inventory (`nice -n 16 node qa/service_acceptance.mjs web/city 8 --list`)
matched the feed and atlas. The network scan (`nice -n 16 node qa/network.mjs web/city`)
passed with no missing spans or failures across 33,151 outbound and 35,965
inbound line 8 samples. Three of five door probes landed at H0128, H0129,
H0320, H0321 and H0330. H0128 also appears on the empty connector.
A coarse terrain warning remains at 5202.98–5204.15 m inbound near
Ruusulankatu. The through tests exercise one usable door at each exchange.

## Passenger runs

Run each check separately from the repository root. Full trips start
on foot eight seconds before departure, with roads and queues running.
The acceptance limits remain below 45 s frozen and 300 s late. Transfers
start independently at the chosen platform. The connector replay starts
on approach to the last passenger stop and follows the empty car.

```sh
nice -n 16 node qa/service_acceptance.mjs web/city 8
nice -n 16 node qa/service_acceptance.mjs web/city 8 --transfer
nice -n 16 node qa/service_acceptance.mjs web/city 8 --origin
nice -n 16 node qa/service_acceptance.mjs web/city 8 --origin --after 39840
nice -n 16 node qa/service_acceptance.mjs web/city 8 --connector
```

All eight rides passed all 120 stop calls. The four 8-0 arrivals
continued as 6-1. The four 8-1 passengers left at H0129.

| Direction | Day and departure | Longest hold in s, 15 / 60 Hz | Largest delay in s, 15 / 60 Hz |
| --- | --- | ---: | ---: |
| 8-0 | Mon 11:13 | 32.67 / 32.73 | 42.53 / 42.47 |
| 8-0 | Sat 11:16 | 24.53 / 24.70 | 34.67 / 34.75 |
| 8-1 | Mon 11:14 | 20.47 / 8.93 | 26.72 / 15.24 |
| 8-1 | Sat 11:12 | 1.87 / 1.95 | 8.31 / 8.27 |

All eight platform changes passed. Outbound passengers joined 7-0 at
H0313 in 35.48–44.20 s. Inbound passengers joined 6-1 at H0316 on
Monday (273.50–273.53 s) and H0328 on Saturday (414.50–414.53 s).
The longer Saturday wait remains inside the ten-minute test window.
This check does not guarantee a connection for a delayed through rider.

Both sets of eight origin checks passed. The second set includes repeat
samples and explicitly selects Monday 11:04. Eight seconds before that
departure the assigned car was stationary at 54.708 m, doors fully open.
The 11:04 retest covers boarding only. All four separate 8-1 connector
runs retained the same car through the turn to 8-0 and reboarding,
with no frozen clock and 1.66–1.69 s delay.
